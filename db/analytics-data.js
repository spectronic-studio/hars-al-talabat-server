/* تحليلات M5: فصل صريح بين الإيرادات المؤكدة والمبيعات المسلمة والمصاريف،
   وصافي الربح يُعرض دائماً كتقدير غير نهائي (لا أرقام مخترعة). */
const { query } = require('./pool');

const err = (status, message) => Object.assign(new Error(message), { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXPENSE_KINDS = new Set(['shipping', 'packaging', 'ads', 'return_cost', 'other']);
const CONFIRMED = ['confirmed', 'ready', 'shipment_created', 'shipped', 'in_transit', 'delivered'];

function parseDate(v, { end = false } = {}) {
  if (!v) return null;
  const s = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw err(400, 'invalid date');
  const d = new Date(s + (end ? 'T23:59:59.999+01:00' : 'T00:00:00.000+01:00'));
  const check = new Date(s + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || Number.isNaN(check.getTime()) || check.toISOString().slice(0,10) !== s) throw err(400, 'invalid date');
  return d.toISOString();
}
function filterOf(wsId, q = {}) {
  const where = ['o.workspace_id=$1'], params = [wsId];
  const from = parseDate(q.from), to = parseDate(q.to, { end: true });
  if (from && to && from > to) throw err(400, 'invalid date range');
  if (from) { params.push(from); where.push(`o.created_at >= $${params.length}`); }
  if (to) { params.push(to); where.push(`o.created_at <= $${params.length}`); }
  if (q.status) {
    const st = String(q.status).trim().toLowerCase();
    if (!/^[a-z_]{2,30}$/.test(st)) throw err(400, 'invalid status');
    params.push(st); where.push(`o.status = $${params.length}`);
  }
  if (q.source) {
    params.push(String(q.source).trim().slice(0, 80));
    where.push(`COALESCE(o.source,'مباشر') = $${params.length}`);
  }
  if (q.productId) {
    if (!UUID.test(String(q.productId))) throw err(400, 'invalid productId');
    params.push(String(q.productId).toLowerCase());
    where.push(`EXISTS (SELECT 1 FROM order_items oi WHERE oi.workspace_id=o.workspace_id AND oi.order_id=o.id AND oi.product_id=$${params.length})`);
  }
  return { sql: where.join(' AND '), params, from, to };
}

const num = v => Number(v) || 0;
function ratio(a, b) { return b > 0 ? Number((a / b).toFixed(4)) : null; }

async function getAnalytics(wsId, q = {}) {
  const f = filterOf(wsId, q);
  const campaignParams = [...f.params, f.from, f.to];
  const campaignFrom = f.params.length + 1, campaignTo = f.params.length + 2;
  const [totals, byProduct, bySource, expenses, expenseSum, byCampaign, byDay, visits, byDiscount] = await Promise.all([
    query(`SELECT
        COUNT(*)::int AS orders_count,
        ${CONFIRMED.map(s => `COUNT(*) FILTER (WHERE o.status='${s}')`).join(' + ')}::int AS confirmed_count,
        COUNT(*) FILTER (WHERE o.confirmed_at IS NOT NULL OR o.status IN (${CONFIRMED.map(s => `'${s}'`).join(',')}))::int AS ever_confirmed,
        COUNT(*) FILTER (WHERE o.status='delivered')::int AS delivered_count,
        COUNT(*) FILTER (WHERE o.status='cancelled')::int AS cancellations,
        COUNT(*) FILTER (WHERE o.status='returned')::int AS returns,
        COALESCE(SUM(CASE WHEN o.status IN (${CONFIRMED.map(s => `'${s}'`).join(',')}) THEN COALESCE((o.raw_json->>'total')::numeric, o.unit_price*o.qty+o.ship_fee) ELSE 0 END),0)::numeric AS confirmed_revenue,
        COALESCE(SUM(CASE WHEN o.status='delivered' THEN COALESCE((o.raw_json->>'total')::numeric, o.unit_price*o.qty+o.ship_fee) ELSE 0 END),0)::numeric AS delivered_sales,
        COALESCE(SUM(CASE WHEN o.status='delivered' THEN o.ship_fee ELSE 0 END),0)::numeric AS shipping_fee_estimated
      FROM orders o WHERE ${f.sql}`, f.params),
    query(`SELECT oi.name_snapshot AS name, SUM(oi.qty)::int AS qty, SUM(oi.line_total)::numeric AS line_total,
             COALESCE(SUM(oi.qty) FILTER (WHERE o.status='delivered'),0)::int AS delivered_qty,
             COALESCE(SUM(oi.line_total) FILTER (WHERE o.status='delivered'),0)::numeric AS delivered_gross,
             COUNT(DISTINCT oi.order_id)::int AS orders_count
        FROM order_items oi JOIN orders o ON o.workspace_id=oi.workspace_id AND o.id=oi.order_id
        WHERE ${f.sql} GROUP BY oi.name_snapshot ORDER BY line_total DESC LIMIT 50`, f.params),
    query(`SELECT COALESCE(o.source,'مباشر') AS source, COUNT(*)::int AS orders_count,
             COALESCE(SUM(CASE WHEN o.status='delivered' THEN COALESCE((o.raw_json->>'total')::numeric, o.unit_price*o.qty+o.ship_fee) ELSE 0 END),0)::numeric AS delivered_sales
        FROM orders o WHERE ${f.sql} GROUP BY COALESCE(o.source,'مباشر') ORDER BY orders_count DESC LIMIT 50`, f.params),
    query(`SELECT id, kind, amount, note, spent_at FROM expenses
        WHERE workspace_id=$1 AND ($2::timestamptz IS NULL OR spent_at >= $2) AND ($3::timestamptz IS NULL OR spent_at <= $3)
        ORDER BY spent_at DESC LIMIT 200`, [wsId, f.from, f.to]),
    query(`SELECT COALESCE(SUM(amount),0)::numeric AS total FROM expenses
      WHERE workspace_id=$1 AND ($2::timestamptz IS NULL OR spent_at >= $2) AND ($3::timestamptz IS NULL OR spent_at <= $3)`, [wsId, f.from, f.to]),
    query(`WITH campaign_sales AS (
      SELECT COALESCE(o.raw_json->'utm'->>'utmCampaign','مباشر') AS campaign, COUNT(*)::int AS orders_count,
        COUNT(*) FILTER (WHERE o.status='delivered')::int AS delivered_count,
        COALESCE(SUM(CASE WHEN o.status='delivered' THEN COALESCE((o.raw_json->>'total')::numeric,o.unit_price*o.qty+o.ship_fee) ELSE 0 END),0)::numeric AS delivered_sales
      FROM orders o WHERE ${f.sql} GROUP BY 1
    ) SELECT c.*,COALESCE(cost.total,0)::numeric AS campaign_cost,
      (c.delivered_sales-COALESCE(cost.total,0))::numeric AS campaign_net_estimate,
      CASE WHEN c.delivered_count>0 THEN (COALESCE(cost.total,0)/c.delivered_count)::numeric ELSE NULL END AS cost_per_delivery
      FROM campaign_sales c LEFT JOIN LATERAL (
        SELECT SUM(e.amount) AS total FROM marketing_campaigns mc JOIN expenses e
          ON e.workspace_id=mc.workspace_id AND e.campaign_id=mc.id
        WHERE mc.workspace_id=$1 AND mc.name=c.campaign
          AND ($${campaignFrom}::timestamptz IS NULL OR e.spent_at >= $${campaignFrom})
          AND ($${campaignTo}::timestamptz IS NULL OR e.spent_at <= $${campaignTo})
      ) cost ON true ORDER BY c.orders_count DESC LIMIT 50`, campaignParams),
    query(`SELECT (o.created_at AT TIME ZONE 'Africa/Algiers')::date::text AS day, COUNT(*)::int AS orders_count,
      COUNT(*) FILTER (WHERE o.status='delivered')::int AS delivered_count,
      COALESCE(SUM(CASE WHEN o.status='delivered' THEN COALESCE((o.raw_json->>'total')::numeric,o.unit_price*o.qty+o.ship_fee) ELSE 0 END),0)::numeric AS delivered_sales
      FROM orders o WHERE ${f.sql} GROUP BY 1 ORDER BY 1 DESC LIMIT 366`, f.params),
    query(`SELECT COALESCE(utm_campaign,'مباشر') AS campaign, COUNT(*)::int AS visitors
      FROM order_attribution WHERE workspace_id=$1 AND ($2::timestamptz IS NULL OR first_seen_at >= $2)
      AND ($3::timestamptz IS NULL OR first_seen_at <= $3) AND ($4::text IS NULL OR utm_source=$4)
      GROUP BY 1`, [wsId, f.from, f.to, q.source || null]),
    query(`SELECT d.code, COUNT(*)::int AS uses, COALESCE(SUM(r.amount),0)::numeric AS discount_total,
      COUNT(*) FILTER (WHERE o.status='delivered')::int AS delivered_count
      FROM discount_redemptions r JOIN discount_codes d ON d.workspace_id=r.workspace_id AND d.id=r.discount_id
      JOIN orders o ON o.workspace_id=r.workspace_id AND o.id=r.order_id
      WHERE ${f.sql} GROUP BY d.code ORDER BY uses DESC LIMIT 50`, f.params)
  ]);
  const t = totals.rows[0];
  const expensesTotal = num(expenseSum.rows[0].total);
  const confirmedRevenue = num(t.confirmed_revenue);
  const deliveredSales = num(t.delivered_sales);
  const shippingFeeEstimated = num(t.shipping_fee_estimated);
  return {
    ok: true,
    filters: { from: q.from || null, to: q.to || null, status: q.status || null, source: q.source || null, productId: q.productId || null },
    totals: {
      ordersCount: t.orders_count,
      confirmedCount: t.confirmed_count,
      deliveredCount: t.delivered_count,
      cancellations: t.cancellations,
      returns: t.returns,
      // ثلاث قيم منفصلة تماماً: لا يُعرَّف أي منها على أنه «ربح»
      confirmedRevenue,
      deliveredSales,
      shippingFeeEstimated
    },
    rates: {
      confirmation: ratio(t.ever_confirmed, t.orders_count),
      delivery: ratio(t.delivered_count, t.ever_confirmed),
      return: ratio(t.returns, t.orders_count)
    },
    byProduct: byProduct.rows,
    bySource: bySource.rows,
    byCampaign: byCampaign.rows,
    byDay: byDay.rows,
    campaignVisitors: q.status || q.productId ? [] : visits.rows,
    byDiscount: byDiscount.rows,
    expenses: expenses.rows,
    expensesTotal,
    // لا نطرح shipFeeBecause لأنه رسوم محصّلة من الزبون لا تكلفة على التاجر؛
    // التكلفة تُطرح فقط من المصاريف المسجّلة صراحةً (قد تكون ناقصة).
    netProfitEstimate: Number((deliveredSales - expensesTotal).toFixed(2)),
    netProfitComplete: false,
    netProfitNote: 'تقدير فقط = المبيعات المسلَّمة − المصاريف المسجّلة؛ لا يشمل بالضرورة كل تكاليف الشحن أو الإرجاع، ولا يُعرض كربح نهائي.'
  };
}

async function listExpenses(wsId, q = {}) {
  const from = parseDate(q.from), to = parseDate(q.to, { end: true });
  const r = await query(
    `SELECT e.id,e.kind,e.amount,e.note,e.spent_at,e.campaign_id,c.name AS campaign_name FROM expenses e
      LEFT JOIN marketing_campaigns c ON c.workspace_id=e.workspace_id AND c.id=e.campaign_id
      WHERE e.workspace_id=$1 AND ($2::timestamptz IS NULL OR e.spent_at >= $2) AND ($3::timestamptz IS NULL OR e.spent_at <= $3)
      ORDER BY e.spent_at DESC LIMIT 200`, [wsId, from, to]);
  return r.rows;
}
async function createExpense(wsId, body = {}) {
  const kind = String(body.kind || '').trim();
  if (!EXPENSE_KINDS.has(kind)) throw err(400, 'invalid kind');
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount > 10000000) throw err(400, 'invalid amount');
  const note = String(body.note || '').trim().slice(0, 300);
  const campaignId = body.campaignId ? String(body.campaignId) : null;
  if (campaignId && !UUID.test(campaignId)) throw err(400, 'invalid campaignId');
  if (campaignId && !(await query('SELECT 1 FROM marketing_campaigns WHERE workspace_id=$1 AND id=$2', [wsId, campaignId])).rowCount) throw err(400, 'invalid campaignId');
  const spentAt = body.spentAt ? new Date(body.spentAt) : new Date();
  if (Number.isNaN(spentAt.getTime())) throw err(400, 'invalid spentAt');
  const r = await query(
    `INSERT INTO expenses(workspace_id, kind, amount, note, spent_at,campaign_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, kind, amount, note, spent_at,campaign_id`,
    [wsId, kind, amount, note, spentAt.toISOString(), campaignId]
  );
  return r.rows[0];
}
async function deleteExpense(wsId, id) {
  if (!UUID.test(String(id || ''))) throw err(400, 'invalid id');
  const r = await query('DELETE FROM expenses WHERE workspace_id=$1 AND id=$2', [wsId, String(id).toLowerCase()]);
  if (!r.rowCount) throw err(404, 'not found');
}

module.exports = { getAnalytics, listExpenses, createExpense, deleteExpense, EXPENSE_KINDS };
