/* محرك طلبات المتجر: كل التحقق من السعر والمخزون والخصم الذري على الخادم فقط */
const crypto = require('crypto');
const { query, withTx } = require('./pool');
const ord = require('./orders');
const auth = require('../auth');
const { WILAYA_NAMES } = require('../pages');
const platformData = require('./platform-data');
const marketing = require('./marketing-data');
const rounded = n => Math.round(n * 100) / 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const err = (status, message) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

function normalizeItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 20) throw err(400, 'invalid items');
  const merged = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object') throw err(400, 'invalid item');
    const productId = String(it.productId || '').toLowerCase();
    const variantId = it.variantId ? String(it.variantId).toLowerCase() : null;
    const qty = Number(it.qty);
    if (!UUID.test(productId) || (variantId && !UUID.test(variantId))) throw err(400, 'invalid product');
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw err(400, 'invalid qty');
    const key = productId + '|' + (variantId || '');
    const prev = merged.get(key);
    const total = (prev ? prev.qty : 0) + qty;
    if (total > 20) throw err(400, 'invalid qty');
    merged.set(key, { productId, variantId, qty: total });
  }
  return [...merged.values()].sort((a, b) => a.productId.localeCompare(b.productId) || String(a.variantId || '').localeCompare(String(b.variantId || '')));
}

function shipFeeFor(settings, wilaya, carrierId) {
  const c = (settings?.carriers || []).find(x => x.id === carrierId) || (settings?.carriers || [])[0];
  if (c && c.presets && c.presets[wilaya] != null) return Math.max(0, Number(c.presets[wilaya]) || 0);
  return Math.max(0, Number(settings?.defaultShipFee ?? 700) || 0);
}

function fingerprint(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

async function loadOrderLine(client, wsId, it, lock = false) {
  const suffix = lock ? ' FOR UPDATE' : '';
  const pr = await client.query('SELECT id, name, price, stock, active FROM products WHERE workspace_id=$1 AND id=$2' + suffix, [wsId, it.productId]);
  if (!pr.rowCount || !pr.rows[0].active) throw err(400, 'product unavailable');
  const prod = pr.rows[0];
  let variant = null;
  if (it.variantId) {
    const vr = await client.query('SELECT * FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND id=$3 AND active=true' + suffix,
      [wsId, it.productId, it.variantId]);
    if (!vr.rowCount) throw err(400, 'variant unavailable');
    variant = vr.rows[0];
  } else {
    const has = await client.query('SELECT 1 FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND active=true LIMIT 1', [wsId, it.productId]);
    if (has.rowCount) throw err(400, 'variant required');
  }
  const available = Number(variant ? variant.stock : prod.stock);
  const unitPrice = Number(variant && variant.price_override != null ? variant.price_override : prod.price);
  return { prod, variant, available, unitPrice };
}

async function checkoutShipping(wsId, wilaya = '') {
  if (wilaya && !WILAYA_NAMES.includes(wilaya)) throw err(400, 'invalid wilaya');
  const ws = await query('SELECT settings FROM workspaces WHERE id=$1', [wsId]);
  const settings = ws.rows[0]?.settings || {};
  const carrier = clean(settings.defaultCarrier, 60) || 'yalidine';
  return { carrier, shipFee: wilaya ? shipFeeFor(settings, wilaya, carrier) : null };
}

async function quoteStoreCart(store, body = {}) {
  const items = normalizeItems(body.items);
  const shipping = await checkoutShipping(store.workspace_id, clean(body.wilaya, 60));
  const lines = [], issues = [];
  for (const it of items) {
    try {
      const { prod, variant, available, unitPrice } = await loadOrderLine({ query }, store.workspace_id, it);
      lines.push({ productId: prod.id, variantId: variant?.id || null, name: variant ? prod.name + ' — ' + variant.name : prod.name,
        qty: it.qty, max: available, unitPrice, lineTotal: unitPrice * it.qty });
      if (it.qty > available) issues.push({ productId: it.productId, variantId: it.variantId, reason: 'insufficient stock', max: available });
    } catch (e) {
      if (!e.status) throw e;
      issues.push({ productId: it.productId, variantId: it.variantId, reason: e.message, max: 0 });
    }
  }
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount = await marketing.discountFor({ query }, store.workspace_id, body.discountCode, subtotal);
  return { lines, issues, subtotal, discount: discount.amount, discountCode: discount.code, shipFee: shipping.shipFee,
    total: shipping.shipFee == null ? null : rounded(subtotal - discount.amount + shipping.shipFee) };
}

async function createStoreOrder(store, body = {}, { visitorToken = '', reqHeaders = {}, merchantUserId = null } = {}) {
  const wsId = store.workspace_id;
  const items = normalizeItems(body.items);
  const customer = clean(body.customer, 80);
  const commune = clean(body.commune, 80);
  const address = clean(body.address, 200);
  const wilaya = clean(body.wilaya, 60);
  const phone = auth.normalizePhone(body.phone);
  const notes = clean(body.notes, 200);
  if (customer.length < 2 || !phone || !WILAYA_NAMES.includes(wilaya) || commune.length < 2) throw err(400, 'missing fields');

  const utm = {
    utmSource: clean(body.utm?.utm_source, 80) || null,
    utmMedium: clean(body.utm?.utm_medium, 80) || null,
    utmCampaign: clean(body.utm?.utm_campaign, 80) || null,
    utmContent: clean(body.utm?.utm_content, 80) || null
  };
  const idemKey = clean(reqHeaders['idempotency-key'] || body.idempotencyKey, 80);
  const validIdem = /^[A-Za-z0-9_-]{8,80}$/.test(idemKey) ? idemKey : null;
  const fp = fingerprint({ items, phone, wilaya, commune, customer, address, ...(body.discountCode ? { discountCode: clean(body.discountCode, 40).toUpperCase() } : {}) });

  if (validIdem) {
    const old = await query('SELECT * FROM orders WHERE workspace_id=$1 AND idempotency_key=$2', [wsId, validIdem]);
    if (old.rowCount) {
      const row = old.rows[0];
      const oldFp = row.raw_json && typeof row.raw_json === 'object' ? row.raw_json.idem_fp : null;
      if (oldFp !== fp) throw err(409, 'idempotency conflict');
      return { idempotent: true, orderId: row.id, code: row.code, confirmToken: row.confirm_token, status: row.status,
        subtotal: oldFp && row.raw_json?.subtotal, total: row.raw_json?.total, shipFee: Number(row.ship_fee) || 0 };
    }
  }

  const { carrier, shipFee: fee } = await checkoutShipping(wsId, wilaya);
  const orderId = 'st' + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
  const confirmToken = crypto.randomBytes(16).toString('hex');

  const result = await withTx(async client => {
    await platformData.assertOrderQuota(client, wsId);
    const lines = [];
    for (const it of items) {
      const { prod, variant, available, unitPrice } = await loadOrderLine(client, wsId, it, true);
      if (available < it.qty) throw err(409, 'insufficient stock');
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw err(400, 'invalid price');
      if (variant) {
        await client.query('UPDATE product_variants SET stock=stock-$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, variant.id, it.qty]);
      } else {
        await client.query('UPDATE products SET stock=stock-$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, prod.id, it.qty]);
      }
      await client.query(
        `INSERT INTO inventory_moves(workspace_id,product_id,variant_id,delta,reason,order_id,actor)
         VALUES ($1,$2,$3,$4,'order',$5,'customer')`,
        [wsId, prod.id, variant ? variant.id : null, -it.qty, orderId]
      );
      lines.push({
        productId: prod.id, variantId: variant ? variant.id : null,
        name: variant ? `${prod.name} — ${variant.name}` : prod.name,
        options: variant ? variant.options || {} : {},
        unitPrice, qty: it.qty, lineTotal: unitPrice * it.qty
      });
    }

    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const discount = await marketing.discountFor(client, wsId, body.discountCode, subtotal, true);
    const total = rounded(subtotal - discount.amount + fee);
    if (body.expectedTotal != null && rounded(Number(body.expectedTotal)) !== total) throw err(409, 'total changed');
    const code = await ord.nextOrderCode(client, wsId);
    const customerId = await ord.upsertCustomers(client, wsId, phone, customer);
    const o = {
      id: orderId, code, createdAt: new Date().toISOString(),
      customer, phone, wilaya, commune,
      product: lines.length === 1 ? lines[0].name : `${lines[0].name} +${lines.length - 1}`,
      qty: lines.reduce((s, l) => s + l.qty, 0),
      unitPrice: lines[0].unitPrice,
      channel: merchantUserId ? 'manual-import' : `متجر ${store.slug}`,
      carrier, shipType: 'domicile', shipFee: fee,
      status: 'wait', notes, tracking: '', confirmedAt: null, returnedReason: null,
      confirmToken, confirmDecision: null, confirmAt: null, source: merchantUserId ? 'manual-import' : (utm.utmSource || 'storefront'),
      customerId,
      // حقول توافق محفوظة داخل raw_json للتحقق من idempotency ولتفاصيل السلة
      address, storeSlug: store.slug, lines, subtotal, total, discount: discount.amount, discountCode: discount.code,
      idem_key: validIdem, idem_fp: fp, utm
    };
    await client.query(ord.UPSERT_SQL, ord.orderToParams(wsId, o, confirmToken));
    await marketing.redeem(client, wsId, discount, orderId);
    if (validIdem) {
      try {
        await client.query('UPDATE orders SET idempotency_key=$3 WHERE workspace_id=$1 AND id=$2', [wsId, orderId, validIdem]);
      } catch (e) {
        if (e.code === '23505') throw err(409, 'idempotency conflict');
        throw e;
      }
    }
    for (const l of lines) {
      await client.query(
        `INSERT INTO order_items(workspace_id,order_id,product_id,variant_id,name_snapshot,options_snapshot,unit_price,qty,line_total)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
        [wsId, orderId, l.productId, l.variantId, l.name, JSON.stringify(l.options), l.unitPrice, l.qty, l.lineTotal]
      );
    }
    if (!merchantUserId) {
    const token = /^[a-f0-9]{16,64}$/i.test(String(visitorToken || '')) ? String(visitorToken).toLowerCase() : crypto.randomBytes(12).toString('hex');
    await client.query(
      `INSERT INTO order_attribution(workspace_id,visitor_token,utm_source,utm_medium,utm_campaign,utm_content,landing_path,order_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (workspace_id, visitor_token) DO UPDATE SET order_id=COALESCE(order_attribution.order_id, EXCLUDED.order_id)`,
      [wsId, token, utm.utmSource, utm.utmMedium, utm.utmCampaign, utm.utmContent, clean(reqHeaders['referer'], 200) || null, orderId]
    );
    }
    await client.query(
      'INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES ($1,$2,$3,$4,$5)',
      [wsId, orderId, merchantUserId ? 'merchant' : 'customer', merchantUserId ? 'manual_order' : 'store_order', JSON.stringify({ code, lines: lines.length, total, ...(merchantUserId ? { userId: merchantUserId } : {}) })]
    );
    await ord.bumpRev(client, wsId);
    return { idempotent: false, orderId, code, confirmToken, status: 'wait', subtotal, discount: discount.amount, discountCode: discount.code, total, shipFee: fee, items: lines };
  });
  return result;
}

async function captureAttribution(store, body = {}, visitorToken = '') {
  const token = /^[a-f0-9]{16,64}$/i.test(String(visitorToken || '')) ? String(visitorToken).toLowerCase() : crypto.randomBytes(12).toString('hex');
  const utm = {
    utmSource: clean(body.utm_source, 80) || null,
    utmMedium: clean(body.utm_medium, 80) || null,
    utmCampaign: clean(body.utm_campaign, 80) || null,
    utmContent: clean(body.utm_content, 80) || null
  };
  await query(
    `INSERT INTO order_attribution(workspace_id,visitor_token,utm_source,utm_medium,utm_campaign,utm_content,landing_path)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (workspace_id, visitor_token) DO NOTHING`,
    [store.workspace_id, token, utm.utmSource, utm.utmMedium, utm.utmCampaign, utm.utmContent, clean(body.landingPath, 200) || null]
  );
  return token;
}

async function getOrderTracking(store, token) {
  if (!/^[a-f0-9]{24,64}$/i.test(String(token || ''))) return null;
  const r = await query('SELECT id, code, status, tracking, carrier, created_at, raw_json FROM orders WHERE workspace_id=$1 AND confirm_token=$2', [store.workspace_id, String(token).toLowerCase()]);
  if (!r.rowCount) return null;
  const row = r.rows[0];
  const raw = row.raw_json && typeof row.raw_json === 'object' ? row.raw_json : {};
  const events = await query(`SELECT payload,created_at FROM order_events WHERE workspace_id=$1 AND order_id=$2
    AND event_type='status.transition' ORDER BY id ASC`, [store.workspace_id, row.id]);
  return {
    code: row.code, status: row.status,
    tracking: row.tracking || '', carrier: row.carrier || '',
    history: [{ status: 'new', at: row.created_at }, ...events.rows.map(e => ({ status: e.payload?.to_status, at: e.created_at })).filter(e => e.status)],
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    total: raw.total != null ? Number(raw.total) : null,
    itemsCount: Array.isArray(raw.lines) ? raw.lines.length : 1
  };
}

module.exports = { createStoreOrder, quoteStoreCart, captureAttribution, getOrderTracking };
