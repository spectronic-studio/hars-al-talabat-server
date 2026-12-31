/* تشغيل HARES M4: أدوار المنصة المنفصلة تماماً عن workspace_members (كوكie hp_session مستقلة) */
const crypto = require('crypto');
const mw = require('../middleware');
const auth = require('../auth');
const pd = require('../db/platform-data');
const state = require('../db/order-state');
const { query, withTx } = require('../db/pool');
const subs = require('../db/subscriptions');
const templateAccess = require('../db/template-access');
const accountSecurity = require('../security/account-security');
const platformOwner = require('../db/platform-owner');

const ipHashOf = req => crypto.createHash('sha256').update(mw.clientIp(req)).digest('hex');

async function gate(req, res, role = 'confirmation_agent') {
  if (!mw.originOk(req)) { mw.json(res, 403, { ok: false, error: 'origin blocked' }); return null; }
  const s = await pd.getPlatformSession(req);
  if (!s) { mw.json(res, 401, { ok: false, error: 'platform unauthorized' }); return null; }
  if (role === 'platform_admin' && !['platform_admin','platform_owner'].includes(s.role)) {
    mw.json(res, 403, { ok: false, error: 'platform forbidden' }); return null;
  }
  return s;
}
async function ownerGate(req, res) {
  const s = await gate(req, res);
  if (!s) return null;
  if (s.role !== 'platform_owner') { mw.json(res, 403, { ok: false, error: 'platform owner required' }); return null; }
  return s;
}

async function handle(req, res, p, url) {
  if (!p.startsWith('/api/platform/')) return false;
  const M = req.method;

  if (p === '/api/platform/owner/summary' && M === 'GET') {
    const s = await ownerGate(req, res); if (!s) return;
    await mw.audit(null, s.user_id, 'platform.owner.summary_viewed', req, {});
    return mw.json(res, 200, { ok: true, summary: await platformOwner.summary() });
  }
  if (p === '/api/platform/owner/accounts' && M === 'GET') {
    const s = await ownerGate(req, res); if (!s) return;
    return mw.json(res, 200, { ok: true, accounts: await platformOwner.listAccounts() });
  }
  if (p === '/api/platform/owner/accounts' && M === 'POST') {
    const s = await ownerGate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    try {
      const account = await platformOwner.createAccount(await mw.readBody(req, 8192), s.user_id);
      await mw.audit(null, s.user_id, 'platform.owner.account_created', req, { role: account.role }, 'platform_account', account.id);
      return mw.json(res, 201, { ok: true, account });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  const ownerAccount = p.match(/^\/api\/platform\/owner\/accounts\/([0-9a-f-]{36})$/i);
  if (ownerAccount && M === 'PATCH') {
    const s = await ownerGate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    try {
      const result = await platformOwner.updateAccount(ownerAccount[1], (await mw.readBody(req, 4096)).role);
      await mw.audit(null, s.user_id, 'platform.owner.account_role_changed', req, { role: result.role }, 'platform_account', ownerAccount[1]);
      return mw.json(res, 200, { ok: true, account: result });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  const ownerWorkspaceStatus = p.match(/^\/api\/platform\/owner\/workspaces\/([0-9a-f-]{36})\/status$/i);
  if (ownerWorkspaceStatus && M === 'PATCH') {
    const s = await ownerGate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    try {
      const body = await mw.readBody(req, 4096);
      const result = await platformOwner.setWorkspaceStatus(ownerWorkspaceStatus[1], body.action, body.reason, s.user_id);
      await mw.audit(ownerWorkspaceStatus[1], s.user_id, 'platform.owner.workspace_status_changed', req, { action: body.action }, 'workspace', ownerWorkspaceStatus[1]);
      return mw.json(res, 200, { ok: true, ...result });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  const ownerWorkspacePurge = p.match(/^\/api\/platform\/owner\/workspaces\/([0-9a-f-]{36})$/i);
  if (ownerWorkspacePurge && M === 'DELETE') {
    const s = await ownerGate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    try {
      const result = await platformOwner.purgeWorkspace(ownerWorkspacePurge[1], (await mw.readBody(req, 4096)).confirmSlug, s.user_id);
      return mw.json(res, 200, { ok: true, deleted: result });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  const ownerTemplate = p.match(/^\/api\/platform\/owner\/templates\/([a-z0-9-]{2,48})$/);
  if (ownerTemplate && M === 'PATCH') {
    const s = await ownerGate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    try {
      const status = (await mw.readBody(req, 4096)).lifecycleStatus;
      const result = await templateAccess.updateLifecycle(ownerTemplate[1], status, s.user_id);
      await mw.audit(null, s.user_id, 'platform.owner.template_lifecycle_changed', req, { lifecycle_status: status }, 'template', ownerTemplate[1]);
      return mw.json(res, 200, { ok: true, template: result });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }

  if (p === '/api/platform/2fa' && M === 'GET') {
    const s = await gate(req, res); if (!s) return;
    return mw.json(res, 200, { ok: true, security: await accountSecurity.status(s.user_id) });
  }
  if (p === '/api/platform/2fa/setup' && M === 'POST') {
    const s = await gate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    const user = await query('SELECT password_hash FROM users WHERE id=$1', [s.user_id]);
    if (!auth.verifyPassword(body.password, user.rows[0]?.password_hash)) return mw.json(res, 403, { ok: false, error: 'كلمة المرور غير صحيحة', code: 'invalid_password' });
    try { const setup = await accountSecurity.beginSetup(s.user_id); await mw.audit(null, s.user_id, 'platform.auth.2fa_setup_started', req); return mw.json(res, 200, { ok: true, ...setup }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }
  if (p === '/api/platform/2fa/verify' && M === 'POST') {
    const s = await gate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    try { const result = await accountSecurity.completeSetup(s.user_id, body.code); await mw.audit(null, s.user_id, 'platform.auth.2fa_enabled', req); return mw.json(res, 200, { ok: true, ...result }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }
  if (p === '/api/platform/2fa/disable' && M === 'POST') {
    const s = await gate(req, res); if (!s) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    const user = await query('SELECT password_hash FROM users WHERE id=$1', [s.user_id]);
    if (!auth.verifyPassword(body.password, user.rows[0]?.password_hash)) return mw.json(res, 403, { ok: false, error: 'كلمة المرور غير صحيحة', code: 'invalid_password' });
    try { await accountSecurity.disable(s.user_id, body.code); await mw.audit(null, s.user_id, 'platform.auth.2fa_disabled', req); return mw.json(res, 200, { ok: true, revokedSessions: true }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }

  if (p === '/api/platform/password/change' && M === 'POST') {
    const s = await gate(req, res); if (!s) return;
    if (await mw.rateLimited(req, 5, 15 * 60 * 1000, 'platform-password-change')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 4096);
    const changed = await require('../security/password').changePassword(s.user_id, body.currentPassword, body.newPassword);
    if (changed === 'invalid_new_password') return mw.json(res, 400, { ok: false, error: 'كلمة المرور الجديدة يجب أن تكون بين 12 و1024 محرفاً', code: changed });
    if (changed === 'password_unchanged') return mw.json(res, 400, { ok: false, error: 'اختر كلمة مرور جديدة مختلفة', code: changed });
    if (changed !== 'changed') return mw.json(res, 403, { ok: false, error: 'كلمة المرور الحالية غير صحيحة', code: 'invalid_password' });
    await mw.audit(null, s.user_id, 'platform.auth.password_changed', req);
    const secure = process.env.COOKIE_SECURE !== 'false' ? 'Secure; ' : '';
    res.setHeader('Set-Cookie', `hp_session=; HttpOnly; ${secure}SameSite=Strict; Path=/; Max-Age=0`);
    return mw.json(res, 200, { ok: true, sessionsRevoked: true });
  }

  if (p === '/api/platform/plans' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    return mw.json(res, 200, { ok: true, plans: (await query('SELECT * FROM plans ORDER BY price_dzd')).rows });
  }
  if (p === '/api/platform/templates' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    return mw.json(res, 200, { ok: true, templates: await templateAccess.listCatalog() });
  }
  const templatePrice = p.match(/^\/api\/platform\/templates\/([a-z0-9-]{2,48})$/);
  if (templatePrice && M === 'PATCH') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    try {
      const item = await templateAccess.updatePrice(templatePrice[1], await mw.readBody(req, 4096), s.user_id);
      await mw.audit(null, s.user_id, 'platform.template_price_updated', req, { fields_count: 2 }, 'template', item.template_code);
      return mw.json(res, 200, { ok: true, template: item });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  if (p === '/api/platform/template-purchases' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    return mw.json(res, 200, { ok: true, purchases: await templateAccess.pendingPurchases() });
  }
  const resolveTemplatePurchase = p.match(/^\/api\/platform\/template-purchases\/([0-9a-f-]{36})\/(approve|reject)$/i);
  if (resolveTemplatePurchase && M === 'POST') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const body = await mw.readBody(req, 4096);
    try {
      const purchase = await templateAccess.resolvePurchase(resolveTemplatePurchase[1], resolveTemplatePurchase[2] === 'approve', body.reference, s.user_id);
      await mw.audit(purchase.workspace_id, s.user_id, `platform.template_purchase_${purchase.status}`, req, { plan: purchase.template_code }, 'template', purchase.template_code);
      return mw.json(res, 200, { ok: true, purchase });
    } catch (error) { if (error.status) return mw.json(res, error.status, { ok: false, error: error.message, code: error.code }); throw error; }
  }
  if (p === '/api/platform/overview' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const r = await query(`SELECT
      (SELECT count(*)::int FROM workspaces) AS workspaces,
      (SELECT count(*)::int FROM subscriptions su JOIN plans pl ON pl.id=su.plan_id WHERE pl.price_dzd>0 AND su.status='active' AND (su.period_end IS NULL OR su.period_end>now())) AS paid_workspaces,
      (SELECT count(*)::int FROM orders) AS orders,
      (SELECT count(*)::int FROM subscription_requests WHERE status='pending') AS pending_plan_requests,
      (SELECT COALESCE(sum(amount_dzd),0)::bigint FROM subscription_payments WHERE recorded_at>=date_trunc('month',now())) AS recorded_this_month_dzd`);
    await mw.audit(null, s.user_id, 'platform.overview_viewed', req, {});
    return mw.json(res, 200, { ok: true, overview: r.rows[0] });
  }
  if (p === '/api/platform/subscription-requests' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const r = await query(`SELECT r.id,r.workspace_id,w.name AS workspace_name,r.status,r.created_at,p.code AS plan_code,p.name AS plan_name,p.price_dzd
      FROM subscription_requests r JOIN workspaces w ON w.id=r.workspace_id JOIN plans p ON p.id=r.plan_id
      WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 100`);
    return mw.json(res, 200, { ok: true, requests: r.rows });
  }
  const approveRequest = p.match(/^\/api\/platform\/subscription-requests\/([0-9a-f-]{36})\/approve$/i);
  if (approveRequest && M === 'POST') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const body = await mw.readBody(req, 4096);
    try {
      const out = await subs.resolveRequest(approveRequest[1], body.reference);
      await mw.audit(out.workspaceId, s.user_id, 'platform.subscription_request_approved', req, { request_id: out.requestId, plan: out.plan }, 'workspace', out.workspaceId);
      return mw.json(res, 200, { ok: true, ...out });
    } catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message }); throw e; }
  }
  const cancelRequest = p.match(/^\/api\/platform\/subscription-requests\/([0-9a-f-]{36})\/cancel$/i);
  if (cancelRequest && M === 'POST') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const r = await query("UPDATE subscription_requests SET status='cancelled',resolved_at=now() WHERE id=$1 AND status='pending' RETURNING workspace_id", [cancelRequest[1]]);
    if (!r.rowCount) return mw.json(res, 404, { ok: false, error: 'pending request not found' });
    await mw.audit(r.rows[0].workspace_id, s.user_id, 'platform.subscription_request_cancelled', req, { request_id: cancelRequest[1] }, 'workspace', r.rows[0].workspace_id);
    return mw.json(res, 200, { ok: true });
  }
  const editPlan = p.match(/^\/api\/platform\/plans\/([a-z0-9_-]{1,40})$/);
  if (editPlan && M === 'PATCH') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    try { return mw.json(res, 200, { ok: true, plan: await subs.updatePlan(editPlan[1], await mw.readBody(req, 4096)) }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message }); throw e; }
  }

  if (p === '/api/platform/login' && M === 'POST') {
    if (await mw.rateLimited(req, 8, 60000, 'platform-login')) return mw.json(res, 429, { ok: false, error: 'too many attempts' });
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    const ident = auth.normalizeIdentifier(body.identifier);
    if (!ident || typeof body.password !== 'string') return mw.json(res, 400, { ok: false, error: 'invalid credentials' });
    const r = await query(
      `SELECT u.id, u.password_hash, pr.role FROM users u JOIN platform_roles pr ON pr.user_id=u.id
        WHERE u.status='active' AND ${ident.kind === 'email' ? 'lower(u.email)=$1' : 'u.phone_norm=$1'}`,
      [ident.value]
    );
    if (!r.rowCount || !auth.verifyPassword(body.password, r.rows[0].password_hash)) {
      return mw.json(res, 401, { ok: false, error: 'platform unauthorized' });
    }
    const row = r.rows[0];
    const secondFactor = await accountSecurity.verifyLoginFactor(row.id, body.totpCode || body.recoveryCode);
    if (secondFactor.required && !secondFactor.accepted) {
      return mw.json(res, 401, { ok: false, error: body.totpCode || body.recoveryCode ? 'رمز التحقق غير صحيح' : 'أدخل رمز المصادقة أو رمز استرداد الحساب',
        code: body.totpCode || body.recoveryCode ? 'invalid_second_factor' : 'two_factor_required', twoFactorRequired: true });
    }
    await pd.createPlatformSession(row.id, req, res);
    if (auth.needsRehash(row.password_hash)) {
      await query('UPDATE users SET password_hash=$2 WHERE id=$1', [row.id, auth.hashPassword(body.password)]).catch(() => {});
    }
    await mw.audit(null, row.id, 'platform.login', req, { role: row.role });
    return mw.json(res, 200, { ok: true, role: row.role });
  }

  if (p === '/api/platform/logout' && M === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    await pd.revokePlatformSession(req, res);
    return mw.json(res, 200, { ok: true });
  }

  if (p === '/api/platform/me' && M === 'GET') {
    const s = await gate(req, res);
    if (!s) return;
    return mw.json(res, 200, { ok: true, role: s.role, email: s.email, phone: s.phone_norm });
  }

  if (p === '/api/platform/states' && M === 'GET') {
    const s = await gate(req, res);
    if (!s) return;
    return mw.json(res, 200, { ok: true, states: state.STATES, transitions: state.TRANSITIONS });
  }

  if (p === '/api/platform/queue' && M === 'GET') {
    const s = await gate(req, res);
    if (!s) return;
    const lim = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50));
    const r = await query(
      `SELECT o.id, o.code, o.status, o.customer, o.phone, o.wilaya, o.commune, o.created_at, w.name AS store_name
         FROM orders o JOIN workspaces w ON w.id=o.workspace_id
        WHERE o.status IN ('new','await_confirm','wait') ORDER BY o.created_at ASC LIMIT $1`,
      [lim]
    );
    await mw.audit(null, s.user_id, 'platform.queue_viewed', req, {});
    return mw.json(res, 200, { ok: true, queue: r.rows });
  }

  const conf = p.match(/^\/api\/platform\/orders\/([A-Za-z0-9_-]{1,80})\/confirm$/);
  if (conf && M === 'POST') {
    const s = await gate(req, res);
    if (!s) return;
    const body = await mw.readBody(req, 4096);
    const decision = body.decision === 'cancel' ? 'cancelled' : body.decision === 'confirm' ? 'confirmed' : null;
    if (!decision) return mw.json(res, 400, { ok: false, error: 'invalid decision' });
    const r = await query('SELECT workspace_id, status FROM orders WHERE id=$1', [conf[1]]);
    if (!r.rowCount) return mw.json(res, 404, { ok: false, error: 'not found' });
    try {
      const tr = await state.transition(r.rows[0].workspace_id, conf[1], decision, {
        actor: 'confirmation_agent', userId: s.user_id,
        reason: body.reason ? String(body.reason).trim().slice(0, 300) : null, ipHash: ipHashOf(req)
      });
      await mw.audit(r.rows[0].workspace_id, s.user_id, 'platform.order_confirmed', req, { to_status: decision }, 'order', tr.code);
      return mw.json(res, 200, { ok: true, status: tr.status, restored: tr.restored });
    } catch (e) {
      return mw.json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'server error' });
    }
  }

  const ost = p.match(/^\/api\/platform\/orders\/([A-Za-z0-9_-]{1,80})\/status$/);
  if (ost && M === 'POST') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const body = await mw.readBody(req, 4096);
    const r = await query('SELECT workspace_id FROM orders WHERE id=$1', [ost[1]]);
    if (!r.rowCount) return mw.json(res, 404, { ok: false, error: 'not found' });
    try {
      const tr = await state.transition(r.rows[0].workspace_id, ost[1], body.status, {
        actor: 'platform_admin', userId: s.user_id,
        reason: body.reason ? String(body.reason).trim().slice(0, 300) : null, ipHash: ipHashOf(req)
      });
      await mw.audit(r.rows[0].workspace_id, s.user_id, 'platform.status_changed', req, { from_status: tr.from_status, to_status: tr.status }, 'order', tr.code);
      return mw.json(res, 200, { ok: true, status: tr.status, restored: tr.restored });
    } catch (e) {
      return mw.json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'server error' });
    }
  }

  if (p === '/api/platform/shipments' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const wid = url.searchParams.get('workspaceId');
    if (wid && !pd.UUID.test(wid)) return mw.json(res, 400, { ok: false, error: 'invalid workspaceId' });
    return mw.json(res, 200, { ok: true, adapters: Object.keys(pd.ADAPTERS), shipments: await pd.listShipments({ workspaceId: wid, limit: url.searchParams.get('limit') }) });
  }
  if (p === '/api/platform/shipments' && M === 'POST') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const body = await mw.readBody(req, 8192);
    const wid = String(body.workspaceId || '');
    const oid = String(body.orderId || '');
    if (!pd.UUID.test(wid)) return mw.json(res, 400, { ok: false, error: 'invalid workspaceId' });
    try {
      const out = await pd.createShipment(wid, oid, body.adapter || 'manual', {
        tracking: body.tracking || '', carrier: body.carrier || '', actor: 'platform_admin', userId: s.user_id, ipHash: ipHashOf(req)
      });
      await mw.audit(wid, s.user_id, 'platform.shipment_created', req, { status: out.transition.status }, 'order', out.transition.code);
      return mw.json(res, 201, { ok: true, shipment: out.shipment, status: out.transition.status });
    } catch (e) {
      return mw.json(res, e.status || 500, { ok: false, error: e.status ? e.message : 'server error' });
    }
  }

  if (p === '/api/platform/workspaces' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const r = await query(
      `SELECT w.id, w.name, w.created_at, p.code AS plan, p.order_limit, s.usage_count, s.status AS subscription_status, s.period_end,
              st.slug AS store_slug,st.platform_status,st.published,
              (SELECT rp.code FROM subscription_requests r JOIN plans rp ON rp.id=r.plan_id WHERE r.workspace_id=w.id AND r.status='pending' LIMIT 1) AS requested_plan,
              (SELECT COUNT(*)::int FROM orders o WHERE o.workspace_id=w.id) AS orders_count,
              (SELECT COUNT(*)::int FROM stores st WHERE st.workspace_id=w.id) AS stores_count
         FROM workspaces w
         LEFT JOIN subscriptions s ON s.workspace_id=w.id
         LEFT JOIN stores st ON st.workspace_id=w.id
         LEFT JOIN plans p ON p.id=CASE WHEN s.period_end<=now() THEN (SELECT id FROM plans WHERE code='free') ELSE s.plan_id END
        ORDER BY w.created_at DESC LIMIT 100`
    );
    await mw.audit(null, s.user_id, 'platform.workspaces_viewed', req, {});
    return mw.json(res, 200, { ok: true, workspaces: r.rows });
  }

  const plan = p.match(/^\/api\/platform\/workspaces\/([0-9a-f-]{36})\/plan$/i);
  if (plan && M === 'PATCH') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const body = await mw.readBody(req, 4096);
    const wr = await query('SELECT id FROM workspaces WHERE id=$1', [plan[1]]);
    if (!wr.rowCount) return mw.json(res, 404, { ok: false, error: 'not found' });
    try {
      const result = await subs.changePlan(plan[1], body);
      await mw.audit(plan[1], s.user_id, 'platform.plan_changed', req, { plan: result.plan }, 'workspace', plan[1]);
      return mw.json(res, 200, { ok: true, ...result });
    } catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message }); throw e; }
  }

  if (p === '/api/platform/audit' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin');
    if (!s) return;
    const r = await query('SELECT id, workspace_id, action, target_type, target_id, meta, created_at FROM audit_logs ORDER BY id DESC LIMIT 100');
    await mw.audit(null, s.user_id, 'platform.audit_viewed', req, {});
    return mw.json(res, 200, { ok: true, logs: r.rows });
  }

  if (p === '/api/platform/store-reports' && M === 'GET') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const status = String(url.searchParams.get('status') || '').trim();
    if (status && !['new','reviewing','actioned','dismissed'].includes(status)) return mw.json(res, 400, { ok: false, error: 'invalid status' });
    const r = await query(`SELECT r.id,r.workspace_id,r.submitted_slug,r.category,r.details,r.status,r.platform_note,
      r.merchant_response,r.created_at,r.updated_at,r.reviewed_at,w.name AS workspace_name,s.platform_status,s.published
      FROM store_reports r JOIN workspaces w ON w.id=r.workspace_id LEFT JOIN stores s ON s.workspace_id=r.workspace_id
      WHERE ($1='' OR r.status=$1) ORDER BY CASE WHEN r.status='new' THEN 0 WHEN r.status='reviewing' THEN 1 ELSE 2 END,r.created_at ASC LIMIT 100`, [status]);
    await mw.audit(null, s.user_id, 'platform.store_reports_viewed', req, {});
    return mw.json(res, 200, { ok: true, reports: r.rows });
  }
  const storeReport = p.match(/^\/api\/platform\/store-reports\/([0-9a-f-]{36})$/i);
  if (storeReport && M === 'PATCH') {
    const s = await gate(req, res, 'platform_admin'); if (!s) return;
    const body = await mw.readBody(req, 4096);
    const status = String(body.status || '');
    const note = String(body.note || '').trim().slice(0, 1000);
    const action = body.storeAction === 'pause' || body.storeAction === 'restore' ? body.storeAction : 'none';
    if (!['new','reviewing','actioned','dismissed'].includes(status) || (body.storeAction && !['none','pause','restore'].includes(body.storeAction))) {
      return mw.json(res, 400, { ok: false, error: 'invalid review' });
    }
    if (action === 'pause' && (status !== 'actioned' || note.length < 10)) return mw.json(res, 400, { ok: false, error: 'pause requires an actioned report and a reason' });
    try {
      const out = await withTx(async c => {
        const r = await c.query('SELECT workspace_id FROM store_reports WHERE id=$1 FOR UPDATE', [storeReport[1]]);
        if (!r.rowCount) return { status: 404, error: 'report not found' };
        await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [r.rows[0].workspace_id]);
        if (action === 'pause') await c.query("UPDATE stores SET published=false,platform_status='paused',updated_at=now() WHERE workspace_id=$1", [r.rows[0].workspace_id]);
        if (action === 'restore') await c.query("UPDATE stores SET platform_status='active',updated_at=now() WHERE workspace_id=$1", [r.rows[0].workspace_id]);
        await c.query('UPDATE store_reports SET status=$2,platform_note=$3,reviewed_by=$4,reviewed_at=now(),updated_at=now() WHERE id=$1',
          [storeReport[1],status,note,s.user_id]);
        return { workspaceId: r.rows[0].workspace_id };
      });
      if (out.status) return mw.json(res, out.status, { ok: false, error: out.error });
      await mw.audit(out.workspaceId, s.user_id, 'platform.store_report_reviewed', req,
        { status, reason: note.slice(0, 300) }, 'store_report', storeReport[1]);
      if (action !== 'none') await mw.audit(out.workspaceId, s.user_id, 'platform.store_visibility_changed', req,
        { status: action === 'pause' ? 'paused' : 'active', reason: note.slice(0, 300) }, 'store_report', storeReport[1]);
      return mw.json(res, 200, { ok: true });
    } catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message }); throw e; }
  }

  return mw.json(res, 404, { ok: false, error: 'not found' });
}

module.exports = { handle, gate };
