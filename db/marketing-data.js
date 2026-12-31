const { query } = require('./pool');
const fail = (status, message) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v || '').trim().slice(0, max);
const codeOf = v => text(v, 40).toUpperCase();

async function list(ws) {
  const [c, d] = await Promise.all([
    query('SELECT * FROM marketing_campaigns WHERE workspace_id=$1 ORDER BY created_at DESC', [ws]),
    query('SELECT * FROM discount_codes WHERE workspace_id=$1 ORDER BY created_at DESC', [ws])
  ]);
  return { campaigns: c.rows, discounts: d.rows };
}
async function createCampaign(ws, b) {
  const name = text(b.name, 60), source = text(b.source, 60), medium = text(b.medium, 60);
  if (!name || !source || !medium) throw fail(400, 'missing campaign fields');
  const title = text(b.landingTitle, 100) || name, copy = text(b.landingCopy, 600);
  const productId = text(b.productId, 36) || null;
  if (productId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId)) throw fail(400, 'invalid landing product');
  if (productId && !(await query('SELECT 1 FROM products WHERE workspace_id=$1 AND id=$2 AND active=true', [ws, productId])).rowCount) throw fail(400, 'landing product unavailable');
  try {
    return (await query(`INSERT INTO marketing_campaigns(workspace_id,name,source,medium,landing_title,landing_copy,product_id)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [ws,name,source,medium,title,copy,productId])).rows[0];
  } catch(e) { if (e.code === '23505') throw fail(409, 'campaign already exists'); throw e; }
}
async function getCampaignLanding(store, id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''))) return null;
  const r = await query(`SELECT id,name,source,medium,landing_title,landing_copy,product_id
    FROM marketing_campaigns WHERE workspace_id=$1 AND id=$2 AND active=true`, [store.workspace_id, id]);
  if (!r.rowCount) return null;
  const row = r.rows[0];
  const product = row.product_id ? await require('./store-data').getProductDetail(store, row.product_id) : null;
  return { id: row.id, name: row.name, source: row.source, medium: row.medium,
    title: row.landing_title || row.name, copy: row.landing_copy || '', product };
}
async function createDiscount(ws, b) {
  const code = codeOf(b.code), kind = b.kind, value = Number(b.value), min = Number(b.minSubtotal || 0);
  const max = b.maxUses == null || b.maxUses === '' ? null : Number(b.maxUses);
  const date = (v, inclusiveEnd = false) => {
    if (!v) return null;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(v));
    const d = new Date(day ? v + 'T00:00:00+01:00' : v);
    if (!Number.isFinite(d.getTime())) throw fail(400, 'invalid discount dates');
    if (day && inclusiveEnd) d.setTime(d.getTime() + 86400000);
    return d.toISOString();
  };
  const start = date(b.startsAt), end = date(b.endsAt, true);
  if (!/^[A-Z0-9_-]{3,40}$/.test(code) || !['percent','fixed'].includes(kind) || !Number.isFinite(value) || value<=0 || value>10000000 || (kind==='percent' && value>100) || !Number.isFinite(min) || min<0 || min>10000000 || (max!==null && (!Number.isSafeInteger(max) || max<1 || max>2147483647)) || (start && end && end<=start)) throw fail(400, 'invalid discount');
  try {
    return (await query(`INSERT INTO discount_codes(workspace_id,code,kind,value,min_subtotal,max_uses,starts_at,ends_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [ws,code,kind,value,min,max,start,end])).rows[0];
  } catch(e) { if (e.code === '23505') throw fail(409, 'discount already exists'); throw e; }
}
async function toggle(ws, type, id, active) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || typeof active !== 'boolean') throw fail(400, 'invalid update');
  const table = type === 'campaigns' ? 'marketing_campaigns' : 'discount_codes';
  const r = await query(`UPDATE ${table} SET active=$3 WHERE workspace_id=$1 AND id=$2 RETURNING *`, [ws,id,active]);
  if (!r.rowCount) throw fail(404, 'not found');
  return r.rows[0];
}
async function discountFor(client, ws, raw, subtotal, lock = false) {
  if (!raw) return { amount: 0, id: null, code: null };
  const code = codeOf(raw);
  const r = await client.query(`SELECT *, (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now()) AS in_period
    FROM discount_codes WHERE workspace_id=$1 AND code=$2${lock ? ' FOR UPDATE' : ''}`, [ws,code]);
  const d = r.rows[0];
  if (!d || !d.active || !d.in_period || (d.max_uses != null && d.uses>=d.max_uses) || subtotal<Number(d.min_subtotal)) throw fail(400, 'discount unavailable');
  const amount = Math.min(subtotal, Math.round((d.kind==='percent' ? subtotal*Number(d.value)/100 : Number(d.value))*100)/100);
  return { amount, id: d.id, code: d.code };
}
async function redeem(client, ws, discount, orderId) {
  if (!discount.id) return;
  await client.query('UPDATE discount_codes SET uses=uses+1 WHERE workspace_id=$1 AND id=$2', [ws,discount.id]);
  await client.query('INSERT INTO discount_redemptions(workspace_id,discount_id,order_id,amount) VALUES($1,$2,$3,$4)', [ws,discount.id,orderId,discount.amount]);
}
module.exports = { list, createCampaign, getCampaignLanding, createDiscount, toggle, discountFor, redeem };
