/* M5: قياس أداء خفيف بلا بيانات شخصية + سياسة الخصوصية والاحتفاظ */
const mw = require('../middleware');
const { query } = require('../db/pool');
const tableNames = require('../db/tables');
const platform = require('./platform');

const LIMITS = { LCP: 60000, INP: 60000, TTFB: 60000, CLS: 10 };
const PRIVACY = {
  ok: true,
  lang: 'ar',
  title: 'سياسة الخصوصية والاحتفاظ بالبيانات — HARES',
  summary: 'نجمع فقط البيانات اللازمة لتشغيل المتجر وتأكيد الطلبات: اسم الزبون، رقم الهاتف، العنوان، ومحتوى الطلب. لا تُشارك بيانات الزبون مع متاجر أخرى، ولا تُخزَّن كلمات المرور إلا مُجزَّأة (scrypt).',
  retention: {
    sessions: 'تُحذف الجلسات المنتهية أو المُلغاة بالصيانة الدورية (7 أيام كحد أقصى لصلاحية الجلسة).',
    orders: 'تُحتفظ ببيانات الطلبات طوال مدة نشاط المتجر، وللتاجر حق التصدير والحذف الكامل لحسابه.',
    auditLogs: 'سجل العمليات الحساسة للإلحاق فقط، ولا يُعدَّل أو يُحذف من التطبيق.',
    metrics: 'قياسات الأداء مجهولة الهوية؛ لا تتضمن اسم الزبون أو هاتفه أو عنوانه.'
  },
  rights: { export: 'GET /api/account/export', delete: 'POST /api/account/delete' },
  tablesCovered: tableNames.length
};

function p75(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return Number(s[Math.min(s.length - 1, Math.ceil(0.75 * s.length) - 1)].toFixed(3));
}

async function handle(req, res, p, url) {
  if (p === '/api/privacy' && req.method === 'GET') return mw.json(res, 200, PRIVACY);

  if (p === '/api/metrics/cwv' && req.method === 'POST') {
    if (await mw.rateLimited(req, 30, 60000, 'cwv')) return mw.json(res, 429, { ok: false, error: 'rate limited' });
    if (!mw.originOk(req)) return mw.json(res, 403, { ok: false, error: 'origin blocked' });
    const body = await mw.readBody(req, 1024);
    const metric = String(body.metric || '').trim().toUpperCase();
    const value = Number(body.value);
    const path = String(body.path || '').split('?')[0].slice(0, 80);
    if (!(metric in LIMITS) || !Number.isFinite(value) || value < 0 || value > LIMITS[metric]) {
      return mw.json(res, 400, { ok: false, error: 'invalid metric' });
    }
    if (!/^\/($|s\/|admin)/.test(path)) return mw.json(res, 400, { ok: false, error: 'invalid path' });
    await query('INSERT INTO perf_metrics(metric, value, path) VALUES ($1,$2,$3)', [metric, value, path]);
    return mw.json(res, 201, { ok: true });
  }

  if (p === '/api/platform/metrics' && req.method === 'GET') {
    const s = await platform.gate(req, res, 'platform_admin');
    if (!s) return;
    const metric = String(url.searchParams.get('metric') || 'LCP').trim().toUpperCase();
    if (!(metric in LIMITS)) return mw.json(res, 400, { ok: false, error: 'invalid metric' });
    const r = await query('SELECT value::float8 AS value, path, created_at FROM perf_metrics WHERE metric=$1 ORDER BY id DESC LIMIT 500', [metric]);
    const vals = r.rows.map(x => x.value);
    const avg = vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3)) : null;
    const byPath = r.rows.reduce((m, x) => {
      const g = m[x.path] ||= [];
      g.push(x.value);
      return m;
    }, {});
    await mw.audit(null, s.user_id, 'platform.metrics_viewed', req, {});
    return mw.json(res, 200, {
      ok: true, metric, count: vals.length, avg, p75: p75(vals),
      byPath: Object.fromEntries(Object.entries(byPath).map(([k, v]) => [k, { count: v.length, p75: p75(v) }])),
      note: 'عيّنة مجهولة الهوية من المتصفحات؛ لا تُعدّ ضماناً دائماً للأداء.'
    });
  }

  if (p === '/api/platform/compliance' && req.method === 'GET') {
    const s = await platform.gate(req, res, 'platform_admin');
    if (!s) return;
    const [sess, mig, roles, oldest] = await Promise.all([
      query(`SELECT COUNT(*) FILTER (WHERE revoked_at IS NOT NULL OR expires_at <= now())::int AS inactive,
                    COUNT(*) FILTER (WHERE revoked_at IS NULL AND expires_at > now())::int AS active FROM sessions`),
      query('SELECT version FROM schema_migrations ORDER BY applied_at'),
      query('SELECT role, COUNT(*)::int AS c FROM platform_roles GROUP BY role'),
      query('SELECT MIN(created_at) AS oldest FROM audit_logs')
    ]);
    await mw.audit(null, s.user_id, 'platform.compliance_viewed', req, {});
    return mw.json(res, 200, {
      ok: true,
      sessions: sess.rows[0],
      platformRoles: roles.rows,
      migrations: mig.rows.map(x => x.version),
      tablesCovered: tableNames.length,
      oldestAuditAt: oldest.rows[0]?.oldest || null,
      freeTierDeadline: process.env.DATABASE_FREE_EXPIRES_AT || null,
      appendOnly: { audit_logs: true, inventory_moves: true, order_events_restock: true }
    });
  }

  return false;
}

module.exports = { handle, PRIVACY };
