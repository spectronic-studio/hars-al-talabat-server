const crypto = require('crypto');
const { query } = require('./db/pool');

const SESSION_COOKIE = 'og_session';
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('213')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^[567]\d{8}$/.test(d) ? '0' + d : null;
}
function normalizeIdentifier(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return null;
  if (v.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { kind: 'email', value: v } : null;
  const ph = normalizePhone(v);
  return ph ? { kind: 'phone', value: ph } : null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
function verifyPassword(password, stored) {
  try {
    const [alg, saltHex, hashHex] = String(stored || '').split('$');
    if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (_) { return false; }
}

function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }

function cookieValue(req, name = SESSION_COOKIE) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return '';
}

async function createSession(userId, req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const ua = String(req.headers['user-agent'] || '').slice(0, 120);
  await query(
    'INSERT INTO sessions(user_id, token_hash, expires_at, device_label) VALUES ($1,$2, now() + ($3 * interval \'1 millisecond\'), $4)',
    [userId, hashToken(token), SESSION_TTL_MS, ua]
  );
  const secure = process.env.COOKIE_SECURE !== 'false';
  const cookie = `${SESSION_COOKIE}=${token}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
  res.setHeader('Set-Cookie', cookie);
  return token;
}

async function getSession(req) {
  const token = cookieValue(req);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const r = await query(
    `SELECT u.id AS user_id, u.email, u.phone_norm, u.status, s.id AS session_id
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [hashToken(token)]
  );
  if (!r.rowCount || r.rows[0].status !== 'active') return null;
  return r.rows[0];
}

async function revokeSession(req, res) {
  const token = cookieValue(req);
  if (/^[a-f0-9]{64}$/.test(token)) {
    await query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hashToken(token)]);
  }
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

async function revokeAllSessions(userId) {
  await query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

async function getWorkspaceForUser(userId, workspaceId) {
  const q = workspaceId
    ? `SELECT w.*, m.role, m.permissions FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 AND w.id=$2`
    : `SELECT w.*, m.role, m.permissions FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
        WHERE m.user_id=$1 ORDER BY w.created_at ASC LIMIT 1`;
  const r = await query(q, workspaceId ? [userId, workspaceId] : [userId]);
  return r.rowCount ? r.rows[0] : null;
}

module.exports = {
  SESSION_COOKIE, SESSION_TTL_MS, normalizePhone, normalizeIdentifier,
  hashPassword, verifyPassword, hashToken, cookieValue,
  createSession, getSession, revokeSession, revokeAllSessions, getWorkspaceForUser
};
