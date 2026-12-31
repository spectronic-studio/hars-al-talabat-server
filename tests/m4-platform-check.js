/* M4: آلة الحالات، أدوار المنصة المنفصلة، الشحن adapter، حدود الباقات */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const { Client } = require('../node_modules/pg');
const totp = require('../security/totp');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'M4-Pass-' + suffix + '!';
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };
let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}
async function api(path, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = { 'x-forwarded-for': '198.51.100.242', ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await r.json().catch(() => ({})) : await r.text();
  const m = (r.headers.get('set-cookie') || '').match(/(og_session|hp_session)=([a-f0-9]{64})/);
  return { status: r.status, data, headers: r.headers, cookie: m ? m[2] : '' };
}

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl });
  await db.connect();
    const cookies = [], platformUsers = [];
  try {
    console.log('M4 على:', BASE);
    const regA = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm4a-' + suffix + '@example.test', password: PASS, shopName: 'متجر A' } });
    const ckA = 'og_session=' + regA.cookie; cookies.push(ckA);
    const wsA = (await api('/api/auth/me', { cookie: ckA })).data.workspaceId;
    const regB = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm4b-' + suffix + '@example.test', password: PASS, shopName: 'متجر B' } });
    const ckB = 'og_session=' + regB.cookie; cookies.push(ckB);
    const wsB = (await api('/api/auth/me', { cookie: ckB })).data.workspaceId;

    const adminEmail = 'm4adm-' + suffix + '@example.test';
    const agentEmail = 'm4agt-' + suffix + '@example.test';
    const ownerEmail = 'm4own-' + suffix + '@example.test';
    const { hashPassword } = require('../auth');
    const hash = hashPassword(PASS);
    for (const [email, role] of [[adminEmail, 'platform_admin'], [agentEmail, 'confirmation_agent'], [ownerEmail, 'platform_owner']]) {
      const u = await db.query(
        `INSERT INTO users(email, password_hash, status) VALUES ($1,$2,'active') RETURNING id`, [email, hash]
      );
      await db.query('INSERT INTO platform_roles(user_id, role) VALUES ($1,$2)', [u.rows[0].id, role]);
      platformUsers.push(u.rows[0].id);
    }
    ok('تجهيز أدوار المنصة المنفصلة ومنها مالك محمي', platformUsers.length === 3);

    console.log('[فصل الجلسات والصلاحيات]');
    ok('جلسة التاجر لا تدخل لوحة المنصة', (await api('/api/platform/queue', { cookie: ckA })).status === 401);
    const lA = await api('/api/platform/login', { method: 'POST', body: { identifier: adminEmail, password: PASS } });
    let hpA = 'hp_session=' + lA.cookie;
    ok('دخول platform_admin بجلسة hp_session', lA.status === 200 && lA.data.role === 'platform_admin' && !!lA.cookie);
    const setup2fa = await api('/api/platform/2fa/setup', { method: 'POST', body: { password: PASS }, cookie: hpA });
    const factorSecret = setup2fa.data.secret;
    const enable2fa = await api('/api/platform/2fa/verify', { method: 'POST', body: { code: totp.codeAt(factorSecret) }, cookie: hpA });
    ok('مسؤول المنصة يستطيع تفعيل TOTP واستلام رموز الاسترداد', setup2fa.status === 200 && enable2fa.status === 200 && enable2fa.data.recoveryCodes.length === 10);
    ok('تفعيل TOTP يلغي جلسة مسؤول المنصة السابقة', (await api('/api/platform/me', { cookie: hpA })).status === 401);
    const challenged = await api('/api/platform/login', { method: 'POST', body: { identifier: adminEmail, password: PASS } });
    ok('دخول مسؤول المنصة يطلب العامل الثاني', challenged.status === 401 && challenged.data.code === 'two_factor_required');
    const secondLogin = await api('/api/platform/login', { method: 'POST', body: { identifier: adminEmail, password: PASS, totpCode: totp.codeAt(factorSecret) } });
    hpA = 'hp_session=' + secondLogin.cookie;
    ok('دخول مسؤول المنصة ينجح برمز TOTP', secondLogin.status === 200 && !!secondLogin.cookie);
    const disable2fa = await api('/api/platform/2fa/disable', { method: 'POST', body: { password: PASS, code: totp.codeAt(factorSecret) }, cookie: hpA });
    ok('تعطيل TOTP لمسؤول المنصة يتطلب كلمة المرور والرمز', disable2fa.status === 200);
    const restoredAdminLogin = await api('/api/platform/login', { method: 'POST', body: { identifier: adminEmail, password: PASS } });
    hpA = 'hp_session=' + restoredAdminLogin.cookie;
    ok('مسؤول المنصة يستطيع الدخول مجدداً بعد إيقاف 2FA', restoredAdminLogin.status === 200 && !!restoredAdminLogin.cookie);
    const ownerLogin = await api('/api/platform/login', { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.245' }, body: { identifier: ownerEmail, password: PASS } });
    const hpO = 'hp_session=' + ownerLogin.cookie;
    const ownerPage = await api('/owner');
    const ownerSummary = await api('/api/platform/owner/summary', { cookie: hpO });
    ok('دخول مالك المنصة وواجهته المنفصلة', ownerLogin.status === 200 && ownerLogin.data.role === 'platform_owner' && ownerPage.status === 200 && String(ownerPage.data).includes('مالك منصة HARES') && ownerSummary.status === 200);
    ok('مسؤول التشغيل لا يصل إلى عمليات المالك الحساسة', (await api('/api/platform/owner/summary', { cookie: hpA })).status === 403);
    const newPlatformAccount = await api('/api/platform/owner/accounts', { method: 'POST', cookie: hpO,
      body: { email: 'm4created-' + suffix + '@example.test', password: PASS + 'A', role: 'confirmation_agent' } });
    if (newPlatformAccount.data.account?.id) platformUsers.push(newPlatformAccount.data.account.id);
    const protectedOwnerRole = await api('/api/platform/owner/accounts/' + platformUsers[2], { method: 'PATCH', cookie: hpO, body: { role: 'remove' } });
    ok('مالك المنصة ينشئ حساب موظف ويظل دوره محمياً من الإزالة', newPlatformAccount.status === 201 && protectedOwnerRole.status === 409);
    const maintenance = await api('/api/platform/owner/templates/tech-slate', { method: 'PATCH', cookie: hpO, body: { lifecycleStatus: 'maintenance' } });
    const maintenanceCatalog = await api('/api/platform/templates', { cookie: hpO });
    const restoredTemplate = await api('/api/platform/owner/templates/tech-slate', { method: 'PATCH', cookie: hpO, body: { lifecycleStatus: 'active' } });
    ok('مالك المنصة يوقف القالب للصيانة ويعيده دون حذف سجلاته', maintenance.status === 200 &&
      maintenanceCatalog.data.templates.find(t => t.code === 'tech-slate')?.lifecycle_status === 'maintenance' && restoredTemplate.status === 200);
    const temporaryMerchant = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm4purge-' + suffix + '@example.test', password: PASS, shopName: 'متجر للحذف الاختباري' } });
    const ckC = 'og_session=' + temporaryMerchant.cookie; cookies.push(ckC);
    const slugC = 'm4-purge-' + suffix;
    const storeC = await api('/api/merchant/store', { method: 'POST', cookie: ckC, body: { name: 'متجر مؤقت', slug: slugC, published: true } });
    const wsC = (await api('/api/auth/me', { cookie: ckC })).data.workspaceId;
    const pausedC = await api('/api/platform/owner/workspaces/' + wsC + '/status', { method: 'PATCH', cookie: hpO, body: { action: 'pause', reason: 'اختبار إيقاف مساحة العمل' } });
    const ownerPausedPublic = await api('/s/' + slugC);
    const restoredC = await api('/api/platform/owner/workspaces/' + wsC + '/status', { method: 'PATCH', cookie: hpO, body: { action: 'restore', reason: '' } });
    const badPurge = await api('/api/platform/owner/workspaces/' + wsC, { method: 'DELETE', cookie: hpO, body: { confirmSlug: 'wrong' } });
    const purgedC = await api('/api/platform/owner/workspaces/' + wsC, { method: 'DELETE', cookie: hpO, body: { confirmSlug: slugC } });
    const deletedWorkspace = await db.query('SELECT 1 FROM workspaces WHERE id=$1', [wsC]);
    ok('إيقاف المتجر واستعادته وحذف مساحة عمل بتأكيد الرابط حرفياً', storeC.status === 201 && pausedC.status === 200 && ownerPausedPublic.status === 404 &&
      restoredC.status === 200 && badPurge.status === 400 && purgedC.status === 200 && deletedWorkspace.rowCount === 0,
      JSON.stringify({store:storeC.status,pause:pausedC.status,pauseError:pausedC.data?.error,public:ownerPausedPublic.status,restore:restoredC.status,badPurge:badPurge.status,purge:purgedC.status,workspaceStillExists:!!deletedWorkspace.rowCount}));
    ok('جلسة المنصة لا تدخل مسارات التاجر', (await api('/api/merchant/store', { cookie: hpA })).status === 401);
    const templateCatalog = await api('/api/platform/templates', { cookie: hpA });
    const starterTemplates = await api('/api/merchant/templates', { cookie: ckA });
    const lockedTemplate = await api('/api/merchant/store', { method: 'POST', cookie: ckA,
      body: { name: 'متجر مدفوع', slug: 'paid-template-' + suffix, template: 'heritage-luxe', published: true } });
    const noPricePurchase = await api('/api/merchant/templates/heritage-luxe/purchase', { method: 'POST', cookie: ckA, body: {} });
    const configuredPrice = await api('/api/platform/templates/heritage-luxe', { method: 'PATCH', cookie: hpA,
      body: { priceDzd: 5000, purchasable: true } });
    const purchase = await api('/api/merchant/templates/heritage-luxe/purchase', { method: 'POST', cookie: ckA, body: {} });
    const duplicatePurchase = await api('/api/merchant/templates/heritage-luxe/purchase', { method: 'POST', cookie: ckA, body: {} });
    const pendingTemplates = await api('/api/platform/template-purchases', { cookie: hpA });
    const missingReference = await api('/api/platform/template-purchases/' + purchase.data.purchase?.id + '/approve', { method: 'POST', cookie: hpA, body: {} });
    const approvedTemplate = await api('/api/platform/template-purchases/' + purchase.data.purchase?.id + '/approve', { method: 'POST', cookie: hpA,
      body: { reference: 'TEMPLATE-M18-' + suffix } });
    const ownedTemplates = await api('/api/merchant/templates', { cookie: ckA });
    ok('ثلاثة قوالب أساسية ظاهرة والمميزة مقفلة للخطة الأساسية', templateCatalog.status === 200 && templateCatalog.data.templates.length === 9 &&
      starterTemplates.status === 200 && starterTemplates.data.templates.filter(t => t.tier === 'basic' && t.available).length === 3 &&
      starterTemplates.data.templates.filter(t => t.tier === 'premium' && !t.available).length === 9 && lockedTemplate.status === 403);
    ok('طلب القالب الفردي يتطلب سعراً مفعّلاً ويمنع التكرار', noPricePurchase.status === 409 && configuredPrice.status === 200 &&
      purchase.status === 201 && duplicatePurchase.status === 409 && pendingTemplates.data.purchases.some(x => x.id === purchase.data.purchase.id));
    ok('اعتماد القالب المدفوع يتطلب مرجع دفع ويمنح مساحة العمل الاستحقاق', missingReference.status === 400 && approvedTemplate.status === 200 &&
      ownedTemplates.data.templates.find(t => t.code === 'heritage-luxe')?.owned === true);
    const lG = await api('/api/platform/login', { method: 'POST', body: { identifier: agentEmail, password: PASS } });
    const hpG = 'hp_session=' + lG.cookie;
    ok('دخول confirmation_agent', lG.status === 200 && lG.data.role === 'confirmation_agent');
    ok('confirmation_agent لا يدخل إدارة الباقات', (await api('/api/platform/workspaces', { cookie: hpG })).status === 403);
    ok('confirmation_agent لا يقرأ ملخص التشغيل', (await api('/api/platform/overview', { cookie: hpG })).status === 403);
    ok('confirmation_agent لا يقرأ طلبات الاشتراك', (await api('/api/platform/subscription-requests', { cookie: hpG })).status === 403);
    ok('confirmation_agent لا ينشئ شحنات', (await api('/api/platform/shipments', { method: 'POST', cookie: hpG, body: {} })).status === 403);
    ok('كلمة مرور خاطئة → 401', (await api('/api/platform/login', { method: 'POST', body: { identifier: adminEmail, password: 'wrong' } })).status === 401);
    const adminHtml = await api('/admin');
    const ownerReportsPage = await api('/owner/reports');
    const adminCsp = adminHtml.headers.get('content-security-policy') || '';
    const adminScriptPolicy = adminCsp.match(/script-src ([^;]+)/)?.[1] || '';
    const adminNonce = adminScriptPolicy.match(/'nonce-([^']+)'/)?.[1] || '';
    const adminInline = [...String(adminHtml.data).matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>/gi)].map(m => m[0]);
    ok('صفحة /admin توقع سكربتاتها المضمنة وتمنع unsafe-inline', adminHtml.status === 200 && !!adminNonce && !adminScriptPolicy.includes('unsafe-inline') && adminInline.length > 0 && adminInline.every(tag => tag.includes(`nonce="${adminNonce}"`)));
    ok('لوحة المنصة تحتوي إدارة أسعار القوالب ومراجعة مشترياتها ومزايا الباقات', String(adminHtml.data).includes('data-t="templates"') &&
      String(adminHtml.data).includes('templateCatalog') && String(adminHtml.data).includes('templatePurchaseBody') &&
      String(adminHtml.data).includes('premiumTemplates') && String(adminHtml.data).includes('advancedProductPages'));
    ok('صفحة مالك مخصصة لمراجعة البلاغات والفلاتر والإجراء', ownerReportsPage.status === 200 &&
      String(ownerReportsPage.data).includes('مراجعة بلاغات المتاجر') && String(ownerReportsPage.data).includes('data-filter="new"') &&
      String(ownerReportsPage.data).includes('/api/platform/store-reports'));

    console.log('[الهوية والمتجر والطلب]');
    const slug = 'm4-' + suffix;
    const st = await api('/api/merchant/store', { method: 'POST', body: { name: 'متجر M4', slug, template: 'heritage-luxe', published: true }, cookie: ckA });
    ok('إنشاء متجر A', st.status === 201, JSON.stringify(st.data));
    const p = await api('/api/merchant/products', { method: 'POST', body: { name: 'حقيبة', price: 2500, stock: 6, slug: 'bag', pageStyle: 'technical' }, cookie: ckA });
    const pid = p.data.product.id;
    const premiumProductPage = await api('/s/' + slug + '/products/' + pid);
    ok('القالب المملوك يفتح خيارات صفحة المنتج المميزة', p.status === 201 && p.data.product.raw_json.pageStyle === 'technical' &&
      premiumProductPage.status === 200 && premiumProductPage.data.includes('data-product-layout="technical"'));
    const ord = await api('/api/store/' + slug + '/orders', { method: 'POST', body: {
      items: [{ productId: pid, qty: 2 }], customer: 'زبون M4', phone: '0550102030',
      wilaya: 'الجزائر', commune: 'الجزائر الوسطى', idempotencyKey: 'm4-' + suffix
    } });
    ok('طلب حقيقي من المتجر', ord.status === 201 && !!ord.data.orderId, JSON.stringify(ord.data));
    const oid = ord.data.orderId;
    const q = await api('/api/platform/queue', { cookie: hpG });
    ok('الطلب يظهر في طابور التأكيد', q.status === 200 && q.data.queue.some(o => o.id === oid));
    const bad = await api('/api/platform/orders/' + oid + '/confirm', { method: 'POST', body: { decision: 'bogus' }, cookie: hpG });
    ok('قرار تأكيد غير صالح مرفوض', bad.status === 400);
    const conf = await api('/api/platform/orders/' + oid + '/confirm', { method: 'POST', body: { decision: 'confirm' }, cookie: hpG });
    ok('موظف التأكيد يؤكد الطلب', conf.status === 200 && conf.data.status === 'confirmed', JSON.stringify(conf.data));

    console.log('[آلة الحالات والشحن adapter]');
    const jump = await api('/api/platform/orders/' + oid + '/status', { method: 'POST', body: { status: 'delivered' }, cookie: hpA });
    ok('قفز غير مسموح (confirmed→delivered) مرفوض', jump.status === 409);
    const ship = await api('/api/platform/shipments', { method: 'POST', body: { workspaceId: wsA, orderId: oid, adapter: 'simulated' }, cookie: hpA });
    ok('إنشاء شحنة عبر adapter محلي', ship.status === 201 && ship.data.shipment.adapter === 'simulated' && ship.data.status === 'shipment_created', JSON.stringify(ship.data));
    const badAdapter = await api('/api/platform/shipments', { method: 'POST', body: { workspaceId: wsA, orderId: oid, adapter: 'evil-http' }, cookie: hpA });
    ok('adapter غير مسجّل مرفوض', badAdapter.status === 400);
    const st1 = await api('/api/platform/orders/' + oid + '/status', { method: 'POST', body: { status: 'shipped' }, cookie: hpA });
    ok('انتقال shipment_created→shipped', st1.status === 200 && st1.data.status === 'shipped');
    const st2 = await api('/api/platform/orders/' + oid + '/status', { method: 'POST', body: { status: 'in_transit' }, cookie: hpA });
    const st3 = await api('/api/platform/orders/' + oid + '/status', { method: 'POST', body: { status: 'delivered' }, cookie: hpA });
    ok('مسار الشحن الكامل حتى التسليم', st2.status === 200 && st3.status === 200 && st3.data.status === 'delivered');
    ok('لا إلغاء بعد التسليم', (await api('/api/platform/orders/' + oid + '/status', { method: 'POST', body: { status: 'cancelled' }, cookie: hpA })).status === 409);
    const ships = await api('/api/platform/shipments', { cookie: hpA });
    ok('سجل الشحنات يعرض المرجع', ships.status === 200 && ships.data.shipments.some(s => s.order_id === oid && s.external_ref.startsWith('SIM-')));

    console.log('[إعادة المخزون الذرية ومنع التكرار]');
    const ord2 = await api('/api/store/' + slug + '/orders', { method: 'POST', body: {
      items: [{ productId: pid, qty: 3 }], customer: 'زبون الإلغاء', phone: '0550102031',
      wilaya: 'الجزائر', commune: 'الجزائر الوسطى', idempotencyKey: 'm4-cancel-' + suffix
    } });
    const oid2 = ord2.data.orderId;
    const stockBefore = (await api('/api/merchant/products', { cookie: ckA })).data.products.find(x => x.id === pid).stock;
    ok('الخصم بعد طلبين', Number(stockBefore) === 1, 'stock=' + stockBefore);
    const cancel = await api('/api/platform/orders/' + oid2 + '/confirm', { method: 'POST', body: { decision: 'cancel', reason: 'تأكيد سلبي' }, cookie: hpG });
    ok('إلغاء من طابور التأكيد يعيد المخزون', cancel.status === 200 && cancel.data.status === 'cancelled' && cancel.data.restored === 3, JSON.stringify(cancel.data));
    const stockAfter = (await api('/api/merchant/products', { cookie: ckA })).data.products.find(x => x.id === pid).stock;
    ok('المخزون عاد بالضبط', Number(stockAfter) === 4, 'stock=' + stockAfter);
    const restockEvents = (await db.query(`SELECT 1 FROM order_events WHERE workspace_id=$1 AND order_id=$2 AND event_type='inventory_restored'`, [wsA, oid2])).rowCount;
    const restockMoves = (await db.query(`SELECT 1 FROM inventory_moves WHERE workspace_id=$1 AND order_id=$2 AND reason='cancel_return'`, [wsA, oid2])).rowCount;
    ok('حدث وحركة إعادة واحدة فقط', restockEvents === 1 && restockMoves === 1);
    ok('محاولة إلغاء/إرجاع ثانية مرفوضة', (await api('/api/platform/orders/' + oid2 + '/status', { method: 'POST', body: { status: 'returned' }, cookie: hpA })).status === 409);

    console.log('[حدود الباقات]');
    const paidPlan = await db.query("SELECT id FROM plans WHERE code='starter'");
    const pendingReq = await db.query('INSERT INTO subscription_requests(workspace_id,plan_id) VALUES($1,$2) RETURNING id', [wsA, paidPlan.rows[0].id]);
    const overview = await api('/api/platform/overview', { cookie: hpA });
    const requests = await api('/api/platform/subscription-requests', { cookie: hpA });
    ok('ملخص المنصة يعرض مؤشرات الاشتراك والطلبات', overview.status === 200 && Number.isInteger(overview.data.overview.workspaces) && overview.data.overview.pending_plan_requests > 0);
    ok('لوحة الإدارة تعرض طلب الاشتراك المعلق', requests.status === 200 && requests.data.requests.some(r => r.id === pendingReq.rows[0].id));
    const noReference = await api('/api/platform/subscription-requests/' + pendingReq.rows[0].id + '/approve', { method: 'POST', body: {}, cookie: hpA });
    ok('اعتماد باقة مدفوعة بلا مرجع مرفوض', noReference.status === 400);
    const approved = await api('/api/platform/subscription-requests/' + pendingReq.rows[0].id + '/approve', { method: 'POST', body: { reference: 'M4-REQUEST-' + suffix }, cookie: hpA });
    const duplicateApproval = await api('/api/platform/subscription-requests/' + pendingReq.rows[0].id + '/approve', { method: 'POST', body: { reference: 'M4-REQUEST-' + suffix }, cookie: hpA });
    ok('طلب الاشتراك يعتمد مرة واحدة مع تسجيل المرجع', approved.status === 200 && approved.data.plan === 'starter' && duplicateApproval.status === 409);
    const cancelledReq = await db.query('INSERT INTO subscription_requests(workspace_id,plan_id) VALUES($1,$2) RETURNING id', [wsB, paidPlan.rows[0].id]);
    const cancelled = await api('/api/platform/subscription-requests/' + cancelledReq.rows[0].id + '/cancel', { method: 'POST', body: {}, cookie: hpA });
    ok('الإدارة تستطيع رفض طلب الاشتراك المعلق', cancelled.status === 200);
    const publicReport = await api('/api/store/' + slug + '/report', { method: 'POST', body: { category: 'fraud', details: 'اختبار بلاغ يشتمل على تفاصيل كافية لمراجعة الحالة.' } });
    const reportList = await api('/api/platform/store-reports', { cookie: hpA });
    const ownerReportList = await api('/api/platform/store-reports?status=new', { cookie: hpO });
    const reportId = reportList.data.reports.find(r => r.submitted_slug === slug)?.id;
    const noPauseReason = await api('/api/platform/store-reports/' + reportId, { method: 'PATCH', body: { status: 'actioned', storeAction: 'pause' }, cookie: hpA });
    const paused = await api('/api/platform/store-reports/' + reportId, { method: 'PATCH', body: { status: 'actioned', storeAction: 'pause', note: 'إيقاف مؤقت لمراجعة البلاغ الموثق.' }, cookie: hpA });
    const merchantReply = await api('/api/merchant/store-reports/' + reportId + '/response', { method: 'POST', body: { response: 'نرفق توضيحاً كافياً لمراجعة البلاغ من قبل فريق المنصة.' }, cookie: ckA });
    const tenantLeak = await api('/api/merchant/store-reports/' + reportId + '/response', { method: 'POST', body: { response: 'محاولة عزل بين المساحات لا يجب أن تصل.' }, cookie: ckB });
    const pausedPublic = await api('/s/' + slug);
    const restored = await api('/api/platform/store-reports/' + reportId, { method: 'PATCH', body: { status: 'reviewing', storeAction: 'restore', note: 'انتهت المراجعة الأولية.' }, cookie: hpA });
    await api('/api/merchant/store', { method: 'PATCH', body: { published: true }, cookie: ckA });
    const republished = await api('/s/' + slug);
    ok('بلاغ عام محدود ومتاح للإدارة دون كشف هوية المبلّغ', publicReport.status === 201 && reportId && reportList.status === 200 && reportList.data.reports.some(r => r.id === reportId));
    ok('مالك المنصة يستطيع مراجعة البلاغات من مساحة المالك مع تصفية الحالة', ownerReportList.status === 200 && ownerReportList.data.reports.some(r => r.id === reportId));
    ok('الإيقاف المؤقت يتطلب سبباً ثم يمنع عرض المتجر', noPauseReason.status === 400 && paused.status === 200 && pausedPublic.status === 404);
    ok('رد التاجر معزول ويمكن استعادة النشر يدوياً', merchantReply.status === 200 && tenantLeak.status === 404 && restored.status === 200 && republished.status === 200);
    const slugB = 'm4b-' + suffix;
    await api('/api/merchant/store', { method: 'POST', body: { name: 'متجر B', slug: slugB, published: true }, cookie: ckB });
    const pB = await api('/api/merchant/products', { method: 'POST', body: { name: 'منتج B', price: 100, stock: 20 }, cookie: ckB });
    const pl = await db.query(`INSERT INTO plans(code,name,price_dzd,order_limit) VALUES ($1,'حد اختبار',0,1) RETURNING id`, ['qa1-' + suffix]);
    await db.query(
      `INSERT INTO subscriptions(workspace_id,plan_id,status,usage_count,usage_reset_at) VALUES ($1,$2,'active',0,date_trunc('month', now()))
       ON CONFLICT (workspace_id) DO UPDATE SET plan_id=EXCLUDED.plan_id, usage_count=0`,
      [wsB, pl.rows[0].id]
    );
    const mkOrder = n => api('/api/store/' + slugB + '/orders', { method: 'POST', body: {
      items: [{ productId: pB.data.product.id, qty: 1 }], customer: 'زبون ' + n, phone: '055010203' + n,
      wilaya: 'الجزائر', commune: 'الجزائر الوسطى', idempotencyKey: 'm4b-' + suffix + '-' + n
    } });
    ok('أول طلب ضمن حد الباقة', (await mkOrder(2)).status === 201);
    ok('ثاني طلب يتجاوز الحد → 429', (await mkOrder(3)).status === 429);
    const setFree = await api('/api/platform/workspaces/' + wsB + '/plan', { method: 'PATCH', body: { plan: 'free' }, cookie: hpA });
    ok('الإدارة تغيّر الباقة إلى مجانية بلا حد', setFree.status === 200);
    ok('الطلب يعمل بعد رفع الحد', (await mkOrder(4)).status === 201);
    await db.query('DELETE FROM plans WHERE id=$1', [pl.rows[0].id]);

    console.log('[التدقيق]');
    const au = await api('/api/platform/audit', { cookie: hpA });
    ok('سجل تدقيق المنصة يسجّل الأحداث', au.status === 200 && au.data.logs.some(l => l.action === 'platform.shipment_created') && au.data.logs.some(l => l.action === 'platform.plan_changed'));
    const badPasswordChange = await api('/api/platform/password/change', { method: 'POST', body: { currentPassword: 'wrong', newPassword: 'NewPlatformPassword987!' }, cookie: hpG });
    const weakPasswordChange = await api('/api/platform/password/change', { method: 'POST', body: { currentPassword: PASS, newPassword: 'short' }, cookie: hpG });
    const passwordChange = await api('/api/platform/password/change', { method: 'POST', body: { currentPassword: PASS, newPassword: 'NewPlatformPassword987!' }, cookie: hpG });
    const oldPlatformSession = await api('/api/platform/me', { cookie: hpG });
    const oldPasswordLogin = await api('/api/platform/login', { method: 'POST', body: { identifier: agentEmail, password: PASS } });
    const newPasswordLogin = await api('/api/platform/login', { method: 'POST', body: { identifier: agentEmail, password: 'NewPlatformPassword987!' } });
    ok('تغيير كلمة مرور المنصة يتحقق من الحالية، يفرض طولاً مناسباً، ويلغي كل الجلسات', badPasswordChange.status === 403 && weakPasswordChange.status === 400 && passwordChange.status === 200 && oldPlatformSession.status === 401);
    ok('كلمة المرور القديمة تتوقف والجديدة تسمح بالدخول', oldPasswordLogin.status === 401 && newPasswordLogin.status === 200);
    ok('لا أسرار في استجابات M4', !/password_hash|DATABASE_URL|hp_session|rnd_|ghp_/.test(JSON.stringify({ ...lA.data, ...q.data, ...ships.data, ...au.data, ...overview.data, ...requests.data })));
  } finally {
    for (const c of cookies) await api('/api/account/delete', { method: 'POST', cookie: c, body: {} });
    if (platformUsers.length) {
      const ids = platformUsers;
      await db.query('DELETE FROM platform_sessions WHERE user_id=ANY($1::uuid[])', [ids]);
      await db.query('DELETE FROM platform_roles WHERE user_id=ANY($1::uuid[])', [ids]);
      await db.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
    }
    await db.end();
  }
  console.log(`\nالنتيجة M4: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.stack || e.message); process.exitCode = 1; });
