/* الملاحظة 1: اختبار أداء وتوافق تجزئة كلمات المرور بعد الترقية إلى إعداد OWASP.
   التشغيل: node tests/password-hash-check.js
   يختبر: الهاش القديم (scrypt$ salt $ hash بـ N=16384,r=8,p=1)، الهاش الجديد ذاتي الوصف،
           إعادة التجزئة عند الدخول، وقياس زمن التنفيذ الفعلي على هذا الجهاز. */
const crypto = require('crypto');
const path = require('path');
const auth = require(path.join(__dirname, '..', 'server', 'auth'));

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ✓', name, detail); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
};
const ms = fn => { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; };
function legacyHash(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

(async () => {
  console.log('=== الملاحظة 1: scrypt وفق OWASP + توافق الهاشات القديمة ===');
  const password = 'Closeout-Test-Password-2026!';
  const oldHash = legacyHash(password);
  const newHash = auth.hashPassword(password);

  ok('الهاش الجديد يحمل المعاملات (N=16384,r=8,p=5)', /^scrypt\$16384\$8\$5\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(newHash));
  ok('التحقق من الهاش الجديد ينجح', auth.verifyPassword(password, newHash));
  ok('كلمة مرور خاطئة تُرفض للهاش الجديد', !auth.verifyPassword('not-the-password', newHash));
  ok('التحقق من الهاش القديم ينجح (توافق)', auth.verifyPassword(password, oldHash));
  ok('كلمة مرور خاطئة تُرفض للهاش القديم', !auth.verifyPassword('not-the-password', oldHash));
  ok('الهاش القديم يحتاج إعادة تجزئة', auth.needsRehash(oldHash));
  ok('الهاش الجديد لا يحتاج إعادة تجزئة', !auth.needsRehash(newHash));
  ok('هاش تالف أو خوارزمية مجهولة تُرفض', !auth.verifyPassword(password, 'bcrypt$abc$def') && !auth.verifyPassword(password, 'scrypt$zz$yy'));

  const N = 5;
  const tNew = [], tOld = [];
  for (let i = 0; i < N; i++) {
    tNew.push(ms(() => auth.hashPassword(password)));
    tOld.push(ms(() => legacyHash(password)));
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`  قياس فعلي (${N} تشغيلات، Node ${process.version}):`);
  console.log(`    جديد N=16384,r=8,p=5 (OWASP): متوسط ${avg(tNew).toFixed(1)} ms، المدى ${Math.min(...tNew).toFixed(1)}–${Math.max(...tNew).toFixed(1)} ms`);
  console.log(`    قديم  N=16384,r=8,p=1        : متوسط ${avg(tOld).toFixed(1)} ms، المدى ${Math.min(...tOld).toFixed(1)}–${Math.max(...tOld).toFixed(1)} ms`);

  // اختبار إعادة التجزئة الصامتة عند الدخول عبر خادم حيّ وقاعدة متاحة
  if (process.env.BASE_URL && process.env.DATABASE_URL) {
    const { Client } = require(path.join(__dirname, '..', 'server', 'node_modules', 'pg'));
    const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true } });
    await c.connect();
    try {
      const ident = 'rehash-' + Date.now().toString(36) + '@example.test';
      const pass = 'Rehash-Test-' + Date.now().toString(36) + '!';
      const reg = await fetch(process.env.BASE_URL + '/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: ident, password: pass, shopName: 'اختبار ترقية' })
      });
      ok('إنشاء حساب اختبار للترقية', reg.status === 201);
      await c.query('UPDATE users SET password_hash=$1 WHERE email=$2', [legacyHash(pass), ident]);
      const before = (await c.query('SELECT password_hash FROM users WHERE email=$1', [ident])).rows[0].password_hash;
      ok('زرع هاش قديم في قاعدة الاختبار', auth.needsRehash(before) && auth.verifyPassword(pass, before));
      const login = await fetch(process.env.BASE_URL + '/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: ident, password: pass })
      });
      ok('الدخول بكلمة المرور مع الهاش القديم ينجح', login.status === 200);
      const after = (await c.query('SELECT password_hash FROM users WHERE email=$1', [ident])).rows[0].password_hash;
      ok('الدخول رقّى الهاش تلقائياً إلى إعداد OWASP', /^scrypt\$16384\$8\$5\$/.test(after) && auth.verifyPassword(pass, after));
      const bad = await fetch(process.env.BASE_URL + '/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: ident, password: 'wrong-pass-12345' })
      });
      ok('كلمة مرور خاطئة بعد الترقية مرفوضة', bad.status === 401);
      const cookie = (login.headers.get('set-cookie') || '').match(/og_session=[a-f0-9]{64}/);
      if (cookie) {
        await fetch(process.env.BASE_URL + '/api/account/delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie[0] },
          body: JSON.stringify({ password: pass })
        });
      }
    } finally { await c.end(); }
  }

  console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error('خطأ:', e.message); process.exit(1); });
