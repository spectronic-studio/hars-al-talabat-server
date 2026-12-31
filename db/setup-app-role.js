#!/usr/bin/env node
/*
 * إعداد دور التطبيق الأقل صلاحية (hars_app) بواسطة مالك المخطط فقط.
 * التشغيل: MIGRATION_DATABASE_URL=<owner-url> APP_DB_PASSWORD=<secret> node db/setup-app-role.js
 * لا يطبع كلمة المرور ولا يكتبها في أي ملف.
 */
const { Client } = require('pg');

const ownerUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const appPassword = process.env.APP_DB_PASSWORD;
if (!ownerUrl || !appPassword || appPassword.length < 24) {
  console.error('يلزم MIGRATION_DATABASE_URL و APP_DB_PASSWORD (24 محرفاً على الأقل)');
  process.exit(1);
}

(async () => {
  const c = new Client({
    connectionString: ownerUrl,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true }
  });
  await c.connect();
  try {
    const exists = await c.query("SELECT 1 FROM pg_roles WHERE rolname='hars_app'");
    // CREATE/ALTER ROLE لا تقبل معاملات مرتبطة؛ نبني العبارة عبر format(%L) الآمن ضد الحقن
    const roleSql = await c.query(
      'SELECT format($1::text, $2::text) AS sql',
      [exists.rowCount
        ? 'ALTER ROLE hars_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT'
        : 'CREATE ROLE hars_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT',
       appPassword]
    );
    await c.query(roleSql.rows[0].sql);
    const dbGrant = await c.query("SELECT format('GRANT CONNECT ON DATABASE %I TO hars_app', current_database()) AS sql");
    await c.query(dbGrant.rows[0].sql);
    await c.query('REVOKE ALL ON SCHEMA public FROM PUBLIC, hars_app');
    await c.query('GRANT USAGE ON SCHEMA public TO hars_app');
    await c.query('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM hars_app');
    await c.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO hars_app');
    // سجل التدقيق للإلحاق فقط على مستوى قاعدة البيانات
    await c.query('REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM hars_app, PUBLIC');
    await c.query('GRANT SELECT, INSERT ON audit_logs TO hars_app');
    // حركات المخزون للإلحاق فقط: لا يُسمح بتعديل أو حذف أثر الخصم/الإعادة
    await c.query('REVOKE UPDATE, DELETE, TRUNCATE ON inventory_moves FROM hars_app, PUBLIC');
    await c.query('GRANT SELECT, INSERT ON inventory_moves TO hars_app');
    // قياسات الأداء للإلحاق فقط: لا تُعدَّل أو تُحذف من التطبيق
    await c.query('REVOKE UPDATE, DELETE, TRUNCATE ON perf_metrics FROM hars_app, PUBLIC');
    await c.query('GRANT SELECT, INSERT ON perf_metrics TO hars_app');
    await c.query('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM hars_app');
    await c.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO hars_app');
    const acl = await c.query("SELECT relname, relacl FROM pg_class WHERE relnamespace='public'::regnamespace AND relname='audit_logs'");
    console.log('تم إعداد hars_app بنجاح؛ صلاحيات audit_logs:', JSON.stringify(acl.rows[0].relacl));
    console.log('حدّث DATABASE_URL في Render باستخدام دور hars_app (لا تُطبع كلمة المرور هنا).');
  } finally {
    await c.end();
  }
})().catch(err => { console.error('فشل إعداد الدور:', err.message); process.exit(1); });
