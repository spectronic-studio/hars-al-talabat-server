@echo off
REM قاعدة تطوير واختبار محلية مستقلة تماماً عن الإنتاج (PostgreSQL عبر PGlite)
REM تستمع على 127.0.0.1:55433 فقط ولا تتصل بأي خدمة خارجية.
cd /d "%~dp0dev-db"
node node_modules\@electric-sql\pglite-socket\dist\scripts\server.js --db="%~dp0dev-db\data" --port=55433 --host=127.0.0.1 --max-connections=10 -e pgcrypto
