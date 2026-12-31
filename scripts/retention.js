#!/usr/bin/env node
/* صيانة الاحتفاظ بالبيانات (يُشغَّل بحساب مالك المخطط فقط، لا من التطبيق):
   تحذف الجلسات المنتهية/المُلغاة الأقدم من 7 أيام، وتُبلّغ عن حجم السجلات دون مساس بـ audit_logs
   (سجل للإلحاق فقط) أو inventory_moves. */
const { Client } = require('pg');
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const ssl = process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true };
const schema = String(process.env.PGSCHEMA || '').trim();
if (schema && !/^[a-z_][a-z0-9_]{0,60}$/.test(schema)) { console.error('PGSCHEMA غير صالح'); process.exit(1); }
if (!url) { console.error('يلزم DATABASE_URL'); process.exit(1); }
(async () => {
  const c = new Client({ connectionString: url, ssl,
    options: schema ? `-c search_path=${schema},public` : undefined });
  await c.connect();
  try {
    if (schema) await c.query(`SET search_path TO "${schema}", public`);
    const del = await c.query(`
      DELETE FROM sessions
       WHERE (revoked_at IS NOT NULL OR expires_at <= now())
         AND COALESCE(revoked_at, expires_at) < now() - interval '7 days'`);
    const d2 = await c.query(`DELETE FROM platform_sessions
       WHERE (revoked_at IS NOT NULL OR expires_at <= now())
         AND COALESCE(revoked_at, expires_at) < now() - interval '7 days'`);
    const d3 = await c.query('DELETE FROM rate_limit_windows WHERE expires_at < now()');
    const d4 = await c.query(`UPDATE account_security SET pending_ciphertext=NULL,pending_nonce=NULL,pending_auth_tag=NULL,
      pending_expires_at=NULL,updated_at=now() WHERE pending_expires_at <= now()`);
    const stat = await c.query(`SELECT
       (SELECT COUNT(*)::int FROM audit_logs) AS audit_logs,
       (SELECT COUNT(*)::int FROM inventory_moves) AS inventory_moves,
       (SELECT COUNT(*)::int FROM sessions) AS active_sessions,
       (SELECT COUNT(*)::int FROM perf_metrics) AS perf_metrics`);
    console.log('تم تنظيف الجلسات القديمة ونوافذ المعدل وإعدادات 2FA المنتهية:', del.rowCount, '+', d2.rowCount, '+', d3.rowCount, '+', d4.rowCount);
    console.log('الإحصاء:', JSON.stringify(stat.rows[0]));
    console.log('audit_logs و inventory_moves للإلحاق فقط ولم يُمسّا.');
  } finally { await c.end(); }
})().catch(e => { console.error('فشل الصيانة:', e.message); process.exit(1); });
