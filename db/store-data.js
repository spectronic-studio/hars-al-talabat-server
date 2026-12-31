/* بيانات المتجر العامة والقالب: فصل الهوية عن محرك التجارة، بلا منطق أسعار/مخزون */
const crypto = require('crypto');
const { query } = require('./pool');

const RESERVED = new Set(['api','o','c','s','admin','assets','static','health','login','register','dashboard','public','docs']);
const SECTIONS = ['announcement','hero','categories','featured','products'];
const TEMPLATES = ['editorial-quiet', 'boutique-atelier', 'catalog-clear', 'fashion-runway', 'beauty-studio', 'tech-slate', 'artisan-pantry',
  'heritage-luxe', 'modern-pro', 'electro-circuit', 'digital-workspace', 'playroom-kids'];
const DESIGN_OPTIONS = {
  density: ['auto', 'comfortable', 'compact', 'spacious'],
  imageRatio: ['auto', 'portrait', 'square', 'landscape'],
  corners: ['auto', 'soft', 'round', 'square'],
  width: ['auto', 'standard', 'wide', 'narrow'],
  hero: ['auto', 'split', 'center'],
  typography: ['auto', 'modern', 'classic'],
  scale: ['auto', 'small', 'large'],
  columns: ['auto', '3', '4', '5', '6'],
  mobileColumns: ['auto', '1', '2'],
  coverPosition: ['auto', 'top', 'bottom', 'left', 'right', 'center'],
  cardStyle: ['auto', 'flat', 'bordered', 'elevated'],
  motion: ['auto', 'subtle', 'expressive', 'off'],
  glass: ['auto', 'on', 'off'],
  heroSize: ['auto', 'compact', 'standard', 'immersive'],
  buttonStyle: ['auto', 'square', 'rounded', 'pill'],
  imageFit: ['auto', 'cover', 'contain']
};
const DESIGN_DIMENSIONS = {
  radiusPx: [0, 32], gapPx: [6, 40], sectionPx: [16, 96], titlePx: [28, 112], heroPx: [180, 820]
};
function normalizeTemplate(value) {
  return TEMPLATES.includes(value) ? value : 'editorial-quiet';
}
function normalizeDesign(value) {
  const input = value && typeof value === 'object' ? value : {};
  const options = Object.fromEntries(Object.entries(DESIGN_OPTIONS).map(([key, values]) =>
    [key, values.includes(input[key]) ? input[key] : values[0]]));
  const copy = (key, limit) => typeof input[key] === 'string' ? input[key].trim().slice(0, limit) : '';
  const dimensions = Object.fromEntries(Object.entries(DESIGN_DIMENSIONS).map(([key, [min, max]]) => {
    const n = input[key] === '' || input[key] == null ? NaN : Number(input[key]);
    return [key, Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : null];
  }));
  return { ...options, ...dimensions, headline: copy('headline', 90), tagline: copy('tagline', 240), eyebrow: copy('eyebrow', 60) };
}

function validSlug(s) {
  return /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(String(s || '')) && !RESERVED.has(String(s).toLowerCase());
}
function makeSlug(name) {
  const base = String(name || '').toLowerCase().normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 44);
  return base.length >= 3 ? base : 'store-' + crypto.randomBytes(3).toString('hex');
}

function hex(c) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : null; }
function lum(c) {
  const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function mix(c, target, t) {
  const out = '#' + [1, 3, 5].map(i => {
    const a = parseInt(c.slice(i, i + 2), 16), b = parseInt(target.slice(i, i + 2), 16);
    return Math.round(a + (b - a) * t).toString(16).padStart(2, '0');
  }).join('');
  return out;
}
// يضمن تباين ≥ 4.5:1 لنص الزر دون السماح بألوان غير مقروءة
function readablePrimary(primary) {
  let c = primary;
  for (let i = 0; i <= 20; i++) {
    const darkText = contrast(c, '#111827') >= 4.5;
    const lightText = contrast(c, '#FFFFFF') >= 4.5;
    if (darkText || lightText) return { primary: c, onPrimary: lightText && (!darkText || contrast(c, '#FFFFFF') >= contrast(c, '#111827')) ? '#FFFFFF' : '#111827' };
    c = mix(primary, '#000000', 0.05 * (i + 1));
  }
  return { primary: '#111827', onPrimary: '#FFFFFF' };
}
function normalizeTheme(input) {
  const t = input && typeof input === 'object' ? input : {};
  const rawPrimary = hex(t['--color-primary'] || t.primary) || '#1F5D50';
  const { primary, onPrimary } = readablePrimary(rawPrimary);
  const accent = hex(t['--color-accent'] || t.accent) || '#D7B98E';
  const background = hex(t['--color-background'] || t.background) || '#FAF8F3';
  const surface = hex(t['--color-surface'] || t.surface) || '#FFFFFF';
  const text = hex(t['--color-text'] || t.text) || '#1F2937';
  const muted = hex(t['--color-text-muted'] || t.textMuted) || '#6B7280';
  const border = hex(t['--color-border'] || t.border) || '#E7E1D6';
  return {
    '--color-primary': primary,
    '--color-primary-hover': mix(primary, '#000000', 0.16),
    '--color-primary-text': onPrimary,
    '--color-accent': accent,
    '--color-on-accent': contrast(accent, '#111827') >= 4.5 ? '#111827' : '#243B53',
    '--color-background': background,
    '--color-surface': surface,
    '--color-text': contrast(text, surface) >= 4.5 ? text : '#1F2937',
    '--color-text-muted': contrast(muted, surface) >= 4.5 ? muted : '#57606B',
    '--color-border': border
  };
}
function normalizeSections(input) {
  const s = input && typeof input === 'object' ? input : {};
  const order = Array.isArray(s.order) ? s.order.filter(x => SECTIONS.includes(x)) : SECTIONS;
  const hidden = Array.isArray(s.hidden) ? s.hidden.filter(x => SECTIONS.includes(x)) : [];
  return { order: [...new Set([...order, ...SECTIONS.filter(x => !order.includes(x))])], hidden: [...new Set(hidden)], design: normalizeDesign(s.design) };
}

async function getStoreBySlug(slug) {
  if (!validSlug(slug)) return null;
  const r = await query(`SELECT s.* FROM store_addresses a JOIN stores s ON s.workspace_id=a.workspace_id
    WHERE a.slug=$1 AND s.published=true AND s.platform_status='active'`, [slug]);
  return r.rows[0] || null;
}

function safeProduct(row, images, variants) {
  const raw = row.raw_json && typeof row.raw_json === 'object' ? row.raw_json : {};
  const imgs = (images[row.id] || []).map(i => ({ url: i.url, alt: i.alt || row.name, sort: i.sort }));
  return {
    id: row.id,
    slug: raw.slug || row.sku || row.id,
    sku: row.sku || null,
    name: row.name,
    description: String(raw.description || '').slice(0, 1000),
    pageStyle: ['gallery', 'editorial', 'technical'].includes(raw.pageStyle) ? raw.pageStyle : 'standard',
    price: Number(row.price),
    compareAt: raw.compareAtPrice != null ? Number(raw.compareAtPrice) : null,
    stock: (variants[row.id] || []).length
      ? variants[row.id].reduce((sum, v) => sum + Number(v.stock), 0) : Number(row.stock),
    images: imgs,
    variants: (variants[row.id] || []).map(v => ({
      id: v.id, name: v.name, sku: v.sku || null,
      price: v.price_override != null ? Number(v.price_override) : Number(row.price),
      stock: Number(v.stock), options: v.options || {}
    }))
  };
}

async function getCatalog(store, { page = 1, limit = 24, search = '', category = '', sort = '', available = '' } = {}) {
  const ws = store.workspace_id;
  const pg = Math.max(1, Math.min(100, Number(page) || 1));
  const lim = Math.max(1, Math.min(48, Number(limit) || 24));
  const term = String(search || '').trim().slice(0, 100);
  const cat = String(category || '').trim().slice(0, 120);
  const orders = { price_asc: 'p.price ASC, p.id', price_desc: 'p.price DESC, p.id', name: 'p.name ASC, p.id' };
  const order = ['price_asc', 'price_desc', 'name'].includes(sort) ? orders[sort] : 'p.created_at DESC, p.id';
  const inStock = `(EXISTS (SELECT 1 FROM product_variants v WHERE v.workspace_id=p.workspace_id AND v.product_id=p.id AND v.active=true AND v.stock>0)
    OR (p.stock>0 AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.workspace_id=p.workspace_id AND v.product_id=p.id AND v.active=true)))`;
  const where = `p.workspace_id=$1 AND p.active=true AND ($2='' OR p.name ILIKE '%' || $2 || '%')
    AND ($3='' OR EXISTS (SELECT 1 FROM product_categories pc JOIN categories c ON c.id=pc.category_id AND c.workspace_id=pc.workspace_id
      WHERE pc.workspace_id=p.workspace_id AND pc.product_id=p.id AND c.slug=$3 AND c.active=true))
    AND ($4='' OR ${inStock})`;
  const filters = [ws, term, cat, available === '1' ? '1' : ''];
  const [cats, count, rows] = await Promise.all([
    query('SELECT id, name, slug, sort FROM categories WHERE workspace_id=$1 AND active=true ORDER BY sort, name', [ws]),
    query(`SELECT count(*)::int AS c FROM products p WHERE ${where}`, filters),
    query(`SELECT p.* FROM products p WHERE ${where} ORDER BY ${order} LIMIT $5 OFFSET $6`, [...filters, lim, (pg - 1) * lim])
  ]);
  const ids = rows.rows.map(r => r.id);
  const [imgs, vars] = ids.length ? await Promise.all([
    query('SELECT product_id, url, alt, sort FROM product_images WHERE workspace_id=$1 AND product_id=ANY($2::uuid[]) ORDER BY sort, created_at', [ws, ids]),
    query('SELECT * FROM product_variants WHERE workspace_id=$1 AND product_id=ANY($2::uuid[]) AND active=true ORDER BY created_at', [ws, ids])
  ]) : [{ rows: [] }, { rows: [] }];
  const byProduct = (list, key) => list.reduce((m, r) => { (m[r[key]] ||= []).push(r); return m; }, {});
  return {
    categories: cats.rows,
    total: count.rows[0].c,
    page: pg,
    limit: lim,
    search: term,
    category: cat,
    sort: ['price_asc', 'price_desc', 'name'].includes(sort) ? sort : '',
    available: available === '1' ? '1' : '',
    products: rows.rows.map(r => safeProduct(r, byProduct(imgs.rows, 'product_id'), byProduct(vars.rows, 'product_id')))
  };
}

async function getProductDetail(store, ref) {
  const r = await query(
    `SELECT * FROM products WHERE workspace_id=$1 AND active=true
      AND (id::text=$2 OR sku=$2 OR raw_json->>'slug'=$2) LIMIT 1`,
    [store.workspace_id, String(ref || '').slice(0, 120)]
  );
  if (!r.rowCount) return null;
  const pid = r.rows[0].id;
  const [imgs, vars] = await Promise.all([
    query('SELECT product_id, url, alt, sort FROM product_images WHERE workspace_id=$1 AND product_id=$2 ORDER BY sort, created_at', [store.workspace_id, pid]),
    query('SELECT * FROM product_variants WHERE workspace_id=$1 AND product_id=$2 AND active=true ORDER BY created_at', [store.workspace_id, pid])
  ]);
  return safeProduct(r.rows[0], { [pid]: imgs.rows }, { [pid]: vars.rows });
}

async function getStorefront(store, opts = {}) {
  const cat = await getCatalog(store, opts);
  return {
    store: {
      slug: store.slug, name: store.name || 'متجر', description: store.description || '',
      logoUrl: store.logo_url, coverUrl: store.cover_url, seoTitle: store.seo_title || '', seoDescription: store.seo_description || '',
      template: normalizeTemplate(store.template),
      contact: store.contact && typeof store.contact === 'object' ? store.contact : {}
    },
    theme: normalizeTheme(store.theme),
    sections: normalizeSections(store.sections),
    categories: cat.categories,
    products: cat.products,
    total: cat.total,
    page: cat.page,
    limit: cat.limit,
    search: cat.search, category: cat.category, sort: cat.sort, available: cat.available
  };
}

async function getCampaignLanding(store, id) {
  return require('./marketing-data').getCampaignLanding(store, id);
}

module.exports = {
  RESERVED, SECTIONS, TEMPLATES, DESIGN_DIMENSIONS, normalizeTemplate, normalizeDesign, validSlug, makeSlug, normalizeTheme, normalizeSections,
  contrast, getStoreBySlug, getCatalog, getProductDetail, getStorefront, getCampaignLanding
};
