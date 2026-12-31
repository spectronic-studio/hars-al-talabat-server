const crypto = require('crypto');
const { query, withTx } = require('../db/pool');
const auth = require('../auth');
const mw = require('../middleware');
const ord = require('../db/orders');
const perms = require('../permissions');
const stateMachine = require('../db/order-state');
const platformData = require('../db/platform-data');

function validId(v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || '')); }
function publicKey() { return crypto.randomBytes(16).toString('hex'); }

const ROLE_RANK = { readonly: 0, staff: 1, owner: 2 };

async function resolveWorkspace(req, res, minRole = 'readonly', permission = null) {
  const ctx = await mw.requireAuth(req, res, minRole);
  if (!ctx) return null;
  const wanted = String(req.headers['x-workspace-id'] || '').trim();
  if (wanted && wanted !== ctx.workspace.id) {
    if (!validId(wanted)) { mw.json(res, 403, { ok: false, error: 'forbidden' }); return null; }
    const other = await auth.getWorkspaceForUser(ctx.session.user_id, wanted);
    if (!other || (ROLE_RANK[other.role] ?? -1) < (ROLE_RANK[minRole] ?? 0)) {
      mw.json(res, 403, { ok: false, error: 'forbidden' }); return null;
    }
    other.effectivePermissions = perms.effectivePermissions(other.role, other.permissions);
    ctx.workspace = other;
  }
  if (permission && !perms.can(ctx.workspace.role, ctx.workspace.permissions, permission)) {
    mw.json(res, 403, { ok: false, error: 'forbidden' }); return null;
  }
  return ctx;
}

const DIFF_FIELDS = ['code','customer','phone','wilaya','commune','product','qty','unitPrice','channel',
  'carrier','shipType','shipFee','tracking','notes','source','confirmDecision'];

function diffOrders(beforeState, afterOrders) {
  const oldMap = new Map((beforeState?.orders || []).map(o => [String(o.id), o]));
  const newMap = new Map((afterOrders || []).filter(o => o && o.id).map(o => [String(o.id), o]));
  const changes = [];
  for (const [id, o] of newMap) {
    const prev = oldMap.get(id);
    if (!prev) { changes.push({ action: 'order.created', id, status: o.status || 'wait', code: o.code || '' }); continue; }
    if (String(prev.status || '') !== String(o.status || '')) {
      changes.push({ action: 'order.status_changed', id, status: o.status || '', from_status: prev.status || '', code: o.code || '' });
    }
    const fieldsCount = DIFF_FIELDS.filter(f => String(prev[f] ?? '') !== String(o[f] ?? '')).length;
    if (fieldsCount) changes.push({ action: 'order.updated', id, fields_count: fieldsCount, code: o.code || '' });
  }
  for (const [id, prev] of oldMap) {
    if (!newMap.has(id)) changes.push({ action: 'order.deleted', id, status: prev.status || '', code: prev.code || '' });
  }
  return changes;
}

async function handle(req, res, p) {
  if (p === '/api/state' && req.method === 'GET') {
    const ctx = await resolveWorkspace(req, res, 'readonly');
    if (!ctx) return;
    const data = await ord.getState(ctx.workspace.id);
    if (!data) return mw.json(res, 404, { ok: false, error: 'not found' });
    return mw.json(res, 200, {
      ok: true, rev: data.rev, updatedAt: data.updatedAt,
      publicKey: data.publicKey, workspaceId: ctx.workspace.id,
      role: ctx.workspace.role, permissions: perms.effectivePermissions(ctx.workspace.role, ctx.workspace.permissions),
      state: data.state
    });
  }

  if (p === '/api/state' && req.method === 'POST') {
    const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
    if (!ctx) return;
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req);
    if (!body.state || !Array.isArray(body.state.orders) || !body.state.settings || typeof body.state.settings !== 'object')
      return mw.json(res, 400, { ok: false, error: 'invalid payload' });
    const before = await ord.getState(ctx.workspace.id);
    if (!before) return mw.json(res, 404, { ok: false, error: 'not found' });
    const changes = diffOrders(before.state, body.state.orders);
    if (changes.some(c => c.action === 'order.deleted') && !perms.can(ctx.workspace.role, ctx.workspace.permissions, 'orders:delete')) {
      return mw.json(res, 403, { ok: false, error: 'delete permission required' });
    }
    if (JSON.stringify(before.state.settings) !== JSON.stringify(body.state.settings)
        && !perms.can(ctx.workspace.role, ctx.workspace.permissions, 'settings:write')) {
      return mw.json(res, 403, { ok: false, error: 'settings permission required' });
    }
    const baseRev = Number.isFinite(body.baseRev) ? body.baseRev : undefined;
    try {
      const out = await ord.saveState(ctx.workspace.id, body.state, baseRev);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'state.saved', req,
        { orders_count: out.ordersCount, rev: out.rev });
      for (const c of changes.slice(0, 50)) {
        await mw.audit(ctx.workspace.id, ctx.session.user_id, 'order.' + c.action.replace('order.', ''), req,
          { status: c.status || null, from_status: c.from_status || null, fields_count: c.fields_count || undefined },
          'order', c.code || c.id);
      }
      return mw.json(res, 200, { ok: true, rev: out.rev, updatedAt: out.updatedAt });
    } catch (err) {
      if (err.status === 409) {
        const latest = await ord.getState(ctx.workspace.id);
        return mw.json(res, 409, { ok: false, error: 'conflict', ...latest });
      }
      if (err.status) return mw.json(res, err.status, { ok: false, error: err.message });
      throw err;
    }
  }

  if (p === '/api/workspaces' && req.method === 'GET') {
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    const r = await query(
      `SELECT w.id, w.name, w.lang, w.rev, w.created_at, m.role, m.permissions,
              (SELECT pl.public_key FROM public_links pl WHERE pl.workspace_id=w.id AND pl.active=true ORDER BY pl.created_at ASC LIMIT 1) AS public_key
         FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 ORDER BY w.created_at ASC`,
      [ctx.session.user_id]
    );
    return mw.json(res, 200, { ok: true, workspaces: r.rows });
  }

  if (p === '/api/workspaces' && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    if (await mw.rateLimited(req, 10, 60000, 'ws_create')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 8192);
    const name = String(body.name || 'متجري').trim().slice(0, 80) || 'متجري';
    const lang = body.lang === 'fr' ? 'fr' : 'ar';
    const settings = body.settings && typeof body.settings === 'object' ? body.settings : { shopName: name };
    const created = await withTx(async client => {
      const w = await client.query('INSERT INTO workspaces(name, lang, settings) VALUES ($1,$2,$3::jsonb) RETURNING *',
        [name, lang, JSON.stringify({ ...settings, shopName: name })]);
      await client.query('INSERT INTO workspace_members(workspace_id,user_id,role) VALUES ($1,$2,\'owner\')', [w.rows[0].id, ctx.session.user_id]);
      const link = await client.query('INSERT INTO public_links(workspace_id, public_key) VALUES ($1,$2) RETURNING public_key', [w.rows[0].id, publicKey()]);
      return { ...w.rows[0], role: 'owner', public_key: link.rows[0].public_key };
    });
    await mw.audit(created.id, ctx.session.user_id, 'workspace.created', req);
    return mw.json(res, 201, { ok: true, workspace: created });
  }

  const mm = p.match(/^\/api\/workspaces\/([0-9a-f-]{36})\/members$/i);
  if (mm && validId(mm[1])) {
    const ctx = await mw.requireAuth(req, res, 'owner');
    if (!ctx) return;
    const wsId = mm[1];
    const member = await auth.getWorkspaceForUser(ctx.session.user_id, wsId);
    if (!member || member.role !== 'owner') return mw.json(res, 403, { ok: false, error: 'forbidden' });

    if (req.method === 'GET') {
      const r = await query(
        `SELECT u.id, u.email, u.phone_norm, m.role, m.permissions, m.created_at
           FROM workspace_members m JOIN users u ON u.id=m.user_id
          WHERE m.workspace_id=$1 ORDER BY m.created_at ASC`, [wsId]
      );
      return mw.json(res, 200, { ok: true, members: r.rows });
    }
    if (req.method === 'POST') {
      const body = await mw.readBody(req, 8192);
      const ident = auth.normalizeIdentifier(body.identifier);
      const role = ['owner', 'staff', 'readonly'].includes(body.role) ? body.role : null;
      if (!ident || !role) return mw.json(res, 400, { ok: false, error: 'invalid payload' });
      const u = await query(`SELECT id FROM users WHERE ${ident.kind === 'email' ? 'lower(email)=$1' : 'phone_norm=$1'} AND status='active'`, [ident.value]);
      if (!u.rowCount) return mw.json(res, 404, { ok: false, error: 'المستخدم غير مسجّل؛ أنشئ حساباً أولاً ثم أضفه' });
      const pms = perms.sanitizeOverrides(body.permissions);
      try {
        await query('INSERT INTO workspace_members(workspace_id,user_id,role,permissions) VALUES ($1,$2,$3,$4::jsonb)',
          [wsId, u.rows[0].id, role, JSON.stringify(pms)]);
      } catch (err) {
        if (err.code === '23505') return mw.json(res, 409, { ok: false, error: 'العضو موجود مسبقاً' });
        throw err;
      }
      await mw.audit(wsId, ctx.session.user_id, 'member.added', req, { role, permissions: JSON.stringify(pms) }, 'user', u.rows[0].id);
      return mw.json(res, 201, { ok: true });
    }
    if (req.method === 'PATCH') {
      const body = await mw.readBody(req, 8192);
      const target = String(body.userId || '');
      if (!validId(target)) return mw.json(res, 400, { ok: false, error: 'invalid user id' });
      const changed = await withTx(async c => {
        await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [wsId]);
        const actor = await c.query('SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE', [wsId, ctx.session.user_id]);
        if (!actor.rowCount || actor.rows[0].role !== 'owner') return { status: 403, error: 'forbidden' };
        const cur = await c.query('SELECT role, permissions FROM workspace_members WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE', [wsId, target]);
        if (!cur.rowCount) return { status: 404, error: 'not found' };
        const nextRole = body.role == null ? cur.rows[0].role : (['owner','staff','readonly'].includes(body.role) ? body.role : null);
        if (!nextRole) return { status: 400, error: 'invalid role' };
        if (target === ctx.session.user_id && nextRole !== 'owner') return { status: 400, error: 'لا يمكن تقليل صلاحية المالك الوحيد' };
        if (cur.rows[0].role === 'owner' && nextRole !== 'owner') {
          const cnt = await c.query('SELECT COUNT(*)::int AS c FROM workspace_members WHERE workspace_id=$1 AND role=\'owner\'', [wsId]);
          if (cnt.rows[0].c <= 1) return { status: 400, error: 'لا يمكن إزالة المالك الوحيد' };
        }
        const nextPerms = body.permissions == null ? cur.rows[0].permissions : perms.sanitizeOverrides(body.permissions);
        await c.query('UPDATE workspace_members SET role=$3, permissions=$4::jsonb WHERE workspace_id=$1 AND user_id=$2',
          [wsId, target, nextRole, JSON.stringify(nextPerms)]);
        return { role: nextRole, permissions: nextPerms };
      });
      if (changed.status) return mw.json(res, changed.status, { ok: false, error: changed.error });
      await mw.audit(wsId, ctx.session.user_id, 'member.role_changed', req,
        { role: changed.role, permissions: JSON.stringify(changed.permissions) }, 'user', target);
      return mw.json(res, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      const body = await mw.readBody(req, 8192).catch(() => ({}));
      const target = String(body.userId || '');
      if (!validId(target)) return mw.json(res, 400, { ok: false, error: 'invalid user id' });
      const removed = await withTx(async c => {
        await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [wsId]);
        const actor = await c.query('SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE', [wsId, ctx.session.user_id]);
        if (!actor.rowCount || actor.rows[0].role !== 'owner') return { status: 403, error: 'forbidden' };
        const member = await c.query('SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2 FOR UPDATE', [wsId, target]);
        if (!member.rowCount) return { status: 404, error: 'not found' };
        if (member.rows[0].role === 'owner') {
          const cnt = await c.query('SELECT COUNT(*)::int AS c FROM workspace_members WHERE workspace_id=$1 AND role=\'owner\'', [wsId]);
          if (cnt.rows[0].c <= 1) return { status: 400, error: 'لا يمكن إزالة المالك الوحيد' };
        }
        await c.query('DELETE FROM workspace_members WHERE workspace_id=$1 AND user_id=$2', [wsId, target]);
        return { ok: true };
      });
      if (removed.status) return mw.json(res, removed.status, { ok: false, error: removed.error });
      await mw.audit(wsId, ctx.session.user_id, 'member.removed', req, {}, 'user', target);
      return mw.json(res, 200, { ok: true });
    }
  }

  if (p === '/api/account/export' && req.method === 'GET') {
    const ctx = await mw.requireAuth(req, res);
    if (!ctx) return;
    // يُصدَّر كامل بيانات المتاجر التي يملكها المستخدم فقط؛ عضوياته في متاجر الغير
    // تُدرج كأسماء وأدوار دون كشف بيانات تلك المتاجر.
    const wsRows = await query(
      `SELECT w.*, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 ORDER BY w.created_at ASC`, [ctx.session.user_id]
    );
    const out = { exportedAt: new Date().toISOString(), account: { id: ctx.session.user_id, email: ctx.session.email, phone: ctx.session.phone_norm }, workspaces: [], memberships: [] };
    for (const w of wsRows.rows) {
      if (w.role === 'owner') {
        const data = await ord.getState(w.id);
        out.workspaces.push({ id: w.id, name: w.name, publicKey: data.publicKey, rev: data.rev, state: data.state });
      } else {
        out.memberships.push({ id: w.id, name: w.name, role: w.role });
      }
    }
    await mw.audit(null, ctx.session.user_id, 'account.exported', req);
    return mw.json(res, 200, out, {
      'Content-Disposition': 'attachment; filename="hars-al-talabat-export.json"'
    });
  }

  if (p === '/api/audit' && req.method === 'GET') {
    const ctx = await resolveWorkspace(req, res, 'readonly', 'audit:read');
    if (!ctx) return;
    const r = await query(
      `SELECT id, action, target_type, target_id, meta, created_at FROM audit_logs
        WHERE workspace_id=$1 ORDER BY id DESC LIMIT 100`, [ctx.workspace.id]
    );
    return mw.json(res, 200, { ok: true, logs: r.rows });
  }

  const so = p.match(/^\/api\/orders\/([A-Za-z0-9_-]{1,80})\/status$/);
  if (so && req.method === 'PATCH') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
    if (!ctx) return;
    const body = await mw.readBody(req, 4096);
    try {
      const tr = await stateMachine.transition(ctx.workspace.id, so[1], body.status, {
        actor: 'merchant', userId: ctx.session.user_id,
        reason: body.reason ? String(body.reason).trim().slice(0, 300) : null,
        ipHash: require('crypto').createHash('sha256').update(mw.clientIp(req)).digest('hex')
      });
      const latest = await ord.getState(ctx.workspace.id);
      return mw.json(res, 200, { ok: true, rev: latest.rev, status: tr.status, restored: tr.restored });
    } catch (e) {
      if (e.status) return mw.json(res, e.status, { ok: false, error: e.message });
      throw e;
    }
  }

  if (p === '/api/analytics' && req.method === 'GET') {
    const ctx = await resolveWorkspace(req, res, 'readonly');
    if (!ctx) return;
    const byStatus = await query('SELECT status, COUNT(*)::int AS c FROM orders WHERE workspace_id=$1 GROUP BY status', [ctx.workspace.id]);
    const bySource = await query('SELECT COALESCE(source,\'(غير محدد)\') AS src, COUNT(*)::int AS c FROM orders WHERE workspace_id=$1 GROUP BY COALESCE(source,\'(غير محدد)\') ORDER BY c DESC', [ctx.workspace.id]);
    const totals = await query(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status IN ('confirmed','ready','shipped','delivered'))::int AS confirmed,
      COUNT(*) FILTER (WHERE status='delivered')::int AS delivered,
      COUNT(*) FILTER (WHERE status='returned')::int AS returned
      FROM orders WHERE workspace_id=$1`, [ctx.workspace.id]);
    return mw.json(res, 200, { ok: true, byStatus: byStatus.rows, bySource: bySource.rows, totals: totals.rows[0] });
  }

  const sh = p.match(/^\/api\/orders\/([A-Za-z0-9_-]{1,80})\/ship$/);
  if (sh && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
    if (!ctx) return;
    const body = await mw.readBody(req, 4096);
    const tracking = String(body.tracking || '').trim().slice(0, 120);
    const carrier = String(body.carrier || '').trim().slice(0, 60);
    try {
      const made = await platformData.ADAPTERS.manual.create({ tracking, carrier });
      const out = await withTx(async client => {
        const prev = await client.query('SELECT status FROM orders WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [ctx.workspace.id, sh[1]]);
        if (!prev.rowCount) throw Object.assign(new Error('not found'), { status: 404 });
        if (!stateMachine.canTransition(prev.rows[0].status, 'shipped')) throw Object.assign(new Error('invalid transition'), { status: 409 });
        const shipment = await client.query(
          `INSERT INTO shipments(workspace_id,order_id,adapter,external_ref,tracking,status,created_by)
           VALUES ($1,$2,'manual',$3,$4,'shipped',$5) RETURNING id, external_ref`,
          [ctx.workspace.id, sh[1], made.external_ref, made.tracking, ctx.session.user_id]
        );
        const tr = await stateMachine.transitionIn(client, ctx.workspace.id, sh[1], 'shipped',
          { actor: 'merchant', userId: ctx.session.user_id, tracking: made.tracking, carrier: made.carrier });
        return { shipment: shipment.rows[0], tr };
      });
      const latest = await ord.getState(ctx.workspace.id);
      return mw.json(res, 200, { ok: true, rev: latest.rev, status: out.tr.status, shipment: out.shipment });
    } catch (e) {
      if (e.status) return mw.json(res, e.status, { ok: false, error: e.message });
      throw e;
    }
  }

  return false;
}

module.exports = { handle };
