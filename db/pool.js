const { Pool } = require('pg');

const CONNECTION = process.env.DATABASE_URL || '';
let TLS_SERVERNAME;
if (CONNECTION) {
  try { TLS_SERVERNAME = new URL(CONNECTION).hostname || undefined; } catch (_) {}
}
if (!CONNECTION) {
  console.warn('تحذير: DATABASE_URL غير مضبوط — المرحلة 1 تتطلب PostgreSQL');
}

const SCHEMA = String(process.env.PGSCHEMA || '').trim();
if (SCHEMA && !/^[a-z_][a-z0-9_]{0,60}$/.test(SCHEMA)) {
  throw new Error('PGSCHEMA غير صالح (أحرف صغيرة وأرقام وشرطة سفلية فقط)');
}

const pool = new Pool({
  connectionString: CONNECTION,
  ssl: process.env.PGSSLMODE === 'disable' ? false : {
    rejectUnauthorized: true,
    ...(TLS_SERVERNAME ? { servername: TLS_SERVERNAME } : {})
  },
  options: SCHEMA ? `-c search_path=${SCHEMA},public` : undefined,
  max: Number(process.env.PGPOOL_MAX) || 5,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 8000
});

pool.on('error', err => console.error('pg idle error:', err.message));
// ضبط search_path عند كل اتصال (يعمل على PostgreSQL المُدار وعلى محرك الاختبار المدمج)
if (SCHEMA) {
  pool.on('connect', client => {
    client.query(`SET search_path TO "${SCHEMA}", public`).catch(err => console.error('search_path error:', err.message));
  });
}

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
