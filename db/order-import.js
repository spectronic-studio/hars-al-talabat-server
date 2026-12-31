const crypto = require('crypto');
const { normalizePhone } = require('../auth');
const { WILAYA_NAMES } = require('../pages');
const { createStoreOrder, quoteStoreCart } = require('./store-orders');
const { query } = require('./pool');
const fail = message => Object.assign(new Error(message), { status: 400 });
const digits = s => String(s || '').replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) - (c >= '۰' ? 0x6f0 : 0x660)));

function parse(text) {
  if (typeof text !== 'string' || text.length > 30000) throw fail('invalid import text');
  const lines = text.split(/\r?\n/).map((line, i) => ({ line: i + 1, text: line.trim() })).filter(x => x.text);
  if (!lines.length || lines.length > 101) throw fail('import requires 1 to 100 rows');
  if (/^(الاسم|nom|name)\s*[|;]/i.test(lines[0].text)) lines.shift();
  if (!lines.length || lines.length > 100) throw fail('import requires 1 to 100 rows');
  const seen = new Set();
  return lines.map(({ line, text }) => {
    const parts = text.split(/[|;]/).map(x => x.trim());
    const [customer, rawPhone, rawWilaya, commune, rawQty] = parts;
    const phone = normalizePhone(digits(rawPhone));
    const w = digits(rawWilaya).replace(/^0+(?=\d)/, '');
    const wilaya = /^\d+$/.test(w) ? WILAYA_NAMES[Number(w) - 1] : w;
    const qty = Number(digits(rawQty));
    let error = null;
    if (parts.length !== 5) error = 'expected five fields';
    else if (!customer || customer.length < 2 || customer.length > 80 || !phone || !WILAYA_NAMES.includes(wilaya) || !commune || commune.length < 2 || commune.length > 80 || !Number.isInteger(qty) || qty < 1 || qty > 20) error = 'invalid customer, phone, wilaya, commune or quantity';
    else if (seen.has(phone)) error = 'duplicate phone in this batch';
    if (!error) seen.add(phone);
    return { line, customer, phone, wilaya, commune, qty, error };
  });
}

async function preview(ws, body) {
  const rows = parse(body.text);
  const productId = String(body.productId || ''), variantId = body.variantId ? String(body.variantId) : null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(productId) || (variantId && !uuid.test(variantId))) throw fail('invalid product');
  const valid = rows.find(r => !r.error);
  if (valid) {
    const q = await quoteStoreCart({ workspace_id: ws }, { items: [{ productId, variantId, qty: 1 }], wilaya: valid.wilaya });
    if (q.issues.length && !q.lines.length) throw fail('product unavailable');
  }
  return { rows, productId, variantId };
}

async function commit(ws, userId, body) {
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(String(body.batchId || ''))) throw fail('invalid batch id');
  const { rows, productId, variantId } = await preview(ws, body);
  const store = (await query('SELECT slug FROM stores WHERE workspace_id=$1', [ws])).rows[0];
  if (!store) throw fail('store required');
  const results = [];
  for (const row of rows) {
    if (row.error) { results.push({ line: row.line, error: row.error }); continue; }
    const key = crypto.createHash('sha256').update(`${body.batchId}:${row.line}`).digest('hex');
    try {
      const result = await createStoreOrder({ workspace_id: ws, slug: store.slug }, {
        customer: row.customer, phone: row.phone, wilaya: row.wilaya, commune: row.commune,
        items: [{ productId, variantId, qty: row.qty }], idempotencyKey: key
      }, { merchantUserId: userId });
      results.push({ line: row.line, code: result.code, idempotent: result.idempotent });
    } catch (e) {
      if (!e.status) throw e;
      results.push({ line: row.line, error: e.message });
    }
  }
  return { results };
}
module.exports = { parse, preview, commit };
