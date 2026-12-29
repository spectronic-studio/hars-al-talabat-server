# قاعدة التطوير والاختبار المستقلة (الملاحظة 3)

## الفصل الفعلي
- قاعدة الإنتاج: `hars-al-talabat-db` على Render (`dpg-dcp92mks728c73bfll1g-a`)، تُستخدم **فقط** عبر متغير `DATABASE_URL` داخل خدمة Render.
- قاعدة التطوير/الاختبار: PostgreSQL محلي مدمج (PGlite 0.6.4 عبر `@electric-sql/pglite-socket`) في `order-guard/dev-db/data`، يستمع على `127.0.0.1:55433` **فقط**، بلا أي اتصال بالشبكة الخارجية أو بقاعدة Render.
- `order-guard/server/.env` يشير الآن إلى `postgres://postgres:postgres@127.0.0.1:55433/postgres` مع `PGSSLMODE=disable`؛ لا يحتوي على بيانات الإنتاج.
- لأن Render تسمح بقاعدة مجانية واحدة فقط لكل حساب (`cannot have more than one active free tier database`)، لم تُنشأ قاعدة تطوير مستضافة إضافية؛ البديل المحلي المدمج يوفّر عزلاً أشد للاختبارات المحلية دون تكلفة أو ترخيص جديد.

## التشغيل
1. `order-guard\run-dev-db.bat` (يُبقي قاعدة التطوير/الاختبار في المقدمة على المنفذ 55433).
2. في طرفية أخرى: `cd order-guard\server && node server.js` أو `node ../tests/acceptance-all.js`.

## إثبات عدم وصول الاختبارات للإنتاج
- عنوان الإنتاج الخارجي (`*.frankfurt-postgres.render.com`) غير مذكور في `.env` ولا في أي ملف اختبار؛ الاختبارات تقرأ `DATABASE_URL` من البيئة المحلية فقط.
- بعد تشغيل حزم القبول على قاعدة التطوير، تُقارن أعداد `users` و`audit_logs` و`orders` في الإنتاج قبل/بعد لالتزام عدم التغيير.
- لا تُطبَّق أي ترقية أو حذف على قاعدة الإنتاج دون نسخة احتياطية وفحص استعادة.

## ملاحظة تشغيلية
PGlite محرك PostgreSQL واحد المستخدم؛ يوفّر `@electric-sql/pglite-socket` تعدد الاتصالات عبر `--max-connections=10` (كافٍ لاختبارات القبول المحلية). للإنتاج يُستخدم PostgreSQL المُدار على Render.
