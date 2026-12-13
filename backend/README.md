# POS Backend API

Express.js backend for the Point of Sale system with user-specific data isolation.

## Features

- 🔐 User authentication with Auth.js
- 📊 PostgreSQL database (Aiven) accessed through Drizzle ORM
- 🛡️ Security middleware (Helmet, CORS, Rate limiting)
- 📦 Product management API
- 💰 Sales processing with inventory tracking
- 🔒 User-specific data isolation

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Environment Variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```

   Required variables (PostgreSQL):
   - `NEW_PG_DB_HOST`, `NEW_PG_DB_PORT`, `NEW_PG_DB_USER`, `NEW_PG_DB_PASSWORD`, `NEW_PG_DB_NAME`:
     your Aiven PostgreSQL connection details (or set a single `DATABASE_URL` instead;
     its database name must be the POS database, not Aiven's default `defaultdb`)
   - `NEW_PG_DB_SSL_MODE` (optional): `require` (default) or `disable` for a local database
   - `AUTH_SECRET`: Random secret for JWT tokens
   - `CORS_ORIGINS`: Frontend URLs (comma-separated)

3. **Database Setup:**
   Run `migrations/001_align_postgres_with_legacy_mysql.sql` in pgAdmin (step by step, as described in
   the file). It adds the unique indexes, re-syncs the id sequences and sets the DECIMAL(10,2) money
   columns. `schema_legacy.sql` is the original MySQL schema, kept for reference only.

4. **Start the server:**
   ```bash
   npm start
   ```

   For development with auto-restart:
   ```bash
   npm run dev
   ```

## API Endpoints

### Authentication
- `GET /api/auth/token` - Get current user token
- `POST /api/auth/callback/credentials-signin` - Sign in
- `POST /api/auth/callback/credentials-signup` - Sign up
- `POST /api/auth/signout` - Sign out

### Products
- `GET /api/products` - List products (with search/filter)
- `POST /api/products` - Create product
- `GET /api/products/:id` - Get product by ID
- `PUT /api/products/:id` - Update product
- `DELETE /api/products/:id` - Delete product
- `GET /api/products/barcode/:code` - Get product by barcode

### Sales
- `GET /api/sales` - List sales history
- `POST /api/sales` - Create new sale (updates inventory)

### Health Check
- `GET /api/health` - Server health status

## Deployment to Vercel

1. **Install Vercel CLI:**
   ```bash
   npm install -g vercel
   ```

2. **Deploy:**
   ```bash
   vercel --prod
   ```

3. **Set environment variables in Vercel dashboard** or use CLI:
   ```bash
   vercel env add DB_HOST
   vercel env add DB_USER
   # ... add all required env vars
   ```

## Security Features

- JWT token authentication
- Password hashing with Argon2
- Rate limiting (100 requests per 15 minutes)
- CORS protection
- Helmet security headers
- Input validation and sanitization

## Database Schema

The backend expects the following tables:
- `users` - User accounts
- `accounts` - Auth provider accounts
- `sessions` - User sessions
- `products` - Product inventory
- `sales` - Sales transactions
- `sale_items` - Individual sale items

See `../database-schema.sql` for the complete schema.
