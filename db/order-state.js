/* آلة حالات الطلب (10 حالات) على الخادم فقط + إعادة مخزون ذرية مرة واحدة */
const { withTx } = require('./pool');

const STATES = ['new', 'await_confirm', 'confirmed', 'ready', 'shipment_created', 'shipped', 'in_transit', 'delivered', 'cancelled', 'returned'];
const LEGACY_ALIAS = { wait: 'new' };
const TRANSITIONS = {
  new: ['await_confirm', 'confirmed', 'cancelled', 'returned'],
  await_confirm: ['confirmed', 'cancelled', 'returned'],
  confirmed: ['ready', 'shipment_created', 'shipped', 'cancelled', 'returned'],
  ready: ['shipment_created', 'shipped', 'cancelled', 'returned'],
  shipment_created: ['shipped', 'cancelled', 'returned'],
  shipped: ['in_transit', 'delivered', 'returned'],
  in_transit: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: []
};
const RESTOCK_STATES = new Set(['cancelled', 'returned']);
const err = (status, message) => Object.assign(new Error(message), { status });

function canon(status) {
  const s = String(status || '').trim().toLowerCase();
  return LEGACY_ALIAS[s] || s;
}
function canTransition(from, to) {
  const a = canon(from), b = canon(to);
  return STATES.includes(b) && (TRANSITIONS[a] || []).includes(b);
}

/* كل تحديث حالة يمر من هنا: قفل الصف، تحقق صريح من الانتقال، إعادة مخزون ذرية عند الإلغاء/المرتجع،
   سجل حدث إلحاقي، وتحديث updated_at و rev. */
async function transition(wsId, orderId, toStatus, opts = {}) {
  return withTx(client => transitionIn(client, wsId, orderId, toStatus, opts));
}

async function transitionIn(client, wsId, orderId, toStatus, { actor = 'merchant', userId = null, reason = null, tracking = null, carrier = null, ipHash = null } = {}) {
  const to = canon(toStatus);
  if (!STATES.includes(to)) throw err(400, 'invalid status');
  {
    const r = await client.query(
      'SELECT id, code, status, ship_fee, tracking, carrier FROM orders WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [wsId, orderId]
    );
    if (!r.rowCount) throw err(404, 'not found');
    const o = r.rows[0];
    const from = canon(o.status);
    if (from === to) return { code: o.code, status: to, from_status: from, unchanged: true };
    if (!canTransition(from, to)) throw err(409, 'invalid transition');

    let restored = 0;
    if (RESTOCK_STATES.has(to)) {
      const done = await client.query(
        `SELECT 1 FROM order_events WHERE workspace_id=$1 AND order_id=$2 AND event_type='inventory_restored' LIMIT 1`,
        [wsId, orderId]
      );
      if (!done.rowCount) {
        const items = await client.query('SELECT product_id, variant_id, qty FROM order_items WHERE workspace_id=$1 AND order_id=$2', [wsId, orderId]);
        for (const it of items.rows) {
          if (it.variant_id) {
            await client.query('UPDATE product_variants SET stock=stock+$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, it.variant_id, it.qty]);
          } else if (it.product_id) {
            await client.query('UPDATE products SET stock=stock+$3, updated_at=now() WHERE workspace_id=$1 AND id=$2', [wsId, it.product_id, it.qty]);
          }
          await client.query(
            `INSERT INTO inventory_moves(workspace_id,product_id,variant_id,delta,reason,order_id,actor)
             VALUES ($1,$2,$3,$4,'cancel_return',$5,$6)`,
            [wsId, it.product_id, it.variant_id, it.qty, orderId, actor]
          );
          restored += Number(it.qty) || 0;
        }
        if (!items.rows.length) {
          const legacy = await client.query('SELECT product, qty FROM orders WHERE workspace_id=$1 AND id=$2', [wsId, orderId]);
          const l = legacy.rows[0];
          const qty = Math.max(1, Number(l?.qty) || 1);
          await client.query(
            `INSERT INTO inventory_moves(workspace_id,delta,reason,order_id,actor) VALUES ($1,$2,'cancel_return',$3,$4)`,
            [wsId, qty, orderId, actor]
          );
          restored += qty;
        }
        await client.query(
          `INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES ($1,$2,$3,'inventory_restored',$4)`,
          [wsId, orderId, actor, JSON.stringify({ restored, reason })]
        );
      }
    }
    await client.query(
      `UPDATE orders SET status=$3, updated_at=now(),
         tracking=COALESCE(NULLIF($4,''),tracking), carrier=COALESCE(NULLIF($5,''),carrier),
         confirmed_at=CASE WHEN $3='confirmed' THEN COALESCE(confirmed_at,now()) ELSE confirmed_at END,
         returned_reason=COALESCE($6,returned_reason)
       WHERE workspace_id=$1 AND id=$2`,
      [wsId, orderId, to, tracking || '', carrier || '', reason || null]
    );
    if (['shipment_created','shipped','in_transit','delivered','cancelled','returned'].includes(to)) {
      await client.query(`UPDATE shipments SET status=$3, updated_at=now()
        WHERE workspace_id=$1 AND order_id=$2 AND status NOT IN ('cancelled','returned')`, [wsId, orderId, to]);
    }
    await client.query(
      `INSERT INTO order_events(workspace_id,order_id,actor,event_type,payload) VALUES ($1,$2,$3,'status.transition',$4)`,
      [wsId, orderId, actor, JSON.stringify({ from_status: from, to_status: to, reason, user_id: userId })]
    );
    if (userId) {
      await client.query(
        `INSERT INTO audit_logs(workspace_id,user_id,action,target_type,target_id,ip_hash,meta)
         VALUES ($1,$2,'order.status_changed','order',$3,$4,$5)`,
        [wsId, userId, o.code || orderId, ipHash, JSON.stringify({ from_status: from, to_status: statusOrReason(to, reason) })]
      );
    }
    await client.query('UPDATE workspaces SET rev=rev+1, updated_at=now() WHERE id=$1', [wsId]);
    return { code: o.code, status: to, from_status: from, restored, unchanged: false };
  }
}

function statusOrReason(to, reason) {
  return reason ? `${to}:${String(reason).slice(0, 40)}` : to;
}

module.exports = { STATES, LEGACY_ALIAS, TRANSITIONS, canon, canTransition, transition, transitionIn };
