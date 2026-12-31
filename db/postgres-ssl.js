function postgresSslOptions({ connectionString = '', sslMode = '', isRender = false } = {}) {
  const mode = String(sslMode || '').toLowerCase();
  if (mode === 'disable') return false;

  let servername;
  try { servername = new URL(connectionString).hostname || undefined; } catch (_) {}

  // Render's private Postgres URL can use a self-signed certificate. Render
  // documents `sslmode=require` for this case: keep TLS encryption, but do not
  // claim certificate verification. Public Render Postgres URLs keep normal
  // certificate validation unless the operator explicitly selects `require`.
  const renderPrivateHost = isRender && servername && !servername.toLowerCase().endsWith('.render.com');
  const rejectUnauthorized = mode === 'require' ? false : !renderPrivateHost;

  return {
    rejectUnauthorized,
    ...(servername ? { servername } : {})
  };
}

module.exports = { postgresSslOptions };
