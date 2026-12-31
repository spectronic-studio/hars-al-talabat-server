/* لوحة التاجر M3: جميع المسارات تستخدم workspace_id من الجلسة، ولا تكتب عبر /api/state */
const mw = require('../middleware');
const perms = require('../permissions');
const md = require('../db/merchant-data');

const UUID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
const RE = {
  store: /^\/api\/merchant\/store$/,
  categories: /^\/api\/merchant\/categories$/,
  category: new RegExp(`^/api/merchant/categories/${UUID}$`, 'i'),
  products: /^\/api\/merchant\/products$/,
  product: new RegExp(`^/api/merchant/products/${UUID}$`, 'i'),
  variants: new RegExp(`^/api/merchant/products/${UUID}/variants$`, 'i'),
  variant: new RegExp(`^/api/merchant/products/${UUID}/variants/${UUID}$`, 'i'),
  images: new RegExp(`^/api/merchant/products/${UUID}/images$`, 'i'),
  image: new RegExp(`^/api/merchant/products/${UUID}/images/${UUID}$`, 'i'),
  moves: /^\/api\/merchant\/inventory\/moves$/,
  campaign: /^\/api\/merchant\/campaigns\/link$/,
  attribution: /^\/api\/merchant\/attribution$/,
  orders: /^\/api\/merchant\/orders$/
};

async function ctxFor(req, res, minRole = 'readonly', permission = null) {
  const ctx = await mw.requireAuth(req, res, minRole);
  if (!ctx) return null;
  const wanted = String(req.headers['x-workspace-id'] || '').trim();
  if (wanted && wanted !== ctx.workspace.id) {
    mw.json(res, 403, { ok: false, error: 'forbidden' });
    return null;
  }
  if (permission && !perms.can(ctx.workspace.role, ctx.workspace.permissions, permission)) {
    mw.json(res, 403, { ok: false, error: 'forbidden' });
    return null;
  }
  return ctx;
}

async function run(req, res, url, fn, { minRole = 'readonly', permission = null, write = false } = {}) {
  if (write && !mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
  const ctx = await ctxFor(req, res, minRole, permission);
  if (!ctx) return;
  try {
    const out = await fn(ctx, url);
    if (out !== undefined) return mw.json(res, out.status || 200, out.body);
  } catch (e) {
    if (e.status) return mw.json(res, e.status, { ok: false, error: e.message });
    throw e;
  }
}

async function handle(req, res, p, url) {
  const M = req.method;
  if (!p.startsWith('/api/merchant/')) return false;

  if (p === '/api/merchant/templates' && M === 'GET') return run(req, res, url, async ctx =>
    ({ body: { ok: true, ...await require('../db/template-access').access(ctx.workspace.id) } }));
  const templatePurchase = p.match(/^\/api\/merchant\/templates\/([a-z0-9-]{2,48})\/purchase$/);
  if (templatePurchase && M === 'POST') return run(req, res, url, async ctx => {
    const purchase = await require('../db/template-access').requestPurchase(ctx.workspace.id, ctx.session.user_id, templatePurchase[1]);
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'template.purchase_requested', req,
      { plan: templatePurchase[1] }, 'template', templatePurchase[1]);
    return { status: 201, body: { ok: true, purchase } };
  }, { minRole: 'owner', write: true });

  if (p === '/api/merchant/store/preview' && M === 'GET') {
    const ctx = await ctxFor(req, res); if (!ctx) return;
    const r = await require('../db/pool').query('SELECT * FROM stores WHERE workspace_id=$1', [ctx.workspace.id]);
    if (!r.rowCount) return mw.json(res, 404, { ok: false, error: 'store required' });
    const data = await require('../db/store-data').getStorefront(r.rows[0]);
    data.lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    data.noindex = true;
    return mw.html(res, 200, require('../pages-store').renderStorePage(data));
  }

  if (p === '/api/merchant/store/design-versions' && M === 'GET') return run(req, res, url, async ctx =>
    ({ body: { ok: true, versions: await md.listDesignVersions(ctx.workspace.id) } }));
  const designRestore = p.match(/^\/api\/merchant\/store\/design-versions\/([0-9a-f-]{36})\/restore$/i);
  if (designRestore && M === 'POST') return run(req, res, url, async ctx => {
    const store = await md.restoreDesignVersion(ctx.workspace.id, designRestore[1]);
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'store.design.restored', req, {}, 'store', designRestore[1]);
    return { body: { ok: true, store } };
  }, { minRole: 'owner', write: true });

  if (RE.store.test(p)) {
    if (M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, store: await md.getStore(ctx.workspace.id) } }));
    if (M === 'POST' || M === 'PATCH') {
      return run(req, res, url, async ctx => {
        const body = await mw.readBody(req, 32 * 1024);
        const store = await md.saveStore(ctx.workspace.id, body || {}, { create: M === 'POST' });
        await mw.audit(ctx.workspace.id, ctx.session.user_id, M === 'POST' ? 'store.created' : 'store.updated', req, { fields_count: Object.keys(body || {}).length, status: store.published ? 'published' : 'draft' }, 'store', store.slug);
        return { status: M === 'POST' ? 201 : 200, body: { ok: true, store } };
      }, { minRole: 'owner', write: true });
    }
  }

  if (RE.categories.test(p)) {
    if (M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, categories: await md.listCategories(ctx.workspace.id) } }));
    if (M === 'POST') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 8192);
      const category = await md.createCategory(ctx.workspace.id, body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'category.created', req, {}, 'category', category.id);
      return { status: 201, body: { ok: true, category } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
  }
  const cm = p.match(RE.category);
  if (cm) {
    if (M === 'PATCH') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 8192);
      const category = await md.updateCategory(ctx.workspace.id, cm[1], body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'category.updated', req, {}, 'category', cm[1]);
      return { body: { ok: true, category } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
    if (M === 'DELETE') return run(req, res, url, async ctx => {
      await md.deleteCategory(ctx.workspace.id, cm[1]);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'category.deleted', req, {}, 'category', cm[1]);
      return { body: { ok: true } };
    }, { minRole: 'owner', write: true });
  }

  if (RE.products.test(p)) {
    if (M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, products: await md.listProducts(ctx.workspace.id) } }));
    if (M === 'POST') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 64 * 1024);
      if (body?.pageStyle && body.pageStyle !== 'standard') await require('../db/template-access').requireProductLayoutAccess(ctx.workspace.id, body.pageStyle);
      const product = await md.createMerchantProduct(ctx.workspace.id, body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.product_created', req, { fields_count: Object.keys(body || {}).length }, 'product', product.id);
      return { status: 201, body: { ok: true, product } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
  }
  const pm = p.match(RE.product);
  if (pm) {
    if (M === 'PATCH') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 64 * 1024);
      if (body?.pageStyle && body.pageStyle !== 'standard') await require('../db/template-access').requireProductLayoutAccess(ctx.workspace.id, body.pageStyle);
      const product = await md.updateMerchantProduct(ctx.workspace.id, pm[1], body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.product_updated', req, {}, 'product', pm[1]);
      return { body: { ok: true, product } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
    if (M === 'DELETE') return run(req, res, url, async ctx => {
      await md.deleteMerchantProduct(ctx.workspace.id, pm[1]);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.product_deleted', req, {}, 'product', pm[1]);
      return { body: { ok: true } };
    }, { minRole: 'owner', write: true });
  }
  const media = p.match(/^\/api\/merchant\/products\/([0-9a-f-]{36})\/media$/i);
  if (media && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 3 * 1024 * 1024);
    const image = await require('../db/product-media').addProductMedia(ctx.workspace.id, media[1], body || {});
    return { status: 201, body: { ok: true, image } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  const vm = p.match(RE.variants);
  if (vm && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 16 * 1024);
    const variant = await md.createVariant(ctx.workspace.id, vm[1], body || {});
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'variant.created', req, {}, 'product', vm[1]);
    return { status: 201, body: { ok: true, variant } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  const v1 = p.match(RE.variant);
  if (v1) {
    if (M === 'PATCH') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 16 * 1024);
      const variant = await md.updateVariant(ctx.workspace.id, v1[1], v1[2], body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'variant.updated', req, {}, 'product', v1[1]);
      return { body: { ok: true, variant } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
    if (M === 'DELETE') return run(req, res, url, async ctx => {
      await md.deleteVariant(ctx.workspace.id, v1[1], v1[2]);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'variant.deleted', req, {}, 'product', v1[1]);
      return { body: { ok: true } };
    }, { minRole: 'owner', write: true });
  }
  const im = p.match(RE.images);
  if (im && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 8192);
    const image = await md.addImage(ctx.workspace.id, im[1], body || {});
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'image.created', req, {}, 'product', im[1]);
    return { status: 201, body: { ok: true, image } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  const i1 = p.match(RE.image);
  if (i1 && M === 'PATCH') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 8192);
    const image = await md.updateImage(ctx.workspace.id, i1[1], i1[2], body || {});
    return { body: { ok: true, image } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  if (i1 && M === 'DELETE') return run(req, res, url, async ctx => {
    await md.deleteImage(ctx.workspace.id, i1[1], i1[2]);
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'image.deleted', req, {}, 'product', i1[1]);
    return { body: { ok: true } };
  }, { minRole: 'owner', write: true });

  if (RE.moves.test(p)) {
    if (M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, moves: await md.listInventoryMoves(ctx.workspace.id, url.searchParams.get('limit')) } }));
    if (M === 'POST') return run(req, res, url, async ctx => {
      const body = await mw.readBody(req, 8192);
      const move = await md.adjustInventory(ctx.workspace.id, body || {});
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'inventory.adjusted', req, { reason: move.reason }, 'product', move.productId);
      return { status: 201, body: { ok: true, move } };
    }, { minRole: 'staff', permission: 'orders:write', write: true });
  }

  if (RE.campaign.test(p) && M === 'GET') return run(req, res, url, async ctx => {
    await require('../db/subscriptions').feature(ctx.workspace.id, 'marketing');
    const store = await md.getStore(ctx.workspace.id);
    if (!store.slug) return { body: { ok: true, links: [] } };
    const source = md.clean(url.searchParams.get('source') || 'campaign', 60);
    const medium = md.clean(url.searchParams.get('medium') || 'social', 60);
    const campaign = md.clean(url.searchParams.get('campaign') || 'launch', 60);
    const content = md.clean(url.searchParams.get('content') || '', 60);
    const q = new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: campaign });
    if (content) q.set('utm_content', content);
    return { body: { ok: true, links: [{ source, medium, campaign, url: '/s/' + store.slug + '?' + q.toString() }] } };
  });
  if (RE.attribution.test(p) && M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, attribution: await md.listAttribution(ctx.workspace.id, url.searchParams.get('limit')) } }));
  if (p === '/api/merchant/confirmation/agents' && M === 'GET') return run(req, res, url, async ctx =>
    ({ body: { ok: true, agents: await require('../db/confirmation-center').agents(ctx.workspace.id) } }));
  if (p === '/api/merchant/connections' && M === 'GET') return run(req, res, url, async ctx =>
    ({ body: { ok: true, ...await require('../db/merchant-connections').list(ctx.workspace.id) } }));
  const connection = p.match(/^\/api\/merchant\/connections\/(domain|shipping)$/);
  if (connection && ['POST','DELETE'].includes(M)) return run(req, res, url, async ctx => {
    const connections = require('../db/merchant-connections');
    if (M === 'DELETE') {
      await connections.cancel(ctx.workspace.id, connection[1]);
      await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.connection.removed', req, {}, 'connection', connection[1]);
      return { body: { ok: true } };
    }
    const body = await mw.readBody(req, 4096);
    const saved = await connections.save(ctx.workspace.id, connection[1], body?.value);
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.connection.requested', req, {}, 'connection', connection[1]);
    return { body: { ok: true, request: saved } };
  }, { minRole: 'owner', write: true });
  if (p === '/api/merchant/connections/shipping/credentials' && M === 'PUT') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 8192);
    const saved = await require('../db/merchant-connections').saveCredentials(ctx.workspace.id,
      String(body?.provider || ''), body?.apiId, body?.apiToken);
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.carrier.credentials.saved', req, {}, 'carrier', saved.provider);
    return { body: { ok: true, credential: saved } };
  }, { minRole: 'owner', write: true });
  if (p === '/api/merchant/confirmation/queue' && M === 'GET') return run(req, res, url, async ctx =>
    ({ body: { ok: true, queue: await require('../db/order-insights').queue(ctx.workspace.id) } }));
  if (['/api/merchant/order-import/preview', '/api/merchant/order-import/commit'].includes(p) && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 65536);
    const importer = require('../db/order-import');
    const result = p.endsWith('/preview') ? await importer.preview(ctx.workspace.id, body || {})
      : await importer.commit(ctx.workspace.id, ctx.session.user_id, body || {});
    return { body: { ok: true, ...result } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  const contact = p.match(/^\/api\/merchant\/orders\/([A-Za-z0-9_-]{1,80})\/contact$/);
  if (contact && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 8192);
    const result = await require('../db/confirmation-center').record(ctx.workspace.id, contact[1], ctx.session.user_id, body);
    return { body: { ok: true, contact: result } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });
  const reconciliation = p.match(/^\/api\/merchant\/orders\/([A-Za-z0-9_-]{1,80})\/reconciliation$/);
  if (reconciliation && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 8192);
    const result = await require('../db/shipping-reconciliation').record(ctx.workspace.id, reconciliation[1], ctx.session.user_id, body || {});
    return { body: { ok: true, reconciliation: result } };
  }, { minRole: 'owner', write: true });
  if (RE.orders.test(p) && M === 'GET') return run(req, res, url, async ctx => ({ body: { ok: true, orders: await md.listMerchantOrders(ctx.workspace.id, url.searchParams.get('limit'), url.searchParams.get('offset')) } }));
  if (p === '/api/merchant/store-reports' && M === 'GET') return run(req, res, url, async ctx => {
    const r = await require('../db/pool').query(`SELECT id,submitted_slug,category,details,status,merchant_response,created_at,updated_at,merchant_responded_at
      FROM store_reports WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 50`, [ctx.workspace.id]);
    return { body: { ok: true, reports: r.rows } };
  }, { minRole: 'owner' });
  const reportResponse = p.match(/^\/api\/merchant\/store-reports\/([0-9a-f-]{36})\/response$/i);
  if (reportResponse && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 4096);
    const response = String(body.response || '').trim();
    if (response.length < 20 || response.length > 2000) throw md.err(400, 'response must be between 20 and 2000 characters');
    const r = await require('../db/pool').query(`UPDATE store_reports SET merchant_response=$3,merchant_responded_at=now(),updated_at=now()
      WHERE workspace_id=$1 AND id=$2 RETURNING id`, [ctx.workspace.id,reportResponse[1],response]);
    if (!r.rowCount) throw md.err(404, 'report not found');
    await mw.audit(ctx.workspace.id, ctx.session.user_id, 'merchant.store_report_responded', req, {}, 'store_report', reportResponse[1]);
    return { body: { ok: true } };
  }, { minRole: 'owner', write: true });
  const orderAction = p.match(/^\/api\/merchant\/orders\/([A-Za-z0-9_-]{1,80})\/(status|shipment)$/);
  if (orderAction && M === 'POST') return run(req, res, url, async ctx => {
    const body = await mw.readBody(req, 4096);
    const [, id, action] = orderAction;
    if (action === 'shipment') {
      const adapter = body.adapter === 'simulated' ? 'simulated' : 'manual';
      const tracking = md.clean(body.tracking, 120);
      const carrier = md.clean(body.carrier, 60);
      if (adapter === 'manual' && (!tracking || !carrier)) throw md.err(400, 'tracking and carrier required');
      const out = await require('../db/platform-data').createShipment(ctx.workspace.id, id, adapter, {
        tracking, carrier, actor: 'merchant', userId: ctx.session.user_id
      });
      return { status: 201, body: { ok: true, shipment: out.shipment, status: out.transition.status } };
    }
    const state = require('../db/order-state');
    if (['cancelled','returned'].includes(body.status) && !md.clean(body.reason, 300)) throw md.err(400, 'reason required');
    if (body.status === 'shipped') {
      const sh = await require('../db/pool').query("SELECT id FROM shipments WHERE workspace_id=$1 AND order_id=$2 AND status='shipment_created'", [ctx.workspace.id, id]);
      if (!sh.rowCount) throw md.err(409, 'shipment required');
    }
    const tr = await state.transition(ctx.workspace.id, id, body.status, {
      actor: 'merchant', userId: ctx.session.user_id, reason: md.clean(body.reason, 300) || null
    });
    return { body: { ok: true, status: tr.status, restored: tr.restored } };
  }, { minRole: 'staff', permission: 'orders:write', write: true });

  return mw.json(res, 404, { ok: false, error: 'not found' });
}

module.exports = { handle, ctxFor, run };
