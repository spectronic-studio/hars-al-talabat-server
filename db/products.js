const { query, withTx } = require('./pool');

async function listProducts(wsId, { activeOnly = false } = {}) {
  const r = await query(
    `SELECT id, workspace_id, sku, name, price, stock, active, raw_json, created_at, updated_at
       FROM products WHERE workspace_id=$1 ${activeOnly ? 'AND active=true' : ''} ORDER BY name ASC`,
    [wsId]
  );
  return r.rows;
}

async function getProduct(wsId, id) {
  const r = await query('SELECT * FROM products WHERE workspace_id=$1 AND id=$2', [wsId, id]);
  return r.rows[0] || null;
}

async function createProduct(wsId, p) {
  const name = String(p.name || '').trim().slice(0, 200);
  if (!name) throw Object.assign(new Error('name required'), { status: 400 });
  const price = Number(p.price);
  if (!Number.isFinite(price) || price < 0) throw Object.assign(new Error('invalid price'), { status: 400 });
  const stock = Number.isFinite(Number(p.stock)) ? Math.max(0, Math.floor(Number(p.stock))) : 0;
  const sku = p.sku ? String(p.sku).trim().slice(0, 80) : null;
  const active = p.active !== false;
  const raw = p.raw && typeof p.raw === 'object' ? p.raw : null;
  return withTx(async client => {
    await require('./subscriptions').productQuota(client, wsId);
    const r = await client.query(
      `INSERT INTO products(workspace_id, sku, name, price, stock, active, raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING *`,
      [wsId, sku, name, price, stock, active, raw ? JSON.stringify(raw) : null]);
    return r.rows[0];
  });
}

async function updateProduct(wsId, id, p) {
  const cur = await getProduct(wsId, id);
  if (!cur) throw Object.assign(new Error('not found'), { status: 404 });
  const name = p.name != null ? String(p.name).trim().slice(0, 200) : cur.name;
  if (!name) throw Object.assign(new Error('name required'), { status: 400 });
  const price = p.price != null ? Number(p.price) : Number(cur.price);
  if (!Number.isFinite(price) || price < 0) throw Object.assign(new Error('invalid price'), { status: 400 });
  const stock = p.stock != null ? Math.max(0, Math.floor(Number(p.stock))) : cur.stock;
  const sku = p.sku != null ? (String(p.sku).trim().slice(0, 80) || null) : cur.sku;
  const active = p.active != null ? !!p.active : cur.active;
  const raw = p.raw && typeof p.raw === 'object' ? p.raw : cur.raw_json;
  const r = await query(
    `UPDATE products SET sku=$3, name=$4, price=$5, stock=$6, active=$7, raw_json=$8::jsonb, updated_at=now()
     WHERE workspace_id=$1 AND id=$2 RETURNING *`,
    [wsId, id, sku, name, price, stock, active, raw ? JSON.stringify(raw) : null]
  );
  return r.rows[0];
}

async function deleteProduct(wsId, id) {
  const r = await query('DELETE FROM products WHERE workspace_id=$1 AND id=$2 RETURNING id', [wsId, id]);
  if (!r.rowCount) throw Object.assign(new Error('not found'), { status: 404 });
  return true;
}

async function adjustStock(wsId, id, delta) {
  return withTx(async client => {
    const cur = await client.query('SELECT stock FROM products WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [wsId, id]);
    if (!cur.rowCount) throw Object.assign(new Error('not found'), { status: 404 });
    const next = Number(cur.rows[0].stock) + Number(delta);
    if (next < 0) throw Object.assign(new Error('insufficient stock'), { status: 400 });
    const r = await client.query('UPDATE products SET stock=$3, updated_at=now() WHERE workspace_id=$1 AND id=$2 RETURNING *', [wsId, id, next]);
    return r.rows[0];
  });
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct, adjustStock };
