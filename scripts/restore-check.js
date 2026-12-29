/* اختبار الاستعادة: يستعيد نسخة backup.js داخل مخطط (schema) معزول مؤقتاً
   في قاعدة DATABASE_URL نفسها، ثم يقارن الأعداد والمبالغ ورموز التأكيد ويحذف المخطط.
   تشغيل: DATABASE_URL=... node scripts/restore-check.js path/to/backup.json
   ملاحظة: لا يلمس جداول الإنتاج أبداً (يستعمل SET search_path لمخطط منفصل). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

function loadEnv() {
  const f = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

function ident(s) { return '"' + s.replace(/"/g, '""') + '"'; }
function norm(v) {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object' && v !== null) return JSON.stringify(v);
  return v;
}
// بصمة مستقلة عن ترتيب الصفوف الفيزيائي (قد يختلف بعد الحذف/الاستعادة)
function sig(rows) {
  const lines = rows.map(r => JSON.stringify(Object.keys(r).sort().map(k => [k, norm(r[k])]))).sort();
  const h = crypto.createHash('sha256');
  for (const line of lines) h.update(line + '\n');
  return h.digest('hex');
}

(async () => {
  const file = process.argv[2];
  if (!file) throw new Error('مرّر مسار ملف النسخة الاحتياطية');
  const dump = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (dump.format !== 'hars-al-talabat-pg-logical-v1') throw new Error('صيغة نسخة غير معروفة');
  const schema = 'restore_check_' + Date.now().toString(36);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false } });
  const client = await pool.connect();
  let ok = true;
  try {
    await client.query('CREATE SCHEMA ' + ident(schema));
    await client.query('SET search_path TO ' + ident(schema) + ', public');
    const ddl = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
    await client.query(ddl);
    for (const [table, rows] of Object.entries(dump.tables)) {
      if (!Array.isArray(rows) || !rows.length) continue;
      const cols = Object.keys(rows[0]);
      const colList = cols.map(ident).join(',');
      for (const r of rows) {
        const vals = cols.map(c => norm(r[c]));
        const marks = cols.map((_, i) => '$' + (i + 1)).join(',');
        await client.query(`INSERT INTO ${ident(table)} (${colList}) VALUES (${marks})`, vals);
      }
    }
    await client.query('SET search_path TO ' + ident(schema) + ', public');
    for (const [table, rows] of Object.entries(dump.tables)) {
      const got = (await client.query('SELECT * FROM ' + ident(table))).rows;
      const match = got.length === rows.length && sig(got) === sig(rows);
      console.log((match ? '  ✓ ' : '  ✗ ') + table + ': ' + got.length + ' صف');
      if (!match) ok = false;
    }
    console.log(ok ? '\nالاستعادة مطابقة 1:1 للنسخة الاحتياطية' : '\nفشلت المطابقة');
  } finally {
    try {
      await client.query('SET search_path TO public');
      await client.query('DROP SCHEMA IF EXISTS ' + ident(schema) + ' CASCADE');
    } catch (_) {}
    client.release();
    await pool.end();
  }
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('فشل اختبار الاستعادة:', e.message); process.exit(1); });
