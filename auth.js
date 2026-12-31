const crypto = require('crypto');
const { query } = require('./db/pool');

const SESSION_COOKIE = 'og_session';
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

// OWASP Password Storage Cheat Sheet: scrypt N=2^14, r=8, p=5 (ذاكرة ~16 MiB).
// الهاش الجديد يحمل المعاملات داخل النص لضمان قابلية الترقية دون كسر الهاشات القديمة.
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 5 };
const LEGACY_SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

function scryptKey(password, salt, keyLen, params) {
  const { N, r, p } = params;
  return crypto.scryptSync(String(password), salt, keyLen, {
    N, r, p,
    maxmem: 128 * N * r + 1024 * 1024
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = scryptKey(password, salt, 64, SCRYPT_PARAMS);
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString('hex')}$${key.toString('hex')}`;
}

function parseStored(stored) {
  const parts = String(stored || '').split('$');
  if (parts[0] !== 'scrypt') return null;
  // الصيغة القديمة: scrypt$salt$hash (N=16384, r=8, p=1)
  if (parts.length === 3) {
    return { ...LEGACY_SCRYPT_PARAMS, saltHex: parts[1], hashHex: parts[2], legacy: true };
  }
  // الصيغة الجديدة ذاتية الوصف: scrypt$N$r$p$salt$hash
  if (parts.length === 6) {
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (!Number.isInteger(N) || N < 16384 || N > 262144 || (N & (N - 1)) !== 0) return null;
    if (!Number.isInteger(r) || r < 1 || r > 16) return null;
    if (!Number.isInteger(p) || p < 1 || p > 16) return null;
    if (128 * N * r * p > 512 * 1024 * 1024) return null;
    return { N, r, p, saltHex: parts[4], hashHex: parts[5], legacy: false };
  }
  return null;
}

function verifyPassword(password, stored) {
  try {
    const parsed = parseStored(stored);
    if (!parsed || !/^[a-f0-9]+$/i.test(parsed.saltHex) || !/^[a-f0-9]+$/i.test(parsed.hashHex)) return false;
    const expected = Buffer.from(parsed.hashHex, 'hex');
    if (expected.length < 16 || expected.length > 256) return false;
    const actual = scryptKey(password, Buffer.from(parsed.saltHex, 'hex'), expected.length, parsed);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (_) { return false; }
}

function needsRehash(stored) {
  const parsed = parseStored(stored);
  if (!parsed || parsed.legacy) return true;
  return parsed.N !== SCRYPT_PARAMS.N || parsed.r !== SCRYPT_PARAMS.r || parsed.p !== SCRYPT_PARAMS.p;
}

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

function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }

function cookieValue(req, name = SESSION_COOKIE) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) {
      try { return decodeURIComponent(v.join('=')); }
      catch (_) { return ''; }
    }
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
  SESSION_COOKIE, SESSION_TTL_MS, SCRYPT_PARAMS, normalizePhone, normalizeIdentifier,
  hashPassword, verifyPassword, needsRehash, hashToken, cookieValue,
  createSession, getSession, revokeSession, revokeAllSessions, getWorkspaceForUser
};
