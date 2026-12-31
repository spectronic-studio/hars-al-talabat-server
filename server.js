/*
 * حارس الطلبات — خادم المرحلة 1 (PostgreSQL + حسابات وجلسات)
 * يقدّم نفس المسارات العامة /c/:token و/o/:publicKey، ويستبدل store.json بقاعدة دائمة.
 * التشغيل: node server.js  (المنفذ الافتراضي 8787، أو PORT من البيئة)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

// تحميل .env للتطوير المحلي فقط (لا يؤثر على متغيرات Render)
try {
  const envFile = path.join(__dirname, '.env');
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
} catch (_) {}

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
// In the development workspace this file lives under server/ next to the
// front-end project root. The Render repository keeps this server at its
// repository root, so resolve assets against whichever layout is present.
const PROJECT_ROOT = fs.existsSync(path.join(__dirname, '..', 'index.html'))
  ? path.resolve(__dirname, '..') : __dirname;
const APP_CANDIDATES = [
  path.join(PROJECT_ROOT, 'hars-al-talabat.html'),
  path.join(__dirname, 'hars-al-talabat.html'),
  path.join(__dirname, 'index.html')
];
const APP_FILE = APP_CANDIDATES.find(p => fs.existsSync(p)) || APP_CANDIDATES[0];

const mw = require('./middleware');
const { assertM20Schema } = require('./db/migrate');
const routes = {
  auth: require('./routes/auth'),
  workspace: require('./routes/workspace'),
  public: require('./routes/public'),
  products: require('./routes/products'),
  store: require('./routes/store'),
  merchant: require('./routes/merchant'),
  platform: require('./routes/platform'),
  analytics: require('./routes/analytics'),
  metrics: require('./routes/metrics')
};
const ASSETS = {
  '/assets/tokens.css': ['text/css; charset=utf-8', 'tokens.css'],
  '/assets/components.css': ['text/css; charset=utf-8', 'components.css'],
  '/assets/store.css': ['text/css; charset=utf-8', 'store.css'],
  '/assets/store-scenes.css': ['text/css; charset=utf-8', 'store-scenes.css'],
  '/assets/store.js': ['application/javascript; charset=utf-8', 'store.js'],
  '/assets/metrics.js': ['application/javascript; charset=utf-8', 'metrics.js'],
  '/assets/dashboard.css': ['text/css; charset=utf-8', path.join(PROJECT_ROOT, 'styles.store.css')],
  '/assets/dashboard.js': ['application/javascript; charset=utf-8', path.join(PROJECT_ROOT, 'views', 'dashboard-delta.js')],
  '/assets/team.css': ['text/css; charset=utf-8', 'team.css'],
  '/assets/team.js': ['application/javascript; charset=utf-8', 'team.js']
};
// دلتا لوحة التاجر: تُحقن عند التقديم بعد حزمة التطبيق، بلا تعديل على ملف HTML أو app.js
const DASHBOARD_DELTA = '<link rel="stylesheet" href="/assets/components.css">\n<link rel="stylesheet" href="/assets/dashboard.css">\n<script src="/assets/dashboard.js" defer></script>\n<script src="/assets/metrics.js" defer></script>\n';

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = url.pathname;

    if ((req.method === 'GET' || req.method === 'HEAD') && p === '/api/health') {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...mw.SEC_HEADERS });
        return res.end();
      }
      let dbOk = false;
      try {
        const r = await require('./db/pool').query('SELECT 1');
        dbOk = r.rowCount === 1;
      } catch (_) {}
      return mw.json(res, dbOk ? 200 : 503, { ok: dbOk, service: 'hars-al-talabat', storage: 'postgres' });
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && p === '/favicon.ico') {
      res.writeHead(204, mw.SEC_HEADERS);
      return res.end();
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && ASSETS[p]) {
      const [type, file] = ASSETS[p];
      const fp = path.isAbsolute(file) ? file : path.join(__dirname, 'static', file);
      if (!fs.existsSync(fp)) return mw.json(res, 404, { ok: false, error: 'not found' });
      const body = fs.readFileSync(fp);
      const etag = '"' + require('crypto').createHash('sha256').update(body).digest('hex').slice(0, 24) + '"';
      const headers = { ...mw.SEC_HEADERS, 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', ETag: etag };
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
        return res.end();
      }
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      return res.end(body);
    }

    // analytics/metrics تُقدَّم قبل merchant/platform لأنهما يغلّفان بادئات مساراتهما
    for (const mod of [routes.analytics, routes.metrics, routes.auth, routes.workspace, routes.public, routes.products, routes.store, routes.merchant, routes.platform]) {
      const done = await mod.handle(req, res, p, url);
      if (done !== false) return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/admin' || p === '/admin.html')) {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...mw.SEC_HEADERS });
        return res.end();
      }
      return require('./pages-admin').send(res);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/owner' || p === '/owner.html')) {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...mw.SEC_HEADERS });
        return res.end();
      }
      return require('./pages-owner').send(res);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && p === '/owner/reports') {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...mw.SEC_HEADERS });
        return res.end();
      }
      return require('./pages-owner-reports').send(res);
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/' || p === '/about' || p === '/about.html' || p === '/landing.html')) {
      const file = path.join(PROJECT_ROOT, 'site.html');
      if (!fs.existsSync(file)) return mw.html(res, 500, '<h1>Public site missing</h1>');
      if (req.method === 'HEAD') return mw.html(res, 200, '');
      return mw.html(res, 200, fs.readFileSync(file, 'utf8'));
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && p === '/team') {
      const file = path.join(PROJECT_ROOT, 'team.html');
      if (!fs.existsSync(file)) return mw.html(res, 500, '<h1>Team workspace missing</h1>');
      if (req.method === 'HEAD') return mw.html(res, 200, '');
      return mw.html(res, 200, fs.readFileSync(file, 'utf8'));
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/products.html' || p === '/storefront.html')) {
      res.writeHead(308, { ...mw.SEC_HEADERS, Location: p === '/products.html' ? '/merchant' : '/' });
      return res.end();
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/merchant' || p === '/app' || p === '/index.html' || p === '/app.html')) {
      let file = APP_FILE;
      if (!fs.existsSync(file)) return mw.html(res, 500, '<h1>App bundle missing</h1>');
      if (req.method === 'HEAD') return mw.html(res, 200, '');
      let html = fs.readFileSync(file, 'utf8');
      html = html.replace('</body>', DASHBOARD_DELTA + '</body>');
      return mw.html(res, 200, html);
    }

    return mw.json(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    console.error('request error:', err.message);
    return mw.json(res, err.status || 500, { ok: false, error: err.status === 400 ? 'invalid payload' : 'server error' });
  }
});

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error('خطأ: DATABASE_URL غير مضبوط؛ الخادم لن يبدأ دون قاعدة بيانات دائمة.');
    process.exit(1);
  }
  try {
    await assertM20Schema();
  } catch (err) {
    console.error('فحص مخطط قاعدة البيانات فشل:', err.message);
    process.exit(1);
  }
  server.listen(PORT, HOST, () => console.log(`حارس الطلبات (Postgres): http://${HOST}:${PORT}`));
})();
