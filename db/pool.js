const { Pool } = require('pg');

const CONNECTION = process.env.DATABASE_URL || '';
if (!CONNECTION) {
  console.warn('تحذير: DATABASE_URL غير مضبوط — المرحلة 1 تتطلب PostgreSQL');
}

const pool = new Pool({
  connectionString: CONNECTION,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: Number(process.env.PGPOOL_MAX) || 5,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 8000
});

pool.on('error', err => console.error('pg idle error:', err.message));

async function query(text, params) {
  return pool.query(text, params);
}

async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTx };
