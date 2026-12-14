import pg from 'pg';
import config from './env.js';

const { Pool } = pg;

let pool = null;
let lastDbStatus = 'disconnected';

export function getPool() {
  if (pool) return pool;

  if (!config.databaseUrl) {
    throw new Error('Variable DATABASE_URL no configurada para conectar a PostgreSQL.');
  }

  pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
    max: process.env.VERCEL ? 3 : 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });

  pool.on('error', (err) => {
    lastDbStatus = 'disconnected';
    if (config.nodeEnv !== 'test') {
      console.error('[PostgreSQL Pool Error]', err.message);
    }
  });

  return pool;
}

export async function query(text, params = []) {
  const activePool = getPool();
  const result = await activePool.query(text, params);
  lastDbStatus = 'connected';
  return result;
}

export async function withTransaction(callback) {
  const activePool = getPool();
  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    lastDbStatus = 'connected';
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function testDatabaseConnection() {
  if (!config.databaseUrl) {
    lastDbStatus = 'disconnected';
    return false;
  }
  try {
    await query('SELECT 1 AS ok');
    lastDbStatus = 'connected';
    return true;
  } catch {
    lastDbStatus = 'disconnected';
    return false;
  }
}

export function getDatabaseStatus() {
  return lastDbStatus;
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  lastDbStatus = 'disconnected';
}

export default {
  getPool,
  query,
  withTransaction,
  testDatabaseConnection,
  getDatabaseStatus,
  closePool
};
