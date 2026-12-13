import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { and, asc, desc, eq, gt, gte, inArray, sql } from 'drizzle-orm';
import { db, verifyDbConnection } from './db/index.js';
import { accounts, products, saleItems, sales, sessions, users } from './db/schema.js';
import { timedOp } from './utils/drizzleLog.js';
import { hash, verify } from '@node-rs/argon2';
import { serializeError } from 'serialize-error';
import crypto from 'crypto';

// Load environment variables
dotenv.config();

const app = express();
app.set('trust proxy', 1); // Trust first proxy

const PORT = process.env.PORT || 3001;

// ============================================
// INPUT VALIDATION REGEX PATTERNS
// ============================================
const VALIDATION = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  password: /^.{6,}$/,  // At least 6 characters
  name: /^[a-zA-Z\s]{2,100}$/,  // Letters and spaces only, 2-100 chars
  barcode: /^[a-zA-Z0-9-]{1,50}$/,  // Alphanumeric and hyphens, max 50
  productName: /^.{1,200}$/,  // Any characters, max 200
  productId: /^\d+$/,  // Positive integer
  category: /^[a-zA-Z0-9\s-]{1,50}$/,  // Alphanumeric, spaces, hyphens
  price: /^\d+(\.\d{1,2})?$/,  // Decimal with max 2 decimals
  quantity: /^\d+$/,  // Positive integer
  paymentMethod: /^(cash|card)$/,  // Only cash or card
  uuid: /^[a-f0-9]{32}$/,  // 32 hex chars (your user IDs)
  sessionToken: /^[a-f0-9]{64}$/,  // 64 hex chars
};

// Validation helper
function validate(field, value, pattern) {
  if (!value) return false;
  return pattern.test(value.toString());
}

// Sanitize string input
function sanitize(str) {
  if (!str) return str;
  return str.toString().trim();
}

// ============================================
// DATABASE HELPERS (Drizzle / PostgreSQL)
// ============================================
const INT4_MAX = 2147483647;

// MySQL simply found no row for an id beyond the INT range (-> 404); Postgres would throw "out of range".
const isInt4 = (n) => Number.isSafeInteger(n) && n <= INT4_MAX;

// Postgres unique_violation (replaces MySQL's ER_DUP_ENTRY). Drizzle wraps driver errors,
// so the Postgres error code lives on error.cause.
const isUniqueViolation = (error) => (error.cause || error).code === '23505';

// MySQL compared text case-insensitively (utf8mb4_0900_ai_ci); Postgres does not.
// Used for email / barcode / category matching, backed by the lower() unique indexes in db/schema.js.
const ciEquals = (column, value) => sql`lower(${column}) = lower(${value})`;

// DECIMAL(10,2) columns: write money as fixed 2-decimal strings.
const money = (n) => Number(n).toFixed(2);

// Drizzle returns camelCase properties; the API has always returned the snake_case column names
// (it used SELECT *), so every product / sale response is aliased back to those keys.
const productColumns = {
  id: products.id,
  barcode: products.barcode,
  name: products.name,
  description: products.description,
  price: products.price,
  stock_quantity: products.stockQuantity,
  category: products.category,
  user_id: products.userId,
  created_at: products.createdAt,
  updated_at: products.updatedAt,
  image: products.image,
};

const saleColumns = {
  id: sales.id,
  total_amount: sales.totalAmount,
  payment_method: sales.paymentMethod,
  user_id: sales.userId,
  created_at: sales.createdAt,
  updated_at: sales.updatedAt,
};

// After starting Express (or right before listening):
const ok = await verifyDbConnection();
if (!ok) {
  console.warn('[DB]:⚠️ DB connection failed. Please check your PostgreSQL configuration and ensure the database is running.');
} else {
  console.log('[DB]: ✅ DB connection successful. Ready to accept API requests.');
}

// Middleware
app.use(helmet());

app.use(cors({
  origin: [
    ...(process.env.CORS_ORIGINS?.split(',').filter(Boolean) || [])
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '4.5mb' }));
app.use(express.urlencoded({ extended: true, limit: '4.5mb' }));

// Auth middleware
const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Validate token format
    if (!validate('sessionToken', token, VALIDATION.sessionToken)) {
      return res.status(401).json({ error: 'Invalid token format' });
    }

    const sessionRows = await timedOp('auth.fetchSession', () =>
      db
        .select({ userId: sessions.userId })
        .from(sessions)
        .where(and(eq(sessions.sessionToken, token), gt(sessions.expires, sql`now()`)))
    );

    if (sessionRows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const session = sessionRows[0];
    
    const userRows = await timedOp('auth.fetchUser', () =>
      db
        .select({ id: users.id, email: users.email, name: users.name })
        .from(users)
        .where(eq(users.id, session.userId))
    );

    if (userRows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = userRows[0];
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ error: 'Authentication failed' });
  }
};

app.get("/", (req, res) => {
  res.status(200).json({ status: "Backend is running; Great!!!" });
});

// ============================================
// PRODUCTS ROUTES WITH VALIDATION
// ============================================
app.get('/api/products', authenticateUser, async (req, res) => {
  try {
    const { search, category } = req.query;
    const userId = req.user.id;

    const conditions = [eq(products.userId, userId)];

    if (search) {
      const sanitizedSearch = sanitize(search);
      const pattern = `%${sanitizedSearch}%`;
      conditions.push(
        sql`(lower(${products.name}) LIKE lower(${pattern}) OR lower(${products.barcode}) LIKE lower(${pattern}))`
      );
    }

    if (category) {
      const sanitizedCategory = sanitize(category);
      if (validate('category', sanitizedCategory, VALIDATION.category)) {
        conditions.push(ciEquals(products.category, sanitizedCategory));
      }
    }

    // lower(name) keeps MySQL's case-insensitive ordering ("apple" before "Banana")
    const productRows = await timedOp('getProducts.fetchProducts', () =>
      db
        .select(productColumns)
        .from(products)
        .where(and(...conditions))
        .orderBy(sql`lower(${products.name}) ASC`, asc(products.id))
    );
    res.json(productRows);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

app.post('/api/products', authenticateUser, async (req, res) => {
  try {
    const { barcode, name, description, price, stock_quantity, category, image } = req.body;
    const userId = req.user.id;

    // Validate required fields
    if (!barcode || !name || !price) {
      return res.status(400).json({ error: 'Barcode, name, and price are required' });
    }

    // Validate barcode
    if (!validate('barcode', barcode, VALIDATION.barcode)) {
      return res.status(400).json({ error: 'Invalid barcode format (alphanumeric and hyphens only, max 50 chars)' });
    }

    // Validate name
    if (!validate('productName', name, VALIDATION.productName)) {
      return res.status(400).json({ error: 'Invalid product name (max 200 chars)' });
    }

    // Validate price
    if (!validate('price', price, VALIDATION.price)) {
      return res.status(400).json({ error: 'Invalid price format (must be a valid decimal)' });
    }

    // Validate stock quantity
    if (stock_quantity !== undefined && !validate('quantity', stock_quantity, VALIDATION.quantity)) {
      return res.status(400).json({ error: 'Invalid stock quantity (must be a positive integer)' });
    }

    // Validate category if provided
    if (category && !validate('category', category, VALIDATION.category)) {
      return res.status(400).json({ error: 'Invalid category format' });
    }

    // Validate image if provided
    if (image) {
      // Check if image is too large (limit to ~5MB base64)
      const sizeInBytes = (req.body.image.length * 3) / 4;
      const sizeInMB = sizeInBytes / (1024 * 1024);

      if (sizeInMB > 5) {
        return res.status(400).json({ 
          error: 'Image size too large. Please use an image under 5MB' 
        });
      }
    }

    // .returning() replaces MySQL's insertId + the follow-up SELECT
    const [createdProduct] = await timedOp('createProduct.insertProduct', () =>
      db
        .insert(products)
        .values({
          barcode: sanitize(barcode),
          name: sanitize(name),
          description: sanitize(description) || null,
          price: money(parseFloat(price)),
          stockQuantity: parseInt(stock_quantity) || 0,
          category: sanitize(category) || null,
          image: sanitize(image) || null,
          userId,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning(productColumns)
    );

    res.status(201).json(createdProduct);
  } catch (error) {
    console.error('Error creating product:', error);
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'Product with this barcode already exists' });
    }
    res.status(500).json({ error: 'Failed to create product' });
  }
});

app.get('/api/products/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    if (!validate('quantity', id, VALIDATION.quantity)) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const productId = parseInt(id);
    if (!isInt4(productId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const productRows = await timedOp('getProduct.fetchProduct', () =>
      db
        .select(productColumns)
        .from(products)
        .where(and(eq(products.id, productId), eq(products.userId, userId)))
    );

    if (productRows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(productRows[0]);
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

app.put('/api/products/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const body = req.body;

    if (!validate('quantity', id, VALIDATION.quantity)) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    // Only the fields present in the request body are updated
    const updates = {};

    if (body.barcode !== undefined) {
      if (!validate('barcode', body.barcode, VALIDATION.barcode)) {
        return res.status(400).json({ error: 'Invalid barcode format' });
      }
      updates.barcode = sanitize(body.barcode);
    }

    if (body.name !== undefined) {
      if (!validate('productName', body.name, VALIDATION.productName)) {
        return res.status(400).json({ error: 'Invalid product name' });
      }
      updates.name = sanitize(body.name);
    }

    if (body.description !== undefined) {
      updates.description = sanitize(body.description);
    }

    if (body.price !== undefined) {
      if (!validate('price', body.price, VALIDATION.price)) {
        return res.status(400).json({ error: 'Invalid price format' });
      }
      updates.price = money(parseFloat(body.price));
    }

    if (body.stock_quantity !== undefined) {
      if (!validate('quantity', body.stock_quantity, VALIDATION.quantity)) {
        return res.status(400).json({ error: 'Invalid stock quantity' });
      }
      updates.stockQuantity = parseInt(body.stock_quantity);
    }

    if (body.category !== undefined) {
      if (body.category && !validate('category', body.category, VALIDATION.category)) {
        return res.status(400).json({ error: 'Invalid category format' });
      }
      updates.category = sanitize(body.category);
    }

    // Add image support
    if (body.image !== undefined) {
      // Validate image if provided
      if (body.image) {
        // Check if image is too large (limit to ~5MB base64)
        const sizeInBytes = (body.image.length * 3) / 4;
        const sizeInMB = sizeInBytes / (1024 * 1024);

        if (sizeInMB > 5) {
          return res.status(400).json({ 
            error: 'Image size too large. Please use an image under 5MB' 
          });
        }
      }
      updates.image = body.image || null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.updatedAt = sql`now()`;

    const productId = parseInt(id);
    if (!isInt4(productId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // .returning() replaces affectedRows + the follow-up SELECT: no row back = not found for this user
    const updatedRows = await timedOp('updateProduct.updateProduct', () =>
      db
        .update(products)
        .set(updates)
        .where(and(eq(products.id, productId), eq(products.userId, userId)))
        .returning(productColumns)
    );

    if (updatedRows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(updatedRows[0]);
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

app.delete('/api/products/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    if (!validate('quantity', id, VALIDATION.quantity)) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const productId = parseInt(id);
    if (!isInt4(productId)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // .returning() replaces affectedRows
    const deletedRows = await timedOp('deleteProduct.deleteProduct', () =>
      db
        .delete(products)
        .where(and(eq(products.id, productId), eq(products.userId, userId)))
        .returning({ id: products.id })
    );

    if (deletedRows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

app.get('/api/products/barcode/:code', authenticateUser, async (req, res) => {
  try {
    const { code } = req.params;
    const userId = req.user.id;

    if (!validate('barcode', code, VALIDATION.barcode)) {
      return res.status(400).json({ error: 'Invalid barcode format' });
    }

    const productRows = await timedOp('getProductByBarcode.fetchProduct', () =>
      db
        .select(productColumns)
        .from(products)
        .where(and(ciEquals(products.barcode, sanitize(code)), eq(products.userId, userId)))
    );

    if (productRows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(productRows[0]);
  } catch (error) {
    console.error('Error fetching product by barcode:', error);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

// Sales routes (validation included)
app.get('/api/sales', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    // Ensure these are base-10 integers
    const limit = parseInt(req.query.limit, 10) || 50;
    const offset = parseInt(req.query.offset, 10) || 0;

    // MySQL rejected a negative LIMIT/OFFSET (-> 500). Drizzle would silently DROP a negative limit and
    // return every sale, so reject it explicitly to keep the old behavior.
    if (limit < 0 || offset < 0) {
      throw new Error('limit and offset must not be negative');
    }

    const saleRows = await timedOp('getSales.fetchSales', () =>
      db
        .select(saleColumns)
        .from(sales)
        .where(eq(sales.userId, userId))
        .orderBy(sql`${sales.createdAt} DESC NULLS LAST`, desc(sales.id))
        .limit(limit)
        .offset(offset)
    );

    // Items for the page of sales, in insertion order (replaces MySQL's GROUP_CONCAT(JSON_OBJECT(...)))
    const itemRows = saleRows.length === 0 ? [] : await timedOp('getSales.fetchItems', () =>
      db
        .select({
          saleId: saleItems.saleId,
          productName: saleItems.productName,
          quantity: saleItems.quantity,
          priceAtSale: saleItems.priceAtSale,
        })
        .from(saleItems)
        .where(inArray(saleItems.saleId, saleRows.map(sale => sale.id)))
        .orderBy(asc(saleItems.id))
    );

    const itemsBySale = new Map();
    for (const row of itemRows) {
      if (!itemsBySale.has(row.saleId)) itemsBySale.set(row.saleId, []);
      // Key order matches MySQL's JSON_OBJECT, which sorts keys by length: quantity, product_name, price_at_sale
      itemsBySale.get(row.saleId).push({
        quantity: row.quantity,
        product_name: row.productName,
        price_at_sale: Number(row.priceAtSale),
      });
    }

    const formattedSales = saleRows.map(sale => {
      const items = itemsBySale.get(sale.id) || [];
      // items_json is kept for response-shape compatibility: same text MySQL's JSON_OBJECT/GROUP_CONCAT produced
      // (but no longer truncated at group_concat_max_len = 1024 characters)
      const items_json = items.length === 0 ? null : items
        .map(item => `{"quantity": ${item.quantity}, "product_name": ${JSON.stringify(item.product_name)}, "price_at_sale": ${money(item.price_at_sale)}}`)
        .join(',');
      return {
        ...sale,
        items_json,
        items
      };
    });

    res.json(formattedSales);
  } catch (error) {
    console.error('Error fetching sales:', error);
    res.status(500).json({ error: 'Failed to fetch sales' });
  }
});

app.post('/api/sales', authenticateUser, async (req, res) => {

  try {
    const { items, payment_method } = req.body;
    const userId = req.user.id;

    console.log("DEBUG: Creating sale with items:", items, "and payment_method:", payment_method);
    console.log("DEBUG: User ID:", userId);

    if (!items || items.length === 0) {
      return res.status(400).json({ error: 'Items are required' });
    }

    if (!validate('paymentMethod', payment_method, VALIDATION.paymentMethod)) {
      return res.status(400).json({ error: 'Invalid payment method (must be "cash" or "card")' });
    }

    // Validate all items
    for (const item of items) {
      if (!validate('productId', item.product_id, VALIDATION.productId)) {
        return res.status(400).json({ error: 'Invalid product ID in items' });
      }
      if (!validate('quantity', item.quantity, VALIDATION.quantity)) {
        return res.status(400).json({ error: 'Invalid quantity in items' });
      }
      if (!validate('price', item.price, VALIDATION.price)) {
        return res.status(400).json({ error: 'Invalid price in items' });
      }
    }

    let total = 0;
    for (const item of items) {
      total += parseFloat(item.price) * parseInt(item.quantity);
    }

    // The whole sale is one transaction: any thrown error rolls everything back automatically
    const saleId = await db.transaction(async (tx) => {

      // 1. Create the main sale record
      const [sale] = await timedOp('createSale.insertSale', () =>
        tx
          .insert(sales)
          .values({
            totalAmount: money(total),
            paymentMethod: payment_method,
            userId,
            createdAt: sql`now()`,
            updatedAt: sql`now()`,
          })
          .returning({ id: sales.id })
      );
      console.log(`DEBUG: Created sale with ID: ${sale.id} for User ID: ${userId}`);

      // 2. Process items atomically
      for (const item of items) {
        const productId = parseInt(item.product_id);
        const qty = parseInt(item.quantity);
        const price = parseFloat(item.price);

        console.log(`DEBUG: Processing item - Product ID: ${productId}, Quantity: ${qty}, Price: ${price}`);

        // ATOMIC UPDATE: Only updates if stock is sufficient and belongs to the user.
        // .returning() hands back the product snapshot from the same statement
        // (replaces affectedRows + the follow-up SELECT).
        const updatedProducts = await timedOp('createSale.deductStock', () =>
          tx
            .update(products)
            .set({ stockQuantity: sql`${products.stockQuantity} - ${qty}` })
            .where(and(
              eq(products.id, productId),
              eq(products.userId, userId),
              gte(products.stockQuantity, qty)
            ))
            .returning({
              name: products.name,
              barcode: products.barcode,
              category: products.category,
              description: products.description,
              image: products.image,
            })
        );

        // No row back: either the product doesn't exist or stock is too low
        if (updatedProducts.length === 0) {
          throw new Error(`Insufficient stock or invalid product ID: ${productId}`);
        }

        // 3. Record the sale item with a full product snapshot
        const product = updatedProducts[0];

        await timedOp('createSale.insertSaleItem', () =>
          tx
            .insert(saleItems)
            .values({
              saleId: sale.id,
              productId,
              productName: product.name,
              productBarcode: product.barcode,
              productCategory: product.category,
              productDescription: product.description,
              productImage: product.image,
              quantity: qty,
              priceAtSale: money(price),
              userId,
              createdAt: sql`now()`,
            })
            .returning({ id: saleItems.id })
        );
      }

      return sale.id;
    });

    res.status(201).json({
      id: saleId,
      total_amount: total,
      items
    });

  } catch (error) {
    // db.transaction has already rolled everything back by the time we get here
    console.error('Error creating sale:', error);
    res.status(500).json({ error: 'Failed to create sale' });
  }
});

// ============================================
// AUTH ROUTES WITH VALIDATION
// ============================================
app.post('/api/auth/callback/credentials-signin', async (req, res) => {

  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Validate email format
    if (!validate('email', email, VALIDATION.email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const sanitizedEmail = sanitize(email);

    // 1. Fetch user directly (case-insensitive email match, as MySQL did)
    const userRows = await timedOp('signin.fetchUser', () =>
      db.select().from(users).where(ciEquals(users.email, sanitizedEmail))
    );

    if (userRows.length === 0) {
      console.log(`DEBUG: User not found for email: ${sanitizedEmail}`);
      return res.status(401).json({ error: 'User not found: Invalid Email!' });
    }
    const user = userRows[0];

    // Password Integrity Check
    if (!user.password) {
      console.log(`DEBUG: Password field is NULL or empty for user: ${sanitizedEmail}`);
      return res.status(401).json({ error: 'Empty Password!!!' });
    }

    // 2. Verify password with argon2
    let isValid = false;
    try {
      isValid = await verify(user.password, password);
      console.log("DEBUG: Argon2 Verification Result:", isValid);
    } catch (verifyError) {
      console.error("DEBUG: Argon2 verify function crashed:", verifyError);
    }

    if (!isValid) {
      console.log(`DEBUG: Password mismatch for user: ${sanitizedEmail}`);
      return res.status(401).json({ error: 'Invalid Password!' });
    }

    // 3. Atomic Session Creation
    const sessionId = crypto.randomBytes(16).toString('hex'); // Generate a unique ID
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      // Optional: Delete existing sessions for this user to ensure only one active session
      await timedOp('signin.deleteOldSessions', () =>
        tx.delete(sessions).where(eq(sessions.userId, user.id)).returning({ id: sessions.id })
      );

      await timedOp('signin.insertSession', () =>
        tx
          .insert(sessions)
          .values({
            id: sessionId,
            sessionToken,
            userId: user.id,
            expires,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: sessions.id })
      );
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      sessionToken
    });
  } catch (error) {
    // db.transaction has already rolled back by the time we get here
    console.error('Signin error:', error);
    res.status(500).json({ error: 'Sign in failed' });
  }
});

app.post('/api/auth/callback/credentials-signup', async (req, res) => {

  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }

    // Validate email
    if (!validate('email', email, VALIDATION.email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Validate password
    if (!validate('password', password, VALIDATION.password)) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    // Validate name
    if (!validate('name', name, VALIDATION.name)) {
      return res.status(400).json({ error: 'Invalid name format (letters and spaces only, 2-100 chars)' });
    }

    const sanitizedEmail = sanitize(email);
    const sanitizedName = sanitize(name);

    // User + account + session are created together or not at all.
    // Early returns below write nothing, so committing the (empty) transaction equals a rollback.
    const outcome = await db.transaction(async (tx) => {

      // 1. Check existing user (case-insensitive email match, as MySQL did)
      const existingUsers = await timedOp('signup.checkExistingUser', () =>
        tx.select({ id: users.id }).from(users).where(ciEquals(users.email, sanitizedEmail))
      );

      if (existingUsers.length > 0) {
        return { status: 409, body: { error: 'User already exists' } };
      }

      // 2. Insert User
      const userId = crypto.randomBytes(16).toString('hex');
      const hashedPassword = await hash(password, {
        memoryCost: 19456,
        timeCost: 2,
        outputLen: 32,
        parallelism: 1
      });
      await timedOp('signup.insertUser', () =>
        tx
          .insert(users)
          .values({
            id: userId,
            name: sanitizedName,
            email: sanitizedEmail,
            password: hashedPassword,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: users.id })
      );

      // 3. Insert Account
      await timedOp('signup.insertAccount', () =>
        tx
          .insert(accounts)
          .values({
            id: crypto.randomBytes(16).toString('hex'),
            userId,
            type: 'credentials',
            provider: 'credentials',
            providerAccountId: sanitizedEmail,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: accounts.id })
      );

      // 4. Create Session
      const sessionId = crypto.randomBytes(16).toString('hex'); // Generate a unique ID
      const sessionToken = crypto.randomBytes(32).toString('hex');
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await timedOp('signup.insertSession', () =>
        tx
          .insert(sessions)
          .values({
            id: sessionId,
            sessionToken,
            userId,
            expires,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: sessions.id })
      );

      return {
        status: 201,
        body: {
          user: {
            id: userId,
            email: sanitizedEmail,
            name: sanitizedName,
          },
          sessionToken
        }
      };
    });

    res.status(outcome.status).json(outcome.body);
  } catch (error) {
    // db.transaction has already rolled back by the time we get here
    console.error('Signup error:', error);
    // Two simultaneous sign-ups with the same email: the unique index rejects the second one
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: 'User already exists' });
    }
    res.status(500).json({ error: 'Sign up failed' });
  }
});

// Auth token validation endpoint
app.get('/api/auth/token', authenticateUser, async (req, res) => {
  try {
    res.json({
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
      },
    });
  } catch (error) {
    console.error('Token retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve token' });
  }
});

app.post('/api/auth/signout', (req, res) => {
  res.json({ success: true });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? serializeError(err) : undefined
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Backend server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
});

export default app;
