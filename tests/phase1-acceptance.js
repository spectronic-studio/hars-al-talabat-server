/* اختبارات قبول المرحلة 1 — تعمل على أي نسخة خادم حقيقية (BASE_URL)
   تشغيل: BASE_URL=http://127.0.0.1:8789 node tests/phase1-acceptance.js
   تُنشئ حسابات اختبار مستقلة وتحذفها في النهاية عبر /api/account/delete. */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8789').replace(/\/$/, '');
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PASS = 'Test-Pass-' + suffix + '!';

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, detail ? '— ' + detail : ''); }
}
function cookieOf(r) {
  const raw = r.headers.get('set-cookie') || '';
  const m = raw.match(/og_session=([a-f0-9]{64})/);
  return m ? { token: m[1], raw } : { token: '', raw };
}
async function api(path, { method = 'GET', body, cookie = '', headers = {}, ...extraHeaders } = {}) {
  const h = { ...headers, ...extraHeaders };
  if (!h['X-Forwarded-For']) h['X-Forwarded-For'] = '198.51.100.240';
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
  let data = null;
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('application/json')) { try { data = await r.json(); } catch (_) {} }
  else { data = await r.text(); }
  return { status: r.status, data, headers: r.headers, cookie: cookieOf(r) };
}
async function req(method, path, body, cookie, extra = {}) {
  return api(path, { method, body, cookie, ...extra });
}

(async () => {
  console.log('اختبارات القبول على:', BASE);
  const created = [];

  // 1) التسجيل والدخول والجلسة
  console.log('\n[1] التسجيل / الدخول / الجلسة');
  const identA = 'a-' + suffix + '@example.test';
  const regA = await req('POST', '/api/auth/register', { identifier: identA, password: PASS, shopName: 'متجر أ' });
  ok('إنشاء حساب + متجر', regA.status === 201 && regA.data?.workspaceId, JSON.stringify(regA.data));
  const ckA = 'og_session=' + regA.cookie.token;
  created.push({ cookie: ckA, identifier: identA });
  ok('كوكي HttpOnly + SameSite=Lax', /HttpOnly/i.test(regA.cookie.raw) && /SameSite=Lax/i.test(regA.cookie.raw), regA.cookie.raw);
  const meA = await req('GET', '/api/auth/me', undefined, ckA);
  ok('/api/me يعيد المستخدم والمتجر', meA.status === 200 && meA.data?.role === 'owner' && !!meA.data?.publicKey);
  const pubA = meA.data.publicKey;
  const wsA = meA.data.workspaceId;
  const outA = await req('POST', '/api/auth/logout', {}, ckA);
  ok('تسجيل الخروج', outA.status === 200);
  ok('/api/me يفشل بعد الخروج', (await req('GET', '/api/auth/me', undefined, ckA)).status === 401);
  const loginA = await req('POST', '/api/auth/login', { identifier: identA, password: PASS });
  ok('تسجيل الدخول الصحيح', loginA.status === 200 && !!loginA.cookie.token);
  const ckA2 = 'og_session=' + loginA.cookie.token;
  created.push({ cookie: ckA2, identifier: identA });
  const badLogin = await req('POST', '/api/auth/login', { identifier: identA, password: 'wrong-password-123' });
  ok('كلمة مرور خاطئة مرفوضة', badLogin.status === 401);

  // 2) الأدوار
  console.log('\n[2] إنشاء متجر جديد والأدوار');
  const identB = 'b-' + suffix + '@example.test';
  const regB = await req('POST', '/api/auth/register', { identifier: identB, password: PASS, shopName: 'متجر ب' });
  ok('حساب ثانٍ', regB.status === 201);
  const ckB = 'og_session=' + regB.cookie.token;
  created.push({ cookie: ckB, identifier: identB });
  const meB = await req('GET', '/api/auth/me', undefined, ckB);
  const wsB = meB.data.workspaceId, pubB = meB.data.publicKey;

  const identS = 's-' + suffix + '@example.test';
  const regS = await req('POST', '/api/auth/register', { identifier: identS, password: PASS, shopName: 'موظف' });
  const ckS = 'og_session=' + regS.cookie.token;
  created.push({ cookie: ckS, identifier: identS });
  const addS = await req('POST', `/api/workspaces/${wsA}/members`, { identifier: identS, role: 'staff' }, ckA2);
  ok('إضافة موظف بدور staff', addS.status === 201, JSON.stringify(addS.data));
  const meS = await req('GET', '/api/auth/me', undefined, ckS);
  ok('الموظف يرى دوره', meS.data?.role === 'staff');
  const staffState = await req('GET', '/api/state', undefined, ckS);
  ok('staff يقرأ متجره', staffState.status === 200);
  ok('staff لا يضيف أعضاء', (await req('POST', `/api/workspaces/${wsA}/members`, { identifier: identB, role: 'owner' }, ckS)).status === 403);
  ok('staff لا يصل إلى سجل العمليات', (await req('GET', '/api/audit', undefined, ckS)).status === 403);

  const identR = 'r-' + suffix + '@example.test';
  const regR = await req('POST', '/api/auth/register', { identifier: identR, password: PASS, shopName: 'قارئ' });
  const ckR = 'og_session=' + regR.cookie.token;
  created.push({ cookie: ckR, identifier: identR });
  await req('POST', `/api/workspaces/${wsA}/members`, { identifier: identR, role: 'readonly' }, ckA2);
  ok('readonly لا يكتب', (await req('POST', '/api/state', { baseRev: 0, state: { settings: {}, orders: [] } }, ckR)).status === 403);

  // 3) عزل المتاجر
  console.log('\n[3] عزل المتاجر');
  ok('A لا يقرأ B عبر x-workspace-id', (await req('GET', '/api/state', undefined, ckA2, { 'x-workspace-id': wsB })).status === 403);
  ok('A لا يكتب B عبر x-workspace-id', (await req('POST', '/api/state', { baseRev: 0, state: { settings: {}, orders: [] } }, ckA2, { 'x-workspace-id': wsB })).status === 403);
  ok('A لا يضيف عضواً إلى B', (await req('POST', `/api/workspaces/${wsB}/members`, { identifier: identR, role: 'staff' }, ckA2)).status === 403);
  ok('publicKey لا يمنح قراءة /api/state', (await req('GET', '/api/state?key=' + pubA)).status === 401);
  ok('publicKey لا يمنح قراءة /api/state (مع جلسة)', (await req('GET', '/api/state?key=' + pubB, undefined, ckA2)).status === 200 && (await req('GET', '/api/state', undefined, ckA2)).data.publicKey === pubA);
  // مالك في A وقارئ فقط في B: لا يكتب في B عبر تبديل مساحة العمل
  const addAtoB = await req('POST', `/api/workspaces/${wsB}/members`, { identifier: identA, role: 'readonly' }, ckB);
  ok('إضافة مالك A كقارئ في B', addAtoB.status === 201, JSON.stringify(addAtoB.data));
  ok('قارئ في B لا يكتب رغم ملكيته لـ A', (await req('POST', '/api/state', { baseRev: 0, state: { settings: {}, orders: [] } }, ckA2, { 'x-workspace-id': wsB })).status === 403);
  ok('قارئ في B يقرأ فقط', (await req('GET', '/api/state', undefined, ckA2, { 'x-workspace-id': wsB })).status === 200);

  // 7) المسارات العامة ودورة الطلب
  console.log('\n[7] المسارات العامة /o/ و /c/');
  const op = await req('GET', '/o/' + pubA);
  ok('صفحة /o/:publicKey تعمل', op.status === 200 && typeof op.data === 'string' && op.data.includes('/api/public-order'));
  const po = await req('POST', '/api/public-order', {
    key: pubA, customer: 'زبون تجريبي', phone: '0550000001', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', qty: 2, notes: 'اختبار'
  });
  ok('إنشاء طلب عام', po.status === 201 && po.data?.confirmToken, JSON.stringify(po.data));
  const token = po.data.confirmToken;
  const cp = await req('GET', '/c/' + token);
  ok('صفحة /c/:token تعمل', cp.status === 200 && cp.data.includes(token));
  const dup = await req('POST', '/api/public-order', {
    key: pubA, customer: 'زبون تجريبي', phone: '0550000001', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', qty: 1
  });
  ok('منع تكرار طلب نشط بنفس الهاتف', dup.status === 409);
  ok('المفتاح الخاص مرفوض في /api/public-order', (await req('POST', '/api/public-order', {
    key: '0123456789abcdef0123456789abcdef', customer: 'x', phone: '0550000002', wilaya: 'الجزائر', commune: 'الجزائر'
  })).status === 404);
  const xss = await req('GET', '/o/' + pubA + '?src=' + encodeURIComponent('</script><img src=x onerror=alert(1)>'));
  ok('تهريب src يمنع كسر وسم script', xss.status === 200 && !xss.data.includes('</script><img') && xss.data.includes('\\u003c/script\\u003e'));

  // 4) دورة الطلبات من اللوحة
  console.log('\n[4] دورة الطلبات وتعديلها');
  const st0 = await req('GET', '/api/state', undefined, ckA2);
  ok('الطلب العام يظهر في اللوحة', st0.data.state.orders.length === 1);
  const orders = st0.data.state.orders;
  orders[0].status = 'shipped';
  orders[0].tracking = 'TRACK-123';
  const push = await req('POST', '/api/state', { baseRev: st0.data.rev, state: st0.data.state }, ckA2);
  ok('حفظ تعديل الطلب', push.status === 200 && push.data.rev > st0.data.rev, JSON.stringify(push.data));
  const st1 = await req('GET', '/api/state', undefined, ckA2);
  ok('بقاء confirmToken بعد التعديل', st1.data.state.orders[0].confirmToken === token);
  ok('حفظ حالة الشحن والتتبّع', st1.data.state.orders[0].status === 'shipped' && st1.data.state.orders[0].tracking === 'TRACK-123');
  const conflict = await req('POST', '/api/state', { baseRev: st0.data.rev, state: st1.data.state }, ckA2);
  ok('رفض الكتابة بـ rev قديم (409)', conflict.status === 409);
  const audit = await req('GET', '/api/audit', undefined, ckA2);
  const actions = new Set((audit.data.logs || []).map(l => l.action));
  ok('سجل العمليات يسجّل الأحداث', audit.status === 200 && actions.has('state.saved'));
  ok('سجل العمليات: إنشاء/تعديل/تغيير حالة الطلب',
    actions.has('order.created') && actions.has('order.updated') && actions.has('order.status_changed'));

  // تأكيد طلب جديد من الزبون
  const po2 = await req('POST', '/api/public-order', {
    key: pubA, customer: 'زبون ثانٍ', phone: '0550000003', wilaya: 'وهران', commune: 'وهران', qty: 1
  });
  ok('طلب ثانٍ للاختبار', po2.status === 201);
  const conf = await req('POST', '/api/confirm/' + po2.data.confirmToken, { decision: 'confirmed' });
  ok('تأكيد الزبون عبر API', conf.status === 200 && conf.data.ok);
  const st2 = await req('GET', '/api/state', undefined, ckA2);
  const o2 = st2.data.state.orders.find(o => o.confirmToken === po2.data.confirmToken);
  ok('انعكاس التأكيد على اللوحة', o2?.confirmDecision === 'confirmed' && o2?.status === 'confirmed');
  const confAgain = await req('POST', '/api/confirm/' + po2.data.confirmToken, { decision: 'declined' });
  ok('لا تغيير لقرار مكرر', confAgain.status === 200 && !!confAgain.data.alreadyDecided);

  // حذف طلب من اللوحة (قبول 4: إضافة / تعديل / حذف)
  const stDel = await req('GET', '/api/state', undefined, ckA2);
  const keep = stDel.data.state.orders.filter(o => o.confirmToken !== po2.data.confirmToken);
  const delOrder = await req('POST', '/api/state', { baseRev: stDel.data.rev, state: { ...stDel.data.state, orders: keep } }, ckA2);
  ok('حذف طلب من اللوحة', delOrder.status === 200 && (await req('GET', '/api/state', undefined, ckA2)).data.state.orders.length === keep.length);
  const auditDel = await req('GET', '/api/audit', undefined, ckA2);
  ok('سجل العمليات يسجّل حذف الطلب', (auditDel.data.logs || []).some(l => l.action === 'order.deleted'));

  // 10) الأمان
  console.log('\n[10] الأمان والترويسات');
  ok('CSP و X-Frame-Options', (st2.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'") && st2.headers.get('x-frame-options') === 'DENY');
  const head = await fetch(BASE + '/', { method: 'HEAD' });
  ok('HEAD / يعيد 200', head.status === 200 && !!head.headers.get('content-security-policy'));
  ok('رفض Origin خارجي', (await req('POST', '/api/state', { state: st2.data.state }, ckA2, { Origin: 'https://evil.example' })).status === 403);
  const spoofOk = await req('POST', '/api/public-order', {
    key: pubB, customer: 'تجربة حد', phone: '0550000099', wilaya: 'الجزائر', commune: 'الجزائر'
  }, '', { 'X-Forwarded-For': '1.2.3.4, 9.9.9.9' });
  ok('تزوير أول XFF لا يكسر حد الطلبات', spoofOk.status === 201 || spoofOk.status === 409);
  const html = await req('GET', '/');
  ok('الواجهة لا تحتوي أسراراً أو مفاتيح قديمة',
    !/DATABASE_URL|password_hash|scrypt\$|orderguard_shop_key/.test(html.data));
  const csp = html.headers.get('content-security-policy') || '';
  const scriptPolicy = csp.match(/script-src ([^;]+)/)?.[1] || '';
  const nonce = scriptPolicy.match(/'nonce-([^']+)'/)?.[1] || '';
  const inlineScripts = [...html.data.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>/gi)].map(m => m[0]);
  ok('CSP يفرض nonce على كل سكربت داخلي ويلغي unsafe-inline للسكريبت', !!nonce && !scriptPolicy.includes('unsafe-inline') && inlineScripts.length > 0 && inlineScripts.every(tag => tag.includes(`nonce="${nonce}"`)));
  ok('استجابة /api/state لا تسرب هاش كلمة المرور',
    !/password_hash|scrypt\$|DATABASE_URL/.test(JSON.stringify(st2.data)));

  // 9) حذف الحساب
  console.log('\n[9] حذف الحساب والبيانات');
  const delB = await req('POST', '/api/account/delete', { password: PASS }, ckB);
  ok('حذف حساب B', delB.status === 200);
  ok('بعد الحذف: /o/ مرفوض', (await req('GET', '/o/' + pubB)).status === 404);
  ok('بعد الحذف: /api/me مرفوض', (await req('GET', '/api/auth/me', undefined, ckB)).status === 401);
  // حذف حساب موظف لا يُدمّر متجر صاحب العمل المشترك
  const beforeStaffDel = await req('GET', '/api/state', undefined, ckA2);
  const delS = await req('POST', '/api/account/delete', { password: PASS }, ckS);
  ok('حذف حساب الموظف', delS.status === 200, JSON.stringify(delS.data));
  const afterStaffDel = await req('GET', '/api/state', undefined, ckA2);
  ok('حذف الموظف لم يمسح طلبات متجر المالك', afterStaffDel.status === 200 && afterStaffDel.data.state.orders.length === beforeStaffDel.data.state.orders.length);
  const membersAfter = await req('GET', `/api/workspaces/${wsA}/members`, undefined, ckA2);
  ok('أُزيلت عضوية الموظف فقط', membersAfter.status === 200 && !membersAfter.data.members.some(m => m.email === identS));

  // 11) إدارة الجلسات والصلاحيات الدقيقة
  console.log('\n[11] إنهاء الجلسات والصلاحيات الدقيقة');
  const loginA2 = await req('POST', '/api/auth/login', { identifier: identA, password: PASS });
  const ckA3 = 'og_session=' + loginA2.cookie.token;
  created.push({ cookie: ckA3, identifier: identA });
  const sess = await req('GET', '/api/auth/sessions', undefined, ckA3);
  ok('قائمة الجلسات بلا رموز', sess.status === 200 && sess.data.sessions.length >= 2 && !/token_hash/.test(JSON.stringify(sess.data)));
  const older = sess.data.sessions.find(s => s.id !== sess.data.currentSessionId);
  const revOne = await req('POST', '/api/auth/sessions/revoke', { sessionId: older.id }, ckA3);
  ok('إنهاء جلسة محددة', revOne.status === 200 && (await req('GET', '/api/auth/me', undefined, ckA2)).status === 401);
  ok('الجلسة الأخرى ما زالت صالحة', (await req('GET', '/api/auth/me', undefined, ckA3)).status === 200);
  const revAll = await req('POST', '/api/auth/sessions/revoke', { all: true }, ckA3);
  ok('إنهاء كل الجلسات', revAll.status === 200 && (await req('GET', '/api/auth/me', undefined, ckA3)).status === 401);
  const loginA3 = await req('POST', '/api/auth/login', { identifier: identA, password: PASS });
  const ckA4 = 'og_session=' + loginA3.cookie.token;
  created.push({ cookie: ckA4, identifier: identA });

  // موظف بصلاحيات محددة يمنحها المالك
  const identP = 'p-' + suffix + '@example.test';
  const regP = await req('POST', '/api/auth/register', { identifier: identP, password: PASS, shopName: 'موظف صلاحيات' });
  const ckP = 'og_session=' + regP.cookie.token;
  created.push({ cookie: ckP, identifier: identP });
  const addP = await req('POST', `/api/workspaces/${wsA}/members`, {
    identifier: identP, role: 'staff', permissions: { 'audit:read': true, 'orders:delete': true, 'orders:write': false }
  }, ckA4);
  ok('إضافة موظف بصلاحيات محددة', addP.status === 201, JSON.stringify(addP.data));
  const meP = await req('GET', '/api/auth/me', undefined, ckP, { 'x-workspace-id': wsA });
  ok('الصلاحيات الفعّالة تعكس ما منحه المالك',
    meP.data?.permissions?.['audit:read'] === true && meP.data?.permissions?.['orders:write'] === false);
  ok('موظف منح audit:read يقرأ السجل', (await req('GET', '/api/audit', undefined, ckP)).status === 200);
  ok('موظف منع orders:write لا يكتب', (await req('POST', '/api/state', { state: { settings: {}, orders: [] } }, ckP)).status === 403);
  const patchP = await req('PATCH', `/api/workspaces/${wsA}/members`, {
    userId: meP.data.user.id, role: 'staff', permissions: { 'orders:write': true, 'settings:write': true, 'audit:read': false }
  }, ckA4);
  ok('تغيير صلاحيات عضو', patchP.status === 200, JSON.stringify(patchP.data));
  const stP = await req('GET', '/api/state', undefined, ckP);
  ok('بعد المنح يكتب الموظف', stP.status === 200 && (await req('POST', '/api/state', { baseRev: stP.data.rev, state: stP.data.state }, ckP)).status === 200);
  ok('بعد السحب لا يقرأ السجل', (await req('GET', '/api/audit', undefined, ckP)).status === 403);
  const auditPerm = await req('GET', '/api/audit', undefined, ckA4);
  ok('سجل العمليات يسجّل تغيير صلاحيات العضو', (auditPerm.data.logs || []).some(l => l.action === 'member.role_changed'));
  const identRO2 = 'ro2-' + suffix + '@example.test';
  const regRO2 = await req('POST', '/api/auth/register', { identifier: identRO2, password: PASS, shopName: 'قارئ 2' });
  const ckRO2 = 'og_session=' + regRO2.cookie.token;
  created.push({ cookie: ckRO2, identifier: identRO2 });
  await req('POST', `/api/workspaces/${wsA}/members`, {
    identifier: identRO2, role: 'readonly', permissions: { 'orders:write': true }
  }, ckA4);
  const meRO2 = await req('GET', '/api/auth/me', undefined, ckRO2, { 'x-workspace-id': wsA });
  ok('لا يمكن منح readonly صلاحية كتابة (الدور سقف)', meRO2.data?.permissions?.['orders:write'] === false);

  // قفل الملكية: لا تُزال آخر عضوية owner حتى مع محاولة حذف المالك نفسه.
  const memberRows = await req('GET', `/api/workspaces/${wsA}/members`, undefined, ckA4);
  const secondOwnerId = memberRows.data.members.find(m => m.email === identR)?.id;
  const makeSecondOwner = await req('PATCH', `/api/workspaces/${wsA}/members`, { userId: secondOwnerId, role: 'owner' }, ckA4);
  const removeSelfWithSuccessor = await req('DELETE', `/api/workspaces/${wsA}/members`, { userId: meA.data.user.id }, ckA4);
  const rejectLastOwnerRemoval = await req('DELETE', `/api/workspaces/${wsA}/members`, { userId: secondOwnerId }, ckR);
  const ownerList = await req('GET', `/api/workspaces/${wsA}/members`, undefined, ckR);
  ok('تغيير المالكين يحافظ على مالك واحد على الأقل', makeSecondOwner.status === 200 && removeSelfWithSuccessor.status === 200 &&
    rejectLastOwnerRemoval.status === 400 && ownerList.status === 200 && ownerList.data.members.filter(m => m.role === 'owner').length === 1,
    JSON.stringify({ promote: makeSecondOwner.status, selfRemove: removeSelfWithSuccessor.status, finalRemove: rejectLastOwnerRemoval.status }));

  // تنظيف كل حسابات الاختبار حتى لا تبقى بيانات اختبار على الخادم
  for (const c of created) {
    try { await req('POST', '/api/account/delete', { password: PASS }, c.cookie); } catch (_) {}
  }
  console.log(`\nالنتيجة: ${pass} ناجح / ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(err => { console.error('خطأ غير متوقع:', err); process.exit(1); });
