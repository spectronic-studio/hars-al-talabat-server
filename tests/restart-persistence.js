/* اختبار قبول 5: استمرار الحسابات والجلسات والطلبات وروابط التأكيد
   بعد إعادة تشغيل الخادم فعلياً (لا يُمسح شيء من قاعدة البيانات).
   تشغيل: DATABASE_URL=... node tests/restart-persistence.js */
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const SERVER = path.resolve(__dirname, '..', 'server');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const EMAIL = 'restart-' + suffix + '@example.test';
const PASS = 'Restart-Pass-' + suffix + '!';
let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
};
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}
async function start(port) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: SERVER, env: { ...process.env, PORT: String(port), COOKIE_SECURE: 'false' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 30; i++) {
    try { const r = await fetch(base + '/api/health'); if (r.ok) return child; } catch (_) {}
    await new Promise(r => setTimeout(r, 200));
  }
  child.kill('SIGKILL');
  throw new Error('لم يبدأ الخادم');
}
async function stop(child) {
  if (!child || child.killed) return;
  child.kill('SIGTERM');
  await new Promise(r => { child.once('exit', r); setTimeout(r, 1500); });
  if (!child.killed) child.kill('SIGKILL');
}
async function api(base, p, { method = 'GET', body, cookie } = {}) {
  const h = {};
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, cookie: r.headers.get('set-cookie') || '', data: ct.includes('json') ? await r.json() : await r.text() };
}

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('يلزم DATABASE_URL');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let child = await start(port);
  let cookie = '';
  try {
    console.log('=== [5] الاستمرار بعد إعادة تشغيل الخادم ===');
    const reg = await api(base, '/api/auth/register', { method: 'POST', body: { identifier: EMAIL, password: PASS, shopName: 'متجر الاستمرار' } });
    cookie = 'og_session=' + (reg.cookie.match(/og_session=([a-f0-9]{64})/) || [])[1];
    ok('التسجيل قبل إعادة التشغيل', reg.status === 201 && !!cookie);
    const link = reg.data.publicKey;
    const created = await api(base, '/api/public-order', { method: 'POST', body: {
      key: link, customer: 'زبون الاستمرار', phone: '0663000111', wilaya: 'قسنطينة', commune: 'علي منجلي'
    } });
    ok('إنشاء طلب قبل إعادة التشغيل', created.status === 201);
    const before = await api(base, '/api/state', { cookie });
    const token = created.data.confirmToken;
    ok('الطلب محفوظ وله رمز تأكيد', before.data.state.orders.length === 1 && before.data.state.orders[0].confirmToken === token);

    await stop(child);
    console.log('  … أُوقف الخادم ثم أُعيد تشغيله على نفس المنفذ');
    child = await start(port);

    const me = await api(base, '/api/auth/me', { cookie });
    ok('الجلسة نفسها صالحة بعد إعادة التشغيل', me.status === 200 && me.data.user.email === EMAIL);
    const after = await api(base, '/api/state', { cookie });
    ok('الطلبات والمراجعة (rev) استمرت كما هي',
      after.status === 200 && after.data.rev === before.data.rev &&
      after.data.state.orders.length === 1 &&
      after.data.state.orders[0].id === before.data.state.orders[0].id &&
      after.data.state.orders[0].confirmToken === token);
    ok('صفحة /o/ و/c/ استمرتا بعد إعادة التشغيل',
      (await api(base, '/o/' + link)).status === 200 && (await api(base, '/c/' + token)).status === 200);
    const logs = await api(base, '/api/audit', { cookie });
    ok('سجل العمليات استمر بعد إعادة التشغيل', logs.status === 200 && (logs.data.logs || []).some(l => l.action === 'order.created'));
  } finally {
    if (cookie) await api(base, '/api/account/delete', { method: 'POST', cookie, body: { password: PASS } }).catch(() => {});
    await stop(child);
  }
  console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error('خطأ:', e); process.exitCode = 1; });
