/* نسخة منطقية كاملة لقاعدة المرحلة 1 عبر pg (لا يحتاج psql)
   تشغيل: DATABASE_URL=... node scripts/backup.js [output.json] */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const TABLES = [
  'schema_migrations', 'users', 'sessions', 'workspaces', 'workspace_members',
  'public_links', 'customers', 'products', 'orders', 'order_events', 'carrier_rates',
  'expenses', 'audit_logs', 'plans', 'subscriptions'
];

function loadEnv() {
  const f = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL غير مضبوط');
  const out = process.argv[2] || path.join(__dirname, '..', '..', '..', 'backups',
    'phase1-db-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  const pool = new Pool({ connectionString: url, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false } });
  const dump = { format: 'hars-al-talabat-pg-logical-v1', createdAt: new Date().toISOString(), tables: {} };
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      for (const t of TABLES) {
        const r = await client.query('SELECT * FROM ' + t);
        dump.tables[t] = r.rows;
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  } finally { await pool.end(); }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(dump), 'utf8');
  const counts = Object.fromEntries(Object.entries(dump.tables).map(([k, v]) => [k, v.length]));
  console.log('نسخة احتياطية:', out);
  console.log('عدد الصفوف:', JSON.stringify(counts));
})().catch(e => { console.error('فشل النسخ:', e.message); process.exit(1); });
