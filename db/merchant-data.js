/* بيانات لوحة التاجر: كل الكتابة بمعرف workspace من الجلسة، والتحقق على الخادم فقط */
const { query, withTx } = require('./pool');
const sd = require('./store-data');
const prods = require('./products');
const { safeImg } = require('../pages-store');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const err = (status, message) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const num = (v, min = 0, max = 100000000) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
function contactOf(input) {
  const c = input && typeof input === 'object' ? input : {};
  const out = {};
  if (c.phone) out.phone = clean(c.phone, 40);
  if (c.whatsapp) out.whatsapp = clean(c.whatsapp, 40);
  if (c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.email).trim())) out.email = clean(c.email, 120);
  return out;
}
function urlOf(v) {
  const s = safeImg(v);
  if (!s) throw err(400, 'invalid image url');
  return s;
}
function assertUuid(v) {
  if (!UUID.test(String(v || ''))) throw err(400, 'invalid id');
  return String(v).toLowerCase();
}

function contrastReport(theme) {
  return {
    primaryOnPrimary: Number(sd.contrast(theme['--color-primary'], theme['--color-primary-text']).toFixed(2)),
    textOnSurface: Number(sd.contrast(theme['--color-text'], theme['--color-surface']).toFixed(2)),
    mutedOnSurface: Number(sd.contrast(theme['--color-text-muted'], theme['--color-surface']).toFixed(2)),
    onAccentOnAccent: Number(sd.contrast(theme['--color-on-accent'], theme['--color-accent']).toFixed(2))
  };
}

async function getStore(wsId) {
  const r = await query('SELECT * FROM stores WHERE workspace_id=$1', [wsId]);
  if (!r.rowCount) {
    const theme = sd.normalizeTheme({});
    const sections = sd.normalizeSections({});
    return { exists: false, slug: null, name: '', description: '', logoUrl: null, coverUrl: null, theme, sections, contact: {}, template: 'editorial-quiet', published: false, contrast: contrastReport(theme), url: null };
  }
  const row = r.rows[0];
  const theme = sd.normalizeTheme(row.theme);
  const sections = sd.normalizeSections(row.sections);
  return {
    exists: true, id: row.id, slug: row.slug, name: row.name || '', description: row.description || '',
    logoUrl: row.logo_url, coverUrl: row.cover_url, theme, sections,
    contact: row.contact && typeof row.contact === 'object' ? row.contact : {},
    template: row.template || 'editorial-quiet', published: !!row.published,
    seoTitle: row.seo_title || '', seoDescription: row.seo_description || '',
    url: '/s/' + row.slug, contrast: contrastReport(theme)
  };
}

function designSnapshot(template, theme, sections) {
  return { template: sd.normalizeTemplate(template), theme: sd.normalizeTheme(theme), sections: sd.normalizeSections(sections) };
}
async function saveDesignVersion(client, wsId, snapshot) {
  await client.query('INSERT INTO store_design_versions(workspace_id,snapshot) VALUES($1,$2::jsonb)', [wsId, JSON.stringify(snapshot)]);
  await client.query(`DELETE FROM store_design_versions WHERE workspace_id=$1 AND id NOT IN
    (SELECT id FROM store_design_versions WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 30)`, [wsId]);
}
async function listDesignVersions(wsId) {
  return (await query(`SELECT id,created_at,snapshot->>'template' AS template
    FROM store_design_versions WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 30`, [wsId])).rows;
}
async function restoreDesignVersion(wsId, versionId) {
  assertUuid(versionId);
  await withTx(async client => {
    const current = await client.query('SELECT id,template,theme,sections FROM stores WHERE workspace_id=$1 FOR UPDATE', [wsId]);
    if (!current.rowCount) throw err(404, 'not found');
    const version = await client.query('SELECT snapshot FROM store_design_versions WHERE workspace_id=$1 AND id=$2', [wsId, versionId]);
    if (!version.rowCount) throw err(404, 'design version not found');
    await require('./template-access').assertTemplateAccess(client, wsId, sd.normalizeTemplate(version.rows[0].snapshot?.template));
    await saveDesignVersion(client, wsId, designSnapshot(current.rows[0].template, current.rows[0].theme, current.rows[0].sections));
    const snapshot = version.rows[0].snapshot;
    await client.query('UPDATE stores SET template=$3,theme=$4::jsonb,sections=$5::jsonb,updated_at=now() WHERE workspace_id=$1 AND id=$2',
      [wsId, current.rows[0].id, sd.normalizeTemplate(snapshot.template), JSON.stringify(sd.normalizeTheme(snapshot.theme)), JSON.stringify(sd.normalizeSections(snapshot.sections))]);
  });
  return getStore(wsId);
}

async function saveStore(wsId, body = {}, { create = false } = {}) {
  await withTx(async client => {
  await client.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [wsId]);
  const cur = await client.query('SELECT * FROM stores WHERE workspace_id=$1', [wsId]);
  if (!cur.rowCount && !create) throw err(404, 'not found');
  const row = cur.rows[0] || {};
  const name = body.name != null ? clean(body.name, 120) : (row.name || '');
  if (!name) throw err(400, 'name required');
  const requested = body.slug != null ? clean(body.slug, 60).toLowerCase() : (row.slug || '');
  const automatic = !requested && !cur.rowCount;
  let slug = automatic ? sd.makeSlug(name) : requested;
  if (!sd.validSlug(slug)) throw err(400, 'invalid slug');
  for (let attempt = 0; ; attempt++) {
    const claim = await client.query('INSERT INTO store_addresses(slug,workspace_id) VALUES($1,$2) ON CONFLICT(slug) DO NOTHING RETURNING workspace_id', [slug, wsId]);
    const owner = claim.rows[0] || (await client.query('SELECT workspace_id FROM store_addresses WHERE slug=$1', [slug])).rows[0];
    if (owner?.workspace_id === wsId) break;
    if (!automatic || attempt >= 9) throw err(409, 'slug taken');
    slug = sd.makeSlug(name) + '-' + require('crypto').randomBytes(3).toString('hex');
  }
  const description = body.description != null ? clean(body.description, 400) : (row.description || '');
  const logoUrl = body.logoUrl != null ? (body.logoUrl === null || body.logoUrl === '' ? null : urlOf(body.logoUrl)) : (row.logo_url || null);
  const coverUrl = body.coverUrl != null ? (body.coverUrl === null || body.coverUrl === '' ? null : urlOf(body.coverUrl)) : (row.cover_url || null);
  const theme = sd.normalizeTheme({ ...(row.theme || {}), ...(body.theme || {}) });
  const priorSections = row.sections || {};
  const sectionChanges = body.sections && typeof body.sections === 'object' ? body.sections : {};
  const sections = sd.normalizeSections({ ...priorSections, ...sectionChanges,
    design: { ...(priorSections.design || {}), ...(sectionChanges.design || {}) } });
  const template = sd.normalizeTemplate(body.template != null ? body.template : row.template);
  if (!cur.rowCount || template !== row.template) {
    await require('./template-access').assertTemplateAccess(client, wsId, template);
  }
  const contact = body.contact != null ? contactOf(body.contact) : (row.contact || {});
  const published = body.published != null ? !!body.published : !!row.published;
  const seoTitle = body.seoTitle != null ? clean(body.seoTitle, 70) : (row.seo_title || '');
  const seoDescription = body.seoDescription != null ? clean(body.seoDescription, 160) : (row.seo_description || '');
  if (cur.rowCount) {
    const before = designSnapshot(row.template, row.theme, row.sections);
    const after = designSnapshot(template, theme, sections);
    if (JSON.stringify(before) !== JSON.stringify(after)) await saveDesignVersion(client, wsId, before);
  }
  try {
    await client.query(
      `INSERT INTO stores(workspace_id,slug,name,description,logo_url,cover_url,theme,sections,contact,published,template,seo_title,seo_description)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12,$13)
       ON CONFLICT (workspace_id) DO UPDATE SET
         slug=EXCLUDED.slug, name=EXCLUDED.name, description=EXCLUDED.description,
         logo_url=EXCLUDED.logo_url, cover_url=EXCLUDED.cover_url,
         theme=EXCLUDED.theme, sections=EXCLUDED.sections, contact=EXCLUDED.contact,
         published=EXCLUDED.published, template=EXCLUDED.template, seo_title=EXCLUDED.seo_title,
         seo_description=EXCLUDED.seo_description, updated_at=now()
       RETURNING *`,
      [wsId, slug, name, description, logoUrl, coverUrl, JSON.stringify(theme), JSON.stringify(sections), JSON.stringify(contact), published, template, seoTitle, seoDescription]
    );
  } catch (e) {
    if (e.code === '23505') throw err(409, 'slug taken');
    throw e;
  }
  });
  return getStore(wsId);
}

function catSlug(name) {
  return String(name || '').toLowerCase().normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || ('cat-' + Date.now().toString(36));
}
async function listCategories(wsId) {
  const r = await query('SELECT id, name, slug, sort, active FROM categories WHERE workspace_id=$1 ORDER BY sort, name', [wsId]);
  return r.rows;
}
async function createCategory(wsId, body = {}) {
  const name = clean(body.name, 80);
  if (!name) throw err(400, 'name required');
  const slug = clean(body.slug, 60).toLowerCase() || catSlug(name);
  if (!/^[a-z0-9][a-z0-9-]{0,78}$/.test(slug)) throw err(400, 'invalid slug');
  const sort = Number.isInteger(Number(body.sort)) ? Number(body.sort) : 0;
  try {
    const r = await query('INSERT INTO categories(workspace_id,name,slug,sort,active) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [wsId, name, slug, sort, body.active !== false]);
    return r.rows[0];
  } catch (e) { if (e.code === '23505') throw err(409, 'slug taken'); throw e; }
}
async function updateCategory(wsId, id, body = {}) {
  assertUuid(id);
  const cur = await query('SELECT * FROM categories WHERE workspace_id=$1 AND id=$2', [wsId, id]);
  if (!cur.rowCount) throw err(404, 'not found');
  const c = cur.rows[0];
  const name = body.name != null ? clean(body.name, 80) : c.name;
  if (!name) throw err(400, 'name required');
  const slug = body.slug != null ? clean(body.slug, 60).toLowerCase() : c.slug;
  if (!/^[a-z0-9][a-z0-9-]{0,78}$/.test(slug)) throw err(400, 'invalid slug');
  try {
    const r = await query('UPDATE categories SET name=$3,slug=$4,sort=$5,active=$6 WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [wsId, id, name, slug, body.sort != null ? Number(body.sort) || 0 : c.sort, body.active != null ? !!body.active : c.active]);
    return r.rows[0];
  } catch (e) { if (e.code === '23505') throw err(409, 'slug taken'); throw e; }
}
async function deleteCategory(wsId, id) {
  assertUuid(id);
  const r = await query('DELETE FROM categories WHERE workspace_id=$1 AND id=$2', [wsId, id]);
  if (!r.rowCount) throw err(404, 'not found');
}

function rawFields(body, cur = {}) {
  const raw = cur && typeof cur === 'object' ? { ...cur } : {};
  if (body.pageStyle !== undefined) {
    if (!['standard', 'gallery', 'editorial', 'technical'].includes(body.pageStyle)) throw err(400, 'invalid product page layout');
    raw.pageStyle = body.pageStyle;
  }
  for (const [k, max] of [['description', 1000], ['slug', 120]]) {
    if (body[k] != null) raw[k] = clean(body[k], max);
  }
  if (body.compareAtPrice !== undefined) {
    const v = body.compareAtPrice == null || body.compareAtPrice === '' ? null : num(body.compareAtPrice);
    if (v == null && body.compareAtPrice != null && body.compareAtPrice !== '') throw err(400, 'invalid compareAtPrice');
    raw.compareAtPrice = v;
  }
  if (raw.slug) {
    if (!/^[a-z0-9][a-z0-9-]{0,118}$/.test(raw.slug)) throw err(400, 'invalid product slug');
  }
  return raw;
}
async function decorateProducts(wsId, rows) {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const [imgs, vars, cats] = await Promise.all([
    query('SELECT * FROM product_images WHERE workspace_id=$1 AND product_id=ANY($2::uuid[]) ORDER BY sort, created_at', [wsId, ids]),
    query('SELECT * FROM product_variants WHERE workspace_id=$1 AND product_id=ANY($2::uuid[]) ORDER BY created_at', [wsId, ids]),
    query('SELECT product_id, category_id FROM product_categories WHERE workspace_id=$1 AND product_id=ANY($2::uuid[])', [wsId, ids])
  ]);
  const by = list => list.reduce((m, r) => { (m[r.product_id] ||= []).push(r); return m; }, {});
  const I = by(imgs.rows), V = by(vars.rows), C = by(cats.rows);
  return rows.map(r => ({ ...r, images: I[r.id] || [], variants: V[r.id] || [], categoryIds: (C[r.id] || []).map(c => c.category_id) }));
}
async function categorySelection(wsId, ids) {
  if (!Array.isArray(ids) || ids.length > 30) throw err(400, 'invalid categories');
  const selected = [...new Set(ids.map(assertUuid))];
  if (selected.length) {
    const r = await query('SELECT id FROM categories WHERE workspace_id=$1 AND id=ANY($2::uuid[])', [wsId, selected]);
    if (r.rowCount !== selected.length) throw err(400, 'category not found');
  }
  return selected;
}
async function setCategories(wsId, productId, ids) {
  await withTx(async client => {
    await client.query('DELETE FROM product_categories WHERE workspace_id=$1 AND product_id=$2', [wsId, productId]);
    for (const id of ids) await client.query('INSERT INTO product_categories(workspace_id,product_id,category_id) VALUES ($1,$2,$3)', [wsId, productId, id]);
  });
}
async function listProducts(wsId) {
  const r = await query('SELECT * FROM products WHERE workspace_id=$1 ORDER BY created_at DESC, name ASC', [wsId]);
  return decorateProducts(wsId, r.rows);
}
async function createMerchantProduct(wsId, body = {}) {
  const raw = rawFields(body);
  const ids = body.categoryIds === undefined ? [] : await categorySelection(wsId, body.categoryIds);
  const p = await prods.createProduct(wsId, { ...body, raw });
  if (ids.length) await setCategories(wsId, p.id, ids);
  return (await decorateProducts(wsId, [p]))[0];
}
async function updateMerchantProduct(wsId, id, body = {}) {
  assertUuid(id);
  const cur = await prods.getProduct(wsId, id);
  if (!cur) throw err(404, 'not found');
  const raw = rawFields(body, cur.raw_json);
  const ids = body.categoryIds === undefined ? null : await categorySelection(wsId, body.categoryIds);
  const p = await prods.updateProduct(wsId, id, { ...body, raw });
  if (ids !== null) await setCategories(wsId, id, ids);
  return (await decorateProducts(wsId, [p]))[0];
}
async function deleteMerchantProduct(wsId, id) {
  assertUuid(id);
  await prods.deleteProduct(wsId, id);
}

async function createVariant(wsId, productId, body = {}) {
  assertUuid(productId);
  const pr = await query('SELECT id FROM products WHERE workspace_id=$1 AND id=$2', [wsId, productId]);
  if (!pr.rowCount) throw err(404, 'product not found');
  const name = clean(body.name, 80);
  if (!name) throw err(400, 'name required');
  const price = body.priceOverride != null ? num(body.priceOverride) : null;
  if (body.priceOverride != null && price == null) throw err(400, 'invalid price');
  const stock = body.stock != null ? num(body.stock, 0, 1000000) : 0;
  if (stock == null || !Number.isInteger(stock)) throw err(400, 'invalid stock');
  const opts = body.options && typeof body.options === 'object' ? JSON.stringify(body.options).slice(0, 2000) : '{}';
  const sku = body.sku ? clean(body.sku, 80) : null;
  try {
    const r = await query(
      `INSERT INTO product_variants(workspace_id,product_id,name,sku,price_override,stock,options,active)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`,
      [wsId, productId, name, sku, price, stock, opts, body.active !== false]);
    return r.rows[0];
  } catch (e) { if (e.code === '23505') throw err(409, 'sku taken'); throw e; }
}
async function updateVariant(wsId, productId, variantId, body = {}) {
  assertUuid(productId); assertUuid(variantId);
  const cur = await query('SELECT * FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND id=$3', [wsId, productId, variantId]);
  if (!cur.rowCount) throw err(404, 'not found');
  const v = cur.rows[0];
  const price = body.priceOverride !== undefined ? (body.priceOverride === null ? null : num(body.priceOverride)) : v.price_override;
  if (body.priceOverride !== undefined && body.priceOverride !== null && price == null) throw err(400, 'invalid price');
  const stock = body.stock != null ? num(body.stock, 0, 1000000) : Number(v.stock);
  if (stock == null || !Number.isInteger(stock)) throw err(400, 'invalid stock');
  try {
    const r = await query(
      `UPDATE product_variants SET name=$4, sku=$5, price_override=$6, stock=$7, options=$8::jsonb, active=$9, updated_at=now()
       WHERE workspace_id=$1 AND product_id=$2 AND id=$3 RETURNING *`,
      [wsId, productId, variantId, body.name != null ? clean(body.name, 80) : v.name,
        body.sku != null ? (clean(body.sku, 80) || null) : v.sku, price, stock,
        body.options && typeof body.options === 'object' ? JSON.stringify(body.options).slice(0, 2000) : JSON.stringify(v.options || {}),
        body.active != null ? !!body.active : v.active]);
    return r.rows[0];
  } catch (e) { if (e.code === '23505') throw err(409, 'sku taken'); throw e; }
}
async function deleteVariant(wsId, productId, variantId) {
  assertUuid(productId); assertUuid(variantId);
  const r = await query('DELETE FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND id=$3', [wsId, productId, variantId]);
  if (!r.rowCount) throw err(404, 'not found');
}

async function addImage(wsId, productId, body = {}) {
  assertUuid(productId);
  const pr = await query('SELECT id FROM products WHERE workspace_id=$1 AND id=$2', [wsId, productId]);
  if (!pr.rowCount) throw err(404, 'product not found');
  const r = await query(
    'INSERT INTO product_images(workspace_id,product_id,url,alt,sort) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [wsId, productId, urlOf(body.url), clean(body.alt, 160), Number.isFinite(Number(body.sort)) ? Number(body.sort) : 0]);
  return r.rows[0];
}
async function deleteImage(wsId, productId, imageId) {
  assertUuid(productId); assertUuid(imageId);
  await withTx(async client => {
    const r = await client.query('DELETE FROM product_images WHERE workspace_id=$1 AND product_id=$2 AND id=$3 RETURNING url', [wsId, productId, imageId]);
    if (!r.rowCount) throw err(404, 'not found');
    const match = r.rows[0].url.match(/^\/media\/products\/([0-9a-f-]{36})$/i);
    if (match) await client.query(`DELETE FROM product_media m WHERE workspace_id=$1 AND product_id=$2 AND id=$3
      AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.workspace_id=$1 AND i.product_id=$2 AND i.url=$4)`,
      [wsId, productId, match[1], r.rows[0].url]);
  });
}
async function updateImage(wsId, productId, imageId, body = {}) {
  assertUuid(productId); assertUuid(imageId);
  const cur = await query('SELECT * FROM product_images WHERE workspace_id=$1 AND product_id=$2 AND id=$3', [wsId, productId, imageId]);
  if (!cur.rowCount) throw err(404, 'not found');
  if (body.primary === true) {
    return withTx(async client => {
      const list = await client.query('SELECT id FROM product_images WHERE workspace_id=$1 AND product_id=$2 ORDER BY sort,created_at FOR UPDATE', [wsId, productId]);
      const ids = [imageId, ...list.rows.map(i => i.id).filter(id => id !== imageId)];
      for (let i = 0; i < ids.length; i++) await client.query('UPDATE product_images SET sort=$4 WHERE workspace_id=$1 AND product_id=$2 AND id=$3', [wsId, productId, ids[i], i]);
      const updated = await client.query('SELECT * FROM product_images WHERE workspace_id=$1 AND product_id=$2 AND id=$3', [wsId, productId, imageId]);
      return updated.rows[0];
    });
  }
  const image = cur.rows[0];
  const sort = body.sort == null ? Number(image.sort) : num(body.sort, 0, 1000000);
  if (sort == null || !Number.isInteger(sort)) throw err(400, 'invalid sort');
  const r = await query('UPDATE product_images SET url=$4,alt=$5,sort=$6 WHERE workspace_id=$1 AND product_id=$2 AND id=$3 RETURNING *',
    [wsId, productId, imageId, body.url == null ? image.url : urlOf(body.url), body.alt == null ? image.alt : clean(body.alt, 160), sort]);
  return r.rows[0];
}

const MOVE_REASONS = new Set(['manual_restock', 'manual_damage', 'manual_audit', 'cancel_return']);
async function adjustInventory(wsId, body = {}) {
  const productId = assertUuid(body.productId);
  const variantId = body.variantId ? assertUuid(body.variantId) : null;
  const delta = Number(body.delta);
  const reason = clean(body.reason, 40);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) throw err(400, 'invalid delta');
  if (!MOVE_REASONS.has(reason)) throw err(400, 'invalid reason');
  return withTx(async client => {
    let next, stock;
    if (variantId) {
      const r = await client.query('SELECT stock FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND id=$3 FOR UPDATE', [wsId, productId, variantId]);
      if (!r.rowCount) throw err(404, 'not found');
      stock = Number(r.rows[0].stock);
      next = stock + delta;
      if (next < 0) throw err(409, 'insufficient stock');
      await client.query('UPDATE product_variants SET stock=$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, variantId, next]);
    } else {
      const r = await client.query('SELECT stock FROM products WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [wsId, productId]);
      if (!r.rowCount) throw err(404, 'not found');
      stock = Number(r.rows[0].stock);
      next = stock + delta;
      if (next < 0) throw err(409, 'insufficient stock');
      await client.query('UPDATE products SET stock=$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, productId, next]);
    }
    await client.query(
      `INSERT INTO inventory_moves(workspace_id,product_id,variant_id,delta,reason,actor) VALUES ($1,$2,$3,$4,$5,'merchant')`,
      [wsId, productId, variantId, delta, reason]);
    return { productId, variantId, delta, from: stock, to: next, reason };
  });
}
async function listInventoryMoves(wsId, limit = 50) {
  const lim = Math.max(1, Math.min(100, Number(limit) || 50));
  const r = await query(
    `SELECT m.id, m.product_id, m.variant_id, m.delta, m.reason, m.order_id, m.actor, m.created_at, p.name AS product_name
       FROM inventory_moves m LEFT JOIN products p ON p.id=m.product_id
      WHERE m.workspace_id=$1 ORDER BY m.id DESC LIMIT $2`, [wsId, lim]);
  return r.rows;
}

async function listAttribution(wsId, limit = 50) {
  const lim = Math.max(1, Math.min(100, Number(limit) || 50));
  const r = await query(
    `SELECT a.utm_source, a.utm_medium, a.utm_campaign, a.utm_content, a.landing_path, a.first_seen_at, a.order_id, o.code, o.status
       FROM order_attribution a LEFT JOIN orders o ON o.workspace_id=a.workspace_id AND o.id=a.order_id
      WHERE a.workspace_id=$1 ORDER BY a.first_seen_at DESC LIMIT $2`, [wsId, lim]);
  return r.rows;
}
async function listMerchantOrders(wsId, limit = 50, offset = 0) {
  const lim = Math.max(1, Math.min(100, Number(limit) || 50));
  const skip = Math.max(0, Math.min(1000000, Math.floor(Number(offset) || 0)));
  const [r, items] = await Promise.all([
      query(`SELECT o.id, o.code, o.customer, o.phone, o.phone_norm, o.wilaya, o.commune, o.status, o.ship_fee, o.created_at, o.raw_json, o.confirm_token,
      o.tracking, o.carrier, sh.id AS shipment_id, sh.adapter AS shipment_adapter, sh.status AS shipment_status
      FROM orders o LEFT JOIN shipments sh ON sh.workspace_id=o.workspace_id AND sh.order_id=o.id AND sh.status <> 'cancelled'
      WHERE o.workspace_id=$1 ORDER BY o.created_at DESC, o.id DESC LIMIT $2 OFFSET $3`, [wsId, lim, skip]),
    query('SELECT order_id, name_snapshot, qty, unit_price, line_total FROM order_items WHERE workspace_id=$1 ORDER BY created_at', [wsId])
  ]);
  const by = items.rows.reduce((m, x) => { (m[x.order_id] ||= []).push(x); return m; }, {});
    const customerHistory = await require('./order-insights').customers(wsId, r.rows.map(o => o.phone_norm));
  const events = r.rows.length ? await query(`SELECT order_id,event_type,actor,payload,created_at FROM order_events
    WHERE workspace_id=$1 AND order_id=ANY($2::text[]) ORDER BY id DESC`, [wsId, r.rows.map(o => o.id)]) : { rows: [] };
  const history = events.rows.reduce((m, e) => { (m[e.order_id] ||= []).push(e); return m; }, {});
  const contacts = r.rows.length ? await query(`SELECT DISTINCT ON (order_id) order_id,payload,created_at FROM order_events
    WHERE workspace_id=$1 AND order_id=ANY($2::text[]) AND event_type='contact.attempt' ORDER BY order_id,id DESC`,
    [wsId, r.rows.map(o => o.id)]) : { rows: [] };
  const lastContact = Object.fromEntries(contacts.rows.map(c => [c.order_id, { ...c.payload, at: c.created_at }]));
  const state = require('./order-state');
  return r.rows.map(o => {
    const raw = o.raw_json && typeof o.raw_json === 'object' ? o.raw_json : {};
    return {
      id: o.id, code: o.code, customer: o.customer, phone: o.phone, wilaya: o.wilaya, commune: o.commune,
      status: o.status, shipFee: Number(o.ship_fee) || 0, createdAt: o.created_at,
      address: raw.address || '', tracking: o.tracking || '', carrier: o.carrier || '',
      confirmToken: o.confirm_token, contact: lastContact[o.id] || null,
        customerHistory: customerHistory[o.phone_norm] || null,
        reconciliation: (history[o.id] || []).find(e => e.event_type === 'shipment.reconciliation')?.payload || null,
      shipment: o.shipment_id ? { id: o.shipment_id, adapter: o.shipment_adapter, status: o.shipment_status } : null,
      next: (state.TRANSITIONS[state.canon(o.status)] || []).filter(s => s !== 'shipment_created' && (s !== 'shipped' || o.shipment_id)),
      canCreateShipment: state.canTransition(o.status, 'shipment_created') && !o.shipment_id,
      events: (history[o.id] || []).slice(0, 20),
      total: raw.total != null ? Number(raw.total) : null,
      items: by[o.id] || []
    };
  });
}

module.exports = {
  err, clean, num, UUID, assertUuid, contrastReport, getStore, saveStore,
  listCategories, createCategory, updateCategory, deleteCategory,
  listProducts, createMerchantProduct, updateMerchantProduct, deleteMerchantProduct,
  createVariant, updateVariant, deleteVariant, addImage, updateImage, deleteImage,
    adjustInventory, listInventoryMoves, listAttribution, listMerchantOrders,
    listDesignVersions, restoreDesignVersion
};
