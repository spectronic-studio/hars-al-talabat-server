# حارس الطلبات — OrderGuard (المرحلة 1)

منصة جزائرية لإدارة طلبات الدفع عند الاستلام (COD) وتقليل المرتجعات عبر **تأكيد الزبون قبل الإرسال**.
المرحلة 1 تضيف **حسابات وجلسات وقاعدة PostgreSQL دائمة** فوق أدوات المرحلة 0، دون كسر المسارات العامة.

## الروابط
| الغرض | الرابط |
|---|---|
| **الموقع التعريفي العام** | `https://hars-al-talabat.onrender.com/` |
| **مساحة التاجر** | `https://hars-al-talabat.onrender.com/merchant` |
| **مساحة الموظف** | `https://hars-al-talabat.onrender.com/team` |
| **إدارة المنصة** | `https://hars-al-talabat.onrender.com/admin` |
| **متجر الزبون** | `https://hars-al-talabat.onrender.com/s/:slug` |

- الصفحة التعريفية تعرض الباقات **المقترحة وغير المطبّقة**؛ لا توجد مدفوعات ولا اشتراكات ولا بوابة دفع.
- لا يوجد ربط تلقائي بواتساب أو إنستغرام (Meta API) ولا ERP ولا فواتير: البائع يضغط «إرسال» مرة واحدة برسالة جاهزة تحمل رابط التأكيد `/c/:token`.

## ما الذي أُنجز في المرحلة 1
- **حسابات وجلسات:** تسجيل/دخول بالبريد أو هاتف جزائري (05/06/07)، كلمات مرور بـ `scrypt` وملح عشوائي، كوكي `og_session` بـ `HttpOnly; Secure; SameSite=Lax` وصلاحية 7 أيام، وتخزين بصمة الرمز بـ SHA-256 في `sessions` فقط.
- **أدوار وصلاحيات دقيقة:** `owner` (كل الصلاحيات)، `staff` (يمنح المالك صلاحياته من: `orders:write`، `orders:delete`، `settings:write`، `audit:read` عبر `workspace_members.permissions`)، `readonly` (قراءة فقط دائماً، لا يمكن رفع سقفه). إدارة الأعضاء للمالك وحده.
- **إنهاء الجلسات:** `/api/auth/sessions` (قائمة الجلسات النشطة بلا أي رمز)، `/api/auth/sessions/revoke` (إنهاء جلسة بعينها أو `all: true`)، مع واجهة داخل «الحساب».
- **عزل المتاجر:** كل متجر معزول بـ `workspace_id` يُؤخذ من الجلسة؛ أي محاولة تمرير `x-workspace-id` لمتجر لا يملكه المستخدم تُرفض بـ 403. مفتاح `/o/:publicKey` عام **لإنشاء الطلبات فقط** ولا يمنح أي قراءة.
- **بيانات دائمة:** 14 جدولاً في PostgreSQL (`users`, `sessions`, `workspaces`, `workspace_members`, `customers`, `products`, `orders`, `order_events`, `audit_logs`, `public_links`, `carrier_rates`, `expenses`, `plans`, `subscriptions`, إضافةً إلى `schema_migrations`)، مع قفل تفاؤلي `baseRev` لمنع تضارب التعديلات، والحفاظ على `confirm_token` عند تعديل الطلب.
- **سجل وتحكّم:** `/api/audit` (آخر 100 حدث، يشمل `order.created/updated/deleted/status_changed` و`member.role_changed` مع المستخدم والتاريخ)، `/api/account/export` (تصدير كل بيانات الحساب بصيغة JSON)، `/api/account/delete` (حذف الحساب ومتاجره وطلباته بكلمة المرور). جدول `audit_logs` للإلحاق فقط (`REVOKE UPDATE, DELETE`).
- **أمان:** `CSP` برمز nonce خاص بكل استجابة HTML ومنع `unsafe-inline` للسكريبتات (ما زال `style-src 'unsafe-inline'` مستخدماً حتى نقل الأنماط المضمنة)، و`X-Frame-Options: DENY` و`nosniff` و`Referrer-Policy`، تحقق من `Origin` على الكتابة، وتحديد معدل مشترك عبر PostgreSQL بين نسخ الخادم.
- **أمان الحساب:** تحقق TOTP اختياري للتاجر ومسؤول المنصة، أسرار مشفرة بـ AES-256-GCM، عشرة رموز استرداد أحادية الاستخدام عند التفعيل، وإبطال الجلسات عند تغيير الإعداد. رموز الاسترداد تعالج فقدان تطبيق المصادقة؛ استعادة كلمة المرور تحتاج قناة تواصل موثقة قبل إطلاق الخدمة.
- **تغيير كلمة المرور:** يتطلب كلمة المرور الحالية، كلمة جديدة بطول 12 محرفاً على الأقل، ويلغي جلسات التاجر والمنصة بعد التغيير.
- **واجهة عربية RTL مع FR LTR:** بوابة دخول/إنشاء حساب، زر «الحساب» لإدارة المتاجر والأعضاء والسجل والتصدير والحذف، ورمز PIN اختياري لقفل الجهاز المشترك فقط.
- **روابط عامة محفوظة:** `/o/:publicKey` (صفحة طلب COD، 58 ولاية، منع تكرار طلب نشط بنفس الهاتف) و`/c/:token` (تأكيد/تراجع الزبون ينعكس تلقائياً على اللوحة خلال 6 ثوانٍ).

## التشغيل المحلي (PostgreSQL مطلوب)
1. انسخ `server/.env.example` إلى `server/.env` وضبط `DATABASE_URL` (وقاعدة محلية أو قاعدة Render بـ External Connection URL).
2. للتجربة على `http://127.0.0.1` اضبط `COOKIE_SECURE=false` (على HTTPS اتركه `true`).
3. من مجلد `server/`: `npm install` ثم `npm start` (أو `node server.js`). عند الإقلاع يُطبَّق `db/schema.sql` تلقائياً داخل معاملة واحدة عبر `db/migrate.js`، ويُسجَّل الإصدار في `schema_migrations`.
4. افتح `http://127.0.0.1:8787` وأنشئ حسابك؛ لا تُضاف بيانات تجريبية تلقائياً (زر التحميل التجريبي اختياري صريح في الإعدادات).
5. لتحديث حزمة الواجهة المفردة بعد تعديل `index.html` أو `styles.css` أو `app.js`: شغّل `node build.js` من `order-guard/` (يولّد `hars-al-talabat.html` و`server/hars-al-talabat.html`).

## النشر على Render (الحالة الحالية)
- الخدمة: `srv-dcp4m1t9fdbs73amoptg` (`hars-al-talabat`، Frankfurt، `npm install` / `npm start`، `autoDeploy: yes`، `healthCheckPath: /api/health`)، ومستودعها `spectronic-studio/hars-al-talabat-server`. آخر نشر حيّ: `dep-dcpp3g6k1f9s73fhbg7g` (الكوميت `9d1cd70`). **ملاحظة تشغيلية:** رغم أن `autoDeploy: yes`، الدفع عبر GitHub API لم يُطلق نشراً تلقائياً، واستُعمل «Deploy» اليدوي عبر Render API؛ تحقّق من ظهور نشر جديد بعد أي دفع لاحق.
- القاعدة: `hars-al-talabat-db` (`dpg-dcp92mks728c73bfll1g-a`، PG 16.16، Frankfurt). الخدمة تستعمل **Internal Database URL** في `DATABASE_URL`، والتطوير المحلي External URL مع `ipAllowList` مقيّد بعنوان IP الخاص بجهاز التطوير فقط.
- **تنبيه صريح:** قاعدة الخطة المجانية **بلا نسخ احتياطية آلية** وتنتهي في `2027-01-27`. قبل أي استخدام فعلي، ارتقِ إلى خطة مدفوعة (نسخ احتياطية يومية + PITR) أو صدّر نسخة JSON يدوياً بانتظام.
- `server/data/store.json` أُبقي كمرجع رجوع للمرحلة 0 فقط ولا يستعمله خادم المرحلة 1.

## النسخ الاحتياطي والاستعادة
من مجلد `server/` مع ضبط `DATABASE_URL`:
```
npm run backup -- ..\..\backups\phase1-db-YYYY-MM-DD.json
npm run restore:check -- ..\..\backups\phase1-db-YYYY-MM-DD.json
npm run test:phase1
node tests\acceptance-all.js   # من مجلد order-guard، مع BASE_URL وDATABASE_URL
```
- `backup.js` يأخذ نسخة منطقية كاملة لكل الجداول عبر `pg` في معاملة للقراءة فقط (لا يحتاج `pg_dump`/`psql` على Windows).
- `restore-check.js` يستعيد النسخة داخل **مخطط معزول مؤقتاً** في نفس القاعدة، يقارن أعداد الصفوف وبصمة SHA-256 لكل جدول (مستقلة عن ترتيب الصفوف)، ثم يحذف المخطط؛ لا يلمس جداول الإنتاج.
- النسخة المرجعية الحالية بعد تطبيق المخطط النهائي واختبارات القبول العشرة وقبل أي حسابات حقيقية: `backups\phase1-db-2026-12-29.json` (0 مستخدمين، 0 طلبات، 0 متاجر، 435 سطر سجل عمليات اختبارية؛ SHA-256 `5415B4DC98AB38B56010B3C59C7F9BA781DB4FEDFCA7DCD68EF92A8818472BD0`)، واختُبرت استعادتها بنجاح 1:1. النسخة الأقدم `backups\phase1-db-2026-12-28.json` ما زالت محفوظة.
- نسخ المرحلة 0 ما زالت محفوظة: `backups\phase0-backup-2026-12-28-140215` و`backups\live-store-2026-12-28.json` (طلباتها الـ15 تجريبية).
- **أداة ترحيل الإرث** `server/scripts/export-store.js` + `server/scripts/migrate-legacy.js`: تفحص JSON القديم، تأخذ نسخة احتياطية قبل الكتابة، تحافظ على معرّفات الطلبات و`confirmToken` والـ`raw_json`، لا تنسخ `shopKey/codKey/shopPinHash`، قابلة لإعادة التشغيل بأمان، وتطبع مقارنة الأعداد قبل/بعد. الاختبار `tests/legacy-migration.js` يشغّلها على **نسخة طبق الأصل** من `live-store-2026-12-28.json` داخل مخطط معزول (`PGSCHEMA`) مع اختبار `/o/` و`/c/` والنسخ والاستعادة، دون لمس الإنتاج. لم يُجرَّ ترحيل إنتاجي لأن النسخة الحيّة السابقة كانت طلبات تجريبية فقط.

## الاختبارات
`tests/acceptance-all.js` يشغّل حزم اختبارات القبول العشرة كاملة (مع `BASE_URL`، و`DATABASE_URL` محلياً للاختبارات المعزولة):
- `phase1-acceptance.js` — 66 فحصاً: التسجيل/الدخول/الخروج، كوكي HttpOnly، الصلاحيات الدقيقة والأدوار، إنهاء الجلسات، عزل `workspace_id`، `/o/` و`/c/`، إضافة/تعديل/**حذف** الطلب، سجل العمليات، عدم تسريب الأسرار، CSP/XFO/HEAD، `Origin`، تزوير XFF، وحذف الحساب.
- `phase0-legacy.js` — 23 فحصاً: منطق `app.js` القديم (نموذج التعديل، لصق الطلبات، كشف التكرار، بلا بيانات تجريبية تلقائية) و58 ولاية ومنع التكرار وتأكيد الزبون والإعدادات/الرسائل/التصدير عبر HTTP.
- `restart-persistence.js` — 7 فحوص: إيقاف الخادم وإعادة تشغيله فعلياً مع بقاء الجلسة والطلبات والروابط وسجل العمليات.
- `legacy-migration.js` — 21 فحصاً: ترحيل نسخة طبق الأصل من المتجر القديم مرتين في مخطط معزول، مطابقة 1:1، `/o/` و`/c/`، نسخة احتياطية واستعادة 1:1.
- `backup.js` + `restore-check.js`: نسخة منطقية واستعادة 1:1 لقاعدة البيانات الحالية.

**النتيجة: 6 حزم / 0 فاشلة محلياً (117 فحصاً + نسخ واستعادة)، و89 فحصاً / 0 فاشل على الخادم الحيّ.** تنظّف الاختبارات كل حساباتها في النهاية.

## ملاحظات مهمة
- الأجرة وتكلفة الرفض أرقام **إرشادية قابلة للتعديل** من الإعدادات، ليست تعرفة رسمية.
- شاشة «العائد والسعر» تعرض `9,900` دج افتراضياً قابلاً للتعديل، والتوفير تقديري بافتراض تحسّن متحفّظ 7 نقاط (نطاق 5–10 نقاط منسوب إلى dz-ecom بتاريخ 15/07/2026) **بلا ضمان ربح**.
- أسماء حقول تصدير Yalidine مأخوذة من حزمتَي تكامل مفتوحتين موثّقتين (27 ديسمبر 2026): `github.com/yasserbelhimer/laravel-yalidine-dz-api` و`github.com/sebbahali/Yalidine-Dz-Laravel-Api`. افحص قالب الاستيراد اليدوي مع وكالتك قبل الإيداع الجماعي.
- لا تُرفع `server/.env` ولا التوكنات إلى GitHub أبداً.

## الملفات
- `index.html` / `styles.css` / `app.js` — الواجهة (عربي RTL + فرنسي LTR)
- `landing.html` — الصفحة التعريفية والأسعار المنفصلة
- `site.html` — الموقع التعريفي الحالي الذي يقدمه الخادم من `/` (عربي/فرنسي، مع SEO). تبقى `landing.html` صفحة قديمة محفوظة للمراجعة وليست نقطة الدخول الحالية.
- `docs/INTERFACE_MAP.md` — خريطة الواجهات ومساراتها وفصل الأدوار.
- `build.js` — مولّد الحزمة المفردة `hars-al-talabat.html`
- `server/server.js` — نقطة الدخول الرقيقة
- `server/auth.js`, `server/middleware.js`, `server/pages.js`, `server/permissions.js` — الجلسات، الأمان، الصفحتان العامتان، الصلاحيات الدقيقة
- `server/db/` — `schema.sql`, `pool.js`, `migrate.js`, `orders.js`
- `server/routes/` — `auth.js`, `workspace.js`, `public.js`
- `server/scripts/` — `backup.js`, `restore-check.js`, `export-store.js`, `migrate-legacy.js`
- `tests/acceptance-all.js` (يشغّل `phase1-acceptance.js`, `phase0-legacy.js`, `restart-persistence.js`, `legacy-migration.js`), `docs/PHASE1_SPEC.md`
