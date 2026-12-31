/* M2: محرك المتجر — قالب، سلة متعددة، تحقق خادمي، خصم ذري، idempotency، تتبع
   تشغيل: BASE_URL=http://127.0.0.1:8787 DATABASE_URL=... PGSSLMODE=disable node tests/m2-storefront-check.js */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const { Client } = require('../server/node_modules/pg');
const sd = require('../server/db/store-data');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'M2-Pass-' + suffix + '!';
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };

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
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl });
  await db.connect();
  const cookies = [];
  try {
    console.log('M2 على:', BASE);
    const t = sd.normalizeTheme({ primary: '#FFFFFF', accent: '#D7B98E' });
    ok('لون أساسي غير مقروء يُصحَّح تلقائياً', sd.contrast(t['--color-primary'], t['--color-primary-text']) >= 4.5, JSON.stringify(t));
    ok('ألوان الحالة ثابتة', sd.normalizeTheme({ primary: '#1F5D50' })['--color-success'] === undefined);

    const reg = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm2-' + suffix + '@example.test', password: PASS, shopName: 'متجر M2' } });
    ok('تسجيل تاجر M2', reg.status === 201);
    const ck = 'og_session=' + reg.token; cookies.push(ck);
    const ws = (await api('/api/auth/me', { cookie: ck })).data.workspaceId;
    const slug = 'm2-' + suffix;
    await db.query(
      `INSERT INTO stores(workspace_id,slug,name,description,theme,sections,published) VALUES ($1,$2,$3,$4,$5,$6,true)`,
      [ws, slug, 'متجر القماش', 'ملابس قطنية بسيطة', JSON.stringify({ primary: '#FFFFFF' }), JSON.stringify({ order: ['hero','products'] })]
    );
    // M10: عنوان المتجر العام يُحلّ عبر store_addresses
    await db.query('INSERT INTO store_addresses(slug, workspace_id) VALUES ($1,$2)', [slug, ws]);
    const pA = (await db.query(`INSERT INTO products(workspace_id,sku,name,price,stock,raw_json)
      VALUES ($1,'M2-A','قميص قطني',1200,6,$2) RETURNING id`, [ws, JSON.stringify({ slug: 'cotton-shirt', description: 'قميص مريح' })])).rows[0].id;
    const pB = (await db.query(`INSERT INTO products(workspace_id,sku,name,price,stock)
      VALUES ($1,'M2-B','حقيبة يد',2500,3) RETURNING id`, [ws])).rows[0].id;
    const vB = (await db.query(`INSERT INTO product_variants(workspace_id,product_id,name,price_override,stock,options)
      VALUES ($1,$2,'أزرق',2700,2,$3) RETURNING id`, [ws, pB, JSON.stringify({ color: 'أزرق' })])).rows[0].id;
    await db.query(`INSERT INTO categories(workspace_id,name,slug,sort) VALUES ($1,'ملابس','clothes',1)`, [ws]);
    await db.query(`INSERT INTO product_images(workspace_id,product_id,url,alt,sort) VALUES ($1,$2,'/assets/tokens.css','صورة القميص',0)`, [ws, pA]);

    console.log('[القالب والأصول]');
    const page = await api('/s/' + slug);
    ok('صفحة المتجر 200 بالهوية والـ RTL', page.status === 200 && page.data.includes('متجر القماش') && page.data.includes('dir="rtl"') && page.data.includes('الدفع عند الاستلام'));
    ok('تخصيص الثيم مطبَّق بتباين آمن', page.data.includes('--color-primary-text:#FFFFFF') || page.data.includes('--color-primary-text:#111827'));
    ok('كوكي الزائر HttpOnly', /og_visitor=/.test(page.headers.get('set-cookie') || '') && /HttpOnly/i.test(page.headers.get('set-cookie') || ''));
    ok('لا أسرار في HTML', !/DATABASE_URL|password_hash|og_session|workspace_id/.test(page.data));
    ok('عناصر السلة وإتمام الطلب موجودة', /id="to-checkout"/.test(page.data) && /id="cart-subtotal"/.test(page.data) && /id="checkout-form"/.test(page.data));
    for (const asset of ['/assets/tokens.css', '/assets/store.css', '/assets/store.js']) {
      ok('أصل ' + asset, (await api(asset)).status === 200);
    }
    ok('متجر غير موجود → 404', (await api('/s/' + slug + '-draft')).status === 404);
    const pdp = await api('/s/' + slug + '/products/cotton-shirt');
    ok('صفحة المنتج 200', pdp.status === 200 && pdp.data.includes('قميص قطني'));
    const apiStore = await api('/api/store/' + slug);
    ok('كتالوج API يعيد منتجين وصورة وخياراً', apiStore.status === 200 && apiStore.data.products.length === 2 && apiStore.data.products.some(x => x.variants.length === 1));
    ok('لا تسريب workspace_id في الكتالوج', !JSON.stringify(apiStore.data).includes('workspace_id'));

    console.log('[النسب والتتبع]');
    const vt = (page.headers.get('set-cookie') || '').match(/og_visitor=([a-f0-9]{16,64})/i)?.[1] || '';
    const attr = await api('/api/store/' + slug + '/attribution', { method: 'POST', body: { utm_source: 'tiktok', utm_campaign: 'winter', landingPath: '/s/' + slug }, cookie: 'og_visitor=' + vt });
    ok('تسجيل UTM على أول زيارة', attr.status === 200);
    const ac = await db.query('SELECT utm_source, utm_campaign FROM order_attribution WHERE workspace_id=$1 AND visitor_token=$2', [ws, vt]);
    ok('المصدر محفوظ في DB', ac.rows[0]?.utm_source === 'tiktok' && ac.rows[0]?.utm_campaign === 'winter', JSON.stringify(ac.rows));

    console.log('[الطلب متعدد المنتجات والخصم الذري]');
    const items = [{ productId: pA, qty: 2 }, { productId: pB, variantId: vB, qty: 1 }];
    const idemKey = 'm2-idem-' + suffix;
    const buyer = { items, customer: 'زبون M2', phone: '0550011224', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', address: 'شارع التجربة', utm: { utm_source: 'tiktok' }, idempotencyKey: idemKey };
    const o1 = await api('/api/store/' + slug + '/orders', { method: 'POST', body: buyer, headers: { 'Idempotency-Key': idemKey }, cookie: 'og_visitor=' + vt });
    ok('إنشاء طلب بسلتين', o1.status === 201 && Number(o1.data.total) === 1200 * 2 + 2700 + Number(o1.data.shipFee), JSON.stringify(o1.data));
    ok('السعر من DB لا من المتصفح', Number(o1.data.items.find(i => i.productId === pB).unitPrice) === 2700);
    const stockA = (await db.query('SELECT stock FROM products WHERE id=$1', [pA])).rows[0].stock;
    const stockB = (await db.query('SELECT stock FROM product_variants WHERE id=$1', [vB])).rows[0].stock;
    ok('خصم مخزون المنتج', stockA === 4, String(stockA));
    ok('خصم مخزون الخيار', stockB === 1, String(stockB));
    const lines = (await db.query('SELECT unit_price, qty, line_total FROM order_items WHERE order_id=$1', [o1.data.orderId])).rows;
    ok('سطور الطلب محفوظة', lines.length === 2, JSON.stringify(lines));
    const moves = (await db.query('SELECT delta, reason FROM inventory_moves WHERE order_id=$1', [o1.data.orderId])).rows;
    ok('حركات المخزون مسجّلة', moves.length === 2 && moves.every(m => m.delta < 0 && m.reason === 'order'));
    const linked = (await db.query('SELECT order_id FROM order_attribution WHERE workspace_id=$1 AND visitor_token=$2', [ws, vt])).rows[0];
    ok('الطلب مرتبط بالمصدر', linked?.order_id === o1.data.orderId);

    console.log('[Idempotency والرفض]');
    const rep = await api('/api/store/' + slug + '/orders', { method: 'POST', body: buyer, headers: { 'Idempotency-Key': idemKey }, cookie: 'og_visitor=' + vt });
    ok('إعادة نفس المفتاح لا تكرر الطلب', rep.status === 200 && rep.data.idempotent === true && rep.data.code === o1.data.code);
    ok('لا خصم مكرر', (await db.query('SELECT stock FROM products WHERE id=$1', [pA])).rows[0].stock === 4);
    const conflict = await api('/api/store/' + slug + '/orders', { method: 'POST', body: { ...buyer, items: [{ productId: pA, qty: 1 }] }, headers: { 'Idempotency-Key': idemKey } });
    ok('نفس المفتاح بحمولة مختلفة → 409', conflict.status === 409);
    const short = await api('/api/store/' + slug + '/orders', { method: 'POST', body: { ...buyer, items: [{ productId: pB, variantId: vB, qty: 5 }], idempotencyKey: 'm2-short-' + suffix } });
    ok('مخزون غير كافٍ → 409', short.status === 409);
    ok('تراجع كامل بلا خصم جزئي', (await db.query('SELECT stock FROM products WHERE id=$1', [pA])).rows[0].stock === 4 && (await db.query('SELECT stock FROM product_variants WHERE id=$1', [vB])).rows[0].stock === 1);
    ok('منتج بخيارات بلا اختيار → 400', (await api('/api/store/' + slug + '/orders', { method: 'POST', body: { ...buyer, items: [{ productId: pB, qty: 1 }], idempotencyKey: 'm2-novar-' + suffix } })).status === 400);
    ok('ولاية غير صحيحة → 400', (await api('/api/store/' + slug + '/orders', { method: 'POST', body: { ...buyer, wilaya: 'وهمية', idempotencyKey: 'm2-wil-' + suffix } })).status === 400);

    console.log('[التأكيد والمتابعة والعزل]');
    ok('صفحة تأكيد الزبون /c/:token', (await api('/c/' + o1.data.confirmToken)).status === 200);
    ok('تأكيد الزبون', (await api('/api/confirm/' + o1.data.confirmToken, { method: 'POST', body: { decision: 'confirmed' } })).status === 200);
    const track = await api('/s/' + slug + '/order/' + o1.data.confirmToken);
    ok('صفحة المتابعة تعرض الحالة بلا بيانات حساسة', track.status === 200 && track.data.includes('مؤكد') && !track.data.includes('0550011224'));
    const audit = await api('/api/audit', { cookie: ck });
    ok('سجل التدقيق يسجّل طلب المتجر', audit.status === 200 && audit.data.logs.some(l => l.action === 'store.order_created'));

    const reg2 = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm2b-' + suffix + '@example.test', password: PASS, shopName: 'متجر آخر' } });
    const ck2 = 'og_session=' + reg2.token; cookies.push(ck2);
    const ws2 = (await api('/api/auth/me', { cookie: ck2 })).data.workspaceId;
    await db.query(`INSERT INTO stores(workspace_id,slug,name,published) VALUES ($1,$2,'متجر B',false)`, [ws2, slug + '-b']);
    ok('متجر غير منشور → 404', (await api('/s/' + slug + '-b')).status === 404);
    await db.query(`UPDATE stores SET published=true WHERE workspace_id=$1`, [ws2]);
    await db.query('INSERT INTO store_addresses(slug, workspace_id) VALUES ($1,$2)', [slug + '-b', ws2]);
    const cross = await api('/api/store/' + slug + '-b/orders', { method: 'POST', body: { ...buyer, items: [{ productId: pA, qty: 1 }], idempotencyKey: 'm2-cross-' + suffix } });
    ok('منتج من متجر آخر مرفوض', cross.status === 400, JSON.stringify(cross.data));
  } finally {
    for (const c of cookies) await api('/api/account/delete', { method: 'POST', cookie: c, body: {} });
    await db.end();
  }
  console.log(`\nالنتيجة M2: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.stack || e.message); process.exitCode = 1; });
