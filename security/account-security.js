const { query, withTx } = require('../db/pool');
const totp = require('./totp');

const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
function codesOf(value) { return Array.isArray(value) ? value.filter(x => /^[a-f0-9]{64}$/.test(String(x))) : []; }
function sameHash(a, b) {
  const left = Buffer.from(String(a || ''), 'hex'), right = Buffer.from(String(b || ''), 'hex');
  return left.length === 32 && right.length === 32 && require('crypto').timingSafeEqual(left, right);
}
function validateFactor(row, userId, code, hashes) {
  const secret = totp.open(userId, row, 'totp_');
  if (totp.verify(secret, code)) return { accepted: true, hashes };
  const hash = totp.hashRecovery(code);
  if (!hash) return { accepted: false, hashes };
  const index = hashes.findIndex(item => sameHash(item, hash));
  if (index < 0) return { accepted: false, hashes };
  const next = [...hashes]; next.splice(index, 1);
  return { accepted: true, hashes: next, usedRecoveryCode: true };
}

async function status(userId) {
  const r = await query('SELECT enabled_at,recovery_hashes FROM account_security WHERE user_id=$1', [userId]);
  const row = r.rows[0];
  return { enabled: !!row?.enabled_at, enabledAt: row?.enabled_at || null,
    recoveryCodesRemaining: row?.enabled_at ? codesOf(row.recovery_hashes).length : 0 };
}

async function beginSetup(userId) {
  const secret = totp.generateSecret();
  const sealed = totp.seal(userId, secret);
  await withTx(async client => {
    const cur = await client.query('SELECT enabled_at FROM account_security WHERE user_id=$1 FOR UPDATE', [userId]);
    if (cur.rows[0]?.enabled_at) throw fail(409, 'two-factor authentication is already enabled', 'already_enabled');
    await client.query(`INSERT INTO account_security(user_id,pending_ciphertext,pending_nonce,pending_auth_tag,pending_expires_at,updated_at)
      VALUES($1,$2,$3,$4,now()+interval '10 minutes',now())
      ON CONFLICT(user_id) DO UPDATE SET pending_ciphertext=EXCLUDED.pending_ciphertext,pending_nonce=EXCLUDED.pending_nonce,
        pending_auth_tag=EXCLUDED.pending_auth_tag,pending_expires_at=EXCLUDED.pending_expires_at,updated_at=now()`,
    [userId, sealed.ciphertext, sealed.nonce, sealed.authTag]);
  });
  const label = String(process.env.HARES_TOTP_ISSUER || 'HARES').slice(0, 40);
  return { secret, otpauthUrl: `otpauth://totp/${encodeURIComponent(label)}:${encodeURIComponent(String(userId))}?secret=${secret}&issuer=${encodeURIComponent(label)}&algorithm=SHA1&digits=6&period=30` };
}

async function completeSetup(userId, code) {
  const plainCodes = totp.recoveryCodes(10);
  const hashes = plainCodes.map(totp.hashRecovery);
  await withTx(async client => {
    const r = await client.query('SELECT * FROM account_security WHERE user_id=$1 FOR UPDATE', [userId]);
    const row = r.rows[0];
    if (!row?.pending_ciphertext || !row.pending_expires_at || new Date(row.pending_expires_at).getTime() <= Date.now()) {
      throw fail(400, 'two-factor setup expired; start again', 'setup_expired');
    }
    const secret = totp.open(userId, row, 'pending_');
    if (!totp.verify(secret, code)) throw fail(400, 'invalid authenticator code', 'invalid_code');
    await client.query(`UPDATE account_security SET totp_ciphertext=pending_ciphertext,totp_nonce=pending_nonce,totp_auth_tag=pending_auth_tag,
      pending_ciphertext=NULL,pending_nonce=NULL,pending_auth_tag=NULL,pending_expires_at=NULL,
      enabled_at=now(),recovery_hashes=$2::jsonb,updated_at=now() WHERE user_id=$1`, [userId, JSON.stringify(hashes)]);
    await client.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now()', [userId]);
    await client.query('UPDATE platform_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now()', [userId]);
  });
  return { recoveryCodes: plainCodes };
}

async function verifyLoginFactor(userId, code) {
  return withTx(async client => {
    const r = await client.query('SELECT * FROM account_security WHERE user_id=$1 FOR UPDATE', [userId]);
    const row = r.rows[0];
    if (!row?.enabled_at) return { required: false, accepted: true };
    if (!code) return { required: true, accepted: false };
    const result = validateFactor(row, userId, code, codesOf(row.recovery_hashes));
    if (result.usedRecoveryCode) await client.query('UPDATE account_security SET recovery_hashes=$2::jsonb,updated_at=now() WHERE user_id=$1', [userId, JSON.stringify(result.hashes)]);
    return { required: true, accepted: result.accepted, recoveryCodesRemaining: result.hashes.length };
  });
}

async function disable(userId, code) {
  return withTx(async client => {
    const r = await client.query('SELECT * FROM account_security WHERE user_id=$1 FOR UPDATE', [userId]);
    const row = r.rows[0];
    if (!row?.enabled_at) throw fail(409, 'two-factor authentication is not enabled', 'not_enabled');
    const result = validateFactor(row, userId, code, codesOf(row.recovery_hashes));
    if (!result.accepted) throw fail(403, 'invalid authenticator or recovery code', 'invalid_code');
    await client.query(`UPDATE account_security SET totp_ciphertext=NULL,totp_nonce=NULL,totp_auth_tag=NULL,
      enabled_at=NULL,recovery_hashes='[]'::jsonb,updated_at=now() WHERE user_id=$1`, [userId]);
    await client.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
    await client.query('UPDATE platform_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
  });
}

module.exports = { status, beginSetup, completeSetup, verifyLoginFactor, disable };
