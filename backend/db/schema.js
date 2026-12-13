import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accounts = pgTable('accounts', {
  id: varchar('id').notNull().primaryKey(),
  userId: varchar('userId').notNull(),
  type: varchar('type').notNull(),
  provider: varchar('provider').notNull(),
  providerAccountId: varchar('providerAccountId').notNull(),
  refreshToken: text('refresh_token'),
  accessToken: text('access_token'),
  expiresAt: integer('expires_at'),
  tokenType: varchar('token_type'),
  scope: varchar('scope'),
  idToken: text('id_token'),
  sessionState: varchar('session_state'),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('accounts_provider_provideraccountid_key').on(table.provider, table.providerAccountId),
]);

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  barcode: varchar('barcode').notNull(),
  name: varchar('name').notNull(),
  description: text('description'),
  price: numeric('price', { precision: 10, scale: 2 }).notNull(),
  stockQuantity: integer('stock_quantity').default(0),
  category: varchar('category'),
  image: text('image'),
  userId: varchar('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
}, (table) => [
  // MySQL's UNIQUE(barcode) was case-insensitive (utf8mb4_0900_ai_ci); this keeps that, scoped per user
  uniqueIndex('products_user_barcode_lower_key').on(table.userId, sql`lower(${table.barcode})`),
]);

export const saleItems = pgTable('sale_items', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id').notNull(),
  productId: integer('product_id'),
  quantity: integer('quantity').notNull(),
  priceAtSale: numeric('price_at_sale', { precision: 10, scale: 2 }).notNull(),
  userId: varchar('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }),
  productName: varchar('product_name').notNull(),
  productBarcode: varchar('product_barcode'),
  productCategory: varchar('product_category'),
  productDescription: text('product_description'),
  productImage: text('product_image'),
});

export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
  paymentMethod: varchar('payment_method').notNull(),
  userId: varchar('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
});

export const sessions = pgTable('sessions', {
  id: varchar('id').notNull().primaryKey(),
  sessionToken: varchar('sessionToken').notNull(),
  userId: varchar('userId').notNull(),
  expires: timestamp('expires', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('sessions_sessiontoken_key').on(table.sessionToken),
]);

export const users = pgTable('users', {
  id: varchar('id').notNull().primaryKey(),
  name: varchar('name'),
  email: varchar('email').notNull(),
  password: varchar('password'),
  emailVerified: timestamp('emailVerified', { withTimezone: true }),
  image: varchar('image'),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
}, (table) => [
  // MySQL's UNIQUE email was case-insensitive; Postgres needs an expression index for the same behavior
  uniqueIndex('users_email_lower_key').on(sql`lower(${table.email})`),
]);

export const verificationtokens = pgTable('verificationtokens', {
  identifier: varchar('identifier').notNull(),
  token: varchar('token').notNull(),
  expires: timestamp('expires', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
});
