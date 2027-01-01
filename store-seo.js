const { query } = require('./db/pool');
const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
function origin() {
  for (const candidate of [process.env.HARES_PUBLIC_ORIGIN, process.env.RENDER_EXTERNAL_URL]) {
    if (!candidate) continue;
    try {
      const u = new URL(candidate);
      if (['http:', 'https:'].includes(u.protocol) && u.pathname === '/' && !u.search && !u.hash) return u.origin;
    } catch {}
  }
  return '';
}
const storePath = slug => '/s/' + encodeURIComponent(slug);
const productPath = (slug, id) => storePath(slug) + '/products/' + encodeURIComponent(id);
function absolute(path) { const base = origin(); return base ? base + path : ''; }
function head(data) {
  const s = data.store, p = data.product, campaign = data.campaign, cat = (data.categories || []).find(c => c.slug === data.category);
  const path = campaign ? storePath(s.slug) + '/campaigns/' + encodeURIComponent(campaign.id)
    : p ? productPath(s.slug, p.id) : storePath(s.slug) + (cat ? '?category=' + encodeURIComponent(cat.slug) : '');
  const canonical = absolute(path);
  const title = campaign ? campaign.title + ' — ' + s.name : p ? p.name + ' — ' + s.name : cat ? cat.name + ' — ' + s.name : s.seoTitle || s.name;
  const description = String(campaign?.copy || p?.description || (cat ? cat.name + ' — ' + s.name : s.seoDescription || s.description || s.name)).slice(0, 160);
  const image = campaign?.product?.images?.[0]?.url || p?.images?.[0]?.url || s.coverUrl || s.logoUrl || '';
  let imageUrl = '';
  if (image && origin()) {
    try { const u = new URL(image, origin()); if (['http:', 'https:'].includes(u.protocol)) imageUrl = u.href; } catch {}
  }
  const structured = p && canonical ? {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description || p.name,
    ...(imageUrl ? { image: [imageUrl] } : {}),
    offers: { '@type': 'Offer', url: canonical, priceCurrency: 'DZD', price: p.price,
      availability: 'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'OutOfStock') }
  } : null;
  const noindex = data.noindex || Boolean(data.search || data.sort || data.available);
  return `<meta name="description" content="${escape(description)}">
${noindex ? '<meta name="robots" content="noindex,follow">' : ''}
${canonical && !noindex ? `<link rel="canonical" href="${escape(canonical)}">` : ''}
<meta property="og:type" content="${p ? 'product' : 'website'}">
<meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
${canonical ? `<meta property="og:url" content="${escape(canonical)}">` : ''}
${imageUrl ? `<meta property="og:image" content="${escape(imageUrl)}">` : ''}
${structured && !noindex ? `<script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script>` : ''}`;
}
function xmlUrls(urls) {
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map(u => '<url><loc>' + escape(u) + '</loc></url>').join('') + '</urlset>';
}
async function sitemapIndex() {
  const r = await query(`SELECT s.slug, 1 + (SELECT count(*) FROM products p WHERE p.workspace_id=s.workspace_id AND p.active=true)
    + (SELECT count(*) FROM categories c WHERE c.workspace_id=s.workspace_id AND c.active=true)
    + (SELECT count(*) FROM marketing_campaigns c WHERE c.workspace_id=s.workspace_id AND c.active=true AND c.landing_title<>'') AS n
    FROM stores s WHERE s.published=true AND s.platform_status='active' ORDER BY s.slug`);
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    '<sitemap><loc>' + escape(absolute('/sitemap-site.xml')) + '</loc></sitemap>' +
    r.rows.flatMap(s => Array.from({ length: Math.ceil(Number(s.n)/10000) }, (_, i) =>
      '<sitemap><loc>' + escape(absolute(storePath(s.slug) + '/sitemap.xml' + (i ? '?part=' + (i+1) : ''))) + '</loc></sitemap>')).join('') + '</sitemapindex>';
}
function siteSitemap() { return xmlUrls([absolute('/')]); }
async function storeSitemap(store, part = 1) {
  const entries = await query(`SELECT kind,ref FROM (
    SELECT 0 AS kind, ''::text AS ref
    UNION ALL SELECT 1, slug FROM categories WHERE workspace_id=$1 AND active=true
    UNION ALL SELECT 2, id::text FROM products WHERE workspace_id=$1 AND active=true
    UNION ALL SELECT 3, id::text FROM marketing_campaigns WHERE workspace_id=$1 AND active=true AND landing_title<>''
    ) e ORDER BY kind,ref LIMIT 10000 OFFSET $2`, [store.workspace_id, (part-1)*10000]);
  const path = storePath(store.slug);
  return xmlUrls(entries.rows.map(e => absolute(e.kind === 0 ? path : e.kind === 1 ?
    path + '?category=' + encodeURIComponent(e.ref) : e.kind === 2 ? productPath(store.slug, e.ref)
      : path + '/campaigns/' + encodeURIComponent(e.ref))));
}
module.exports = { origin, absolute, storePath, productPath, head, sitemapIndex, siteSitemap, storeSitemap };
