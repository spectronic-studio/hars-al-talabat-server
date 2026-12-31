const { query, withTx } = require('./pool');
const state = require('./order-state');
const fail = (status, message) => Object.assign(new Error(message), { status });
async function agents(ws) {
  return (await query(`SELECT u.id, u.email, u.phone_norm FROM workspace_members m JOIN users u ON u.id=m.user_id
    WHERE m.workspace_id=$1 AND m.role IN ('owner','staff') ORDER BY u.email NULLS LAST`, [ws])).rows;
}
async function record(ws, orderId, userId, body) {
  const outcome = String(body.outcome || ''), note = String(body.note || '').trim().slice(0, 500);
  if (!['contacted','no_answer','confirmed','declined','followup'].includes(outcome)) throw fail(400, 'invalid contact outcome');
  let next = null;
  if (body.nextAt) {
    const d = new Date(body.nextAt);
    if (!Number.isFinite(d.getTime())) throw fail(400, 'invalid follow-up date');
    next = d.toISOString();
  }
  const assignee = body.assignee || null;
  return withTx(async c => {
    const r = await c.query('SELECT status FROM orders WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [ws,orderId]);
    if (!r.rowCount) throw fail(404, 'not found');
    if (assignee) {
      if (!/^[0-9a-f-]{36}$/i.test(assignee)) throw fail(400, 'invalid assignee');
      const member = await c.query("SELECT 1 FROM workspace_members WHERE workspace_id=$1 AND user_id=$2 AND role IN ('owner','staff')", [ws,assignee]);
      if (!member.rowCount) throw fail(400, 'invalid assignee');
    }
    if (['confirmed','declined'].includes(outcome)) {
      if (!['new','await_confirm'].includes(state.canon(r.rows[0].status))) throw fail(409, 'order already processed');
      if (outcome === 'declined' && !note) throw fail(400, 'reason required');
      await state.transitionIn(c, ws, orderId, outcome === 'confirmed' ? 'confirmed' : 'cancelled',
        { actor: 'merchant', userId, reason: note || null });
    }
    const payload = { outcome, note, nextAt: next, assignee, userId };
    await c.query("INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES($1,$2,'merchant','contact.attempt',$3)",
      [ws,orderId,JSON.stringify(payload)]);
    return payload;
  });
}
module.exports = { agents, record };
