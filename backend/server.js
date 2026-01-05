import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import argon2 from 'argon2';
import { serializeError } from 'serialize-error';
import crypto from 'crypto';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Database connection
const dbConfig = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL_MODE === 'REQUIRED' ? {
    rejectUnauthorized: false
  } : false,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00'
};

let db;
try {
  db = await mysql.createPool(dbConfig);
  console.log('✅ Database connected successfully');
} catch (error) {
  console.error('❌ Database connection failed:', error);
  process.exit(1);
}

// Middleware
app.use(helmet());

// FIXED: Better CORS configuration
app.use(cors({
  origin: [
    'https://web-nine-lovat-33.vercel.app', // My deployed frontend
    ...(process.env.CORS_ORIGINS?.split(',').filter(Boolean) || [])
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 100,
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '4.5mb' }));
app.use(express.urlencoded({ extended: true, limit: '4.5mb' }));

// FIXED: Auth middleware - accepts token from Authorization header
const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Verify token by checking sessions table
    const [sessions] = await db.execute(
      'SELECT * FROM sessions WHERE sessionToken = ? AND expires > NOW()',
      [token]
    );

    if (sessions.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const session = sessions[0];
    
    // Get user data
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

// FIXED: Auth token validation endpoint
app.get('/api/auth/token', authenticateUser, async (req, res) => {
  try {
    // If authenticateUser passed, we have a valid user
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

// Products routes
app.get('/api/products', authenticateUser, async (req, res) => {
  try {
    const { search, category } = req.query;
    const userId = req.user.id;

    let query = "SELECT * FROM products WHERE user_id = ?";
    const values = [userId];

    if (search) {
      query += " AND (LOWER(name) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?))";
      values.push(`%${search}%`, `%${search}%`);
    }

    if (category) {
      query += " AND category = ?";
      values.push(category);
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
    const { barcode, name, description, price, stock_quantity, category } = req.body;
    const userId = req.user.id;

    if (!barcode || !name || !price) {
      return res.status(400).json({ error: 'Barcode, name, and price are required' });
    }

    const [result] = await db.execute(
      `INSERT INTO products (barcode, name, description, price, stock_quantity, category, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [barcode, name, description || null, price, stock_quantity || 0, category || null, userId]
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

    const [products] = await db.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [id, userId]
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

    const updates = [];
    const values = [];

    const allowedFields = ['barcode', 'name', 'description', 'price', 'stock_quantity', 'category'];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.push('updated_at = NOW()');
    values.push(id);
    values.push(userId);

    const query = `UPDATE products SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`;
    const [result] = await db.execute(query, values);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const [products] = await db.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [id, userId]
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

    const [result] = await db.execute(
      'DELETE FROM products WHERE id = ? AND user_id = ?',
      [id, userId]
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

    const [products] = await db.execute(
      'SELECT * FROM products WHERE barcode = ? AND user_id = ?',
      [code, userId]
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

// Sales routes
app.get('/api/sales', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    const [sales] = await db.execute(
      `SELECT s.*, GROUP_CONCAT(
        CONCAT(
          '{"id":', si.id, ',"product_id":', si.product_id, ',"product_name":"', p.name, '","quantity":', si.quantity, ',"price_at_sale":', si.price_at_sale, '}'
        ) SEPARATOR ','
      ) as items_json
       FROM sales s
       LEFT JOIN sale_items si ON s.id = si.sale_id
       LEFT JOIN products p ON si.product_id = p.id
       WHERE s.user_id = ?
       GROUP BY s.id
       ORDER BY s.created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), parseInt(offset)]
    );

    const formattedSales = sales.map(sale => ({
      ...sale,
      items: sale.items_json ? sale.items_json.split(',').map(item => JSON.parse(item)) : []
    }));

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

    if (!items || items.length === 0) {
      return res.status(400).json({ error: 'Items are required' });
    }

    if (!payment_method) {
      return res.status(400).json({ error: 'Payment method is required' });
    }

    let total = 0;
    for (const item of items) {
      total += parseFloat(item.price) * parseInt(item.quantity);
    }

    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
      const [saleResult] = await connection.execute(
        `INSERT INTO sales (total_amount, payment_method, user_id, created_at)
         VALUES (?, ?, ?, NOW())`,
        [total, payment_method, userId]
      );
      const saleId = saleResult.insertId;

      for (const item of items) {
        const [productRows] = await connection.execute(
          `SELECT stock_quantity FROM products WHERE id = ? AND user_id = ?`,
          [item.product_id, userId]
        );

        if (productRows.length === 0) {
          throw new Error(`Product ${item.product_id} not found`);
        }

        if (productRows[0].stock_quantity < item.quantity) {
          throw new Error(`Insufficient stock for product ${item.product_id}`);
        }

        await connection.execute(
          `INSERT INTO sale_items (sale_id, product_id, quantity, price_at_sale)
           VALUES (?, ?, ?, ?)`,
          [saleId, item.product_id, item.quantity, item.price]
        );

        await connection.execute(
          `UPDATE products SET stock_quantity = stock_quantity - ?
           WHERE id = ? AND user_id = ?`,
          [item.quantity, item.product_id, userId]
        );
      }

      await connection.commit();

      res.status(201).json({
        id: saleId,
        total_amount: total,
        items
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Error creating sale:', error);
    res.status(500).json({ error: 'Failed to create sale' });
  }
});

// FIXED: Auth signin endpoint
app.post('/api/auth/callback/credentials-signin', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Check if user exists
    const [users] = await db.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];

    // Check password
    const [accounts] = await db.execute(
      'SELECT * FROM accounts WHERE userId = ? AND provider = ?',
      [user.id, 'credentials']
    );

    if (accounts.length === 0 || !accounts[0].password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValid = await argon2.verify(accounts[0].password, password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Create session
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await db.execute(
      'INSERT INTO sessions (sessionToken, userId, expires) VALUES (?, ?, ?)',
      [sessionToken, user.id, expires]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      sessionToken
    });
  } catch (error) {
    console.error('Signin error:', error);
    res.status(500).json({ error: 'Sign in failed' });
  }
});

// FIXED: Auth signup endpoint
app.post('/api/auth/callback/credentials-signup', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }

    // Check if user already exists
    const [existingUsers] = await db.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // Create user
    const userId = crypto.randomBytes(16).toString('hex');
    await db.execute(
      'INSERT INTO users (id, name, email) VALUES (?, ?, ?)',
      [userId, name, email]
    );

    // Hash password
    const hashedPassword = await argon2.hash(password);

    // Create account
    await db.execute(
      'INSERT INTO accounts (id, userId, type, provider, providerAccountId, password) VALUES (?, ?, ?, ?, ?, ?)',
      [crypto.randomBytes(16).toString('hex'), userId, 'credentials', 'credentials', email, hashedPassword]
    );

    // Create session
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.execute(
      'INSERT INTO sessions (sessionToken, userId, expires) VALUES (?, ?, ?)',
      [sessionToken, userId, expires]
    );

    res.status(201).json({
      user: {
        id: userId,
        email,
        name,
      },
      sessionToken
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Sign up failed' });
  }
});

app.post('/api/auth/signout', (req, res) => {
  // For client-side signout, just return success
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