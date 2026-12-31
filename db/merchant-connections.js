const { query, withTx } = require('./pool');
const crypto = require('crypto');
const fail = message => Object.assign(new Error(message), { status: 400 });
const PROVIDERS = ['yalidine'];
async function list(ws) {
  const [r, c] = await Promise.all([
    query('SELECT kind,value,status,updated_at FROM merchant_connection_requests WHERE workspace_id=$1 ORDER BY kind', [ws]),
    query('SELECT provider,updated_at FROM merchant_provider_credentials WHERE workspace_id=$1 ORDER BY provider', [ws])
  ]);
  return { requests: r.rows, providers: PROVIDERS,
    credentials: c.rows.map(x => ({ provider: x.provider, saved: true, updated_at: x.updated_at })) };
}
function encryptionKey() {
  const raw = String(process.env.HARES_CONNECTION_KEY || '');
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw Object.assign(new Error('connection encryption is not configured'), { status: 503 });
  return Buffer.from(raw, 'hex');
}
async function saveCredentials(ws, provider, apiId, apiToken) {
  if (!PROVIDERS.includes(provider)) throw fail('unsupported shipping provider');
  const id = String(apiId || '').trim(), token = String(apiToken || '').trim();
  if (id.length < 4 || id.length > 200 || token.length < 8 || token.length > 500) throw fail('invalid provider credentials');
  const nonce = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), nonce);
  cipher.setAAD(Buffer.from(`${ws}:${provider}`));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ apiId: id, apiToken: token }), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  await withTx(async c => {
    await c.query(`INSERT INTO merchant_provider_credentials(workspace_id,provider,ciphertext,nonce,auth_tag)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(workspace_id,provider) DO UPDATE SET
      ciphertext=EXCLUDED.ciphertext,nonce=EXCLUDED.nonce,auth_tag=EXCLUDED.auth_tag,updated_at=now()`,
      [ws, provider, ciphertext, nonce, authTag]);
    await c.query(`INSERT INTO merchant_connection_requests(workspace_id,kind,value,status) VALUES($1,'shipping',$2,'pending')
      ON CONFLICT(workspace_id,kind) DO UPDATE SET value=EXCLUDED.value,status='pending',updated_at=now()`, [ws, provider]);
  });
  return { provider, saved: true, verified: false };
}
async function save(ws, kind, input) {
  if (!['domain','shipping'].includes(kind)) throw fail('invalid connection type');
  let value = String(input || '').trim().toLowerCase();
  if (kind === 'domain') {
    if (value.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(value)) throw fail('invalid domain');
  } else if (!PROVIDERS.includes(value)) throw fail('unsupported shipping provider');
  const r = await query(`INSERT INTO merchant_connection_requests(workspace_id,kind,value) VALUES($1,$2,$3)
    ON CONFLICT(workspace_id,kind) DO UPDATE SET value=EXCLUDED.value,status='pending',updated_at=now()
    RETURNING kind,value,status,updated_at`, [ws,kind,value]);
  return r.rows[0];
}
async function cancel(ws, kind) {
  if (!['domain','shipping'].includes(kind)) throw fail('invalid connection type');
  await withTx(async c => {
    if (kind === 'shipping') await c.query('DELETE FROM merchant_provider_credentials WHERE workspace_id=$1', [ws]);
    await c.query('DELETE FROM merchant_connection_requests WHERE workspace_id=$1 AND kind=$2', [ws,kind]);
  });
}
module.exports = { list, save, cancel, saveCredentials };
