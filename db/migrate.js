/* تطبيق مخطط المرحلة 1 داخل معاملة واحدة، قابل لإعادة التشغيل */
const fs = require('fs');
const path = require('path');
const { migrationConnectionString } = require('./migration-connection');
// Use the owner connection only when this file is run as the migration CLI.
// Importing it from server.js must keep the app's least-privilege DATABASE_URL.
if (require.main === module) {
  process.env.DATABASE_URL = migrationConnectionString(process.env);
}
const { pool, query, withTx } = require('./pool');

const VERSION = '2026-12-29-phase1-core';
const ADDITIVE_VERSION = '2026-12-29-m1-additive';
const M4_VERSION = '2026-12-29-m4-platform';
const M5_VERSION = '2026-12-29-m5-compliance';
const M6_VERSION = '2026-12-30-m6-catalog';
const M7_VERSION = '2026-12-30-m7-fulfillment';
const M8_VERSION = '2026-12-30-m8-marketing';
const M9_VERSION = '2026-12-30-m9-subscriptions';
const M10_VERSION = '2026-12-30-m10-store-publishing';
const M11_VERSION = '2026-12-30-m11-merchant-connections';
const M12_VERSION = '2026-12-30-m12-encrypted-provider-credentials';
const M13_VERSION = '2026-12-30-m13-store-design-history';
const M14_VERSION = '2026-12-30-m14-campaign-landings';
const M15_VERSION = '2026-12-30-m15-campaign-costs';
const M16_VERSION = '2026-12-30-m16-store-reports';
const M17_VERSION = '2027-01-03-m17-account-security-shared-ratelimits';
const M18_VERSION = '2027-01-03-m18-template-entitlements';
const M19_VERSION = '2027-01-04-m19-platform-owner-controls';
const M20_VERSION = '2027-01-05-m20-kids-template';
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');
const ADDITIVE_FILE = path.join(__dirname, 'schema-additive.sql');
const M4_FILE = path.join(__dirname, 'schema-m4.sql');
const M5_FILE = path.join(__dirname, 'schema-m5.sql');
const M6_FILE = path.join(__dirname, 'schema-m6.sql');
const M7_FILE = path.join(__dirname, 'schema-m7.sql');
const M8_FILE = path.join(__dirname, 'schema-m8.sql');
const M9_FILE = path.join(__dirname, 'schema-m9.sql');
const M10_FILE = path.join(__dirname, 'schema-m10.sql');
const M11_FILE = path.join(__dirname, 'schema-m11.sql');
const M12_FILE = path.join(__dirname, 'schema-m12.sql');
const M13_FILE = path.join(__dirname, 'schema-m13.sql');
const M14_FILE = path.join(__dirname, 'schema-m14.sql');
const M15_FILE = path.join(__dirname, 'schema-m15.sql');
const M16_FILE = path.join(__dirname, 'schema-m16.sql');
const M17_FILE = path.join(__dirname, 'schema-m17.sql');
const M18_FILE = path.join(__dirname, 'schema-m18.sql');
const M19_FILE = path.join(__dirname, 'schema-m19.sql');
const M20_FILE = path.join(__dirname, 'schema-m20.sql');

// فحص للقراءة فقط عند إقلاع التطبيق: التطبيق لا يملك صلاحية تنفيذ DDL.
// تطبيق المخطط يتم يدوياً بحساب المالك عبر `node db/migrate.js`.
async function assertSchema() {
  const s = String(process.env.PGSCHEMA || '').trim();
  const reg = s ? `"${s}".schema_migrations` : 'schema_migrations';
  const r = await query(`SELECT to_regclass('${reg}') IS NOT NULL AS ok`);
  if (!r.rowCount || !r.rows[0].ok) {
    throw new Error('مخطط قاعدة البيانات غير مطبّق؛ شغّل db/migrate.js بحساب مالك المخطط');
  }
  const v = await query('SELECT 1 FROM schema_migrations WHERE version = $1', [VERSION]);
  if (!v.rowCount) throw new Error('إصدار مخطط قاعدة البيانات غير مطابق: ' + VERSION);
  return true;
}

// فحص اختياري للوحدات التي تعتمد على إضافات M1 (لا يؤثر على توافق الإنتاج الحالي)
async function assertAdditiveSchema() {
  await assertSchema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version = $1', [ADDITIVE_VERSION]);
  if (!v.rowCount) throw new Error('إضافات M1 غير مطبّقة؛ شغّل db/migrate.js بحساب مالك المخطط');
  return true;
}

// فحص اختياري لوحدات M4 (أدوار المنصة/الشحن/الباقات)
async function assertM4Schema() {
  await assertAdditiveSchema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version = $1', [M4_VERSION]);
  if (!v.rowCount) throw new Error('إضافات M4 غير مطبّقة؛ شغّل db/migrate.js بحساب مالك المخطط');
  return true;
}

// فحص اختياري لوحدات M5
async function assertM5Schema() {
  await assertM4Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version = $1', [M5_VERSION]);
  if (!v.rowCount) throw new Error('إضافات M5 غير مطبّقة؛ شغّل db/migrate.js بحساب مالك المخطط');
  return true;
}
async function assertM6Schema() {
  await assertSchema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version = $1', [M6_VERSION]);
  if (!v.rowCount) throw new Error('كتالوج M6 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM7Schema() {
  await assertM6Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M7_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M7 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM8Schema() {
  await assertM7Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M8_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M8 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM9Schema() {
  await assertM8Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M9_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M9 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM10Schema() {
  await assertM9Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M10_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M10 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM11Schema() {
  await assertM10Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M11_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M11 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM12Schema() {
  await assertM11Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M12_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M12 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM13Schema() {
  await assertM12Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M13_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M13 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM14Schema() {
  await assertM13Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M14_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M14 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM15Schema() {
  await assertM14Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M15_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M15 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM16Schema() {
  await assertM15Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M16_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M16 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM17Schema() {
  await assertM16Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M17_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M17 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM18Schema() {
  await assertM17Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M18_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M18 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM19Schema() {
  await assertM18Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M19_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M19 غير مطبق؛ شغّل db/migrate.js');
  return true;
}
async function assertM20Schema() {
  await assertM19Schema();
  const v = await query('SELECT 1 FROM schema_migrations WHERE version=$1', [M20_VERSION]);
  if (!v.rowCount) throw new Error('ترحيل M20 غير مطبق؛ شغّل db/migrate.js');
  return true;
}

async function migrate() {
  const sch = String(process.env.PGSCHEMA || '').trim();
  if (sch) {
    if (!/^[a-z_][a-z0-9_]{0,60}$/.test(sch)) throw new Error('PGSCHEMA غير صالح');
    // إن لم يكن المخطط موجوداً يتجاوزه PostgreSQL بصمت ويكتب في public؛ ننشئه أولاً لضمان العزل
    await query('CREATE SCHEMA IF NOT EXISTS "' + sch + '"');
  }
  const sql = fs.readFileSync(SCHEMA_FILE, 'utf8');
  const additiveSql = fs.readFileSync(ADDITIVE_FILE, 'utf8');
  const m4Sql = fs.readFileSync(M4_FILE, 'utf8');
  const m5Sql = fs.readFileSync(M5_FILE, 'utf8');
  const m6Sql = fs.readFileSync(M6_FILE, 'utf8');
  const m7Sql = fs.readFileSync(M7_FILE, 'utf8');
  const m8Sql = fs.readFileSync(M8_FILE, 'utf8');
  const m9Sql = fs.readFileSync(M9_FILE, 'utf8');
  const m10Sql = fs.readFileSync(M10_FILE, 'utf8');
  const m11Sql = fs.readFileSync(M11_FILE, 'utf8');
  const m12Sql = fs.readFileSync(M12_FILE, 'utf8');
  const m13Sql = fs.readFileSync(M13_FILE, 'utf8');
  const m14Sql = fs.readFileSync(M14_FILE, 'utf8');
  const m15Sql = fs.readFileSync(M15_FILE, 'utf8');
  const m16Sql = fs.readFileSync(M16_FILE, 'utf8');
  const m17Sql = fs.readFileSync(M17_FILE, 'utf8');
  const m18Sql = fs.readFileSync(M18_FILE, 'utf8');
  const m19Sql = fs.readFileSync(M19_FILE, 'utf8');
  const m20Sql = fs.readFileSync(M20_FILE, 'utf8');
  await withTx(async client => {
    await client.query('SELECT 1');
    // CREATE EXTENSION قد لا يعمل داخل معاملة على بعض الإصدارات؛ نفّذه خارجها عند الحاجة
    await client.query(sql.replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/g, ''));
    const exists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [VERSION]);
    if (!exists.rowCount) await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [VERSION]);
    await client.query(additiveSql);
    const addExists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [ADDITIVE_VERSION]);
    if (!addExists.rowCount) await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [ADDITIVE_VERSION]);
    await client.query(m4Sql);
    const m4Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [M4_VERSION]);
    if (!m4Exists.rowCount) await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M4_VERSION]);
    await client.query(m5Sql);
    const m5Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [M5_VERSION]);
    if (!m5Exists.rowCount) await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M5_VERSION]);
    await client.query(m6Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M6_VERSION]);
    await client.query(m7Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M7_VERSION]);
    await client.query(m8Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M8_VERSION]);
    const m9Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [M9_VERSION]);
    if (!m9Exists.rowCount) {
      await client.query(m9Sql);
      await client.query(`UPDATE subscriptions s SET usage_count=(SELECT count(*)::int FROM orders o WHERE o.workspace_id=s.workspace_id
        AND o.created_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),
        usage_reset_at=date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`);
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M9_VERSION]);
    }
    await client.query(m10Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M10_VERSION]);
    await client.query(m11Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M11_VERSION]);
    await client.query(m12Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M12_VERSION]);
    await client.query(m13Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M13_VERSION]);
    await client.query(m14Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M14_VERSION]);
    await client.query(m15Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M15_VERSION]);
    await client.query(m16Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M16_VERSION]);
    await client.query(m17Sql);
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1) ON CONFLICT DO NOTHING', [M17_VERSION]);
    const m18Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [M18_VERSION]);
    if (!m18Exists.rowCount) {
      await client.query(m18Sql);
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M18_VERSION]);
    }
    const m19Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [M19_VERSION]);
    if (!m19Exists.rowCount) {
      await client.query(m19Sql);
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M19_VERSION]);
    }
    const m20Exists = await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [M20_VERSION]);
    if (!m20Exists.rowCount) {
      await client.query(m20Sql);
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [M20_VERSION]);
    }
  });
}

if (require.main === module) {
  (async () => {
    try {
      // pgcrypto يوفّر gen_random_uuid() في PG < 13؛ في PG 13+ مدمج
      await query('CREATE EXTENSION IF NOT EXISTS pgcrypto').catch(() => {});
      await migrate();
      console.log('تم تطبيق المخطط بنجاح حتى:', M20_VERSION);
      await pool.end();
    } catch (err) {
      console.error('فشل الترحيل:', err.message);
      process.exit(1);
    }
  })();
}

module.exports = { migrate, assertSchema, assertAdditiveSchema, assertM4Schema, assertM5Schema, assertM6Schema, assertM7Schema, assertM8Schema, assertM9Schema, assertM10Schema, assertM11Schema, assertM12Schema, assertM13Schema, assertM14Schema, assertM15Schema, assertM16Schema, assertM17Schema, assertM18Schema, assertM19Schema, assertM20Schema, VERSION, ADDITIVE_VERSION, M4_VERSION, M5_VERSION, M6_VERSION, M7_VERSION, M8_VERSION, M9_VERSION, M10_VERSION, M11_VERSION, M12_VERSION, M13_VERSION, M14_VERSION, M15_VERSION, M16_VERSION, M17_VERSION, M18_VERSION, M19_VERSION, M20_VERSION };
