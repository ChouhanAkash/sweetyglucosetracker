const { Pool, types } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

// Load server/.env first, falling back to root .env if present
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Keep PostgreSQL DATE values (OID 1082) as plain 'YYYY-MM-DD' strings
// so timezones never shift a reading to the previous or next day.
types.setTypeParser(1082, (value) => value);

const isTest = process.env.NODE_ENV === 'test';
const rawConnectionString = isTest
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

if (!rawConnectionString) {
  const missingVar = isTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL';
  throw new Error(
    `Missing required environment variable: ${missingVar}. Please configure it in server/.env.`
  );
}

/**
 * Build Pool options with proper TLS/SSL verification for Neon and other
 * remote PostgreSQL hosts, while allowing non-SSL local connections.
 */
function buildPoolConfig(urlStr) {
  const parsedUrl = new URL(urlStr);
  const hostname = parsedUrl.hostname;
  const isLocalHost =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  const sslMode = parsedUrl.searchParams.get('sslmode');

  const requiresSsl =
    sslMode !== 'disable' && (!isLocalHost || Boolean(sslMode));

  // Normalize sslmode=require/prefer/verify-ca when explicitly setting Node TLS
  // options so pg does not emit the v3 deprecation warning while keeping strict
  // certificate verification (equivalent to verify-full).
  if (
    requiresSsl &&
    (sslMode === 'require' || sslMode === 'prefer' || sslMode === 'verify-ca')
  ) {
    parsedUrl.searchParams.delete('sslmode');
  }

  return {
    connectionString: parsedUrl.toString(),
    ssl: requiresSsl ? { rejectUnauthorized: true } : false,
    max: isTest ? 5 : 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };
}

const pool = new Pool(buildPoolConfig(rawConnectionString));

pool.on('error', (err) => {
  // Log only the error message — never print connection strings or credentials.
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

module.exports = pool;
