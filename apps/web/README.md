# POS System - User-Specific Point of Sale

A modern, secure Point of Sale system with user isolation, built with React Router and MySQL.

## 🔒 Security Architecture

**✅ SECURE**: This application uses a proper backend API architecture:
- Frontend communicates with secure API endpoints
- Database credentials stay server-side only
- Authentication middleware protects all data operations
- No direct database access from the browser

**❌ NOT SECURE**: Direct frontend-to-database connections expose credentials and are vulnerable to attacks.

## 🚀 Quick Start with Aiven MySQL

### Prerequisites
- Node.js 18+
- Aiven MySQL database (already configured)

### 1. Environment Setup
```bash
# Copy the provided .env file (already configured for Aiven)
cp .env.example .env
```

### 2. Generate Auth Secret
```bash
# Generate a secure random string for AUTH_SECRET
openssl rand -base64 32
# Copy the output and replace 'your_auth_secret_here' in .env
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Initialize Database
Run the database schema in your Aiven MySQL console:

```sql
-- Copy and paste the contents of database-schema.sql
-- Or run via command line:
mysql --ssl-mode=REQUIRED \
      --host=mysql-pos33-project-jim-1.e.aivencloud.com \
      --port=21412 \
      --user=avnadmin \
      --password=AVNS_Y69FOmXBIiv2FQkNvGl \
      defaultdb < database-schema.sql
```

### 5. Start Development Server
```bash
npm run dev
```

### 6. Create Your Account
1. Visit `http://localhost:4000/account/signup`
2. Create your admin account
3. Start using the POS system!

## 📊 Features

- ✅ **User Isolation**: Each user has their own inventory and sales data
- ✅ **Authentication**: Secure sign up/sign in with session management
- ✅ **Product Management**: Add, edit, delete products with barcode support
- ✅ **Sales Processing**: Real-time checkout with inventory updates
- ✅ **Sales History**: Complete transaction history with item details
- ✅ **Responsive Design**: Works on desktop and mobile devices

## 🏗️ Architecture

```
Frontend (React) ←→ API Routes (Hono) ←→ MySQL (Aiven)
     ↓                    ↓                    ↓
   Auth Check       Auth Middleware      User-scoped Data
```

### Database Tables
- `users` - User accounts (managed by Auth.js)
- `accounts` - OAuth provider accounts
- `sessions` - User sessions
- `products` - User-specific product inventory
- `sales` - User-specific sales transactions
- `sale_items` - Individual sale line items

## 🔧 Configuration

### Environment Variables
```env
# Aiven MySQL Configuration
DB_HOST=mysql-pos33-project-jim-1.e.aivencloud.com
DB_PORT=21412
DB_USER=avnadmin
DB_PASSWORD=your_password
DB_NAME=defaultdb
DB_SSL_MODE=REQUIRED

# Authentication
AUTH_SECRET=your_random_32_char_secret
AUTH_URL=http://localhost:4000

# CORS (for production)
CORS_ORIGINS=https://yourdomain.com
```

### Database Schema
The `database-schema.sql` file contains all necessary tables with:
- Proper foreign key relationships
- User-specific data isolation
- Optimized indexes for performance

## 🚀 Deployment

### Production Checklist
- [ ] Set `AUTH_URL` to your production domain
- [ ] Configure `CORS_ORIGINS` for your domain
- [ ] Use a strong `AUTH_SECRET`
- [ ] Enable SSL/HTTPS
- [ ] Set up database backups
- [ ] Configure monitoring

### Deployment Options
- **Vercel**: Connect to your GitHub repo
- **Railway**: Automatic deployments
- **Netlify**: With serverless functions
- **Self-hosted**: Docker + your preferred hosting

## 🛠️ Development

### Available Scripts
```bash
npm run dev          # Start development server
npm run typecheck    # Type checking
npm run build        # Production build
```

### Project Structure
```
src/
├── app/
│   ├── account/          # Auth pages (signin/signup)
│   ├── api/             # Backend API routes
│   ├── inventory/       # Inventory management page
│   ├── sales/          # Sales history page
│   ├── layout.jsx      # App layout
│   ├── page.jsx        # Main POS page
│   └── routes.ts       # Route configuration
└── utils/
    └── useUser.js      # Auth hook
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

If you encounter issues:
1. Check the browser console for errors
2. Verify your `.env` configuration
3. Ensure database connectivity
4. Check Aiven MySQL status

---

**Built with ❤️ using React Router, Hono, MySQL, and modern web technologies.**