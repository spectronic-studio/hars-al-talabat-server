/* M0: تثبيت مسودات المنتجات/المتجر/التحليلات قبل الترحيل التراكمي
   تشغيل: BASE_URL=http://127.0.0.1:8787 node tests/m0-draft-check.js */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'M0-Pass-' + suffix + '!';

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}
async function api(path, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
  let data = null;
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('application/json')) { try { data = await r.json(); } catch (_) {} }
  else { data = await r.text(); }
  const m = (r.headers.get('set-cookie') || '').match(/og_session=([a-f0-9]{64})/);
  return { status: r.status, data, headers: r.headers, token: m ? m[1] : '' };
}

(async () => {
  console.log('M0 على:', BASE);
  const identA = 'm0a-' + suffix + '@example.test';
  const identB = 'm0b-' + suffix + '@example.test';
  const cookies = [];
  try {
    const regA = await api('/api/auth/register', { method: 'POST', body: { identifier: identA, password: PASS, shopName: 'متجر M0 أ' } });
    ok('تسجيل A', regA.status === 201);
    const ckA = 'og_session=' + regA.token; cookies.push(ckA);
    const meA = await api('/api/auth/me', { cookie: ckA });
    const wsA = meA.data.workspaceId, pubA = meA.data.publicKey;
    const regB = await api('/api/auth/register', { method: 'POST', body: { identifier: identB, password: PASS, shopName: 'متجر M0 ب' } });
    const ckB = 'og_session=' + regB.token; cookies.push(ckB);

    console.log('\n[منتجات CRUD]');
    const p1 = await api('/api/products', { method: 'POST', cookie: ckA, body: { name: 'قميص قطني', sku: 'M0-SKU-1', price: 1500, stock: 5 } });
    ok('إنشاء منتج', p1.status === 201 && Number(p1.data.product.price) === 1500 && p1.data.product.stock === 5, JSON.stringify(p1.data));
    const pid = p1.data?.product?.id;
    ok('سعر/مخزون سلبيان مرفوضان', (await api('/api/products', { method: 'POST', cookie: ckA, body: { name: 'x', price: -1 } })).status === 400);
    const p2 = await api('/api/products', { method: 'POST', cookie: ckA, body: { name: 'منتج مخفي', price: 900, stock: 1, active: false } });
    ok('إنشاء منتج غير نشط', p2.status === 201);
    const list = await api('/api/products', { cookie: ckA });
    ok('قائمة المنتجات', list.status === 200 && list.data.products.length === 2);
    const upd = await api('/api/products/' + pid, { method: 'PATCH', cookie: ckA, body: { price: 1800, name: 'قميص قطني مدمج' } });
    ok('تعديل منتج', upd.status === 200 && Number(upd.data.product.price) === 1800);
    const st = await api('/api/products/' + pid + '/stock', { method: 'POST', cookie: ckA, body: { delta: -2 } });
    ok('تعديل مخزون ذري', st.status === 200 && st.data.product.stock === 3);
    ok('منع مخزون سالب', (await api('/api/products/' + pid + '/stock', { method: 'POST', cookie: ckA, body: { delta: -99 } })).status === 400);
    ok('B لا يقرأ منتج A', (await api('/api/products/' + pid, { cookie: ckB })).status === 404);
    ok('B لا يعدّل منتج A', (await api('/api/products/' + pid, { method: 'PATCH', cookie: ckB, body: { price: 1 } })).status === 404);

    console.log('\n[واجهة المتجر المسودة]');
    const pub = await api('/api/public-products?key=' + pubA);
    ok('/api/public-products يعيد النشط فقط', pub.status === 200 && pub.data.products.length === 1 && pub.data.products[0].id === pid && pub.data.products[0].price === 1800, JSON.stringify(pub.data));
    ok('لا كشف لحقول إدارية', !JSON.stringify(pub.data).includes('workspace_id'));
    const ordRes = await api('/api/public-order', { method: 'POST', body: { key: pubA, customer: 'زبون M0', phone: '0550011223', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', qty: 2, productId: pid, source: 'm0' } });
    ok('/api/public-order بالمنتج', ordRes.status === 201 && !!ordRes.data.confirmToken, JSON.stringify(ordRes.data));
    const stateA = await api('/api/state', { cookie: ckA });
    const order = stateA.data.state.orders.find(o => o.code === ordRes.data.code);
    ok('الطلب يحمل اسم وسعر المنتج من DB', !!order && order.product === 'قميص قطني مدمج' && Number(order.unitPrice) === 1800, JSON.stringify(order));

    console.log('\n[حالات الطلب / الشحن / التحليلات]');
    const patch = await api('/api/orders/' + order.id + '/status', { method: 'PATCH', cookie: ckA, body: { status: 'confirmed' } });
    ok('PATCH status يعمل بعد إصلاح updated_at', patch.status === 200, JSON.stringify(patch.data));
    const stateAfter = await api('/api/state', { cookie: ckA });
    ok('الحالة تحدّثت فعلياً', stateAfter.data.state.orders.find(o => o.id === order.id)?.status === 'confirmed');
    ok('حالة غير صالحة مرفوضة', (await api('/api/orders/' + order.id + '/status', { method: 'PATCH', cookie: ckA, body: { status: 'bogus' } })).status === 400);
    ok('B لا يغيّر حالة طلب A', (await api('/api/orders/' + order.id + '/status', { method: 'PATCH', cookie: ckB, body: { status: 'cancelled' } })).status === 404);
    const ship = await api('/api/orders/' + order.id + '/ship', { method: 'POST', cookie: ckA, body: { carrier: 'yalidine', tracking: 'M0-TRACK' } });
    ok('POST ship يعمل', ship.status === 200);
    const an = await api('/api/analytics', { cookie: ckA });
    ok('/api/analytics يعيد ملخصاً', an.status === 200 && an.data.totals?.total >= 1 && Array.isArray(an.data.bySource), JSON.stringify(an.data));
    const audit = await api('/api/audit', { cookie: ckA });
    ok('سجل التدقيق يسجّل التعديلات', audit.status === 200 && audit.data.logs.some(l => l.action === 'order.status_changed'));
    const del = await api('/api/products/' + pid, { method: 'DELETE', cookie: ckA });
    ok('حذف منتج (owner)', del.status === 200);
  } finally {
    for (const c of cookies) await api('/api/account/delete', { method: 'POST', cookie: c, body: {} });
  }
  console.log(`\nالنتيجة M0: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.message); process.exitCode = 1; });
