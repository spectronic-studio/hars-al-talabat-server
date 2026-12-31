/* مُشغّل اختبارات القبول العشرة كاملة:
   - يعمل على أي خادم حيّ عبر BASE_URL (المعيار 1،2،3،4،7،9،10 + الصلاحيات والجلسات).
   - عند توفير DATABASE_URL (محلياً) يضيف: إعادة التشغيل (5)، ترحيل الإرث (6)،
     النسخ والاستعادة (7)، واستمرار الروابط العامة (8) في مخطط معزول دون لمس الإنتاج.
   تشغيل محلي: DATABASE_URL=... BASE_URL=http://127.0.0.1:8787 node tests/acceptance-all.js
   تشغيل على الحيّ: BASE_URL=https://hars-al-tالابات.onrender.com node tests/acceptance-all.js */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.resolve(__dirname, '..', 'server');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-accept-'));
const results = [];
function run(label, script, args = [], env = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 16 * 1024 * 1024
  });
  const out = (r.stdout || '') + (r.stderr || '');
  console.log(out.trimEnd());
  results.push({ label, status: r.status, tail: out.trim().split(/\r?\n/).slice(-2).join(' | ') });
}

run('1،2،3،4،7،9 + الصلاحيات والجلسات (phase1-acceptance)', path.join(__dirname, 'phase1-acceptance.js'));
run('10 · الوظائف القديمة (phase0-legacy)', path.join(__dirname, 'phase0-legacy.js'));
if (process.env.DATABASE_URL) {
  run('5 · الاستمرار بعد إعادة تشغيل الخادم (restart-persistence)', path.join(__dirname, 'restart-persistence.js'));
  run('6،7،8 · ترحيل الإرث والنسخ والاستعادة في مخطط معزول (legacy-migration)', path.join(__dirname, 'legacy-migration.js'));
  const b = path.join(tmp, 'current-db.json');
  run('7 · نسخة احتياطية منطقية من القاعدة الحالية (backup)', path.join(SERVER, 'scripts', 'backup.js'), [b]);
  if (fs.existsSync(b)) run('7 · اختبار الاستعادة 1:1 (restore-check)', path.join(SERVER, 'scripts', 'restore-check.js'), [b]);
} else {
  console.log('\n[محلي فقط] المعايير 5،6،7 (ترحيل/استعادة) تحتاج DATABASE_URL؛ شغّل المُشغّل محلياً لتغطيتها.');
}

console.log('\n=== ملخص اختبارات القبول ===');
for (const r of results) console.log((r.status === 0 ? '✓' : '✗') + ' ' + r.label + ' → ' + r.tail);
const failed = results.filter(r => r.status !== 0).length;
console.log(`\nالمجموع: ${results.length} حزمة، ${failed} فاشلة`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exitCode = failed ? 1 : 0;
