/* اختبار ترحيل المتجر القديم والنسخ الاحتياطي في مخطط معزول (لا يلمس الإنتاج).
   التشغيل: DATABASE_URL=... node tests/legacy-migration.js
   يستعمل نسخة طبق الأصل من backups/live-store-2026-12-28.json، ويشغّل الترحيل مرتين
   للتحقق من إعادة التشغيل الآمنة، ثم يختبر /o/ و/c/ واستعادة النسخة. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { Pool } = require(path.join(__dirname, '..', 'server', 'node_modules', 'pg'));

const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.resolve(__dirname, '..', 'server');
const SRC = path.join(ROOT, 'backups', 'live-store-2026-12-28.json');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-mig-'));
const schema = 'mig_test_' + Date.now().toString(36);
const EMAIL = 'mig-' + Date.now().toString(36) + '@example.test';
const PASS = 'Mig-Pass-' + Date.now().toString(36) + '!';
let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
};
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function runNode(script, args, extraEnv = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: SERVER, encoding: 'utf8', env: { ...process.env, ...extraEnv }, maxBuffer: 8 * 1024 * 1024
  });
  return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('يلزم DATABASE_URL');
  const srcSha = sha(SRC);
  const copy = path.join(tmpDir, 'live-store-copy.json');
  fs.copyFileSync(SRC, copy);
  const legacy = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const env = { PGSCHEMA: schema, MIGRATE_EMAIL: EMAIL, MIGRATE_PASSWORD: PASS };

  console.log('=== [6] ترحيل نسخة طبق الأصل من store.json في مخطط معزول ===');
  console.log('  المخطط:', schema, '| ملف المصدر SHA-256:', srcSha.slice(0, 16) + '…');
  const backup1 = path.join(tmpDir, 'pre-migration-backup.json');
  const r1 = runNode(path.join(SERVER, 'scripts', 'migrate-legacy.js'), [copy, '--apply', '--backup-out', backup1], env);
  ok('الترحيل الأول ينجح', r1.status === 0, r1.out.slice(-600));
  ok('تقرير المقارنة يؤكد تطابق 1:1', /مطابق 1:1/.test(r1.out), r1.out.slice(-400));
  ok('أُنشئت نسخة احتياطية قبل الترحيل', fs.existsSync(backup1));
  ok('ملف store.json الأصلي لم يُحذف ولم يتغيّر', fs.existsSync(SRC) && sha(SRC) === srcSha);

  const pubMatch = r1.out.match(/رابط \/o\/ نشط: (\d+)/);
  ok('رابط /o/ نشط بعد الترحيل', pubMatch && pubMatch[1] === '1');
  ok('المفاتيح القديمة لم تُنسخ إلى التقرير', !r1.out.includes(legacy.shopKey) && !r1.out.includes(legacy.codKey));

  const r2 = runNode(path.join(SERVER, 'scripts', 'migrate-legacy.js'), [copy, '--apply', '--backup-out', backup1], env);
  ok('إعادة تشغيل الترحيل آمنة (idempotent)', r2.status === 0 && /مطابق 1:1/.test(r2.out), r2.out.slice(-400));

  console.log('\n=== فحص قاعدة البيانات المعزولة مباشرة ===');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true } });
  try {
    const rows = (await pool.query(`SELECT id, code, confirm_token, raw_json FROM "${schema}".orders ORDER BY code`)).rows;
    ok('عدد الطلباتAfter = Before = 15', rows.length === legacy.state.orders.length);
    const byId = new Map(legacy.state.orders.map(o => [o.id, o]));
    ok('معرّفات الطلبات محفوظة كما هي', rows.every(r => byId.has(r.id)));
    ok('رموز confirmToken محفوظة كما هي', rows.every(r => byId.get(r.id) && byId.get(r.id).confirmToken.toLowerCase() === r.confirm_token));
    const ws = (await pool.query(`SELECT settings FROM "${schema}".workspaces`)).rows[0];
    ok('إعدادات المتجر بلا shopKey/codKey/shopPinHash',
      !/shopKey|codKey|shopPinHash/.test(JSON.stringify(ws.settings)));
    const prods = (await pool.query(`SELECT COUNT(*)::int AS n FROM "${schema}".products`)).rows[0].n;
    ok('جدول products مملوء من المنتجات القديمة', prods > 0, String(prods));
    const custs = (await pool.query(`SELECT COUNT(*)::int AS n FROM "${schema}".customers`)).rows[0].n;
    ok('جدول customers مملوء من هواتف الطلبات', custs > 0, String(custs));
    const mig = (await pool.query(`SELECT COUNT(*)::int AS n FROM "${schema}".audit_logs WHERE action='migration.legacy_completed'`)).rows[0].n;
    ok('سجل الترحيل موثّق في audit_logs', mig === 2, String(mig));
  } finally {
    await pool.end();
  }

  console.log('\n=== [8] استمرار /o/ و /c/ بعد الترحيل عبر خادم حقيقي ===');
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: SERVER, env: { ...process.env, ...env, PORT: String(port), COOKIE_SECURE: 'false' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let healthy = false;
    for (let i = 0; i < 20; i++) {
      try { const h = await fetch(base + '/api/health'); if (h.ok) { healthy = true; break; } } catch (_) {}
      await new Promise(r => setTimeout(r, 250));
    }
    ok('الخادم المعزول يبدأ على مخطط الترحيل', healthy);
    const db = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true } });
    const link = (await db.query(`SELECT public_key FROM "${schema}".public_links WHERE active=true LIMIT 1`)).rows[0].public_key;
    await db.end();
    const page = await fetch(base + '/o/' + link);
    ok('صفحة /o/:publicKey تعمل بعد الترحيل', page.status === 200);
    const target = legacy.state.orders.find(o => o.status === 'wait');
    const cp = await fetch(base + '/c/' + target.confirmToken);
    ok('صفحة /c/:confirmToken القديمة تعمل بنفس الرمز', cp.status === 200 && (await cp.text()).includes(target.code));
    const conf = await fetch(base + '/api/confirm/' + target.confirmToken, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'confirmed' })
    });
    ok('تأكيد الزبون عبر الرمز القديم يحدّث الطلب', conf.status === 200, await conf.text());
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: EMAIL, password: PASS })
    });
    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    const st = await fetch(base + '/api/state', { headers: { Cookie: cookie } });
    const data = await st.json();
    const updated = data.state.orders.find(o => o.id === target.id);
    ok('التحديث يظهر في لوحة المالك', updated && updated.status === 'confirmed' && updated.confirmToken === target.confirmToken);
  } finally {
    child.kill('SIGKILL');
  }

  console.log('\n=== [7] نسخة احتياطية واستعادة 1:1 لبيانات ما بعد الترحيل ===');
  const afterBackup = path.join(tmpDir, 'after-migration.json');
  const b = runNode(path.join(SERVER, 'scripts', 'backup.js'), [afterBackup], { PGSCHEMA: schema });
  ok('نسخ قاعدة ما بعد الترحيل', b.status === 0, b.out.slice(-300));
  const rc = runNode(path.join(SERVER, 'scripts', 'restore-check.js'), [afterBackup], {});
  ok('استعادة النسخة في مخطط معزول مطابقة 1:1', rc.status === 0 && /مطابقة 1:1/.test(rc.out), rc.out.slice(-500));

  console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error('خطأ في اختبار الترحيل:', e); process.exitCode = 1; })
  .finally(async () => {
    const p = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true } });
    try { await p.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); } catch (_) {}
    await p.end();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
