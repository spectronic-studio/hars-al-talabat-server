const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const sentinel = 'SHOULD_NEVER_BE_PRINTED_9f31';
const env = { PATH: process.env.PATH || '', HARES_RELEASE_TARGET: 'unknown', DATABASE_URL: sentinel,
  HARES_CONNECTION_KEY: sentinel, HARES_BACKUP_KEY: sentinel, HARES_PUBLIC_ORIGIN: 'http://example.test', PGSSLMODE: 'disable' };
const result = spawnSync(process.execPath, [path.join(__dirname, '..', 'server', 'scripts', 'release-preflight.js')],
  { env, encoding: 'utf8', windowsHide: true });
const output = String(result.stdout || '') + String(result.stderr || '');
assert.equal(result.status, 1);
assert.match(output, /FAIL release target is explicit/);
assert.match(output, /FAIL HARES_CONNECTION_KEY is valid/);
assert.match(output, /FAIL encrypted-backup key is valid/);
assert.equal(output.includes(sentinel), false);
console.log('PASS release preflight fails closed and does not print secret values');
