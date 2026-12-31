const crypto = require('crypto');
const { query, withTx } = require('./pool');
const auth = require('../auth');

const ORDER_COLS = ['id','code','created_at','customer','phone','phone_norm','wilaya','commune','product','qty','unit_price','channel','carrier','ship_type','ship_fee','status','tracking','notes','source','confirmed_at','returned_reason','confirm_token','confirm_decision','confirm_at','customer_id','raw_json'];

function rowToOrder(r) {
  const o = {
    id: r.id, code: r.code, createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    customer: r.customer || '', phone: r.phone || '', wilaya: r.wilaya || '', commune: r.commune || '',
    product: r.product || '', qty: Number(r.qty) || 1, unitPrice: Number(r.unit_price) || 0,
    channel: r.channel || '', carrier: r.carrier || '', shipType: r.ship_type || 'domicile',
    shipFee: Number(r.ship_fee) || 0, status: r.status || 'wait', tracking: r.tracking || '',
    notes: r.notes || '', source: r.source || null,
    confirmToken: r.confirm_token, confirmDecision: r.confirm_decision || null,
    confirmAt: r.confirm_at instanceof Date ? r.confirm_at.toISOString() : (r.confirm_at || null),
    confirmedAt: r.confirmed_at instanceof Date ? r.confirmed_at.toISOString() : (r.confirmed_at || null),
    returnedReason: r.returned_reason || null
  };
  return o;
}

function orderToParams(wsId, o, confirmTokenOverride) {
  const clean = s => String(s ?? '').trim();
  const phone = clean(o.phone);
  return [
    wsId,
    clean(o.id).slice(0, 80),
    clean(o.code).slice(0, 40),
    o.createdAt ? new Date(o.createdAt) : new Date(),
    clean(o.customer).slice(0, 80),
    phone.slice(0, 30),
    auth.normalizePhone(phone),
    clean(o.wilaya).slice(0, 60),
    clean(o.commune).slice(0, 80),
    clean(o.product).slice(0, 200),
    Math.max(1, Math.min(100000, Number(o.qty) || 1)),
    Number(o.unitPrice) || 0,
    clean(o.channel).slice(0, 160),
    clean(o.carrier).slice(0, 60),
    clean(o.shipType || 'domicile').slice(0, 40),
    Number(o.shipFee) || 0,
    clean(o.status || 'wait').slice(0, 40),
    clean(o.tracking).slice(0, 120),
    clean(o.notes).slice(0, 500),
    o.source ? clean(o.source).slice(0, 80) : null,
    o.confirmedAt ? new Date(o.confirmedAt) : null,
    o.returnedReason ? clean(o.returnedReason).slice(0, 300) : null,
    confirmTokenOverride || (typeof o.confirmToken === 'string' && /^[a-f0-9]{24,64}$/i.test(o.confirmToken) ? o.confirmToken.toLowerCase() : crypto.randomBytes(16).toString('hex')),
    o.confirmDecision ? clean(o.confirmDecision).slice(0, 30) : null,
    o.confirmAt ? new Date(o.confirmAt) : null,
    o.customerId || null,
    JSON.stringify(o)
  ];
}

const UPSERT_SQL = `INSERT INTO orders (workspace_id,${ORDER_COLS.join(',')})
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
ON CONFLICT (workspace_id, id) DO UPDATE SET
  code=EXCLUDED.code, created_at=EXCLUDED.created_at, customer=EXCLUDED.customer,
  phone=EXCLUDED.phone, phone_norm=EXCLUDED.phone_norm, wilaya=EXCLUDED.wilaya,
  commune=EXCLUDED.commune, product=EXCLUDED.product, qty=EXCLUDED.qty,
  unit_price=EXCLUDED.unit_price, channel=EXCLUDED.channel, carrier=EXCLUDED.carrier,
  ship_type=EXCLUDED.ship_type, ship_fee=EXCLUDED.ship_fee, status=EXCLUDED.status,
  tracking=EXCLUDED.tracking, notes=EXCLUDED.notes, source=EXCLUDED.source,
  confirmed_at=EXCLUDED.confirmed_at, returned_reason=EXCLUDED.returned_reason,
  confirm_decision=EXCLUDED.confirm_decision, confirm_at=EXCLUDED.confirm_at,
  raw_json=EXCLUDED.raw_json`;

async function getState(wsId) {
  const [ws, ords, link] = await Promise.all([
    query('SELECT settings, lang, rev, updated_at, name FROM workspaces WHERE id=$1', [wsId]),
    query('SELECT * FROM orders WHERE workspace_id=$1 ORDER BY created_at ASC, code ASC', [wsId]),
    query('SELECT public_key FROM public_links WHERE workspace_id=$1 AND active=true ORDER BY created_at ASC LIMIT 1', [wsId])
  ]);
  if (!ws.rowCount) return null;
  const w = ws.rows[0];
  return {
    rev: Number(w.rev),
    updatedAt: w.updated_at instanceof Date ? w.updated_at.getTime() : Date.now(),
    publicKey: link.rows[0]?.public_key || null,
    state: {
      settings: w.settings || {},
      orders: ords.rows.map(rowToOrder),
      lang: w.lang || 'ar',
      demo: false
    }
  };
}

/* حفظ كامل الحالة مع قفل تفاؤلي (baseRev) معاملة واحدة */
async function saveState(wsId, state, baseRev) {
  return withTx(async client => {
    const cur = await client.query('SELECT rev FROM workspaces WHERE id=$1 FOR UPDATE', [wsId]);
    if (!cur.rowCount) throw Object.assign(new Error('not found'), { status: 404 });
    if (Number.isFinite(baseRev) && baseRev < Number(cur.rows[0].rev)) {
      throw Object.assign(new Error('conflict'), { status: 409 });
    }
    const orders = Array.isArray(state.orders) ? state.orders : [];
    if (orders.length > 20000) throw Object.assign(new Error('too many orders'), { status: 400 });
    const ids = [];
    const seen = new Set();
    for (const o of orders) {
      if (!o || typeof o !== 'object') continue;
      const id = String(o.id || '').slice(0, 80);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      // لا نغيّر confirm_token لطلب موجود أبداً: يحافظ على روابط /c/ المرسلة
      const existing = await client.query('SELECT confirm_token FROM orders WHERE workspace_id=$1 AND id=$2', [wsId, id]);
      if (!existing.rowCount) await require('./subscriptions').orderQuota(client, wsId);
      const token = existing.rowCount ? existing.rows[0].confirm_token : null;
      await client.query(UPSERT_SQL, orderToParams(wsId, o, token));
    }
    if (ids.length) {
      await client.query('DELETE FROM orders WHERE workspace_id=$1 AND NOT (id = ANY($2::text[]))', [wsId, ids]);
    } else {
      await client.query('DELETE FROM orders WHERE workspace_id=$1', [wsId]);
    }
    const settings = state.settings && typeof state.settings === 'object' ? state.settings : {};
    const lang = state.lang === 'fr' ? 'fr' : 'ar';
    const upd = await client.query(
      'UPDATE workspaces SET settings=$2::jsonb, lang=$3, name=$4, rev=rev+1, updated_at=now() WHERE id=$1 RETURNING rev, updated_at',
      [wsId, JSON.stringify(settings), lang, String(settings.shopName || 'متجري').slice(0, 80)]
    );
    return { rev: Number(upd.rows[0].rev), updatedAt: upd.rows[0].updated_at.getTime(), ordersCount: ids.length };
  });
}

async function bumpRev(client, wsId) {
  await client.query('UPDATE workspaces SET rev=rev+1, updated_at=now() WHERE id=$1', [wsId]);
}

async function nextOrderCode(client, wsId) {
  const r = await client.query('SELECT code FROM orders WHERE workspace_id=$1', [wsId]);
  let max = 0;
  for (const row of r.rows) {
    const n = Number(String(row.code || '').replace(/\D/g, '')) || 0;
    if (n > max) max = n;
  }
  return 'OG-' + String(max + 1).padStart(4, '0');
}

async function upsertCustomers(client, wsId, phoneNorm, name) {
  if (!phoneNorm) return null;
  const r = await client.query(
    `INSERT INTO customers(workspace_id, phone_norm, name) VALUES ($1,$2,$3)
     ON CONFLICT (workspace_id, phone_norm) DO UPDATE SET name=EXCLUDED.name, updated_at=now()
     RETURNING id`,
    [wsId, phoneNorm, String(name || '').slice(0, 80)]
  );
  return r.rows[0].id;
}

module.exports = { getState, saveState, bumpRev, nextOrderCode, upsertCustomers, rowToOrder, orderToParams, UPSERT_SQL };
