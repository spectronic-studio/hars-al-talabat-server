const crypto = require('crypto');
const { query, withTx } = require('../db/pool');
const { WILAYA_NAMES, orderPage, confirmPage } = require('../pages');
const mw = require('../middleware');
const auth = require('../auth');
const ord = require('../db/orders');
const prods = require('../db/products');

async function findPublicWorkspace(publicKey) {
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(String(publicKey || ''))) return null;
  const r = await query(
    `SELECT w.id, w.settings, w.lang, w.rev, pl.public_key
       FROM public_links pl JOIN workspaces w ON w.id = pl.workspace_id
      WHERE pl.public_key = $1 AND pl.active = true`,
    [publicKey]
  );
  return r.rowCount ? r.rows[0] : null;
}

async function handle(req, res, p, url) {
  const op = p.match(/^\/o\/([A-Za-z0-9_-]{12,64})$/);
  if (req.method === 'GET' && op) {
    if (await mw.rateLimited(req, 60, 60000, 'orderpage')) return mw.html(res, 429, '<h1>429</h1>');
    const ws = await findPublicWorkspace(op[1]);
    if (!ws) return mw.html(res, 404, '<h1>404</h1>');
    return mw.html(res, 200, orderPage(ws.settings, url.searchParams.get('src') || '', op[1]));
  }

  if (req.method === 'POST' && p === '/api/public-order') {
    if (await mw.rateLimited(req)) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 8192);
    const ws = await findPublicWorkspace(body.key);
    if (!ws) return mw.json(res, 404, { ok: false, error: 'not found' });
    const customer = String(body.customer || '').trim().slice(0, 80);
    const commune = String(body.commune || '').trim().slice(0, 80);
    const wilaya = String(body.wilaya || '').trim();
    const phone = auth.normalizePhone(body.phone);
    if (!customer || !commune) return mw.json(res, 400, { ok: false, error: 'missing fields' });
    if (!WILAYA_NAMES.includes(wilaya)) return mw.json(res, 400, { ok: false, error: 'invalid wilaya' });
    if (!phone) return mw.json(res, 400, { ok: false, error: 'invalid phone' });
    const s = ws.settings || {};
    let productName = s.codProduct || 'طلب من المتجر';
    let unitPrice = Number(s.codUnitPrice) || 0;
    const qty = Math.max(1, Math.min(20, Number(body.qty) || 1));
    if (body.productId) {
      const pr = await query('SELECT name, price, stock, active FROM products WHERE workspace_id=$1 AND id=$2', [ws.id, String(body.productId)]);
      if (!pr.rowCount || !pr.rows[0].active) return mw.json(res, 400, { ok: false, error: 'product unavailable' });
      if (Number(pr.rows[0].stock) < qty) return mw.json(res, 400, { ok: false, error: 'insufficient stock' });
      productName = pr.rows[0].name;
      unitPrice = Number(pr.rows[0].price);
    }
    const dup = await query(
      `SELECT 1 FROM orders WHERE workspace_id=$1 AND phone_norm=$2
         AND status NOT IN ('cancelled','returned','delivered') LIMIT 1`,
      [ws.id, phone]
    );
    if (dup.rowCount) return mw.json(res, 409, { ok: false, error: 'duplicate active order' });
    const carrierId = s.defaultCarrier || 'yalidine';
    const c = (s.carriers || []).find(x => x.id === carrierId);
    let fee = c?.presets?.[wilaya] != null ? Number(c.presets[wilaya]) : Number(s.defaultShipFee || 700);
    const src = String(body.source || '').trim().slice(0, 80);
    const token = crypto.randomBytes(16).toString('hex');
    let code, rev;
    try {
      const out = await withTx(async client => {
        const codeNew = await ord.nextOrderCode(client, ws.id);
        const customerId = await ord.upsertCustomers(client, ws.id, phone, customer);
        const o = {
          id: 'w' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
          code: codeNew,
          createdAt: new Date().toISOString(),
          customer, phone, wilaya, commune,
          product: productName,
          qty: qty,
          unitPrice: unitPrice,
          channel: src ? `منشور: ${src}` : 'صفحة الطلب COD',
          carrier: carrierId, shipType: 'domicile', shipFee: fee,
          status: 'wait', notes: String(body.notes || '').slice(0, 200),
          tracking: '', confirmedAt: null, returnedReason: null,
          confirmToken: token, confirmDecision: null, confirmAt: null, source: src || 'cod-page'
        };
        o.customerId = customerId;
        const params = ord.orderToParams(ws.id, o, token);
        await require('../db/subscriptions').orderQuota(client, ws.id);
        await client.query(ord.UPSERT_SQL, params);
        await client.query(
          'INSERT INTO order_events(workspace_id, order_id, actor, event_type, payload) VALUES ($1,$2,$3,$4,$5)',
          [ws.id, o.id, 'customer', 'public_order', JSON.stringify({ code: o.code, source: src || 'cod-page' })]
        );
        await ord.bumpRev(client, ws.id);
        const r = await client.query('SELECT rev FROM workspaces WHERE id=$1', [ws.id]);
        return { code: o.code, rev: Number(r.rows[0].rev) };
      });
      code = out.code; rev = out.rev;
    } catch (err) {
      if (err.status) return mw.json(res, err.status, { ok: false, error: err.message });
      if (err.code === '23505') return mw.json(res, 409, { ok: false, error: 'duplicate active order' });
      throw err;
    }
    await mw.audit(ws.id, null, 'public.order_created', req, { status: 'wait' }, 'order', code);
    await mw.audit(ws.id, null, 'order.created', req, { status: 'wait' }, 'order', code);
    return mw.json(res, 201, { ok: true, rev, code, confirmToken: token });
  }

  const cm = p.match(/^\/api\/confirm\/([a-f0-9]{24,64})$/i);
  if (req.method === 'POST' && cm) {
    if (await mw.rateLimited(req, 30, 60000, 'confirm')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 4096);
    const decision = body.decision === 'confirmed' ? 'confirmed' : body.decision === 'declined' ? 'declined' : null;
    if (!decision) return mw.json(res, 400, { ok: false, error: 'invalid decision' });
    const token = cm[1].toLowerCase();
    const result = await withTx(async client => {
      const r = await client.query('SELECT * FROM orders WHERE confirm_token=$1 FOR UPDATE', [token]);
      if (!r.rowCount) return { missing: true };
      const o = r.rows[0], state = require('../db/order-state');
      if (o.confirm_decision != null || !['new','await_confirm'].includes(state.canon(o.status))) return { alreadyDecided: true };
      const status = decision === 'confirmed' ? 'confirmed' : 'cancelled';
      await state.transitionIn(client, o.workspace_id, o.id, status, { actor: 'customer',
        reason: decision === 'declined' ? 'تراجع الزبون قبل الإرسال' : null });
      await client.query('UPDATE orders SET confirm_decision=$3, confirm_at=now() WHERE workspace_id=$1 AND id=$2', [o.workspace_id, o.id, decision]);
      await client.query('INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES ($1,$2,$3,$4,$5)',
        [o.workspace_id, o.id, 'customer', 'confirm_' + decision, JSON.stringify({ code: o.code })]);
      return { workspaceId: o.workspace_id, code: o.code, status };
    });
    if (result.missing) return mw.json(res, 404, { ok: false, error: 'not found' });
    if (result.alreadyDecided) return mw.json(res, 200, { ok: true, alreadyDecided: true });
    await mw.audit(result.workspaceId, null, 'public.confirm_' + decision, req, { status: result.status }, 'order', result.code);
    const rev = await query('SELECT rev FROM workspaces WHERE id=$1', [result.workspaceId]);
    return mw.json(res, 200, { ok: true, rev: Number(rev.rows[0].rev) });
  }

  const cp = p.match(/^\/c\/([a-f0-9]{24,64})$/i);
  if (req.method === 'GET' && cp) {
    const r = await query(
      `SELECT o.*, w.settings, w.lang FROM orders o JOIN workspaces w ON w.id=o.workspace_id
        WHERE o.confirm_token=$1`,
      [cp[1].toLowerCase()]
    );
    const requestedLang = url.searchParams.get('lang');
    if (!r.rowCount) return mw.html(res, 200, confirmPage(null, '', requestedLang === 'fr' ? 'fr' : 'ar', cp[1].toLowerCase()));
    const row = r.rows[0];
    return mw.html(res, 200, confirmPage(row, row.settings?.shopName || 'حارس الطلبات', ['ar', 'fr'].includes(requestedLang) ? requestedLang : row.lang || 'ar', cp[1].toLowerCase()));
  }

  if (req.method === 'GET' && p === '/api/public-products') {
    const key = String(url.searchParams.get('key') || '').trim();
    const ws = await findPublicWorkspace(key);
    if (!ws) return mw.json(res, 404, { ok: false, error: 'not found' });
    if (await mw.rateLimited(req, 60, 60000, 'pubprod')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const list = await prods.listProducts(ws.id, { activeOnly: true });
    const safe = list.map(x => ({ id: x.id, sku: x.sku, name: x.name, price: Number(x.price), stock: x.stock, raw: x.raw_json }));
    return mw.json(res, 200, { ok: true, products: safe });
  }

  return false;
}

module.exports = { handle };
