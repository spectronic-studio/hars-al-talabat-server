const { withTx } = require('./pool');
const fail = (status, message) => Object.assign(new Error(message), { status });
const amount = value => {
  if (value === '' || value == null) throw fail(400, 'amount required');
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100000000) throw fail(400, 'invalid amount');
  return Math.round(n * 100) / 100;
};
async function record(ws, orderId, userId, body) {
  const collected = amount(body.collected), fees = amount(body.fees), note = String(body.note || '').trim().slice(0, 500);
  return withTx(async c => {
    const r = await c.query('SELECT status,raw_json FROM orders WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [ws, orderId]);
    if (!r.rowCount) throw fail(404, 'not found');
    const order = r.rows[0];
    if (!['delivered','returned'].includes(order.status)) throw fail(409, 'shipment not completed');
    const shipment = await c.query('SELECT id FROM shipments WHERE workspace_id=$1 AND order_id=$2 LIMIT 1', [ws, orderId]);
    if (!shipment.rowCount) throw fail(409, 'shipment required');
    if (order.status === 'returned' && collected !== 0) throw fail(400, 'returned shipment cannot collect COD');
    if (fees > collected && order.status === 'delivered') throw fail(400, 'fees exceed collected amount');
    const expected = order.status === 'returned' ? 0 : Number(order.raw_json?.total ?? 0);
    const payload = { collected, fees, expected, difference: Math.round((collected - expected) * 100) / 100,
      net: Math.round((collected - fees) * 100) / 100, note, userId };
    await c.query("INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES($1,$2,'merchant','shipment.reconciliation',$3)", [ws, orderId, JSON.stringify(payload)]);
    return payload;
  });
}
module.exports = { record };
