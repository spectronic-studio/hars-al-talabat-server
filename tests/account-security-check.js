const assert = require('node:assert/strict');
const totp = require('../server/security/totp');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const password = 'AccountSecurityCheck123!';
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function call(route, method = 'GET', body, cookie = '') {
  const response = await fetch(BASE + route, { method, headers: {
    'x-forwarded-for': '198.51.100.244', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {})
  }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  const match = (response.headers.get('set-cookie') || '').match(/og_session=([a-f0-9]{64})/);
  return { status: response.status, data, cookie: match ? `og_session=${match[1]}` : '' };
}

(async () => {
  let result = await call('/api/auth/register', 'POST', { identifier: `2fa-${suffix}@example.test`, password, shopName: '2FA test' });
  assert.equal(result.status, 201);
  const original = result.cookie;
  result = await call('/api/auth/2fa/setup', 'POST', { password: 'wrong' }, original);
  assert.equal(result.status, 403);
  result = await call('/api/auth/2fa/setup', 'POST', { password }, original);
  assert.equal(result.status, 200);
  const secret = result.data.secret;
  assert.equal(totp.verify(secret, totp.codeAt(secret)), true);
  result = await call('/api/auth/2fa/verify', 'POST', { code: totp.codeAt(secret) }, original);
  assert.equal(result.status, 200);
  assert.equal(result.data.recoveryCodes.length, 10);
  const recoveryCode = result.data.recoveryCodes[0];
  assert.equal((await call('/api/auth/me', 'GET', undefined, original)).status, 401, 'setup revokes prior sessions');

  const identifier = `2fa-${suffix}@example.test`;
  result = await call('/api/auth/login', 'POST', { identifier, password });
  assert.equal(result.status, 401);
  assert.equal(result.data.code, 'two_factor_required');
  result = await call('/api/auth/login', 'POST', { identifier, password, totpCode: totp.codeAt(secret) });
  assert.equal(result.status, 200);
  const active = result.cookie;
  const status = await call('/api/auth/2fa', 'GET', undefined, active);
  assert.equal(status.data.security.recoveryCodesRemaining, 10);
  result = await call('/api/auth/login', 'POST', { identifier, password, recoveryCode });
  assert.equal(result.status, 200);
  assert.equal((await call('/api/auth/2fa', 'GET', undefined, result.cookie)).data.security.recoveryCodesRemaining, 9);
  result = await call('/api/auth/login', 'POST', { identifier, password, recoveryCode });
  assert.equal(result.status, 401);
  assert.equal(result.data.code, 'invalid_second_factor');
  result = await call('/api/auth/2fa/disable', 'POST', { password, code: totp.codeAt(secret) }, active);
  assert.equal(result.status, 200);
  result = await call('/api/auth/login', 'POST', { identifier, password });
  assert.equal(result.status, 200);
  const passwordCookie = result.cookie;
  const changedPassword = 'NewAccountSecurityPassword456!';
  result = await call('/api/auth/password/change', 'POST', { currentPassword: 'wrong', newPassword: changedPassword }, passwordCookie);
  assert.equal(result.status, 403);
  result = await call('/api/auth/password/change', 'POST', { currentPassword: password, newPassword: 'short' }, passwordCookie);
  assert.equal(result.status, 400);
  result = await call('/api/auth/password/change', 'POST', { currentPassword: password, newPassword: changedPassword }, passwordCookie);
  assert.equal(result.status, 200);
  assert.equal((await call('/api/auth/me', 'GET', undefined, passwordCookie)).status, 401);
  assert.equal((await call('/api/auth/login', 'POST', { identifier, password })).status, 401);
  assert.equal((await call('/api/auth/login', 'POST', { identifier, password: changedPassword })).status, 200);
  console.log('PASS merchant 2FA enrollment, session revocation, one-use recovery, verified disable and password change');
})().catch(error => { console.error(error); process.exitCode = 1; });
