// Runs against the disposable database created by functional-local-smoke only.
const assert = require('node:assert/strict');
if (process.env.HARES_DISPOSABLE_TEST !== '1' || !/^postgres:\/\/[^@]+@127\.0\.0\.1:\d+\/postgres$/.test(process.env.DATABASE_URL || '')) {
  throw new Error('This check requires the disposable local smoke database.');
}
const { query, withTx, pool } = require('../server/db/pool');
const sub = require('../server/db/subscriptions');

async function main() {
  const ws = (await query(`SELECT m.workspace_id FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE u.email='smoke@example.test' LIMIT 1`)).rows[0].workspace_id;
  const initial = await sub.overview(ws);
  assert.equal(initial.current.code, 'free');
  const firstRequest = await sub.requestPlan(ws, 'starter');
  assert.equal((await sub.overview(ws)).requests[0].status, 'pending');
  await assert.rejects(sub.resolveRequest(firstRequest.id), /payment reference required/);
  const firstApproval = await sub.resolveRequest(firstRequest.id, 'LOCAL-TEST-PAYMENT');
  assert.equal(firstApproval.plan, 'starter');
  const paid = await sub.overview(ws);
  assert.equal(paid.current.code, 'starter');
  assert.equal(paid.requests[0].status, 'approved');
  assert.equal(paid.payments[0].amount_dzd, 2500);
  await assert.rejects(sub.resolveRequest(firstRequest.id, 'LOCAL-TEST-PAYMENT'), /already resolved/);
  await assert.rejects(sub.changePlan(ws, { plan: 'starter', reference: 'LOCAL-TEST-PAYMENT' }), /already recorded/);
  await sub.requestPlan(ws, 'starter');
  const renewal = await sub.changePlan(ws, { plan: 'starter', reference: 'LOCAL-TEST-RENEWAL' });
  assert(new Date(renewal.periodEnd) > new Date(paid.current.period_end));
  assert.equal((await sub.overview(ws)).payments.length, 2);
  const old = initial.plans.find(p => p.code === 'starter');
  await sub.updatePlan('starter', { orderLimit: 1, productLimit: 1, marketing: false, reports: true });
  await query('UPDATE subscriptions SET usage_count=1 WHERE workspace_id=$1', [ws]);
  await assert.rejects(withTx(c => sub.orderQuota(c, ws)), /plan order limit reached/);
  await assert.rejects(withTx(c => sub.productQuota(c, ws)), /plan product limit reached/);
  await assert.rejects(sub.feature(ws, 'marketing'), /plan feature unavailable/);
  await sub.feature(ws, 'reports');
  await query("UPDATE subscriptions SET period_end=now()-interval '1 second' WHERE workspace_id=$1", [ws]);
  assert.equal((await sub.overview(ws)).current.code, 'free');
  await sub.updatePlan('starter', { orderLimit: old.order_limit, productLimit: old.product_limit, marketing: old.features.marketing, reports: old.features.reports });
  console.log('PASS subscription requests, manual payment, limits, features and expiry');
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
