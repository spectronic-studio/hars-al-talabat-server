const crypto = require('crypto');
const { query } = require('./db/pool');
const auth = require('./auth');
const perms = require('./permissions');

const CSP = "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const SEC_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': CSP
};

function clientIp(req) {
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cf) return cf;
  const real = String(req.headers['x-real-ip'] || '').trim();
  if (real) return real;
  const hops = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (hops.length) return hops[hops.length - 1];
  return String(req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}
const rateHits = new Map();
function rateLimited(req, max = 12, windowMs = 60000, bucket = '') {
  const key = bucket ? `${bucket}:${clientIp(req)}` : clientIp(req);
  const now = Date.now();
  const arr = (rateHits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { rateHits.set(key, arr); return true; }
  arr.push(now);
  rateHits.set(key, arr);
  if (rateHits.size > 8000) rateHits.clear();
  return false;
}

function json(res, code, obj, extra = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...SEC_HEADERS, ...extra });
  res.end(body);
}
function html(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', ...SEC_HEADERS });
  res.end(body);
}
function readBody(req, limit = 3 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const chunks = [];
    req.on('data', c => {
      n += c.length;
      if (n > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (_) { reject(Object.assign(new Error('invalid json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function originOk(req) {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true; // طلبات API المباشرة بلا ترويسة Origin
  try {
    const o = new URL(origin);
    const host = String(req.headers.host || '');
    return o.host === host && (o.protocol === 'https:' || (o.protocol === 'http:' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)));
  } catch (_) { return false; }
}

async function audit(workspaceId, userId, action, req, meta = {}, targetType = null, targetId = null) {
  try {
    const ipHash = crypto.createHash('sha256').update(clientIp(req)).digest('hex');
    const safeMeta = {};
    for (const [k, v] of Object.entries(meta || {})) {
      if (!/^(orders_count|rev|role|reason|public_key_len|status|plan|target_role|from_status|to_status|fields_count|permissions)$/.test(k)) continue;
      safeMeta[k] = v;
    }
    await query(
      `INSERT INTO audit_logs(workspace_id,user_id,action,target_type,target_id,ip_hash,meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [workspaceId || null, userId || null, action, targetType, targetId, ipHash, JSON.stringify(safeMeta)]
    );
  } catch (err) { console.error('audit error:', err.message); }
}

async function requireAuth(req, res, minRole = 'readonly') {
  if (!originOk(req)) { json(res, 403, { ok: false, error: 'origin blocked' }); return null; }
  let session;
  try { session = await auth.getSession(req); }
  catch (err) { json(res, 500, { ok: false, error: 'db unavailable' }); return null; }
  if (!session) { json(res, 401, { ok: false, error: 'unauthorized' }); return null; }
  let ws;
  try { ws = await auth.getWorkspaceForUser(session.user_id, null); }
  catch (err) { json(res, 500, { ok: false, error: 'db unavailable' }); return null; }
  if (!ws) { json(res, 403, { ok: false, error: 'no workspace' }); return null; }
  const rank = { readonly: 0, staff: 1, owner: 2 };
  if ((rank[ws.role] ?? -1) < rank[minRole]) { json(res, 403, { ok: false, error: 'forbidden' }); return null; }
  ws.effectivePermissions = perms.effectivePermissions(ws.role, ws.permissions);
  return { session, workspace: ws };
}

module.exports = {
  SEC_HEADERS, clientIp, rateLimited, json, html, readBody, originOk, audit, requireAuth
};
