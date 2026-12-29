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
const APP_CANDIDATES = [
  path.join(__dirname, '..', 'hars-al-talabat.html'),
  path.join(__dirname, 'hars-al-talabat.html'),
  path.join(__dirname, 'index.html')
];
const APP_FILE = APP_CANDIDATES.find(p => fs.existsSync(p)) || APP_CANDIDATES[0];

const mw = require('./middleware');
const { assertSchema } = require('./db/migrate');
const routes = {
  auth: require('./routes/auth'),
  workspace: require('./routes/workspace'),
  public: require('./routes/public')
};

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

    for (const mod of [routes.auth, routes.workspace, routes.public]) {
      const done = await mod.handle(req, res, p, url);
      if (done !== false) return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/' || p === '/index.html' || p === '/app.html')) {
      if (!fs.existsSync(APP_FILE)) return mw.html(res, 500, '<h1>App bundle missing — run node build.js</h1>');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...mw.SEC_HEADERS });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(APP_FILE).pipe(res);
      return;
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
    await assertSchema();
  } catch (err) {
    console.error('فحص مخطط قاعدة البيانات فشل:', err.message);
    process.exit(1);
  }
  server.listen(PORT, HOST, () => console.log(`حارس الطلبات (Postgres): http://${HOST}:${PORT}`));
})();
