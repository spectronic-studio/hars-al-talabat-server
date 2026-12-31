const { query, withTx } = require('./pool');
const fail = (status, message) => Object.assign(new Error(message), { status });
const month = "date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";

async function ensure(client, ws) {
  await client.query(`INSERT INTO subscriptions(workspace_id,plan_id,status,usage_count,usage_reset_at)
    SELECT $1,id,'active',0,${month} FROM plans WHERE code='free' ON CONFLICT(workspace_id) DO NOTHING`, [ws]);
}
async function locked(client, ws) {
  await client.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [ws]);
  await ensure(client, ws);
  await client.query('SELECT workspace_id FROM subscriptions WHERE workspace_id=$1 FOR UPDATE', [ws]);
  await client.query(`UPDATE subscriptions SET plan_id=(SELECT id FROM plans WHERE code='free'),status='active',period_start=NULL,period_end=NULL
    WHERE workspace_id=$1 AND period_end IS NOT NULL AND period_end<=now()`, [ws]);
  await client.query(`UPDATE subscriptions SET usage_count=0,usage_reset_at=${month} WHERE workspace_id=$1 AND usage_reset_at<${month}`, [ws]);
  const r = await client.query(`SELECT s.*,p.code,p.name,p.price_dzd,p.order_limit,p.product_limit,p.features
    FROM subscriptions s JOIN plans p ON p.id=s.plan_id WHERE s.workspace_id=$1`, [ws]);
  if (!r.rowCount) throw fail(409, 'subscription unavailable');
  return r.rows[0];
}
async function orderQuota(client, ws) {
  const s = await locked(client, ws);
  if (s.order_limit > 0 && s.usage_count >= s.order_limit) throw fail(429, 'plan order limit reached');
  await client.query('UPDATE subscriptions SET usage_count=usage_count+1 WHERE workspace_id=$1', [ws]);
}
async function productQuota(client, ws) {
  const s = await locked(client, ws);
  if (s.product_limit > 0) {
    const r = await client.query('SELECT count(*)::int AS n FROM products WHERE workspace_id=$1', [ws]);
    if (r.rows[0].n >= s.product_limit) throw fail(429, 'plan product limit reached');
  }
}
async function feature(ws, name) {
  return withTx(async c => {
    const s = await locked(c, ws);
    if (s.features?.[name] === false) throw fail(403, 'plan feature unavailable');
  });
}
async function overview(ws) {
  return withTx(async c => {
    const current = await locked(c, ws);
    const plans = await c.query('SELECT code,name,price_dzd,order_limit,product_limit,features FROM plans ORDER BY price_dzd');
    const requests = await c.query(`SELECT r.id,r.status,r.created_at,p.code FROM subscription_requests r JOIN plans p ON p.id=r.plan_id WHERE r.workspace_id=$1 ORDER BY r.created_at DESC LIMIT 20`, [ws]);
    const payments = await c.query(`SELECT x.amount_dzd,x.reference,x.period_start,x.period_end,p.code FROM subscription_payments x JOIN plans p ON p.id=x.plan_id WHERE x.workspace_id=$1 ORDER BY x.recorded_at DESC LIMIT 20`, [ws]);
    const products = await c.query('SELECT count(*)::int AS n FROM products WHERE workspace_id=$1', [ws]);
    return { current, plans: plans.rows, requests: requests.rows, payments: payments.rows, productCount: products.rows[0].n };
  });
}
async function requestPlan(ws, code) {
  return withTx(async c => {
    const s = await locked(c, ws);
    const p = await c.query('SELECT id,code FROM plans WHERE code=$1', [String(code || '')]);
    if (!p.rowCount || (p.rows[0].code === s.code && s.price_dzd === 0)) throw fail(400, 'invalid plan');
    await c.query("UPDATE subscription_requests SET status='cancelled',resolved_at=now() WHERE workspace_id=$1 AND status='pending'", [ws]);
    return (await c.query('INSERT INTO subscription_requests(workspace_id,plan_id) VALUES($1,$2) RETURNING id,status', [ws,p.rows[0].id])).rows[0];
  });
}
async function changePlan(ws, body) {
  return withTx(async c => {
    const current = await locked(c, ws);
    const p = await c.query('SELECT * FROM plans WHERE code=$1', [String(body.plan || '')]);
    if (!p.rowCount) throw fail(400, 'unknown plan');
    const plan = p.rows[0], ref = String(body.reference || '').trim().slice(0, 100);
    if (plan.price_dzd > 0 && !ref) throw fail(400, 'payment reference required');
    let start = null, end = null;
    if (plan.price_dzd > 0) {
      const dates = await c.query(`SELECT start, start+interval '1 month' AS finish FROM
        (SELECT CASE WHEN $1::boolean AND $2::timestamptz>now() THEN $2::timestamptz ELSE now() END AS start) t`,
        [current.code === plan.code, current.period_end]);
      start = dates.rows[0].start; end = dates.rows[0].finish;
      try { await c.query('INSERT INTO subscription_payments(workspace_id,plan_id,amount_dzd,reference,period_start,period_end) VALUES($1,$2,$3,$4,$5,$6)', [ws,plan.id,plan.price_dzd,ref,start,end]); }
      catch(e) { if (e.code === '23505') throw fail(409, 'payment reference already recorded'); throw e; }
    }
    await c.query("UPDATE subscriptions SET plan_id=$2,status='active',period_start=$3,period_end=$4 WHERE workspace_id=$1", [ws,plan.id,start,end]);
    await c.query("UPDATE subscription_requests SET status=CASE WHEN plan_id=$2 THEN 'approved' ELSE 'cancelled' END,resolved_at=now() WHERE workspace_id=$1 AND status='pending'", [ws,plan.id]);
    return { plan: plan.code, periodEnd: end };
  });
}
async function updatePlan(code, body) {
  const order = Number(body.orderLimit), product = Number(body.productLimit);
  if (![order,product].every(n => Number.isSafeInteger(n) && n>=0 && n<=2147483647) ||
      typeof body.marketing !== 'boolean' || typeof body.reports !== 'boolean') throw fail(400, 'invalid plan limits');
  const current = await query('SELECT features FROM plans WHERE code=$1', [code]);
  if (!current.rowCount) throw fail(404, 'unknown plan');
  const features = { ...(current.rows[0].features || {}), marketing: body.marketing, reports: body.reports };
  for (const [input, key] of [['premiumTemplates','premium_templates'],['advancedProductPages','advanced_product_pages']]) {
    if (body[input] !== undefined) {
      if (typeof body[input] !== 'boolean') throw fail(400, 'invalid plan features');
      features[key] = body[input];
    }
  }
  const r = await query('UPDATE plans SET order_limit=$2,product_limit=$3,features=$4::jsonb WHERE code=$1 RETURNING *',
    [code,order,product,JSON.stringify(features)]);
  if (!r.rowCount) throw fail(404, 'unknown plan');
  return r.rows[0];
}
async function resolveRequest(requestId, reference) {
  return withTx(async c => {
    const rr = await c.query(`SELECT r.id,r.workspace_id,r.status,p.id AS plan_id,p.code,p.price_dzd
      FROM subscription_requests r JOIN plans p ON p.id=r.plan_id WHERE r.id=$1 FOR UPDATE OF r`, [requestId]);
    if (!rr.rowCount) throw fail(404, 'subscription request not found');
    const request = rr.rows[0];
    if (request.status !== 'pending') throw fail(409, 'subscription request already resolved');
    const current = await locked(c, request.workspace_id);
    const ref = String(reference || '').trim().slice(0, 100);
    if (request.price_dzd > 0 && !ref) throw fail(400, 'payment reference required');
    let start = null, end = null;
    if (request.price_dzd > 0) {
      const dates = await c.query(`SELECT start,start+interval '1 month' AS finish FROM
        (SELECT CASE WHEN $1::boolean AND $2::timestamptz>now() THEN $2::timestamptz ELSE now() END AS start) t`,
        [current.code === request.code, current.period_end]);
      start = dates.rows[0].start; end = dates.rows[0].finish;
      try {
        await c.query(`INSERT INTO subscription_payments(workspace_id,plan_id,amount_dzd,reference,period_start,period_end)
          VALUES($1,$2,$3,$4,$5,$6)`, [request.workspace_id,request.plan_id,request.price_dzd,ref,start,end]);
      } catch (e) { if (e.code === '23505') throw fail(409, 'payment reference already recorded'); throw e; }
    }
    await c.query(`UPDATE subscriptions SET plan_id=$2,status='active',period_start=$3,period_end=$4 WHERE workspace_id=$1`,
      [request.workspace_id,request.plan_id,start,end]);
    await c.query("UPDATE subscription_requests SET status='approved',resolved_at=now() WHERE id=$1", [request.id]);
    await c.query("UPDATE subscription_requests SET status='cancelled',resolved_at=now() WHERE workspace_id=$1 AND status='pending' AND id<>$2", [request.workspace_id,request.id]);
    return { workspaceId: request.workspace_id, requestId: request.id, plan: request.code, periodEnd: end };
  });
}
module.exports = { ensure, locked, orderQuota, productQuota, feature, overview, requestPlan, changePlan, updatePlan, resolveRequest };
