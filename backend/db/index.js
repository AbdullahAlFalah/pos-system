import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

const {
  NEW_PG_DB_HOST,
  NEW_PG_DB_PORT,
  NEW_PG_DB_PASSWORD,
  NEW_PG_DB_USER,
  NEW_PG_DB_NAME,
  NEW_PG_DB_SSL_MODE,
  DATABASE_URL,
} = process.env;

function buildConnectionString() {
  if (
    NEW_PG_DB_HOST &&
    NEW_PG_DB_PORT &&
    NEW_PG_DB_USER &&
    NEW_PG_DB_PASSWORD &&
    NEW_PG_DB_NAME
  ) {
    const encodedPassword = encodeURIComponent(NEW_PG_DB_PASSWORD);
    const sslMode = NEW_PG_DB_SSL_MODE || 'require';
    return `postgresql://${NEW_PG_DB_USER}:${encodedPassword}@${NEW_PG_DB_HOST}:${NEW_PG_DB_PORT}/${NEW_PG_DB_NAME}?sslmode=${encodeURIComponent(sslMode)}`;
  }

  return DATABASE_URL;
}

const connectionString = buildConnectionString();

if (!connectionString) {
    throw new Error(
        'Missing PostgreSQL configuration: set NEW_PG_DB_HOST, NEW_PG_DB_PORT, NEW_PG_DB_USER, NEW_PG_DB_PASSWORD, and NEW_PG_DB_NAME (or DATABASE_URL)'
    );
}

const client = postgres(connectionString, {
  max: 5,
  idle_timeout: 5,
  connect_timeout: 5,
  ssl:
    NEW_PG_DB_SSL_MODE === 'disable'
      ? false
      : { rejectUnauthorized: false },
});

export const db = drizzle(client, { schema });

export async function verifyDbConnection() {
  try {
    await client`SELECT 1`;
    console.log('[DB]: PostgreSQL connection verified');
    return true;
  } catch (err) {
    console.error('[DB]: PostgreSQL connection failed:', err.message);
    return false;
  }
}

export async function closeDb() {
  await client.end({ timeout: 2 });
}

module.exports = {
  db,
  client,
  verifyDbConnection,
  closeDb,
};
