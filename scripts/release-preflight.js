#!/usr/bin/env node
/* فحص قراءة فقط قبل إصدار staging/production؛ لا يطبق migrations ولا ينشئ نسخة. */
const { Pool } = require('pg');
const TABLES = require('../db/tables');
const { keyFromEnv } = require('./backup-crypto');

const failures = [];
function check(name, ok, detail = '') {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : ''));
  if (!ok) failures.push(name);
}

async function main() {
  const target = String(process.env.HARES_RELEASE_TARGET || '').trim();
  check('release target is explicit', ['staging','production'].includes(target));
  check('DATABASE_URL is configured', !!process.env.DATABASE_URL);
  check('HARES_CONNECTION_KEY is valid', /^[a-f0-9]{64}$/i.test(String(process.env.HARES_CONNECTION_KEY || '')));
  let backupKey = null;
  try { backupKey = keyFromEnv(); } catch (_) {}
  check('encrypted-backup key is valid', !!backupKey);
  check('backup and carrier keys differ', !!backupKey && backupKey.toString('hex') !== String(process.env.HARES_CONNECTION_KEY || '').toLowerCase());
  let origin = null;
  try { origin = new URL(process.env.HARES_PUBLIC_ORIGIN || ''); } catch (_) {}
  const safeOrigin = !!origin && !origin.username && !origin.password && (origin.protocol === 'https:' ||
    (target === 'staging' && origin.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(origin.hostname)));
  check('public origin uses HTTPS (local HTTP is staging-only)', safeOrigin);
  if (target === 'production') check('production database TLS is enabled', process.env.PGSSLMODE !== 'disable');
  const schema = String(process.env.PGSCHEMA || '').trim();
  check('database schema name is safe', !schema || /^[a-z_][a-z0-9_]{0,60}$/.test(schema));
  const proxyHeader = String(process.env.HARES_PROXY_IP_HEADER || 'socket').trim().toLowerCase();
  check('client IP source is explicit and supported', ['socket','x-forwarded-for','x-real-ip','cf-connecting-ip'].includes(proxyHeader));
  if (target === 'production') check('production proxy IP source is configured', proxyHeader !== 'socket');
  if (failures.length) return 1;

  const pool = new Pool({ connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true },
    options: schema ? `-c search_path=${schema},public` : undefined, max: 1, connectionTimeoutMillis: 8000 });
  try {
    const version = await pool.query('SELECT version() AS version');
    check('database is reachable', version.rowCount === 1);
    const versions = await pool.query('SELECT version FROM schema_migrations');
    const hasM17 = versions.rows.some(row => row.version === '2027-01-03-m17-account-security-shared-ratelimits');
    check('database migrations are current through M17', hasM17);
    const missing = [];
    for (const table of TABLES) {
      const q = schema ? `${schema}.${table}` : table;
      const r = await pool.query('SELECT to_regclass($1) AS name', [q]);
      if (!r.rows[0]?.name) missing.push(table);
    }
    check('all application tables are present', missing.length === 0, missing.length ? missing.join(', ') : '');
  } catch (_) {
    check('database connectivity and schema inspection', false, 'connection/query failed; details hidden');
  } finally { await pool.end(); }
  return failures.length ? 1 : 0;
}

main().then(code => process.exit(code)).catch(() => {
  console.error('FAIL release preflight · unexpected check failure; details hidden');
  process.exit(1);
});
