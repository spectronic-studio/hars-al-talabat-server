/* محرك المتجر العام /s/:slug — بيانات التاجر + محرك الطلب المركزي، بلا لمس الإنتاج */
const crypto = require('crypto');
const mw = require('../middleware');
const sd = require('../db/store-data');
const so = require('../db/store-orders');
const seo = require('../store-seo');
const { renderStorePage, renderProductPage, renderCampaignPage, renderTrackingPage } = require('../pages-store');

function visitorCookie(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)og_visitor=([a-f0-9]{16,64})(?:;|$)/i);
  return m ? m[1].toLowerCase() : '';
}
function setVisitor(res, token) {
  return `og_visitor=${token}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax`;
}
function notFound(res) {
  return mw.html(res, 404, '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>غير موجود</title><body style="font-family:system-ui;padding:2rem"><h1>المتجر غير موجود</h1><p>تحقق من الرابط أو تواصل مع التاجر.</p></body></html>');
}

async function handle(req, res, p, url) {
  const read = req.method === 'GET' || req.method === 'HEAD';
  const xml = value => {
    res.writeHead(200, { ...mw.SEC_HEADERS, 'Content-Type': 'application/xml; charset=utf-8' });
    return res.end(req.method === 'HEAD' ? undefined : value);
  };
  if (read && p === '/robots.txt') {
    const text = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /c/\n' +
      (seo.origin() ? 'Sitemap: ' + seo.absolute('/sitemap.xml') + '\n' : '');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', ...mw.SEC_HEADERS });
    return res.end(req.method === 'HEAD' ? undefined : text);
  }
  if (read && p === '/sitemap-site.xml') {
    if (!seo.origin()) return mw.json(res, 503, { ok: false, error: 'public origin not configured' });
    return xml(seo.siteSitemap());
  }
  const sm = p.match(/^\/s\/([a-z0-9][a-z0-9-]{1,58})\/sitemap\.xml$/);
  if (read && (p === '/sitemap.xml' || sm)) {
    if (!seo.origin()) return mw.json(res, 503, { ok: false, error: 'public origin not configured' });
    if (!sm) return xml(await seo.sitemapIndex());
    const s = await sd.getStoreBySlug(sm[1]);
    if (!s) return notFound(res);
    if (s.slug !== sm[1]) {
      res.writeHead(308, { ...mw.SEC_HEADERS, Location: seo.storePath(s.slug) + '/sitemap.xml' });
      return res.end();
    }
    const part = Number(url.searchParams.get('part') || 1);
    if (!Number.isSafeInteger(part) || part < 1 || part > 1000000) return mw.json(res, 400, { ok: false, error: 'invalid part' });
    return xml(await seo.storeSitemap(s, part));
  }
  const media = p.match(/^\/media\/products\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (media && (req.method === 'GET' || req.method === 'HEAD')) {
    const image = await require('../db/product-media').getProductMedia(media[1]);
    if (!image) return mw.json(res, 404, { ok: false, error: 'not found' });
    const bytes = Buffer.from(image.content_base64, 'base64');
    res.writeHead(200, { ...mw.SEC_HEADERS, 'Content-Type': image.mime, 'Content-Length': bytes.length,
      'Cache-Control': 'public, max-age=86400' });
    return res.end(req.method === 'HEAD' ? undefined : bytes);
  }
  const m = p.match(/^\/s\/([a-z0-9][a-z0-9-]{1,58})$/);
  const mp = p.match(/^\/s\/([a-z0-9][a-z0-9-]{1,58})\/products\/([^/]{1,120})$/);
  const mc = p.match(/^\/s\/([a-z0-9][a-z0-9-]{1,58})\/campaigns\/([0-9a-f-]{36})$/i);
  const mt = p.match(/^\/s\/([a-z0-9][a-z0-9-]{1,58})\/order\/([a-f0-9]{24,64})$/i);
  const a = p.match(/^\/api\/store\/([a-z0-9][a-z0-9-]{1,58})\/(attribution|orders|quote|report)$/);
  const ap = p.match(/^\/api\/store\/([a-z0-9][a-z0-9-]{1,58})\/products\/([^/]{1,120})$/);
  const ac = p.match(/^\/api\/store\/([a-z0-9][a-z0-9-]{1,58})$/);
  const route = m || mp || mc || mt || a || ap || ac;
  if (!route) return false;
  const slug = route[1];
  const store = await sd.getStoreBySlug(slug);
  if (!store) return notFound(res);
  if (read && (m || mp || mc) && store.slug !== slug) {
    res.writeHead(308, { ...mw.SEC_HEADERS, Location: p.replace('/s/' + slug, seo.storePath(store.slug)) + url.search });
    return res.end();
  }

  if (mc && read) {
    if (await mw.rateLimited(req, 90, 60000, 'storepage')) return mw.html(res, 429, '<h1>429</h1>');
    const campaign = await sd.getCampaignLanding(store, mc[2]);
    if (!campaign) return notFound(res);
    const data = await sd.getStorefront(store);
    data.lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    data.campaign = campaign;
    const visitor = visitorCookie(req), token = visitor || crypto.randomBytes(12).toString('hex');
    await so.captureAttribution(store, { utm_source: campaign.source, utm_medium: campaign.medium,
      utm_campaign: campaign.name, landingPath: p }, token);
    const headers = {};
    if (!visitor) headers['Set-Cookie'] = setVisitor(res, token);
    return mw.html(res, 200, req.method === 'HEAD' ? '' : renderCampaignPage(data, campaign), headers);
  }

  if (m && (req.method === 'GET' || req.method === 'HEAD')) {
    if (await mw.rateLimited(req, 90, 60000, 'storepage')) return mw.html(res, 429, '<h1>429</h1>');
    const data = await sd.getStorefront(store, { page: url.searchParams.get('page'), limit: url.searchParams.get('limit'), search: url.searchParams.get('q'),
      category: url.searchParams.get('category'), sort: url.searchParams.get('sort'), available: url.searchParams.get('available') });
    data.lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    const vt = visitorCookie(req) || crypto.randomBytes(12).toString('hex');
    const headers = {};
    if (!visitorCookie(req)) headers['Set-Cookie'] = setVisitor(res, vt);
    return mw.html(res, 200, req.method === 'HEAD' ? '' : renderStorePage(data), headers);
  }

  if (mp && (req.method === 'GET' || req.method === 'HEAD')) {
    if (await mw.rateLimited(req, 90, 60000, 'storepage')) return mw.html(res, 429, '<h1>429</h1>');
    const prod = await sd.getProductDetail(store, decodeURIComponent(mp[2]));
    if (!prod) return notFound(res);
    const data = await sd.getStorefront(store);
    data.lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    return mw.html(res, 200, req.method === 'HEAD' ? '' : renderProductPage(data, prod));
  }

  if (mt && (req.method === 'GET' || req.method === 'HEAD')) {
    const order = await so.getOrderTracking(store, mt[2]);
    if (!order) return notFound(res);
    const data = await sd.getStorefront(store, { limit: 1 });
    data.lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'ar';
    return mw.html(res, 200, req.method === 'HEAD' ? '' : renderTrackingPage(data, order));
  }

  if (a && a[2] === 'report' && req.method === 'POST') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    if (await mw.rateLimited(req, 5, 15 * 60 * 1000, 'store-report')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 4096);
    const categories = new Set(['illegal_content','counterfeit','fraud','privacy','other']);
    const category = String(body?.category || '');
    const details = String(body?.details || '').trim();
    if (!categories.has(category) || details.length < 20 || details.length > 2000) {
      return mw.json(res, 400, { ok: false, error: 'invalid report' });
    }
    const ipHash = crypto.createHash('sha256').update(mw.clientIp(req)).digest('hex');
    await require('../db/pool').query(`INSERT INTO store_reports(workspace_id,submitted_slug,category,details,ip_hash)
      VALUES($1,$2,$3,$4,$5)`, [store.workspace_id, slug, category, details, ipHash]);
    return mw.json(res, 201, { ok: true, message: 'report received' });
  }

  if (ac && req.method === 'GET') {
    if (await mw.rateLimited(req, 90, 60000, 'storeapi')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const data = await sd.getStorefront(store, { page: url.searchParams.get('page'), limit: url.searchParams.get('limit'),
      search: url.searchParams.get('q'), category: url.searchParams.get('category'), sort: url.searchParams.get('sort'), available: url.searchParams.get('available') });
    return mw.json(res, 200, { ok: true, ...data });
  }

  if (ap && req.method === 'GET') {
    if (await mw.rateLimited(req, 90, 60000, 'storeapi')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const prod = await sd.getProductDetail(store, decodeURIComponent(ap[2]));
    if (!prod) return mw.json(res, 404, { ok: false, error: 'not found' });
    return mw.json(res, 200, { ok: true, product: prod });
  }

  if (a && req.method === 'POST' && a[2] === 'attribution') {
    if (await mw.rateLimited(req, 60, 60000, 'attribution')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 2048);
    const token = await so.captureAttribution(store, body || {}, visitorCookie(req));
    return mw.json(res, 200, { ok: true }, visitorCookie(req) ? {} : { 'Set-Cookie': setVisitor(res, token) });
  }

  if (a && req.method === 'POST' && a[2] === 'quote') {
    const body = await mw.readBody(req, 16384);
    try { return mw.json(res, 200, { ok: true, ...await so.quoteStoreCart(store, body || {}) }); }
    catch (e) {
      if (e.status) return mw.json(res, e.status, { ok: false, error: e.message });
      throw e;
    }
  }
  if (a && req.method === 'POST' && a[2] === 'orders') {
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    if (await mw.rateLimited(req, 8, 60000, 'storeorder')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    const body = await mw.readBody(req, 16384);
    try {
      const out = await so.createStoreOrder(store, body || {}, { visitorToken: visitorCookie(req), reqHeaders: req.headers });
      if (!out.idempotent) {
        await mw.audit(store.workspace_id, null, 'store.order_created', req, { orders_count: 1, status: 'wait' }, 'order', out.code);
      }
      return mw.json(res, out.idempotent ? 200 : 201, { ok: true, ...out });
    } catch (e) {
      if (e.status) return mw.json(res, e.status, { ok: false, error: e.message });
      throw e;
    }
  }

  return false;
}

module.exports = { handle };
