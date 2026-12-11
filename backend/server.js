import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
// import mysql from 'mysql2/promise'; (Legacy MySQL connection, commented out for PostgreSQL migration)
import { verifyDbConnection } from './db/index.js';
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

// Database connection (MySQL Legacy)
// const dbConfig = {
//   host: process.env.DB_HOST,
//   port: process.env.DB_PORT,
//   user: process.env.DB_USER,
//   password: process.env.DB_PASSWORD,
//   database: process.env.DB_NAME,
//   ssl: process.env.DB_SSL_MODE === 'REQUIRED' ? {
//     rejectUnauthorized: false
//   } : false,
//   waitForConnections: true,
//   connectionLimit: 10,
//   queueLimit: 0,
//   timezone: '+00:00'
// };

// let db;
// try {
//   db = await mysql.createPool(dbConfig);
//   console.log('✅ Database connected successfully');
// } catch (error) {
//   console.error('❌ Database connection failed:', error);
//   process.exit(1);
// }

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

    const [sessions] = await db.execute(
      'SELECT * FROM sessions WHERE sessionToken = ? AND expires > NOW()',
      [token]
    );

    if (sessions.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const session = sessions[0];
    
    const [users] = await db.execute(
      'SELECT id, email, name FROM users WHERE id = ?',
      [session.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = users[0];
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

    let query = "SELECT * FROM products WHERE user_id = ?";
    const values = [userId];

    if (search) {
      const sanitizedSearch = sanitize(search);
      query += " AND (LOWER(name) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?))";
      values.push(`%${sanitizedSearch}%`, `%${sanitizedSearch}%`);
    }

    if (category) {
      const sanitizedCategory = sanitize(category);
      if (validate('category', sanitizedCategory, VALIDATION.category)) {
        query += " AND category = ?";
        values.push(sanitizedCategory);
      }
    }

    query += " ORDER BY name ASC";

    const [products] = await db.execute(query, values);
    res.json(products);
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

    const [result] = await db.execute(
      `INSERT INTO products (barcode, name, description, price, stock_quantity, category, image, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sanitize(barcode),
        sanitize(name),
        sanitize(description) || null,
        parseFloat(price),
        parseInt(stock_quantity) || 0,
        sanitize(category) || null,
        sanitize(image) || null,
        userId
      ]
    );

    const [products] = await db.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [result.insertId, userId]
    );

    res.status(201).json(products[0]);
  } catch (error) {
    console.error('Error creating product:', error);
    if (error.code === 'ER_DUP_ENTRY') {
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

    const [products] = await db.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [parseInt(id), userId]
    );

    if (products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(products[0]);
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

    const updates = [];
    const values = [];

    if (body.barcode !== undefined) {
      if (!validate('barcode', body.barcode, VALIDATION.barcode)) {
        return res.status(400).json({ error: 'Invalid barcode format' });
      }
      updates.push('barcode = ?');
      values.push(sanitize(body.barcode));
    }

    if (body.name !== undefined) {
      if (!validate('productName', body.name, VALIDATION.productName)) {
        return res.status(400).json({ error: 'Invalid product name' });
      }
      updates.push('name = ?');
      values.push(sanitize(body.name));
    }

    if (body.description !== undefined) {
      updates.push('description = ?');
      values.push(sanitize(body.description));
    }

    if (body.price !== undefined) {
      if (!validate('price', body.price, VALIDATION.price)) {
        return res.status(400).json({ error: 'Invalid price format' });
      }
      updates.push('price = ?');
      values.push(parseFloat(body.price));
    }

    if (body.stock_quantity !== undefined) {
      if (!validate('quantity', body.stock_quantity, VALIDATION.quantity)) {
        return res.status(400).json({ error: 'Invalid stock quantity' });
      }
      updates.push('stock_quantity = ?');
      values.push(parseInt(body.stock_quantity));
    }

    if (body.category !== undefined) {
      if (body.category && !validate('category', body.category, VALIDATION.category)) {
        return res.status(400).json({ error: 'Invalid category format' });
      }
      updates.push('category = ?');
      values.push(sanitize(body.category));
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
      updates.push('image = ?');
      values.push(body.image || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.push('updated_at = NOW()');
    values.push(parseInt(id));
    values.push(userId);

    const query = `UPDATE products SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`;
    const [result] = await db.execute(query, values);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const [products] = await db.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [parseInt(id), userId]
    );

    res.json(products[0]);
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

    const [result] = await db.execute(
      'DELETE FROM products WHERE id = ? AND user_id = ?',
      [parseInt(id), userId]
    );

    if (result.affectedRows === 0) {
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

    const [products] = await db.execute(
      'SELECT * FROM products WHERE barcode = ? AND user_id = ?',
      [sanitize(code), userId]
    );

    if (products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(products[0]);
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

    // Use .query instead of .execute for LIMIT/OFFSET compatibility
    const [sales] = await db.query(
      `SELECT s.*, GROUP_CONCAT(
        JSON_OBJECT(
          'product_name', si.product_name,
          'quantity', si.quantity,
          'price_at_sale', si.price_at_sale
        )
      ) as items_json
       FROM sales s
       LEFT JOIN sale_items si ON s.id = si.sale_id
       WHERE s.user_id = ?
       GROUP BY s.id
       ORDER BY s.created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset]
    );

    const formattedSales = sales.map(sale => {
      let items = [];
      if (sale.items_json) {
        try {
          // Wrap the comma-separated objects in brackets to form a valid array
          items = JSON.parse(`[${sale.items_json}]`);
        } catch (e) {
          console.error("JSON Parse Error for sale items:", e);
          items = [];
        }
      }
      return {
        ...sale,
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

  const connection = await db.getConnection(); // Get a dedicated connection for the transaction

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

    await connection.beginTransaction();

    // 1. Create the main sale record
    const [saleResult] = await connection.execute(
      `INSERT INTO sales (total_amount, payment_method, user_id, created_at)
       VALUES (?, ?, ?, NOW())`,
      [total, payment_method, userId]
    );
    const saleId = saleResult.insertId;
    console.log(`DEBUG: Created sale with ID: ${saleId} for User ID: ${userId}`);

    // 2. Process items atomically
    for (const item of items) {
      const productId = parseInt(item.product_id);
      const qty = parseInt(item.quantity);
      const price = parseFloat(item.price);

      console.log(`DEBUG: Processing item - Product ID: ${productId}, Quantity: ${qty}, Price: ${price}`);

      // ATOMIC UPDATE: Only updates if stock is sufficient and belongs to the user
      const [updateResult] = await connection.execute(
        `UPDATE products 
         SET stock_quantity = stock_quantity - ? 
         WHERE id = ? AND user_id = ? AND stock_quantity >= ?`,
        [qty, productId, userId, qty]
      );

      // If affectedRows is 0, either the product doesn't exist or stock is too low
      if (updateResult.affectedRows === 0) {
        throw new Error(`Insufficient stock or invalid product ID: ${productId}`);
      }

      // 3. Record the sale item with a full product snapshot
      const [productRows] = await connection.execute(
        'SELECT name, barcode, category, description, image FROM products WHERE id = ? AND user_id = ?',
        [productId, userId]
      );

      if (productRows.length === 0) {
        throw new Error(`Product not found: ${productId}`);
      }

      const product = productRows[0];

      await connection.execute(
        `INSERT INTO sale_items (
           sale_id,
           product_id,
           product_name,
           product_barcode,
           product_category,
           product_description,
           product_image,
           quantity,
           price_at_sale,
           user_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          saleId,
          productId,
          product.name,
          product.barcode,
          product.category,
          product.description,
          product.image,
          qty,
          price,
          userId
        ]
      );
    }

    await connection.commit();

    res.status(201).json({
      id: saleId,
      total_amount: total,
      items
    });

  } catch (error) {
    if (connection) await connection.rollback(); // Undo everything if any step fails
    console.error('Error creating sale:', error);
    res.status(500).json({ error: 'Failed to create sale' });
  } finally {
    if (connection) connection.release();
  }
});

// ============================================
// AUTH ROUTES WITH VALIDATION
// ============================================
app.post('/api/auth/callback/credentials-signin', async (req, res) => {

  const connection = await db.getConnection(); // Get a dedicated connection for the transaction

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

    // 1. Fetch user directly
    const [users] = await connection.execute(
      'SELECT * FROM users WHERE email = ?',
      [sanitizedEmail]
    );

    if (users.length === 0) {
      console.log(`DEBUG: User not found for email: ${sanitizedEmail}`);
      return res.status(401).json({ error: 'User not found: Invalid Email!' });
    }
    const user = users[0];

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
    await connection.beginTransaction();

    // Optional: Delete existing sessions for this user to ensure only one active session
    await connection.execute('DELETE FROM sessions WHERE userId = ?', [user.id]);

    const sessionId = crypto.randomBytes(16).toString('hex'); // Generate a unique ID
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await connection.execute(
      'INSERT INTO sessions (id, sessionToken, userId, expires) VALUES (?, ?, ?, ?)',
      [sessionId, sessionToken, user.id, expires]
    );

    await connection.commit(); // Commit all changes at once

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      sessionToken
    });
  } catch (error) {
    if (connection) await connection.rollback(); // Undo everything if any step fails
    console.error('Signin error:', error);
    res.status(500).json({ error: 'Sign in failed' });
  } finally {
    if (connection) connection.release(); // Always release the connection back to the pool
  }
});

app.post('/api/auth/callback/credentials-signup', async (req, res) => {

  const connection = await db.getConnection(); // Get a dedicated connection for the transaction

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

    await connection.beginTransaction(); // Start Transaction

    // 1. Check existing user
    const [existingUsers] = await connection.execute(
      'SELECT * FROM users WHERE email = ?',
      [sanitizedEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // 2. Insert User
    const userId = crypto.randomBytes(16).toString('hex');
    const hashedPassword = await hash(password, {
      memoryCost: 19456,
      timeCost: 2,
      outputLen: 32,
      parallelism: 1
    });
    await connection.execute(
      'INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)',
      [userId, sanitizedName, sanitizedEmail, hashedPassword]
    );

    // 3. Insert Account
    await connection.execute(
      'INSERT INTO accounts (id, userId, type, provider, providerAccountId) VALUES (?, ?, ?, ?, ?)',
      [crypto.randomBytes(16).toString('hex'), userId, 'credentials', 'credentials', sanitizedEmail]
    );

    // 4. Create Session
    const sessionId = crypto.randomBytes(16).toString('hex'); // Generate a unique ID
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await connection.execute(
      'INSERT INTO sessions (id, sessionToken, userId, expires) VALUES (?, ?, ?, ?)',
      [sessionId, sessionToken, userId, expires]
    );

    await connection.commit(); // Commit all changes at once

    res.status(201).json({
      user: {
        id: userId,
        email: sanitizedEmail,
        name: sanitizedName,
      },
      sessionToken
    });
  } catch (error) {
    if (connection) await connection.rollback(); // Undo everything if any step fails
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Sign up failed' });
  } finally {
    if (connection) connection.release(); // Always release the connection back to the pool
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
