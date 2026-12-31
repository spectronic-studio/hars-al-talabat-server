const auth = require('../auth');
const { withTx } = require('../db/pool');

async function changePassword(userId, currentPassword, nextPassword) {
  const next = String(nextPassword || '');
  if (next.length < 12 || next.length > 1024) return 'invalid_new_password';
  return withTx(async client => {
    const user = await client.query('SELECT password_hash FROM users WHERE id=$1 AND status=\'active\' FOR UPDATE', [userId]);
    if (!user.rowCount || !auth.verifyPassword(String(currentPassword || ''), user.rows[0].password_hash)) return 'invalid_password';
    if (auth.verifyPassword(next, user.rows[0].password_hash)) return 'password_unchanged';
    await client.query('UPDATE users SET password_hash=$2 WHERE id=$1', [userId, auth.hashPassword(next)]);
    await client.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
    await client.query('UPDATE platform_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
    return 'changed';
  });
}

module.exports = { changePassword };
