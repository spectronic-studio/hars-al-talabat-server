const mw = require('../middleware');
const perms = require('../permissions');
const auth = require('../auth');
const prods = require('../db/products');

async function resolveWorkspace(req, res, minRole = 'readonly', permission = null) {
  const ctx = await mw.requireAuth(req, res, minRole);
  if (!ctx) return null;
  const wanted = String(req.headers['x-workspace-id'] || '').trim();
  if (wanted && wanted !== ctx.workspace.id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(wanted)) {
      mw.json(res, 403, { ok: false, error: 'forbidden' }); return null;
    }
    const other = await auth.getWorkspaceForUser(ctx.session.user_id, wanted);
    const rank = { readonly: 0, staff: 1, owner: 2 };
    if (!other || (rank[other.role] ?? -1) < (rank[minRole] ?? 0)) {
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

async function handle(req, res, p) {
  if (p === '/api/products' && req.method === 'GET') {
    const ctx = await resolveWorkspace(req, res, 'readonly');
    if (!ctx) return;
    const list = await prods.listProducts(ctx.workspace.id, { activeOnly: req.url.includes('active=1') });
    return mw.json(res, 200, { ok: true, products: list });
  }
  if (p === '/api/products' && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
    if (!ctx) return;
    const body = await mw.readBody(req, 64 * 1024);
    try {
      const prod = await prods.createProduct(ctx.workspace.id, body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'product.created', req, { fields_count: Object.keys(body || {}).length }, 'product', prod.id);
      return mw.json(res, 201, { ok: true, product: prod });
    } catch (e) { return mw.json(res, e.status || 400, { ok: false, error: e.message }); }
  }
  const m = p.match(/^\/api\/products\/([0-9a-f-]{36})$/i);
  if (m) {
    const id = m[1];
    if (req.method === 'GET') {
      const ctx = await resolveWorkspace(req, res, 'readonly');
      if (!ctx) return;
      const prod = await prods.getProduct(ctx.workspace.id, id);
      if (!prod) return mw.json(res, 404, { ok: false, error: 'not found' });
      return mw.json(res, 200, { ok: true, product: prod });
    }
    if (req.method === 'PATCH') {
      if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
      const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
      if (!ctx) return;
      const body = await mw.readBody(req, 64 * 1024);
      try {
        const prod = await prods.updateProduct(ctx.workspace.id, id, body || {});
        await mw.audit(ctx.workspace.id, ctx.session.user_id, 'product.updated', req, {}, 'product', id);
        return mw.json(res, 200, { ok: true, product: prod });
      } catch (e) { return mw.json(res, e.status || 400, { ok: false, error: e.message }); }
    }
    if (req.method === 'DELETE') {
      if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
      const ctx = await resolveWorkspace(req, res, 'owner');
      if (!ctx) return;
      try {
        await prods.deleteProduct(ctx.workspace.id, id);
        await mw.audit(ctx.workspace.id, ctx.session.user_id, 'product.deleted', req, {}, 'product', id);
        return mw.json(res, 200, { ok: true });
      } catch (e) { return mw.json(res, e.status || 400, { ok: false, error: e.message }); }
    }
  }
  const sm = p.match(/^\/api\/products\/([0-9a-f-]{36})\/stock$/i);
  if (sm && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const ctx = await resolveWorkspace(req, res, 'staff', 'orders:write');
    if (!ctx) return;
    const body = await mw.readBody(req, 8192);
    const delta = Number(body.delta);
    if (!Number.isFinite(delta)) return mw.json(res, 400, { ok: false, error: 'invalid delta' });
    try {
      const prod = await prods.adjustStock(ctx.workspace.id, sm[1], delta);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'product.stock_adjusted', req, {}, 'product', sm[1]);
      return mw.json(res, 200, { ok: true, product: prod });
    } catch (e) { return mw.json(res, e.status || 400, { ok: false, error: e.message }); }
  }
  return false;
}

module.exports = { handle };
