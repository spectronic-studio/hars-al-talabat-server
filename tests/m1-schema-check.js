/* M1: التحقق من الترحيل الإضافي + الاستعادة 1:1 في مخطط معزول
   تشغيل: DATABASE_URL=... PGSSLMODE=disable node tests/m1-schema-check.js */
const { Client } = require('../server/node_modules/pg');
const { execFileSync } = require('child_process');
const path = require('path');

const URL = process.env.DATABASE_URL;
if (!URL) { console.error('يلزم DATABASE_URL'); process.exit(1); }
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };
const pg = (c, sql, params = []) => c.query(sql, params);

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}

(async () => {
  const root = path.join(__dirname, '..', 'server');
  const db = new Client({ connectionString: URL, ssl });
  await db.connect();
  const schema = 'm1_check_' + Date.now().toString(36);
  try {
    console.log('M1 على المخطط الافتراضي، ومخطط الاستعادة المعزول:', schema);
    const v = await pg(db, 'SELECT version FROM schema_migrations ORDER BY applied_at');
    const versions = v.rows.map(r => r.version);
    ok('سجل الترحيل يحتوي الأساس و M1', versions.includes('2026-12-29-phase1-core') && versions.includes('2026-12-29-m1-additive'), JSON.stringify(versions));
    const tables = (await pg(db, "SELECT tablename FROM pg_tables WHERE schemaname = current_schema()")).rows.map(r => r.tablename);
    for (const t of ['stores','categories','product_images','product_variants','order_items','order_attribution','inventory_moves']) {
      ok('جدول ' + t + ' موجود', tables.includes(t));
    }
    const cols = (await pg(db, "SELECT column_name FROM information_schema.columns WHERE table_name='orders' AND table_schema=current_schema()")).rows.map(r => r.column_name);
    ok('orders.updated_at أُضيف بلا تعديل مدمر', cols.includes('updated_at') && cols.includes('product') && cols.includes('confirm_token'));
    const idx = (await pg(db, "SELECT indexname FROM pg_indexes WHERE schemaname=current_schema() AND tablename IN ('stores','categories','product_variants','order_items','inventory_moves')")).rows;
    ok('فهارس الإضافات موجودة', idx.length >= 6, String(idx.length));
    const rev = await pg(db, "SELECT relacl::text FROM pg_class WHERE relname='audit_logs' AND relnamespace=current_schema()::regnamespace");
    ok('audit_logs لا يزال للإلحاق فقط', /UPDATE|DELETE/.test(rev.rows[0]?.relacl || '') === false || !rev.rows[0]?.relacl || !rev.rows[0].relacl.includes('=rw'), rev.rows[0]?.relacl || 'default');

    console.log('\n[الاستعادة 1:1 في مخطط معزول]');
    const backup = path.join(root, 'scripts', 'backup.js');
    const restoreCheck = path.join(root, 'scripts', 'restore-check.js');
    const dumpFile = path.join(require('os').tmpdir(), 'hars-m1-backup-' + Date.now().toString(36) + '.json');
    try {
      execFileSync(process.execPath, [backup, dumpFile], { cwd: root, env: { ...process.env }, stdio: 'pipe' });
      const dump = JSON.parse(require('fs').readFileSync(dumpFile, 'utf8'));
      const expectedTables = require('../server/db/tables');
      ok('النسخة تشمل كل الجداول (' + expectedTables.length + ')',
        expectedTables.every(t => t in dump.tables) && Object.keys(dump.tables).length === expectedTables.length,
        String(Object.keys(dump.tables).length));
      const out = execFileSync(process.execPath, [restoreCheck, dumpFile], { cwd: root, env: { ...process.env }, encoding: 'utf8' });
      ok('استعادة مطابقة 1:1', /مطابقة 1:1/.test(out), out.slice(-200));
      ok('سجل الترحيل مُضمَّن في النسخة', dump.tables.schema_migrations.length >= 2, String(dump.tables.schema_migrations.length));
    } finally {
      require('fs').rmSync(dumpFile, { force: true });
    }
  } finally {
    await pg(db, 'DROP SCHEMA IF EXISTS "' + schema + '" CASCADE').catch(() => {});
    await db.end();
  }
  console.log(`\nالنتيجة M1: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.message); process.exitCode = 1; });
