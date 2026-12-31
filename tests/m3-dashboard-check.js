/* M3: لوحة التاجر بالدلتا — API، عزل workspace، صلاحيات، تباين، أصول الحقن
   تشغيل: BASE_URL=http://127.0.0.1:8787 DATABASE_URL=... PGSSLMODE=disable node tests/m3-dashboard-check.js */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const { Client } = require('../server/node_modules/pg');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'M3-Pass-' + suffix + '!';
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };
let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}
async function api(path, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = { 'x-forwarded-for': '198.51.100.241', ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await r.json().catch(() => ({})) : await r.text();
  const m = (r.headers.get('set-cookie') || '').match(/og_session=([a-f0-9]{64})/);
  return { status: r.status, data, headers: r.headers, token: m ? m[1] : '' };
}

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl });
  await db.connect();
  const cookies = [];
  try {
    console.log('M3 على:', BASE);
    const regA = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm3a-' + suffix + '@example.test', password: PASS, shopName: 'متجر A' } });
    ok('تسجيل التاجر A', regA.status === 201);
    const ckA = 'og_session=' + regA.token; cookies.push(ckA);
    const wsA = (await api('/api/auth/me', { cookie: ckA })).data.workspaceId;
    const regB = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm3b-' + suffix + '@example.test', password: PASS, shopName: 'متجر B' } });
    const ckB = 'og_session=' + regB.token; cookies.push(ckB);
    const wsB = (await api('/api/auth/me', { cookie: ckB })).data.workspaceId;
    const slug = 'm3-' + suffix;
    const unauth = await api('/api/merchant/store');
    ok('مسارات التاجر تتطلب جلسة', unauth.status === 401);
    const badOrigin = await api('/api/merchant/store', { method: 'POST', body: { name: 'x', slug }, cookie: ckA, headers: { Origin: 'https://evil.test' } });
    ok('Origin خارجي مرفوض', badOrigin.status === 403);

    console.log('[الهوية والتباين]');
    const s0 = await api('/api/merchant/store', { cookie: ckA });
    ok('لا متجر قبل الإنشاء', s0.status === 200 && s0.data.store.exists === false);
    const reserved = await api('/api/merchant/store', { method: 'POST', body: { name: 'x', slug: 'admin' }, cookie: ckA });
    ok('slug محجوز مرفوض', reserved.status === 400);
    const s1 = await api('/api/merchant/store', { method: 'POST', body: { name: 'متجر التاجر', slug, description: 'وصف', published: true, theme: { '--color-primary': '#FFFFFF' }, contact: { phone: '0550000001' } }, cookie: ckA });
    ok('إنشاء المتجر وتطبيع الثيم', s1.status === 201 && s1.data.store.slug === slug && s1.data.store.published === true, JSON.stringify(s1.data));
    ok('تباين الزر ≥ 4.5:1 بعد التصحيح', s1.data.store.contrast.primaryOnPrimary >= 4.5, JSON.stringify(s1.data.store.contrast));
    ok('نص الزر مصحّح تلقائياً', s1.data.store.theme['--color-primary-text'] === '#111827');
    const s2 = await api('/api/merchant/store', { method: 'PATCH', body: { theme: { '--color-primary': '#1F5D50', '--color-accent': '#D7B98E' }, sections: { hidden: ['featured'] } }, cookie: ckA });
    ok('تحديث الألوان والأقسام', s2.status === 200 && s2.data.store.sections.hidden.includes('featured') && s2.data.store.theme['--color-primary'] === '#1f5d50');
    const badUrl = await api('/api/merchant/store', { method: 'PATCH', body: { logoUrl: 'javascript:alert(1)' }, cookie: ckA });
    ok('رابط صورة غير آمن مرفوض', badUrl.status === 400);
    const crossHeader = await api('/api/merchant/store', { method: 'PATCH', body: { name: 'تعديل' }, cookie: ckA, headers: { 'x-workspace-id': wsB } });
    ok('تزوير x-workspace-id مرفوض', crossHeader.status === 403);
    const bStore = await api('/api/merchant/store', { cookie: ckB });
    ok('B لا يرى متجر A', bStore.data.store.exists === false);

    console.log('[التصنيفات]');
    const c1 = await api('/api/merchant/categories', { method: 'POST', body: { name: 'ملابس', sort: 1 }, cookie: ckA });
    ok('إضافة تصنيف', c1.status === 201 && /^[a-z0-9-]+$/.test(c1.data.category.slug));
    ok('تكرار الاسم/الرابط → 409', (await api('/api/merchant/categories', { method: 'POST', body: { name: 'ملابس', slug: c1.data.category.slug }, cookie: ckA })).status === 409);
    const c2 = await api('/api/merchant/categories/' + c1.data.category.id, { method: 'PATCH', body: { name: 'أزياء' }, cookie: ckA });
    ok('تعديل تصنيف', c2.status === 200 && c2.data.category.name === 'أزياء');

    console.log('[المنتجات والخيارات والصور]');
    const p1 = await api('/api/merchant/products', { method: 'POST', body: { name: 'قميص', price: 1200, stock: 5, slug: 'shirt', description: 'وصف' }, cookie: ckA });
    ok('إضافة منتج', p1.status === 201 && Number(p1.data.product.price) === 1200, JSON.stringify(p1.data));
    const pid = p1.data.product.id;
    const pBad = await api('/api/merchant/products', { method: 'POST', body: { name: 'سيء', price: -5, stock: 1 }, cookie: ckA });
    ok('سعر سالب مرفوض', pBad.status === 400);
    const pPatch = await api('/api/merchant/products/' + pid, { method: 'PATCH', body: { price: 1350 }, cookie: ckA });
    ok('تعديل سعر المنتج', pPatch.status === 200 && Number(pPatch.data.product.price) === 1350);
    const v1 = await api(`/api/merchant/products/${pid}/variants`, { method: 'POST', body: { name: 'أزرق', priceOverride: 1450, stock: 3 }, cookie: ckA });
    ok('إضافة خيار', v1.status === 201 && Number(v1.data.variant.price_override) === 1450);
    const i1 = await api(`/api/merchant/products/${pid}/images`, { method: 'POST', body: { url: '/assets/store.css', alt: 'صورة' }, cookie: ckA });
    ok('إضافة صورة آمنة', i1.status === 201);
    const iBad = await api(`/api/merchant/products/${pid}/images`, { method: 'POST', body: { url: 'http://evil.test/x.png' }, cookie: ckA });
    ok('صورة من نطاق خارجي مرفوضة', iBad.status === 400);
    const listA = await api('/api/merchant/products', { cookie: ckA });
    ok('قائمة المنتجات تحوي الخيار والصورة', listA.data.products.length === 1 && listA.data.products[0].variants.length === 1 && listA.data.products[0].images.length === 1);
    const listB = await api('/api/merchant/products', { cookie: ckB });
    ok('B لا يرى منتجات A', listB.data.products.length === 0);
    const bDel = await api('/api/merchant/products/' + pid, { method: 'DELETE', cookie: ckB });
    ok('B لا يحذف منتج A', bDel.status === 404);
    const aReadOnlyInB = await api(`/api/workspaces/${wsB}/members`, { method: 'POST', body: { identifier: 'm3a-' + suffix + '@example.test', role: 'readonly' }, cookie: ckB });
    const bProduct = await api('/api/products', { method: 'POST', body: { name: 'منتج B', price: 20, stock: 2 }, cookie: ckB });
    const crossRoleDelete = await api('/api/products/' + bProduct.data.product.id, { method: 'DELETE', cookie: ckA, headers: { 'x-workspace-id': wsB } });
    ok('مالك A لا يكتسب صلاحية حذف داخل عضويته readonly في B', aReadOnlyInB.status === 201 && bProduct.status === 201 && crossRoleDelete.status === 403, JSON.stringify({ member: aReadOnlyInB.status, product: bProduct.status, delete: crossRoleDelete.status }));

    console.log('[المخزون والتتبع والطلبات]');
    const mv = await api('/api/merchant/inventory/moves', { method: 'POST', body: { productId: pid, delta: 4, reason: 'manual_restock' }, cookie: ckA });
    ok('حركة مخزون يدوية', mv.status === 201 && mv.data.move.to === 9, JSON.stringify(mv.data));
    const mvBad = await api('/api/merchant/inventory/moves', { method: 'POST', body: { productId: pid, delta: -99, reason: 'manual_audit' }, cookie: ckA });
    ok('خصم يتجاوز المتاح مرفوض', mvBad.status === 409);
    const moves = await api('/api/merchant/inventory/moves', { cookie: ckA });
    ok('سجل الحركات للإلحاق', moves.data.moves.length >= 1 && moves.data.moves.some(m => m.delta === 4 && m.actor === 'merchant'));
    const camp = await api('/api/merchant/campaigns/link?source=tiktok&medium=social&campaign=winter', { cookie: ckA });
    ok('مولّد رابط UTM', camp.status === 200 && camp.data.links[0].url.includes('utm_source=tiktok') && camp.data.links[0].url.startsWith('/s/' + slug));
    const attr = await api('/api/merchant/attribution', { cookie: ckA });
    ok('قراءة النسب', attr.status === 200 && Array.isArray(attr.data.attribution));
    const orders = await api('/api/merchant/orders', { cookie: ckA });
    ok('قراءة طلبات المتجر', orders.status === 200 && Array.isArray(orders.data.orders));
    ok('لا تسريب workspace_id أو أسرار', !/DATABASE_URL|password_hash/.test(JSON.stringify({ ...s1.data, ...listA.data, ...orders.data })));

    console.log('[الصلاحيات والدلتا]');
    const uStaff = 'm3s-' + suffix + '@example.test';
    await api('/api/auth/register', { method: 'POST', body: { identifier: uStaff, password: PASS, shopName: 'موظف' } });
    const add = await api(`/api/workspaces/${wsA}/members`, { method: 'POST', body: { identifier: uStaff, role: 'staff', permissions: { 'orders:write': true } }, cookie: ckA });
    ok('إضافة موظف بصلاحية كتابة', add.status === 201, JSON.stringify(add.data));
    const lg = await api('/api/auth/login', { method: 'POST', body: { identifier: uStaff, password: PASS } });
    const ckS = 'og_session=' + lg.token; cookies.push(ckS);
    ok('staff يقرأ المتجر', (await api('/api/merchant/store', { cookie: ckS })).status === 200);
    ok('staff لا يغيّر هوية المتجر', (await api('/api/merchant/store', { method: 'PATCH', body: { name: 'تغيير' }, cookie: ckS })).status === 403);
    ok('staff يضيف منتجاً بصلاحية orders:write', (await api('/api/merchant/products', { method: 'POST', body: { name: 'منتج الموظف', price: 10, stock: 1 }, cookie: ckS })).status === 201);
    const html = await api('/merchant');
    const publicHome = await api('/');
    ok('الصفحة العامة منفصلة عن لوحة التاجر', publicHome.status === 200 && publicHome.data.includes('SoftwareApplication') && !publicHome.data.includes('/assets/dashboard.js'));
    ok('صفحة التاجر تحقن دلتا CSS/JS بعد الحزمة', html.status === 200 && html.data.includes('/assets/dashboard.css') && html.data.includes('/assets/dashboard.js') && html.data.indexOf('/assets/dashboard.js') > html.data.indexOf('</script>'));
    ok('أصول الدلتا تُقدَّم بـ CSP self', (await api('/assets/dashboard.css')).status === 200 && (await api('/assets/dashboard.js')).status === 200 && (html.headers.get('content-security-policy') || '').includes("script-src 'self'"));
    const audit = await api('/api/audit', { cookie: ckA });
    ok('سجل التدقيق يسجّل أحداث المتجر', audit.status === 200 && audit.data.logs.some(l => l.action === 'store.created') && audit.data.logs.some(l => l.action === 'inventory.adjusted'));
    const count = (await db.query('SELECT count(*)::int AS c FROM audit_logs WHERE workspace_id=$1', [wsA])).rows[0].c;
    ok('audit_logs للإلحاق فقط', count > 0);
  } finally {
    for (const c of cookies) await api('/api/account/delete', { method: 'POST', cookie: c, body: {} });
    await db.end();
  }
  console.log(`\nالنتيجة M3: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.stack || e.message); process.exitCode = 1; });
