// Disposable-schema check for the operations retention task.
const { spawnSync } = require('node:child_process');
const { Client } = require('../server/node_modules/pg');

async function main() {
  if (!process.env.DATABASE_URL || process.env.PGSSLMODE !== 'disable') {
    throw new Error('retention check requires the local disposable database environment');
  }
  const schema = `hares_retention_${process.pid}`;
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: false });
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`CREATE TABLE ${schema}.sessions(id integer, revoked_at timestamptz, expires_at timestamptz)`);
    await client.query(`CREATE TABLE ${schema}.platform_sessions(id integer, revoked_at timestamptz, expires_at timestamptz)`);
    await client.query(`CREATE TABLE ${schema}.audit_logs(id integer)`);
    await client.query(`CREATE TABLE ${schema}.inventory_moves(id integer)`);
    await client.query(`CREATE TABLE ${schema}.perf_metrics(id integer)`);
    await client.query(`CREATE TABLE ${schema}.rate_limit_windows(key_hash text, expires_at timestamptz)`);
    await client.query(`CREATE TABLE ${schema}.account_security(user_id integer,pending_ciphertext bytea,pending_nonce bytea,pending_auth_tag bytea,pending_expires_at timestamptz,updated_at timestamptz)`);
    await client.query(`INSERT INTO ${schema}.sessions VALUES
      (1, now()-interval '9 days', now()+interval '1 day'),
      (2, NULL, now()-interval '9 days'),
      (3, now()-interval '2 days', now()+interval '1 day'),
      (4, NULL, now()+interval '1 day')`);
    await client.query(`INSERT INTO ${schema}.platform_sessions VALUES
      (1, now()-interval '9 days', now()+interval '1 day'),
      (2, NULL, now()+interval '1 day')`);
    await client.query(`INSERT INTO ${schema}.audit_logs VALUES (1)`);
    await client.query(`INSERT INTO ${schema}.inventory_moves VALUES (1)`);
    await client.query(`INSERT INTO ${schema}.perf_metrics VALUES (1)`);
    await client.query(`INSERT INTO ${schema}.rate_limit_windows VALUES ('expired',now()-interval '1 second'),('current',now()+interval '1 minute')`);
    await client.query(`INSERT INTO ${schema}.account_security VALUES
      (1,decode('01','hex'),decode('02','hex'),decode('03','hex'),now()-interval '1 second',now()),
      (2,decode('04','hex'),decode('05','hex'),decode('06','hex'),now()+interval '10 minutes',now())`);
    const run = spawnSync(process.execPath, ['scripts/retention.js'], {
      cwd: require('node:path').resolve(__dirname, '../server'),
      env: { ...process.env, PGSCHEMA: schema, MIGRATION_DATABASE_URL: process.env.DATABASE_URL },
      encoding: 'utf8', timeout: 30000, windowsHide: true
    });
    if (run.status !== 0) throw new Error(run.stderr || run.stdout || 'retention command failed');
    const counts = await client.query(`SELECT
      (SELECT count(*)::int FROM ${schema}.sessions) AS sessions,
      (SELECT count(*)::int FROM ${schema}.platform_sessions) AS platform_sessions,
      (SELECT count(*)::int FROM ${schema}.audit_logs) AS audit_logs,
      (SELECT count(*)::int FROM ${schema}.inventory_moves) AS inventory_moves,
      (SELECT count(*)::int FROM ${schema}.perf_metrics) AS perf_metrics,
      (SELECT count(*)::int FROM ${schema}.rate_limit_windows) AS rate_limit_windows,
      (SELECT count(*)::int FROM ${schema}.account_security WHERE pending_ciphertext IS NULL) AS expired_totp_cleared,
      (SELECT count(*)::int FROM ${schema}.account_security WHERE pending_ciphertext IS NOT NULL) AS active_totp_pending`);
    const row = counts.rows[0];
    if (row.sessions !== 2 || row.platform_sessions !== 1 || row.audit_logs !== 1 || row.inventory_moves !== 1 || row.perf_metrics !== 1 || row.rate_limit_windows !== 1 || row.expired_totp_cleared !== 1 || row.active_totp_pending !== 1) {
      throw new Error('unexpected retention result: ' + JSON.stringify(row) + '\n' + run.stdout + run.stderr);
    }
    console.log('PASS retention scopes to PGSCHEMA, removes expired sessions/rate windows/TOTP setup secrets and preserves audit/inventory/metrics');
  } finally {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.end();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
