/* تطبيق مخطط المرحلة 1 داخل معاملة واحدة، قابل لإعادة التشغيل */
const fs = require('fs');
const path = require('path');
const { pool, query, withTx } = require('./pool');

const VERSION = '2026-12-29-phase1-core';
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

async function migrate() {
  const sch = String(process.env.PGSCHEMA || '').trim();
  if (sch) {
    if (!/^[a-z_][a-z0-9_]{0,60}$/.test(sch)) throw new Error('PGSCHEMA غير صالح');
    // إن لم يكن المخطط موجوداً يتجاوزه PostgreSQL بصمت ويكتب في public؛ ننشئه أولاً لضمان العزل
    await query('CREATE SCHEMA IF NOT EXISTS "' + sch + '"');
  }
  const sql = fs.readFileSync(SCHEMA_FILE, 'utf8');
  await withTx(async client => {
    await client.query('SELECT 1');
    // CREATE EXTENSION قد لا يعمل داخل معاملة على بعض الإصدارات؛ نفّذه خارجها عند الحاجة
    await client.query(sql.replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/g, ''));
    const exists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [VERSION]);
    if (!exists.rowCount) await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [VERSION]);
  });
}

if (require.main === module) {
  (async () => {
    try {
      // pgcrypto يوفّر gen_random_uuid() في PG < 13؛ في PG 13+ مدمج
      await query('CREATE EXTENSION IF NOT EXISTS pgcrypto').catch(() => {});
      await migrate();
      console.log('تم تطبيق مخطط المرحلة 1 بنجاح:', VERSION);
      await pool.end();
    } catch (err) {
      console.error('فشل الترحيل:', err.message);
      process.exit(1);
    }
  })();
}

module.exports = { migrate };
