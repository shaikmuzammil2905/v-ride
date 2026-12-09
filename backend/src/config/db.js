import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

const useSsl =
  process.env.PGSSL === 'true' ||
  process.env.NODE_ENV === 'production' ||
  (process.env.DATABASE_URL || '').includes('rds.amazonaws.com');

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
    }
  : {
      host: process.env.PGHOST || '127.0.0.1',
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE || 'vride_db',
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'postgres',
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
    };

export const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function initSchema() {
  let sql = '';
  if (fs.existsSync(SCHEMA_FILE)) {
    sql = fs.readFileSync(SCHEMA_FILE, 'utf-8');
  } else {
    const fallbackPath = path.resolve(process.cwd(), 'backend/src/config/schema.sql');
    sql = fs.readFileSync(fallbackPath, 'utf-8');
  }
  await pool.query(sql);
  await pool.query('ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS data_url TEXT');
  await pool.query('ALTER TABLE payouts ADD COLUMN IF NOT EXISTS gateway_payout_id TEXT');
  await pool.query('ALTER TABLE payouts ADD COLUMN IF NOT EXISTS utr TEXT');
  await pool.query('ALTER TABLE payouts ADD COLUMN IF NOT EXISTS transfer_mode TEXT');
  await pool.query('ALTER TABLE payouts ADD COLUMN IF NOT EXISTS gateway_status TEXT');
  await pool.query('ALTER TABLE payouts ADD COLUMN IF NOT EXISTS failure_reason TEXT');
  console.log('PostgreSQL (RDS) schema initialized.');
}

export default { pool, query, withTransaction, initSchema };
