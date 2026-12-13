-- =====================================================================================
-- 001_align_postgres_with_legacy_mysql.sql
-- Run in pgAdmin: Databases > <your POS database> > right-click > Query Tool.
-- Run each STEP separately (select its text, then F5). Every step is safe to re-run.
--
-- Brings the migrated Postgres tables in line with what the old MySQL database enforced and
-- what the Drizzle code now relies on:
--   * unique email (case-insensitive), unique barcode per user (case-insensitive),
--     unique sessionToken, unique (provider, providerAccountId)
--   * serial sequences re-synced after the data was copied over (otherwise INSERTs fail with
--     "duplicate key value violates unique constraint ..._pkey")
--   * DECIMAL(10,2) money columns (numeric(10,2)) so values keep 2 decimals ("12.50", not "12.5")
-- =====================================================================================

-- ---------------------------------------------------------------- STEP 1: inspect (read-only)
-- 1a. Column types, defaults, nullability
SELECT table_name, column_name, data_type, numeric_precision, numeric_scale, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('users','accounts','sessions','verificationtokens','products','sales','sale_items')
ORDER BY table_name, ordinal_position;

-- 1b. Existing constraints (look for FOREIGN KEY rows and their ON DELETE action)
SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid::regclass::text IN ('users','accounts','sessions','verificationtokens','products','sales','sale_items')
ORDER BY 1, 2;

-- ---------------------------------------------------------------- STEP 2: duplicate checks (read-only)
-- EVERY row this returns would make STEP 3 fail. It must return 0 rows.
SELECT 'users: same email ignoring case' AS problem, lower(email) AS dup_key, count(*) AS n
FROM users GROUP BY lower(email) HAVING count(*) > 1
UNION ALL
SELECT 'products: same barcode for one user (ignoring case)', user_id || ' / ' || lower(barcode), count(*)
FROM products GROUP BY user_id, lower(barcode) HAVING count(*) > 1
UNION ALL
SELECT 'sessions: same sessionToken', "sessionToken", count(*)
FROM sessions GROUP BY "sessionToken" HAVING count(*) > 1
UNION ALL
SELECT 'accounts: same provider + providerAccountId', provider || ' / ' || "providerAccountId", count(*)
FROM accounts GROUP BY provider, "providerAccountId" HAVING count(*) > 1;
-- If it returns rows, stop and send them to me; we decide which rows to keep.

-- ---------------------------------------------------------------- STEP 3: apply (all-or-nothing)
BEGIN;

-- 3a. Unique indexes (these are what the code's 409 "already exists" handling relies on)
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key                  ON users    (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS products_user_barcode_lower_key        ON products (user_id, lower(barcode));
CREATE UNIQUE INDEX IF NOT EXISTS sessions_sessiontoken_key              ON sessions ("sessionToken");
CREATE UNIQUE INDEX IF NOT EXISTS accounts_provider_provideraccountid_key ON accounts (provider, "providerAccountId");

-- 3b. Re-sync the id sequences with the copied data (next id = max(id) + 1, never lower than it already is)
DO $$
DECLARE r record; seq text;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('products','id'), ('sales','id'), ('sale_items','id')) AS t(tbl, col) LOOP
    seq := pg_get_serial_sequence(format('%I', r.tbl), r.col);
    IF seq IS NULL THEN
      RAISE NOTICE '%.% has no serial/identity sequence: new rows will NOT get an id automatically. Tell me.', r.tbl, r.col;
    ELSE
      -- next id = max(id) + 1, but never move a sequence backwards (that could reuse ids of deleted rows)
      EXECUTE format(
        'SELECT setval(%L, GREATEST(COALESCE((SELECT MAX(%I) FROM %I), 0) + 1, (SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END FROM %s)), false)',
        seq, r.col, r.tbl, seq);
    END IF;
  END LOOP;
END $$;

-- 3c. Money columns back to DECIMAL(10,2) semantics (existing values already have 2 decimals)
ALTER TABLE products   ALTER COLUMN price         TYPE numeric(10,2);
ALTER TABLE sales      ALTER COLUMN total_amount  TYPE numeric(10,2);
ALTER TABLE sale_items ALTER COLUMN price_at_sale TYPE numeric(10,2);

COMMIT;

-- ---------------------------------------------------------------- STEP 4: verify
-- Expect 4 unique indexes
SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN ('users_email_lower_key','products_user_barcode_lower_key',
                    'sessions_sessiontoken_key','accounts_provider_provideraccountid_key');

-- Messages tab: for each table, the id the NEXT insert will get must be max(id) + 1
DO $$
DECLARE r record; seq text; nxt bigint; mx bigint;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('products','id'), ('sales','id'), ('sale_items','id')) AS t(tbl, col) LOOP
    seq := pg_get_serial_sequence(format('%I', r.tbl), r.col);
    EXECUTE format('SELECT COALESCE(MAX(%I), 0) FROM %I', r.col, r.tbl) INTO mx;
    IF seq IS NULL THEN
      RAISE NOTICE '%: NO SEQUENCE (max id = %)', r.tbl, mx;
    ELSE
      EXECUTE format('SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END FROM %s', seq) INTO nxt;
      RAISE NOTICE '%: max id = %, next id = %  %', r.tbl, mx, nxt, CASE WHEN nxt > mx THEN 'OK' ELSE '<-- PROBLEM' END;
    END IF;
  END LOOP;
END $$;
