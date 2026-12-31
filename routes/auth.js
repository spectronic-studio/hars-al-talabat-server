const crypto = require('crypto');
const { query, withTx } = require('../db/pool');
const auth = require('../auth');
const mw = require('../middleware');
const perms = require('../permissions');

const failedLogins = new Map();
function loginThrottled(ident) {
  const now = Date.now();
  const arr = (failedLogins.get(ident) || []).filter(t => now - t < 15 * 60 * 1000);
  failedLogins.set(ident, arr);
  return arr.length >= 5;
}
function noteFailedLogin(ident) {
  const arr = failedLogins.get(ident) || [];
  arr.push(Date.now());
  failedLogins.set(ident, arr);
  if (failedLogins.size > 5000) failedLogins.delete(failedLogins.keys().next().value);
}

function publicKey() { return crypto.randomBytes(16).toString('hex'); }

function userPayload(session, ws, workspaces) {
  return {
    ok: true,
    user: { id: session.user_id, email: session.email, phone: session.phone_norm },
    workspaceId: ws?.id || null,
    role: ws?.role || null,
    permissions: perms.effectivePermissions(ws?.role, ws?.permissions),
    publicKey: ws?.public_key || null,
    workspaces
  };
}

async function handle(req, res, p, url) {
  if (p === '/api/auth/me' && req.method === 'GET') {
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    if (req.headers['x-workspace-id']) {
      const other = await auth.getWorkspaceForUser(ctx.session.user_id, String(req.headers['x-workspace-id']));
      if (other) {
        other.effectivePermissions = perms.effectivePermissions(other.role, other.permissions);
        ctx.workspace = other;
      }
    }
    const link = await query('SELECT public_key FROM public_links WHERE workspace_id=$1 AND active=true ORDER BY created_at ASC LIMIT 1', [ctx.workspace.id]);
    const wsList = await query(
      `SELECT w.id, w.name, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 ORDER BY w.created_at ASC`, [ctx.session.user_id]
    );
    return mw.json(res, 200, userPayload(ctx.session, { ...ctx.workspace, public_key: link.rows[0]?.public_key || null }, wsList.rows));
  }

  if (p === '/api/auth/register' && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    if (await mw.rateLimited(req, 10, 60000, 'register')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 16384);
    const ident = auth.normalizeIdentifier(body.identifier);
    const password = String(body.password || '');
    if (!ident) return mw.json(res, 400, { ok: false, error: 'أدخل بريداً صحيحاً أو رقم هاتف جزائري (05/06/07)' });
    if (password.length < 10) return mw.json(res, 400, { ok: false, error: 'كلمة المرور يجب أن تكون 10 محارف على الأقل' });
    const shopName = String(body.shopName || 'متجري').trim().slice(0, 80) || 'متجري';
    const hash = auth.hashPassword(password);
    let created;
    try {
      created = await withTx(async client => {
        const u = await client.query(
          `INSERT INTO users(${ident.kind === 'email' ? 'email' : 'phone_norm'}, password_hash)
           VALUES ($1,$2) RETURNING id, email, phone_norm`,
          [ident.value, hash]
        );
        const w = await client.query('INSERT INTO workspaces(name, lang, settings) VALUES ($1,$2,$3) RETURNING *',
          [shopName, body.lang === 'fr' ? 'fr' : 'ar', JSON.stringify({ shopName })]);
        await client.query('INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ($1,$2,\'owner\')', [w.rows[0].id, u.rows[0].id]);
        const link = await client.query('INSERT INTO public_links(workspace_id,public_key) VALUES ($1,$2) RETURNING public_key', [w.rows[0].id, publicKey()]);
        return { user: u.rows[0], ws: w.rows[0], public_key: link.rows[0].public_key };
      });
    } catch (err) {
      if (err.code === '23505') return mw.json(res, 409, { ok: false, error: 'هذا البريد أو الهاتف مسجّل مسبقاً' });
      throw err;
    }
    const session = { user_id: created.user.id, email: created.user.email, phone_norm: created.user.phone_norm };
    await auth.createSession(created.user.id, req, res);
    await mw.audit(created.ws.id, created.user.id, 'account.register', req, { public_key_len: created.public_key.length });
    return mw.json(res, 201, userPayload(session, { ...created.ws, role: 'owner', public_key: created.public_key },
      [{ id: created.ws.id, name: created.ws.name, role: 'owner' }]));
  }

  if (p === '/api/auth/login' && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    if (await mw.rateLimited(req, 10, 60000, 'login')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 16384);
    const ident = auth.normalizeIdentifier(body.identifier);
    if (!ident || loginThrottled(ident.value)) return mw.json(res, 401, { ok: false, error: 'بيانات الدخول غير صحيحة' });
    const col = ident.kind === 'email' ? 'lower(email) = $1' : 'phone_norm = $1';
    const u = await query(`SELECT * FROM users WHERE ${col} AND status='active'`, [ident.value]);
    const storedHash = u.rowCount ? u.rows[0].password_hash : '';
    if (!u.rowCount || !auth.verifyPassword(body.password, storedHash)) {
      noteFailedLogin(ident.value);
      await mw.audit(null, u.rowCount ? u.rows[0].id : null, 'auth.login_failed', req);
      return mw.json(res, 401, { ok: false, error: 'بيانات الدخول غير صحيحة' });
    }
    const secondFactor = await require('../security/account-security').verifyLoginFactor(u.rows[0].id, body.totpCode || body.recoveryCode);
    if (secondFactor.required && !secondFactor.accepted) {
      return mw.json(res, 401, { ok: false, error: body.totpCode || body.recoveryCode ? 'رمز التحقق غير صحيح' : 'أدخل رمز المصادقة أو رمز استرداد الحساب',
        code: body.totpCode || body.recoveryCode ? 'invalid_second_factor' : 'two_factor_required', twoFactorRequired: true });
    }
    // ترقية صامتة للهاشات القديمة بعد التحقق الناجح من كلمة المرور
    if (auth.needsRehash(storedHash)) {
      await query('UPDATE users SET password_hash=$1 WHERE id=$2', [auth.hashPassword(body.password), u.rows[0].id]);
    }
    const ws = await auth.getWorkspaceForUser(u.rows[0].id, null);
    const link = ws ? await query('SELECT public_key FROM public_links WHERE workspace_id=$1 AND active=true ORDER BY created_at ASC LIMIT 1', [ws.id]) : { rows: [] };
    const wsList = await query(
      `SELECT w.id, w.name, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 ORDER BY w.created_at ASC`, [u.rows[0].id]
    );
    await auth.createSession(u.rows[0].id, req, res);
    await mw.audit(ws?.id || null, u.rows[0].id, 'auth.login', req);
    return mw.json(res, 200, userPayload(
      { user_id: u.rows[0].id, email: u.rows[0].email, phone_norm: u.rows[0].phone_norm },
      ws ? { ...ws, public_key: link.rows[0]?.public_key || null } : null, wsList.rows));
  }

  if (p === '/api/auth/logout' && req.method === 'POST') {
    const session = await auth.getSession(req);
    if (session) await mw.audit(null, session.user_id, 'auth.logout', req);
    await auth.revokeSession(req, res);
    return mw.json(res, 200, { ok: true });
  }

  const accountSecurity = require('../security/account-security');
  if (p === '/api/auth/2fa' && req.method === 'GET') {
    const ctx = await mw.requireAuth(req, res); if (!ctx) return;
    return mw.json(res, 200, { ok: true, security: await accountSecurity.status(ctx.session.user_id) });
  }
  if (p === '/api/auth/2fa/setup' && req.method === 'POST') {
    const ctx = await mw.requireAuth(req, res); if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    const user = await query('SELECT password_hash FROM users WHERE id=$1', [ctx.session.user_id]);
    if (!auth.verifyPassword(body.password, user.rows[0]?.password_hash)) return mw.json(res, 403, { ok: false, error: 'كلمة المرور غير صحيحة', code: 'invalid_password' });
    try { const setup = await accountSecurity.beginSetup(ctx.session.user_id); await mw.audit(ctx.workspace?.id, ctx.session.user_id, 'auth.2fa_setup_started', req); return mw.json(res, 200, { ok: true, ...setup }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }
  if (p === '/api/auth/2fa/verify' && req.method === 'POST') {
    const ctx = await mw.requireAuth(req, res); if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    try { const result = await accountSecurity.completeSetup(ctx.session.user_id, body.code); await mw.audit(ctx.workspace?.id, ctx.session.user_id, 'auth.2fa_enabled', req); return mw.json(res, 200, { ok: true, ...result }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }
  if (p === '/api/auth/2fa/disable' && req.method === 'POST') {
    const ctx = await mw.requireAuth(req, res); if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    const user = await query('SELECT password_hash FROM users WHERE id=$1', [ctx.session.user_id]);
    if (!auth.verifyPassword(body.password, user.rows[0]?.password_hash)) return mw.json(res, 403, { ok: false, error: 'كلمة المرور غير صحيحة', code: 'invalid_password' });
    try { await accountSecurity.disable(ctx.session.user_id, body.code); await mw.audit(ctx.workspace?.id, ctx.session.user_id, 'auth.2fa_disabled', req); return mw.json(res, 200, { ok: true, revokedSessions: true }); }
    catch (e) { if (e.status) return mw.json(res, e.status, { ok: false, error: e.message, code: e.code }); throw e; }
  }

  if (p === '/api/auth/password/change' && req.method === 'POST') {
    const ctx = await mw.requireAuth(req, res); if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    if (await mw.rateLimited(req, 5, 15 * 60 * 1000, 'password-change')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 4096);
    const currentPassword = String(body.currentPassword || '');
    const changed = await require('../security/password').changePassword(ctx.session.user_id, currentPassword, body.newPassword);
    if (changed === 'invalid_new_password') return mw.json(res, 400, { ok: false, error: 'كلمة المرور الجديدة يجب أن تكون بين 12 و1024 محرفاً', code: changed });
    if (changed === 'password_unchanged') return mw.json(res, 400, { ok: false, error: 'اختر كلمة مرور جديدة مختلفة', code: changed });
    if (changed !== 'changed') return mw.json(res, 403, { ok: false, error: 'كلمة المرور الحالية غير صحيحة', code: 'invalid_password' });
    await mw.audit(ctx.workspace?.id, ctx.session.user_id, 'auth.password_changed', req);
    const secure = process.env.COOKIE_SECURE !== 'false' ? 'Secure; ' : '';
    res.setHeader('Set-Cookie', `${auth.SESSION_COOKIE}=; HttpOnly; ${secure}SameSite=Lax; Path=/; Max-Age=0`);
    return mw.json(res, 200, { ok: true, sessionsRevoked: true });
  }

  // إدارة الجلسات النشطة دون كشف أي رمز جلسة
  if (p === '/api/auth/sessions' && req.method === 'GET') {
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    const r = await query(
      `SELECT id, device_label, created_at, expires_at FROM sessions
        WHERE user_id=$1 AND revoked_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 30`, [ctx.session.user_id]
    );
    return mw.json(res, 200, { ok: true, currentSessionId: ctx.session.session_id, sessions: r.rows });
  }

  if (p === '/api/auth/sessions/revoke' && req.method === 'POST') {
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 4096);
    if (body.all === true) {
      await auth.revokeAllSessions(ctx.session.user_id);
      await mw.audit(null, ctx.session.user_id, 'auth.sessions_revoked_all', req);
      res.setHeader('Set-Cookie', `${auth.SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
      return mw.json(res, 200, { ok: true, revoked: 'all' });
    }
    const sid = String(body.sessionId || '');
    if (!/^[0-9a-f-]{36}$/i.test(sid)) return mw.json(res, 400, { ok: false, error: 'invalid session id' });
    const r = await query('UPDATE sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id',
      [sid, ctx.session.user_id]);
    if (!r.rowCount) return mw.json(res, 404, { ok: false, error: 'not found' });
    await mw.audit(null, ctx.session.user_id, 'auth.session_revoked', req, {}, 'session', sid);
    if (sid === ctx.session.session_id) {
      res.setHeader('Set-Cookie', `${auth.SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    }
    return mw.json(res, 200, { ok: true, revoked: 1 });
  }

  if ((p === '/api/account/delete' || p === '/api/auth/account') && req.method === 'POST') {
    // أي مستخدم مسجّل يملك حذف حسابه: تُحذف متاجره التي يملكها وحده،
    // وتُزال عضويته من المتاجر المشتركة دون المساس ببيانات الآخرين.
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    const body = await mw.readBody(req, 8192);
    if (!auth.verifyPassword(body.password, (await query('SELECT password_hash FROM users WHERE id=$1', [ctx.session.user_id])).rows[0]?.password_hash)) {
      return mw.json(res, 403, { ok: false, error: 'كلمة المرور غير صحيحة' });
    }
    // حذف فعلي لبيانات المستخدم، ولا يُحذف إلا المتاجر التي يملكها وحده؛
    // المتاجر المشتركة يُزال منها عضويته فقط حتى لا تُدمَّر بيانات مالك آخر.
    await withTx(async client => {
      const wsIds = await client.query(
        `SELECT m.workspace_id FROM workspace_members m
          WHERE m.user_id=$1 AND m.role='owner'
            AND NOT EXISTS (SELECT 1 FROM workspace_members o
                             WHERE o.workspace_id=m.workspace_id AND o.role='owner' AND o.user_id<>$1)`,
        [ctx.session.user_id]
      );
      for (const r of wsIds.rows) {
        await client.query('DELETE FROM orders WHERE workspace_id=$1', [r.workspace_id]);
        await client.query('DELETE FROM customers WHERE workspace_id=$1', [r.workspace_id]);
        await client.query('DELETE FROM public_links WHERE workspace_id=$1', [r.workspace_id]);
        await client.query('DELETE FROM workspaces WHERE id=$1', [r.workspace_id]);
      }
      // عضوية المستخدم في بقية المتاجر تُحذف تلقائياً بـ ON DELETE CASCADE
      await client.query('DELETE FROM users WHERE id=$1', [ctx.session.user_id]);
    });
    await mw.audit(null, null, 'account.delete', req, { reason: 'owner_request' });
    res.setHeader('Set-Cookie', `${auth.SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    return mw.json(res, 200, { ok: true });
  }

  return false;
}

module.exports = { handle };
