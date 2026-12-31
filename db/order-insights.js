const { query } = require('./pool');
async function customers(ws, phones) {
  const unique = [...new Set(phones.filter(Boolean))];
  if (!unique.length) return {};
  const r = await query(`SELECT phone_norm, count(*)::int AS total,
    count(*) FILTER (WHERE status='delivered')::int AS delivered,
    count(*) FILTER (WHERE status='returned')::int AS returned,
    count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
    count(*) FILTER (WHERE created_at >= now() - interval '24 hours' AND status NOT IN ('cancelled','returned'))::int AS recent
    FROM orders WHERE workspace_id=$1 AND phone_norm=ANY($2::text[]) GROUP BY phone_norm`, [ws, unique]);
  return Object.fromEntries(r.rows.map(x => [x.phone_norm, x]));
}
async function queue(ws) {
  const [r, followups, assigned] = await Promise.all([
    query(`SELECT count(*) FILTER (WHERE status IN ('wait','new','await_confirm'))::int AS pending,
    count(*) FILTER (WHERE status IN ('confirmed','ready'))::int AS ready,
    count(*) FILTER (WHERE status IN ('shipped','in_transit'))::int AS shipping,
    count(*) FILTER (WHERE status='delivered')::int AS delivered,
    count(*) FILTER (WHERE status='returned')::int AS returned
    FROM orders WHERE workspace_id=$1`, [ws]),
    query(`WITH latest AS (SELECT DISTINCT ON (order_id) order_id,payload FROM order_events
      WHERE workspace_id=$1 AND event_type='contact.attempt' ORDER BY order_id,id DESC)
      SELECT o.id,o.code,o.customer,o.phone,o.status,l.payload->>'assignee' AS assignee,
        l.payload->>'outcome' AS outcome,l.payload->>'nextAt' AS next_at
      FROM latest l JOIN orders o ON o.workspace_id=$1 AND o.id=l.order_id
      WHERE o.status IN ('wait','new','await_confirm') AND NULLIF(l.payload->>'nextAt','') IS NOT NULL
        AND (l.payload->>'nextAt')::timestamptz<=now()
      ORDER BY (l.payload->>'nextAt')::timestamptz, o.created_at LIMIT 100`, [ws]),
    query(`WITH latest AS (SELECT DISTINCT ON (order_id) order_id,payload FROM order_events
      WHERE workspace_id=$1 AND event_type='contact.attempt' ORDER BY order_id,id DESC)
      SELECT l.payload->>'assignee' AS assignee,count(*)::int AS pending
      FROM latest l JOIN orders o ON o.workspace_id=$1 AND o.id=l.order_id
      WHERE o.status IN ('wait','new','await_confirm') AND NULLIF(l.payload->>'assignee','') IS NOT NULL
      GROUP BY l.payload->>'assignee'`, [ws])
  ]);
  return { ...r.rows[0], due: followups.rows.length, followups: followups.rows,
    assigned: Object.fromEntries(assigned.rows.map(x => [x.assignee, x.pending])) };
}
module.exports = { customers, queue };
