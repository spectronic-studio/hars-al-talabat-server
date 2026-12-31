/* بيانات تشغيل المنصة: أدوار منفصلة، باقات وحدود، وشحن عبر adapter قابل للاستبدال */
const crypto = require('crypto');
const { query, withTx } = require('./pool');
const state = require('./order-state');

const err = (status, message) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hashToken(t) { return crypto.createHash('sha256').update(String(t)).digest('hex'); }

async function platformUser(userId) {
  if (!UUID.test(String(userId || ''))) return null;
  const r = await query('SELECT role, created_at FROM platform_roles WHERE user_id=$1', [userId]);
  return r.rowCount ? r.rows[0] : null;
}

async function createPlatformSession(userId, req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const ua = clean(req.headers['user-agent'], 120);
  await query(
    `INSERT INTO platform_sessions(user_id, token_hash, expires_at, device_label)
     VALUES ($1,$2, now() + interval '12 hours', $3)`,
    [userId, hashToken(token), ua]
  );
  const secure = process.env.COOKIE_SECURE !== 'false';
  res.setHeader('Set-Cookie', `hp_session=${token}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=43200`);
  return token;
}
async function getPlatformSession(req) {
  const raw = String(req.headers.cookie || '');
  let token = '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === 'hp_session') { try { token = decodeURIComponent(v.join('=')); } catch (_) { return null; } }
  }
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const r = await query(
    `SELECT u.id AS user_id, u.email, u.phone_norm, pr.role, ps.id AS session_id
       FROM platform_sessions ps
       JOIN platform_roles pr ON pr.user_id=ps.user_id
       JOIN users u ON u.id=ps.user_id
      WHERE ps.token_hash=$1 AND ps.revoked_at IS NULL AND ps.expires_at > now() AND u.status='active'`,
    [hashToken(token)]
  );
  return r.rowCount ? r.rows[0] : null;
}
async function revokePlatformSession(req, res) {
  const raw = String(req.headers.cookie || '');
  let token = '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === 'hp_session') { try { token = decodeURIComponent(v.join('=')); } catch (_) { token = ''; } }
  }
  if (/^[a-f0-9]{64}$/.test(token)) {
    await query('UPDATE platform_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [hashToken(token)]);
  }
  res.setHeader('Set-Cookie', 'hp_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
}

/* حدود الباقات: تُطبَّق فقط عند وجود اشتراك مرتبط بخطة بحد عدد محدد؛
   المساحات القائمة من المرحلة 1 (بلا اشتراك أو بخطة مجانية بلا حد) لا تتأثر. */
async function assertOrderQuota(client, wsId) {
  return require('./subscriptions').orderQuota(client, wsId);
}

/* محوّل الشحن: adapter مسجّل في الكود فقط، بلا عناوين خارجية يمررها الطلب */
const ADAPTERS = {
  manual: {
    label: 'تتبع يدوي',
    create: ({ tracking, carrier }) => ({
      external_ref: 'MAN-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
      tracking: clean(tracking, 120) || ('MAN-' + crypto.randomBytes(4).toString('hex').toUpperCase()),
      carrier: clean(carrier, 60) || 'manual',
      status: 'shipment_created'
    })
  },
  simulated: {
    label: 'محاكاة محلية',
    create: ({ tracking }) => {
      const ref = 'SIM-' + crypto.randomBytes(5).toString('hex').toUpperCase();
      return { external_ref: ref, tracking: clean(tracking, 120) || ref, carrier: 'simulated', status: 'shipment_created' };
    }
  }
};

async function createShipment(wsId, orderId, adapterName, { tracking = '', carrier = '', actor = 'platform_admin', userId = null, ipHash = null } = {}) {
  const adapter = ADAPTERS[adapterName];
  if (!adapter) throw err(400, 'unknown shipping adapter');
  return withTx(async client => {
    const r = await client.query('SELECT id, status FROM orders WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [wsId, orderId]);
    if (!r.rowCount) throw err(404, 'not found');
    if (!state.canTransition(r.rows[0].status, 'shipment_created')) throw err(409, 'invalid transition');
    const made = adapter.create({ tracking, carrier });
    const ins = await client.query(
      `INSERT INTO shipments(workspace_id,order_id,adapter,external_ref,tracking,status,meta,created_by)
       VALUES ($1,$2,$3,$4,$5,'shipment_created',$6::jsonb,$7) RETURNING *`,
      [wsId, orderId, adapterName, made.external_ref, made.tracking, JSON.stringify({ adapter: adapterName, label: adapter.label }), userId]
    );
    const tr = await state.transitionIn(client, wsId, orderId, 'shipment_created',
      { actor, userId, tracking: made.tracking, carrier: made.carrier, ipHash });
    return { shipment: ins.rows[0], transition: tr };
  });
}

async function listShipments({ workspaceId = null, limit = 50 } = {}) {
  const lim = Math.max(1, Math.min(100, Number(limit) || 50));
  const sql = workspaceId
    ? `SELECT sh.*, o.code, o.status AS order_status FROM shipments sh JOIN orders o
         ON o.workspace_id=sh.workspace_id AND o.id=sh.order_id
        WHERE sh.workspace_id=$1 ORDER BY sh.created_at DESC LIMIT $2`
    : `SELECT sh.*, o.code, o.status AS order_status FROM shipments sh JOIN orders o
         ON o.workspace_id=sh.workspace_id AND o.id=sh.order_id
        ORDER BY sh.created_at DESC LIMIT $1`;
  const r = await query(sql, workspaceId ? [workspaceId, lim] : [lim]);
  return r.rows;
}

module.exports = {
  err, clean, UUID, hashToken, platformUser, createPlatformSession, getPlatformSession,
  revokePlatformSession, assertOrderQuota, ADAPTERS, createShipment, listShipments
};
