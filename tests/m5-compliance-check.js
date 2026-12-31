/* M5: القياس، التحليلات والمصاريف، الخفة، الخصوصية، نظام التصميم،فحص الأسرار */
const fs = require('fs');
const path = require('path');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const ROOT = path.join(__dirname, '..');
const { Client } = require('../server/node_modules/pg');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'M5-Pass-' + suffix + '!';
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };
let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}
async function api(pathName, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + pathName, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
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
    console.log('M5 على:', BASE);
    console.log('[الخصوصية والخفة ونظام التصميم]');
    const priv = await api('/api/privacy');
    ok('سياسة الخصوصية والاحتفاظ متاحة', priv.status === 200 && /scrypt/.test(priv.data.summary) && priv.data.rights.export === 'GET /api/account/export' && priv.data.rights.delete === 'POST /api/account/delete');
    const home = await api('/');
    ok('صفحة التطبيق لا تُخزَّن مؤقتاً', (home.headers.get('cache-control') || '').includes('no-store'));
    ok('دلتا اللوحة تشمل مكونات التصميم وقياس الأداء', home.data.includes('/assets/components.css') && home.data.includes('/assets/metrics.js'));
    const css = await api('/assets/components.css');
    ok('مكونات مشتركة تغطي الحالات المطلوبة', css.status === 200 && ['hover', 'focus-visible', ':disabled', 'data-loading', 'aria-invalid', 'prefers-reduced-motion'].every(k => css.data.includes(k)));
    const tok = await api('/assets/tokens.css');
    const tjson = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'TOKENS.json'), 'utf8'));
    ok('tokens.css مطابق لمصدر TOKENS.json', tok.status === 200 && tjson.color.storeDefaults['--color-primary'] === '#1F5D50' && tok.data.includes('--color-primary: #1F5D50') && tok.data.includes('--touch: 44px'));
    const a1 = await api('/assets/tokens.css');
    const a2 = await api('/assets/tokens.css', { headers: { 'If-None-Match': a1.headers.get('etag') } });
    ok('أصول ثابتة بـ ETag/304 وتخزين مؤقت', a1.status === 200 && (a1.headers.get('cache-control') || '').includes('max-age=3600') && a2.status === 304);

    console.log('[قياس الأداء بلا بيانات شخصية]');
    ok('رفض مقياس غير معروف', (await api('/api/metrics/cwv', { method: 'POST', body: { metric: 'X', value: 1, path: '/' } })).status === 400);
    ok('رفض قيمة خارج النطاق', (await api('/api/metrics/cwv', { method: 'POST', body: { metric: 'LCP', value: 999999, path: '/' } })).status === 400);
    ok('رفض مسار غير مسموح', (await api('/api/metrics/cwv', { method: 'POST', body: { metric: 'LCP', value: 100, path: '/api/auth/me' } })).status === 400);
    for (const [metric, value, pathVal] of [['LCP', 1200, '/'], ['LCP', 1800, '/'], ['LCP', 2400, '/'], ['CLS', 0.02, '/s/demo'], ['TTFB', 95, '/']]) {
      const res = await api('/api/metrics/cwv', { method: 'POST', body: { metric, value, path: pathVal } });
      ok('تسجيل ' + metric + '=' + value, res.status === 201, JSON.stringify(res.data));
    }
    const { hashPassword } = require('../server/auth');
    const adMail = 'm5adm-' + suffix + '@example.test';
    const agMail = 'm5agt-' + suffix + '@example.test';
    const hash = hashPassword(PASS);
    for (const [email, role] of [[adMail, 'platform_admin'], [agMail, 'confirmation_agent']]) {
      const u = await db.query('INSERT INTO users(email,password_hash,status) VALUES ($1,$2,\'active\') RETURNING id', [email, hash]);
      await db.query('INSERT INTO platform_roles(user_id,role) VALUES ($1,$2)', [u.rows[0].id, role]);
      platformUsers.push(u.rows[0].id);
    }
    const lA = await api('/api/platform/login', { method: 'POST', body: { identifier: adMail, password: PASS } });
    const hpA = 'hp_session=' + lA.cookie;
    const lG = await api('/api/platform/login', { method: 'POST', body: { identifier: agMail, password: PASS } });
    const hpG = 'hp_session=' + lG.cookie;
    const met = await api('/api/platform/metrics?metric=LCP', { cookie: hpA });
    ok('تجميع p75 لمؤشر LCP', met.status === 200 && met.data.count >= 3 && met.data.p75 === 2400 && met.data.byPath['/'], JSON.stringify(met.data));
    ok('موظف التأكيد لا يقرأ القياسات', (await api('/api/platform/metrics', { cookie: hpG })).status === 403);
    const comp = await api('/api/platform/compliance', { cookie: hpA });
    ok('تقرير الامتثال يفحص الترحيلات والجلسات', comp.status === 200 && comp.data.migrations.length >= 4 && comp.data.appendOnly.audit_logs && comp.data.tablesCovered === require('../server/db/tables').length);

    console.log('[التحليلات والمصاريف]');
    const regA = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm5a-' + suffix + '@example.test', password: PASS, shopName: 'متجر A' } });
    const ckA = 'og_session=' + regA.cookie; cookies.push(ckA);
    const wsA = (await api('/api/auth/me', { cookie: ckA })).data.workspaceId;
    const regB = await api('/api/auth/register', { method: 'POST', body: { identifier: 'm5b-' + suffix + '@example.test', password: PASS, shopName: 'متجر B' } });
    const ckB = 'og_session=' + regB.cookie; cookies.push(ckB);
    const slug = 'm5-' + suffix;
    await api('/api/merchant/store', { method: 'POST', body: { name: 'متجر M5', slug, published: true }, cookie: ckA });
    const pr = await api('/api/merchant/products', { method: 'POST', body: { name: 'منتج M5', price: 1000, stock: 20 }, cookie: ckA });
    const pid = pr.data.product.id;
    const mk = async n => {
      const r = await api('/api/store/' + slug + '/orders', { method: 'POST', body: {
        items: [{ productId: pid, qty: 1 }], customer: 'زبون ' + n, phone: '05501020' + n + '0',
        wilaya: 'الجزائر', commune: 'الجزائر الوسطى', idempotencyKey: 'm5-' + suffix + '-' + n
      } });
      ok('إنشاء طلب ' + n, r.status === 201 && !!r.data.orderId, JSON.stringify(r.data));
      return r.data.orderId;
    };
    const o1 = await mk(2), o2 = await mk(3), o3 = await mk(4);
    // o1 → delivered، o2 → confirmed، o3 → cancelled عبر طابور التأكيد ثم آلة الحالات
    const c1 = await api('/api/platform/orders/' + o1 + '/confirm', { method: 'POST', body: { decision: 'confirm' }, cookie: hpG });
    const c2 = await api('/api/platform/orders/' + o2 + '/confirm', { method: 'POST', body: { decision: 'confirm' }, cookie: hpG });
    const c3 = await api('/api/platform/orders/' + o3 + '/confirm', { method: 'POST', body: { decision: 'cancel', reason: 'اختبار' }, cookie: hpG });
    ok('تأكيد/إلغاء الطلبات الثلاثة', c1.data.status === 'confirmed' && c2.data.status === 'confirmed' && c3.data.status === 'cancelled');
    const s1 = await api('/api/platform/orders/' + o1 + '/status', { method: 'POST', body: { status: 'shipped' }, cookie: hpA });
    const d1 = await api('/api/platform/orders/' + o1 + '/status', { method: 'POST', body: { status: 'delivered' }, cookie: hpA });
    ok('شحن وتسليم الطلب الأول', s1.status === 200 && d1.status === 200 && d1.data.status === 'delivered');
    const exp = await api('/api/merchant/expenses', { method: 'POST', body: { kind: 'shipping', amount: 300, note: 'توصيل' }, cookie: ckA });
    ok('تسجيل مصروف', exp.status === 201 && exp.data.expense.amount === '300', JSON.stringify(exp.data));
    ok('نوع مصروف غير صالح مرفوض', (await api('/api/merchant/expenses', { method: 'POST', body: { kind: 'bogus', amount: 1 }, cookie: ckA })).status === 400);
    ok('B لا يرى مصروف A', (await api('/api/merchant/expenses', { cookie: ckB })).data.expenses.length === 0);
    ok('B لا يحذف مصروف A', (await api('/api/merchant/expenses/' + exp.data.expense.id, { method: 'DELETE', cookie: ckB })).status === 404);
    const an = await api('/api/merchant/analytics', { cookie: ckA });
    const a = an.data;
    ok('فصل الإيرادات المؤكدة عن المبيعات المسلَّمة', an.status === 200 && a.totals.confirmedRevenue === 3400 && a.totals.deliveredSales === 1700, JSON.stringify(a.totals));
    ok('صافي الربح تقديري وغير نهائي', a.netProfitComplete === false && /تقدير/.test(a.netProfitNote) && a.netProfitEstimate === 1700 - 300, JSON.stringify({ est: a.netProfitEstimate, complete: a.netProfitComplete }));
    ok('نسب التأكيد والتسليم والإرجاع محسوبة', a.rates.confirmation != null && a.rates.delivery === 0.5 && a.rates.return === 0, JSON.stringify(a.rates));
    ok('تقرير المنتجات والمصادر', a.byProduct.length === 1 && a.byProduct[0].qty === 3 && a.bySource.length >= 1);
    const filt = await api('/api/merchant/analytics?status=delivered', { cookie: ckA });
    ok('تصفية حسب الحالة', filt.data.totals.ordersCount === 1 && filt.data.totals.deliveredSales === 1700);
    ok('تصفية تاريخ غير صالحة مرفوضة', (await api('/api/merchant/analytics?from=bad', { cookie: ckA })).status === 400);
    ok('حذف مصروف (owner)', (await api('/api/merchant/expenses/' + exp.data.expense.id, { method: 'DELETE', cookie: ckA })).status === 200);

    console.log('[فحص الأسرار والامتثال]');
    let scanned = 0, leaked = [];
    const walk = d => {
      for (const name of fs.readdirSync(d, { withFileTypes: true })) {
        const fp = path.join(d, name.name);
        if (name.isDirectory()) { if (!['node_modules', 'dev-db', 'backups', 'docs'].includes(name.name)) walk(fp); continue; }
        if (!/\.(js|css|html|json|sql)$/.test(name.name)) continue;
        scanned++;
        const txt = fs.readFileSync(fp, 'utf8');
        if (/ghp_[A-Za-z0-9]{20,}|rnd_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{20,}/.test(txt)) leaked.push(path.relative(ROOT, fp));
      }
    };
    for (const d of ['server', 'views']) walk(path.join(ROOT, d));
    ok('لا مفاتيح سرية في ملفات التطبيق (' + scanned + ' ملفاً)', leaked.length === 0, leaked.join(', '));
    const dash = fs.readFileSync(path.join(ROOT, 'views', 'dashboard-delta.js'), 'utf8');
    ok('تبويب التقارير ومصدر التحليلات في دلتا اللوحة', dash.includes("['reports'") && dash.includes('/api/merchant/analytics') && dash.includes('تقديري'));
    const storeHtml = (await api('/s/' + slug)).data;
    ok('صفحة المتجر العامة لا تحمّل لوحة التاجر أو الإدارة', storeHtml.includes('/assets/metrics.js') && storeHtml.includes('/api/privacy') && !storeHtml.includes('/assets/dashboard.js') && !storeHtml.includes('hp_session'));
    const audit = await api('/api/audit', { cookie: ckA });
    ok('سجل التدقيق يسجّل المصاريف', audit.status === 200 && audit.data.logs.some(l => l.action === 'expense.created'));
  } finally {
    for (const c of cookies) await api('/api/account/delete', { method: 'POST', cookie: c, body: {} });
    if (platformUsers.length) {
      await db.query('DELETE FROM platform_sessions WHERE user_id=ANY($1::uuid[])', [platformUsers]);
      await db.query('DELETE FROM platform_roles WHERE user_id=ANY($1::uuid[])', [platformUsers]);
      await db.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [platformUsers]);
    }
    await db.query('DELETE FROM perf_metrics');
    await db.end();
  }
  console.log(`\nالنتيجة M5: ${pass} ناجح / ${fail} فاشل`);
  if (fail) process.exitCode = 1;
})().catch(e => { console.error('ERR', e.stack || e.message); process.exitCode = 1; });
