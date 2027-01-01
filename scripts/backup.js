/* نسخة منطقية كاملة لقاعدة المرحلة 1 عبر pg (لا يحتاج psql)
   تشغيل: DATABASE_URL=... node scripts/backup.js [output.json] */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const backupCrypto = require('./backup-crypto');
const TABLE_ORDER = require('../db/tables');
const { postgresSslOptions } = require('../db/postgres-ssl');


function ident(name) {
  if (typeof name !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error('اسم جدول غير صالح في قاعدة البيانات');
  }
  return '"' + name.replace(/"/g, '""') + '"';
}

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
  const key = backupCrypto.keyFromEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL غير مضبوط');
  const out = process.argv[2] || path.join(__dirname, '..', '..', '..', 'backups',
    'phase1-db-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  const pool = new Pool({ connectionString: url, ssl: postgresSslOptions({
    connectionString: url,
    sslMode: process.env.PGSSLMODE,
    isRender: process.env.RENDER === 'true'
  }) });
  const dump = { format: 'hars-al-talabat-pg-logical-v1', createdAt: new Date().toISOString(), tables: {} };
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const tableRows = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
         ORDER BY table_name`
      );
      const present = new Set(tableRows.rows.map(row => row.table_name));
      const tables = [
        ...TABLE_ORDER.filter(name => present.has(name)),
        ...[...present].filter(name => !TABLE_ORDER.includes(name)).sort()
      ];
      if (!tables.includes('schema_migrations')) throw new Error('جدول schema_migrations غير موجود؛ رفض إنشاء نسخة ناقصة');
      for (const t of tables) {
        const r = await client.query('SELECT * FROM ' + ident(t));
        dump.tables[t] = r.rows;
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  } finally { await pool.end(); }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tempOut = out + '.tmp-' + require('crypto').randomBytes(8).toString('hex');
  if (fs.existsSync(out)) throw new Error('ملف النسخة موجود؛ اختر اسماً جديداً لتجنب الاستبدال');
  let moved = false;
  try {
    const fd = fs.openSync(tempOut, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(backupCrypto.seal(dump, key)), 'utf8');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(tempOut, out);
    moved = true;
  } finally { if (!moved) { try { fs.unlinkSync(tempOut); } catch (_) {} } }
  const counts = Object.fromEntries(Object.entries(dump.tables).map(([k, v]) => [k, v.length]));
  console.log('نسخة احتياطية مشفرة AES-256-GCM:', out);
  console.log('عدد الصفوف:', JSON.stringify(counts));
})().catch(e => { console.error('فشل النسخ:', e.message); process.exit(1); });
