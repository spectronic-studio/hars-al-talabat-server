/* اختبارات الوظائف القديمة (المرحلة 0) على المرحلة 1:
   أ) منطق app.js الحقيقي (نموذج تعديل الطلب، لصق الطلبات، لا بيانات تجريبية تلقائية) عبر DOM وهمي.
   ب) المسارات العامة القديمة عبر HTTP: 58 ولاية، /o/، منع التكرار، /c/، تغيير الحالة،
      الإعدادات/الرسائل/التصدير، PIN الاختياري.
   تشغيل: BASE_URL=http://127.0.0.1:8787 node tests/phase0-legacy.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const APP = path.resolve(__dirname, '..', 'app.js');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'Legacy-Pass-' + suffix + '!';
const EMAIL = 'legacy-' + suffix + '@example.test';
let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
};

/* ---------- (أ) منطق app.js عبر DOM وهمي ---------- */
const rawCode = fs.readFileSync(APP, 'utf8');
const code = rawCode.replace("  let state = load();", "  let state = load();\n  window.__testState = () => state;\n  window.__testOpenOrderModal = openOrderModal;");

function makeEl(id = '', map = new Map()) {
  return {
    id, value: '', textContent: '', innerHTML: '', hidden: false, checked: false, href: '', dataset: {}, style: {},
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    setAttribute(){}, getAttribute(){ return ''; },
    addEventListener(type, fn){ map.set(id + ':' + type, fn); },
    querySelectorAll: () => [], querySelector: s => makeEl(s, map),
    appendChild(){}, remove(){}, focus(){}, select(){}, click(){}, reset(){}, reportValidity(){ return true; },
    elements: { namedItem(k){ return this[k] || null; } }
  };
}
const store = new Map();
const mkStorage = () => ({
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
});
const listeners = new Map(), els = new Map();
const doc = {
  documentElement: { lang: '', dir: '' }, body: makeEl('body'),
  getElementById: id => { if (!els.has(id)) els.set(id, makeEl(id, listeners)); return els.get(id); },
  querySelector: s => doc.getElementById(s), querySelectorAll: () => [],
  activeElement: { tagName: 'BODY' }, createElement: () => makeEl('new'), addEventListener(){}
};
const OLD_TOKEN = 'a'.repeat(32);
const existingOrder = {
  id: 'o-test-1', code: 'OG-0001', createdAt: '2026-12-28T10:00:00.000Z',
  customer: 'زبون سابق', phone: '0661000111', wilaya: 'وهران', commune: 'السانيا',
  product: 'منتج قديم', qty: 1, unitPrice: 4000, channel: 'Instagram',
  carrier: 'yalidine', shipType: 'domicile', shipFee: 800, status: 'wait',
  tracking: '', notes: '', confirmedAt: null, returnedReason: null,
  confirmToken: OLD_TOKEN, confirmDecision: 'confirmed', confirmAt: '2026-12-28T10:05:00.000Z'
};
store.set('orderguard_v1', JSON.stringify({ settings: { lang: 'ar' }, orders: [existingOrder], demo: false }));
const sandbox = {
  document: doc, localStorage: mkStorage(), sessionStorage: mkStorage(),
  location: { origin: BASE, search: '' }, fetch: () => Promise.reject(new Error('offline')),
  FormData: class { constructor(f){ this.list = Object.entries(f.elements).map(([k, v]) => [k, v && v.value != null ? v.value : '']); } entries(){ return this.list[Symbol.iterator](); } },
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  TextEncoder, URLSearchParams, Blob: class {}, navigator: {}, structuredClone
};
sandbox.globalThis = sandbox; sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'app.js' });

console.log('=== [10أ] وظائف app.js القديمة ===');
const freshEls = new Map();
const freshDoc = {
  documentElement: { lang: '', dir: '' }, body: makeEl('body'),
  getElementById: id => { if (!freshEls.has(id)) freshEls.set(id, makeEl(id, new Map())); return freshEls.get(id); },
  querySelector: s => freshDoc.getElementById(s), querySelectorAll: () => [],
  activeElement: { tagName: 'BODY' }, createElement: () => makeEl('new'), addEventListener(){}
};
const freshGlobals = {
  document: freshDoc, localStorage: { getItem: () => null, setItem(){}, removeItem(){} }, sessionStorage: mkStorage(),
  location: { origin: BASE, search: '' }, fetch: () => Promise.reject(new Error('offline')),
  FormData: sandbox.FormData, console, setTimeout, clearTimeout, setInterval, clearInterval,
  TextEncoder, URLSearchParams, Blob: class {}, navigator: {}, structuredClone
};
freshGlobals.globalThis = freshGlobals; freshGlobals.window = freshGlobals;
const freshSandbox = vm.createContext(freshGlobals);
vm.runInContext(code.replace('  window.__testOpenOrderModal = openOrderModal;', ''), freshSandbox, { filename: 'app-fresh.js' });
ok('متصفح جديد يبدأ بصفر طلبات (لا makeDemoOrders تلقائياً)',
  freshSandbox.__testState().orders.length === 0 && freshSandbox.__testState().demo === false);
const field = v => ({ value: v, focus(){}, select(){}, checked: false });
const form = doc.getElementById('orderForm');
form.elements = {
  id: field(''), customer: field(''), phone: field(''), wilaya: field(''), commune: field(''),
  product: field(''), qty: field(''), unitPrice: field(''), channel: field(''), carrier: field(''),
  shipType: field(''), shipFee: field(''), status: field(''), tracking: field(''), notes: field(''),
  namedItem(k){ return this[k] || null; }
};
sandbox.__testOpenOrderModal('o-test-1');
Object.assign(form.elements, {
  customer: field('زبون معدّل'), phone: field('0661000111'), wilaya: field('وهران'), commune: field('السانيا'),
  product: field('منتج معدّل'), qty: field('2'), unitPrice: field('4500'), channel: field('WhatsApp'),
  carrier: field('yalidine'), shipType: field('domicile'), shipFee: field('800'),
  status: field('confirmed'), tracking: field('TRK-123'), notes: field('ملاحظة جديدة')
});
const submit = listeners.get('orderForm:submit');
ok('مُعالِج تعديل الطلب القديم مسجّل', typeof submit === 'function');
submit({ preventDefault(){} });
const after = JSON.parse(store.get('orderguard_v1'));
const o = after.orders[0];
ok('تعديل الطلب يحفظ الحقول دون تكرار',
  after.orders.length === 1 && o.customer === 'زبون معدّل' && o.product === 'منتج معدّل' && o.qty === 2);
ok('التعديل يحافظ على id وcode وconfirmToken وقرار الزبون',
  o.id === 'o-test-1' && o.code === 'OG-0001' && o.confirmToken === OLD_TOKEN &&
  o.confirmDecision === 'confirmed' && o.confirmAt === '2026-12-28T10:05:00.000Z');

doc.getElementById('pasteInput').value = [
  'الاسم: أمينة بن عمر', 'الهاتف: 0771 42 18 90', 'المنتج: قبطة صيف', 'السعر: 4800 دج', '',
  'الاسم: أمينة بن عمر', 'الهاتف: 0771 42 18 90', 'المنتج: فستان شتوي', 'الولاية: البليدة', 'السعر: 6500 دج'
].join('\n');
const parseBtn = listeners.get('btnParsePaste:click');
ok('مُعالِج لصق الطلبات القديم مسجّل', typeof parseBtn === 'function');
parseBtn();
const hint = doc.getElementById('pasteHint').textContent;
ok('كشف التكرار بالهاتف+الاسم داخل الدفعة', hint.includes('مكرر'), hint);
ok('تنبيه صريح على طلب ناقص الولاية', hint.includes('بلا ولاية'), hint);

/* ---------- (ب) المسارات العامة والوظائف عبر HTTP ---------- */
(async () => {
console.log('\n=== [10ب] الوظائف القديمة عبر الخادم الحيّ ===');
async function api(p, { method = 'GET', body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, cookie: r.headers.get('set-cookie') || '', data: ct.includes('json') ? await r.json() : await r.text() };
}
const reg = await api('/api/auth/register', { method: 'POST', body: { identifier: EMAIL, password: PASS, shopName: 'متجر الإرث' } });
const cookie = 'og_session=' + (reg.cookie.match(/og_session=([a-f0-9]{64})/) || [])[1];
let wsId, link, keepOrder;
try {
  ok('إنشاء حساب اختبار للوظائف القديمة', reg.status === 201 && !!cookie);
  const me = await api('/api/auth/me', { cookie });
  wsId = me.data.workspaceId;
  link = me.data.publicKey;
  const st0 = await api('/api/state', { cookie });
  const defs = freshSandbox.__testState().settings;
  ok('إعدادات الواجهة الافتراضية تحوي الرسائل والشركات والردود السريعة',
    defs.confirmAr && defs.confirmFr &&
    Array.isArray(defs.quickReplies) && defs.quickReplies.length > 0 &&
    Array.isArray(defs.carriers) && defs.carriers.length > 0);
  ok('اسم المتجر محفوظ في إعدادات المتجر بالخادم', st0.data.state.settings.shopName === 'متجر الإرث');

  const page = await api('/o/' + link);
  ok('صفحة /o/ تعرض 58 ولاية', page.status === 200 && (page.data.match(/<option value="/g) || []).length >= 58);
  ok('صفحة /o/ تحوي نموذج الطلب القديم', /confirmToken|الاسم|الهاتف|الولاية/.test(page.data));

  const ord1 = await api('/api/public-order', { method: 'POST', body: {
    key: link, customer: 'زبون قديم', phone: '0661000111', wilaya: 'وهران', commune: 'السانيا',
    qty: 2, notes: 'تجربة', source: 'legacy'
  } });
  ok('إنشاء طلب عبر صفحة الطلب القديمة', ord1.status === 201 && /^OG-\d{4}$/.test(ord1.data.code));
  const dup = await api('/api/public-order', { method: 'POST', body: {
    key: link, customer: 'نفس الزبون', phone: '0661 00 01 11', wilaya: 'وهران', commune: 'السانيا'
  } });
  ok('منع التكرار بنفس الهاتف النشط', dup.status === 409);
  ok('ولاية غير صالحة مرفوضة', (await api('/api/public-order', { method: 'POST', body: {
    key: link, customer: 'زبون', phone: '0661000222', wilaya: 'ولاية وهمية', commune: 'بلدية'
  } })).status === 400);

  const token = ord1.data.confirmToken;
  const cp = await api('/c/' + token);
  ok('صفحة /c/:token تعمل', cp.status === 200 && cp.data.includes(ord1.data.code));
  const conf = await api('/api/confirm/' + token, { method: 'POST', body: { decision: 'confirmed' } });
  ok('تأكيد الزبون يحدّث الحالة إلى confirmed', conf.status === 200);
  const st1 = await api('/api/state', { cookie });
  keepOrder = st1.data.state.orders.find(x => x.confirmToken === token);
  ok('الطلب المؤكّد يظهر في اللوحة بنفس الرمز', keepOrder && keepOrder.status === 'confirmed');

  // تعديل الحالة والرسائل والإعدادات + التصدير
  const settings = { ...st1.data.state.settings, confirmAr: 'رسالة تأكيد معدّلة', shopPinHash: '' };
  keepOrder.status = 'shipped'; keepOrder.tracking = 'TRK-999';
  const saved = await api('/api/state', { method: 'POST', cookie, body: {
    baseRev: st1.data.rev, state: { ...st1.data.state, settings, orders: [keepOrder] }
  } });
  ok('حفظ تعديل الحالة والتتبّع والإعدادات', saved.status === 200);
  const st2 = await api('/api/state', { cookie });
  ok('الإعدادات المعدّلة استمرت', st2.data.state.settings.confirmAr === 'رسالة تأكيد معدّلة');
  ok('PIN اختياري (ishopPinHash فارغ لا يمنع الاستخدام)', st2.data.state.settings.shopPinHash === '');
  const exp = await api('/api/account/export', { cookie });
  ok('تصدير بيانات الحساب يعمل', exp.status === 200 && exp.data.workspaces[0].state.orders.length === 1);
  const html = await api('/');
  ok('الواجهة تحوي خيار PIN الاختياري', /shopPin|PIN|قفل/.test(html.data));
} finally {
  await api('/api/account/delete', { method: 'POST', cookie, body: { password: PASS } }).catch(() => {});
}
console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error('خطأ:', e); process.exitCode = 1; });
