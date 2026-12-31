const { query, withTx } = require('./pool');
const auth = require('../auth');
const fail = (status, message, code = '') => Object.assign(new Error(message), { status, code });

async function summary() {
  const [owner, workspaces, stores, templates] = await Promise.all([
    query("SELECT u.id,u.email,pr.created_at FROM platform_roles pr JOIN users u ON u.id=pr.user_id WHERE pr.role='platform_owner' LIMIT 1"),
    query('SELECT count(*)::int AS total FROM workspaces'),
    query("SELECT count(*)::int AS total,count(*) FILTER(WHERE published)::int AS published,count(*) FILTER(WHERE platform_status='paused')::int AS paused FROM stores"),
    query("SELECT count(*)::int AS total,count(*) FILTER(WHERE lifecycle_status='maintenance')::int AS maintenance FROM template_catalog")
  ]);
  return { owner: owner.rows[0] || null, workspaces: workspaces.rows[0], stores: stores.rows[0], templates: templates.rows[0] };
}
async function listAccounts() {
  const result = await query(`SELECT u.id,u.email,pr.role,pr.created_at,
    (SELECT count(*)::int FROM platform_sessions ps WHERE ps.user_id=u.id AND ps.revoked_at IS NULL AND ps.expires_at>now()) AS active_sessions
    FROM platform_roles pr JOIN users u ON u.id=pr.user_id ORDER BY CASE pr.role WHEN 'platform_owner' THEN 0 ELSE 1 END,pr.created_at`);
  return result.rows;
}
async function createAccount(body, actorId) {
  const email = String(body.email || '').trim().toLowerCase();
  const password = body.password;
  const role = body.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw fail(400, 'invalid email', 'invalid_email');
  if (!['platform_admin','confirmation_agent'].includes(role)) throw fail(400, 'invalid platform role', 'invalid_role');
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) throw fail(400, 'password must be 12 to 1024 characters', 'invalid_password');
  const passwordHash = auth.hashPassword(password);
  return withTx(async client => {
    const existing = await client.query('SELECT id FROM users WHERE lower(email)=lower($1) FOR UPDATE', [email]);
    if (existing.rowCount) throw fail(409, 'email already exists; use a separate platform account', 'account_exists');
    const user = await client.query("INSERT INTO users(email,password_hash,status) VALUES($1,$2,'active') RETURNING id,email", [email, passwordHash]);
    await client.query('INSERT INTO platform_roles(user_id,role,created_by) VALUES($1,$2,$3)', [user.rows[0].id, role, actorId]);
    return { ...user.rows[0], role };
  });
}
async function updateAccount(userId, role) {
  if (!['platform_admin','confirmation_agent','remove'].includes(role)) throw fail(400, 'invalid platform role', 'invalid_role');
  return withTx(async client => {
    const current = await client.query('SELECT role FROM platform_roles WHERE user_id=$1 FOR UPDATE', [userId]);
    if (!current.rowCount) throw fail(404, 'platform account not found', 'not_found');
    if (current.rows[0].role === 'platform_owner') throw fail(409, 'owner account cannot be changed here', 'owner_protected');
    if (role === 'remove') {
      await client.query('UPDATE platform_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
      await client.query('DELETE FROM platform_roles WHERE user_id=$1', [userId]);
      return { userId, role: 'removed' };
    }
    await client.query('UPDATE platform_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
    await client.query('UPDATE platform_roles SET role=$2,updated_at=now() WHERE user_id=$1', [userId, role]);
    return { userId, role };
  });
}
async function setWorkspaceStatus(workspaceId, action, reason, actorId) {
  if (!['pause','restore'].includes(action)) throw fail(400, 'invalid workspace action', 'invalid_action');
  const note = String(reason || '').trim().slice(0, 500);
  if (action === 'pause' && note.length < 10) throw fail(400, 'pause requires a reason of at least 10 characters', 'reason_required');
  return withTx(async client => {
    const workspace = await client.query('SELECT id,name FROM workspaces WHERE id=$1 FOR UPDATE', [workspaceId]);
    if (!workspace.rowCount) throw fail(404, 'workspace not found', 'not_found');
    const store = action === 'pause'
      ? await client.query("UPDATE stores SET published=false,platform_status='paused',updated_at=now() WHERE workspace_id=$1 RETURNING slug,published,platform_status", [workspaceId])
      : await client.query("UPDATE stores SET platform_status='active',updated_at=now() WHERE workspace_id=$1 RETURNING slug,published,platform_status", [workspaceId]);
    if (!store.rowCount) throw fail(404, 'store not found', 'store_not_found');
    await client.query(`INSERT INTO audit_logs(workspace_id,user_id,action,target_type,target_id,meta)
      VALUES($1,$2,$3,'workspace',$5,$4::jsonb)`, [workspaceId, actorId, `platform.owner.workspace_${action}d`, JSON.stringify({ reason: note }), String(workspaceId)]);
    return { workspace: workspace.rows[0], store: store.rows[0] };
  });
}
async function purgeWorkspace(workspaceId, confirmSlug, actorId) {
  return withTx(async client => {
    const workspace = await client.query(`SELECT w.id,w.name,s.slug FROM workspaces w
      LEFT JOIN stores s ON s.workspace_id=w.id WHERE w.id=$1 FOR UPDATE OF w`, [workspaceId]);
    if (!workspace.rowCount) throw fail(404, 'workspace not found', 'not_found');
    const row = workspace.rows[0];
    if (!row.slug || String(confirmSlug || '') !== row.slug) throw fail(400, 'type the exact store slug to confirm permanent deletion', 'confirmation_mismatch');
    await client.query(`INSERT INTO audit_logs(workspace_id,user_id,action,target_type,target_id,meta)
      VALUES($1,$2,'platform.owner.workspace_purged','workspace',$3,$4::jsonb)`,
      [workspaceId, actorId, workspaceId, JSON.stringify({ store_slug: row.slug, workspace_name: row.name })]);
    await client.query('DELETE FROM workspaces WHERE id=$1', [workspaceId]);
    return { workspaceId, name: row.name, slug: row.slug };
  });
}
module.exports = { summary, listAccounts, createAccount, updateAccount, setWorkspaceStatus, purgeWorkspace };
