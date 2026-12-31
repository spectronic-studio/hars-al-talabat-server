# وثيقة تنفيذ المرحلة 1 — أساس تقني دائم لحارس الطلبات

> الحالة: **المرحلة 1 منشورة ومُختبرة على النطاق الحيّ (`2026-12-29`)** — النشر `dep-dcpp3g6k1f9s73fhbg7g`، آخر كوميت `9d1cd70` في `spectronic-studio/hars-al-talabat-server`.
> المرجع: المرحلة 0 المنتهية في `2026-12-28` (النسخة السابقة `dep-dcp8h80ae00c73fuchq0`، الكوميت `68ee43fb`).
> الهدف: استبدال `store.json` المؤقت بقاعدة بيانات دائمة ونظام حسابات/jلسات，**دون كسر** `/c/:token` و`/o/:publicKey` ودون فقدان أي طلب.

---

## تقرير الإنجاز الفعلي (ما نُفّذ فعلاً وما اختلف عن المسوّدة)

| البند | النتيجة |
|---|---|
| قاعدة Postgres + المخطط | `hars-al-talabat-db` (PG 16.16، Frankfurt) على الخطة المجانية؛ **14 جدولاً** + `schema_migrations` يُطبّقها `node db/migrate.js` وتسجّل `2026-12-29-phase1-core` عند كل إقلاع، ومنها `products` و`workspace_members.permissions jsonb`. |
| اتصال الخادم | `DATABASE_URL` = **Internal Database URL** على خدمة Render؛ External URL مع `ipAllowList` مقيّد بـ IP جهاز التطوير للاختبار المحلي فقط. |
| الحسابات والجلسات والأدوار | `auth.js` + `middleware.js` + `routes/auth.js`: `scrypt` (N=16384,r=8,p=1 + ملح 16 بايت)، كوكي `og_session` (HttpOnly/Secure/SameSite=Lax، 7 أيام، بصمة SHA-256)، `/api/auth/sessions` و`/api/auth/sessions/revoke` (جلسة بعينها أو الكل)، أدوار `owner/staff/readonly`، `/api/account/delete`. |
| صلاحيات الأعضاء | `permissions.js` + `workspace_members.permissions`: المالك كل الصلاحيات، والدور سقف أعلى، والموظف يحصل على ما يحدده المالك من `orders:write`، `orders:delete`، `settings:write`، `audit:read`؛ تُفرض على الخادم والواجهة. |
| سجل العمليات | `order.created`، `order.updated`، `order.deleted`، `order.status_changed`، `member.role_changed/add/remove`، أحداث المصادقة والترحيل، مع `user_id` و`created_at` (للإلحاق فقط). |
| عزل المتاجر واللوحة | `routes/workspace.js` + `db/orders.js`: `workspace_id` من الجلسة، `x-workspace-id` مقصور على عضوية المستخدم، قفل تفاؤلي `baseRev`، `/api/audit` و`/api/account/export`. |
| المسارات العامة | `routes/public.js` + `pages.js`: `/o/:publicKey` و`/api/public-order` و`/c/:token` و`/api/confirm/:token` تعمل كما في المرحلة 0، مع تخزين `confirm_token` و`raw_json` في `orders`. |
| الواجهة | بوابة تسجيل/دخول، زر «الحساب» (متاجر/أعضاء/سجل/تصدير/حذف/خروج)، إزالة `orderguard_shop_key` و`orderguard_cod_key` تماماً، وإعادة بناء `hars-al-talabat.html`. |
| الصفحة التعريفية والأسعار | `order-guard/landing.html` منشورة على `https://spectronic-studio.github.io/hars-al-talabat/` منفصلة عن اللوحة، والباقات موسومة صراحةً «مقترح · غير مطبّق». النسخة القديمة محفوظة في `backups/gh-pages-phase0-index.html`. |
| اختبارات القبول العشرة | `tests/acceptance-all.js` يشغّل `phase1-acceptance.js`، `phase0-legacy.js`، `restart-persistence.js`، `legacy-migration.js`، و`backup.js` + `restore-check.js`؛ **6 حزم / 0 فاشلة محلياً** (117 فحصاً + نسخ واستعادة)، مع تنظيف حسابات الاختبار. |
| النسخ والاستعادة | `scripts/backup.js` + `scripts/restore-check.js`: نسخة منطقية JSON عبر `pg` (بدل `pg_dump` غير المتوفر على الجهاز) واستعادة في مخطط معزول مع مطابقة 1:1 مستقلة عن ترتيب الصفوف؛ المرجع الحالي `backups\phase1-db-2026-12-29.json` (0 مستخدمين/طلبات/متاجر، SHA-256 `5415B4DC…72BD0`) واختُبرت استعادته 1:1. |
| ترحيل بيانات المرحلة 0 | **لا ترحيل إنتاجي**: `live-store-2026-12-28.json` يحوي 15 طلباً تجريبياً (`demo: true`) ولا متاجر حقيقية، فبُنيت المرحلة 1 مباشرة على Postgres. مع ذلك بُنيت أداة `scripts/export-store.js` + `scripts/migrate-legacy.js` واختُبرت على **نسخة طبق الأصل** من هذا الملف في مخطط معزول (مرتان للتأكد من إعادة التشغيل)، مع نسخة احتياطية قبل الترحيل ومطابقة 1:1 للمعرّفات و`confirmToken` واستمرار `/o/` و`/c/`. الملف الأصلي لم يُحذف. |
| تحصين أمني بعد المراجعة | (1) حذف الحساب يحذف فقط المتاجر التي يملكها المستخدم وحده ويُزيل عضويته من المتاجر المشتركة، (2) `resolveWorkspace` يتحقق من دور المستخدم في المتجر المطلوب لا من دوره الافتراضي فقط، (3) تهريب كل القيم المضمنة في `<script>` عبر `js()` لمنع كسر الوسم، (4) تمييز أخطاء 400/413 في `readBody`، (5) السماح لأي مستخدم مسجّل بتصدير وحذف حسابه دون كشف بيانات متاجر الغير. |
| قيود معلنة | القاعدة المجانية **بلا نسخ احتياطية آلية** وتنتهي `2027-01-27` (يلزم الترقية قبل الاستخدام الفعلي)؛ لا بوابة دفع ولا Meta API ولا ERP؛ لا وعود بـ«رفض صفري». |

---

## 0. تثبيت المرحلة 0 (ما تم وما يلزم منك قبل البدء)

| البند | الحالة |
|---|---|
| نسخة `phase0-backup-2026-12-28-140215` خارج Render | ✅ منسوخة الآن إلى **`C:\Users\Drache shop\Desktop\project\backups\phase0-backup-2026-12-28-140215`** (12 ملفاً)، واختُبرت استعادتها فعلياً (6 مساحات مطابقة) وتطابق SHA-256 مع الأصل: `B61DC47…67EA2`. |
| نسخة JSON حديثة من **بيانات المتجر الحيّة** | ✅ صُدّرت عبر `order-guard/docs/export-live-store.js` إلى `C:\Users\Drache shop\Desktop\project\backups\live-store-2026-12-28.json` (_SHA-256 `13b29fef…af6f`_)، ومطابقة 1:1 للخادم الحيّ (`rev: 1`، 15 طلباً، 15 رمز تأكيد فريداً، `shopKey` و`codKey` موجودان). **ملاحظة صريحة:** `state.demo = true`، أي أن هذه الطلبات الـ15 **تجريبية** من النسخة القديمة قبل إصلاح المرحلة 0؛ لم تُفقد طلبات حقيقية في هذه المساحة. إن وُجدت مساحة متجر أخرى في متصفح/جهاز آخر، يُكرَّر التصدير لها. |
| إلغاء GitHub PAT وRender API الظاهرين في المحادثة | ⚠️ **يتطلب حضورك**: لا توجد نقطة API لإلغاء PAT كلاسيكي ولا لمفتاح Render API؛ يُلغى يدوياً من صفحات الإدارة أدناه. |
| عدم تعديل الكود المستقر | ✅ لا تعديل كود في هذه الخطوة؛ هذه الوثيقة ملف توثيق فقط، وآخر نشر حيّ `dep-dcp8h80ae00c73fuchq0` / `68ee43fb` لم يُمسّ. |

**قاعدة التثبيت:** حتى يصبح البندان ⚠️ مكتملين، لا يُبدأ تنفيذ المرحلة 1.

### ما يحتاج حضورك فقط (تعليمات تنفيذ دقيقة)
1. **تصدير بيانات المتجر الحيّ (مجاناً، دون Shell):**
   - افتح الموقع الذي تستعمله لإدارة متجرك: `https://hars-al-talabat.onrender.com` (أو الرابط الذي يحتوي `?key=...` إن كنت تدير أكثر من متجر).
   - اضغط `F12` (أو `Ctrl+Shift+J`) لفتح **Console**، ثم الصق محتوى `order-guard/docs/export-live-store.js` دفعة واحدة واضغط Enter.
   - سيُنزَّل ملف باسم `live-store-YYYY-MM-DD.json` في مجلد التنزيلات؛ انقله إلى `C:\Users\Drache shop\Desktop\project\backups\` (أو أرسله لي لأتحقق منه).
   - السكربت **للقراءة فقط**، ويجلب من الخادم `rev` و`state` عبر `/api/state?key=` مستعملاً مفتاح متصفحك، ويضيف `shopKey` و`codKey` حتى نستطيع ترحيل روابط `/o/` و`/c/` دون تغييرها.
   - إن كان لديك أكثر من متجر في متصفحات/ملفات تعريف مختلفة، كرّر الخطوة لكل متجر. **الملف يحتوي مفاتيح حساسة: لا تشاركه علناً واحفظه خارج Render.**
   - بديل أبسط لكنه أقل اكتمالاً: الإعدادات ← «تصدير نسخة» (يصدّر `state` فقط بلا المفاتيح، فنحتاج نسخ المفاتيح يدوياً أيضاً).
   - **حدود صريحة:** هذا التصدير يشمل المتاجر التي مفاتيحها محفوظة في متصفحك فقط؛ أي مساحة أُنشئت على الخادم بلا مفتاح محفوظ عندك لا يمكن قراءتها. هذا يؤكد أن نقل البيانات إلى Postgres في المرحلة 1 هو الحل الجذري.
2. **إلغاء المفاتيح القديمة:**
   - افتح `https://github.com/settings/tokens` ← ابحث عن الرمز الذي يبدأ بـ `ghp_3Sj…` ← **Revoke**.
   - افتح `https://dashboard.render.com/u/settings#api-keys` ← ألغِ مفتاح API الظاهر في المحادثة.
   - لا حاجة لإصدار بديل الآن؛ سأطلب منك مفتاحاً جديداً فقط عند بدء النشر في المرحلة 1.
3. بعد إتمام الخطوتين، أخبرني بمكان ملف `live-store-...json`، وأنا أتحقق من صيغته وأكمل بوابة التثبيت.

### الاختبارات الموجودة اليوم (المرحلة 0) — ما تغطيه وما لا تغطيه
محفوظة كسكربتات مؤقتة في `C:\Users\Drache shop\AppData\Local\Temp\opencode\` (`phase0-test.js`, `phase0-server-test.py`, `phase0-e2e.py`, `phase0-verify.py`) ولم تُضمَّن بعد في المشروع كاختبارات آلية دائمة:
- **تغطي:** استعادة `store.json` والمطابقة 1:1؛ لا بيانات تجريبية تلقائية؛ تعديل طلب مع بقاء `confirmToken/confirmDecision/confirmAt`؛ كشف التكرار وتنبيه غياب الولاية في اللصق؛ تزوير أول `X-Forwarded-For` وحدّ الطلبات؛ ترويسات `CSP/XFO` و`HEAD /`؛ عمل `/c/:token` و`/o/:publicKey` و`/api/confirm/:token`؛ التحقق من النسخة الحية بعد النشر.
- **لا تغطي:** أياً من متطلبات المرحلة 1 (Auth، الجلسات، الأدوار، عزل المتجر عبر الجلسة، Postgres، الترحيل، الاستمرارية بعد إعادة التشغيل، الاستعادة، حذف الحساب).

---

## 1. الملفات التي ستُعدّل

| الملف | سبب التعديل |
|---|---|
| `order-guard/server/server.js` | يتحوّل إلى نقطة دخول رقيقة (`require` للوحدات الجديدة) مع الإبقاء على نفس المنفذ ونفس المسارات العامة `/c/:token` و`/o/:publicKey` و`/api/health`. |
| `order-guard/server/package.json` | إضافة `pg`، وسكربتات `migrate` / `backup` / `test:phase1`، وتحديد `engines.node`. |
| `order-guard/app.js` | استبدال مزامنة `orderguard_shop_key` + `/api/state` بجلسة مصادَق عليها؛ إضافة شاشات تسجيل الدخول/إنشاء الحساب وإدارة الموظفين، مع الإبقاء على منطق الطلبات/الاستيراد/التأكيد كما هو. |
| `order-guard/index.html` | إضافة نوافذ Auth وإدارة الأعضاء وحذف الحساب، دون تغيير بنية اللوحة الحالية. |
| `order-guard/styles.css` | تنسيق شاشات Auth داخل الثيم البيج/بني/رمادي RTL مع دعم FR LTR. |
| `order-guard/build.js` | لا تغيير متوقع إلا إن لزم تضمين ملفات جديدة؛ يُعاد تشغيله لتوليد الحزمتين. |
| `order-guard/hars-al-talabat.html` و`order-guard/server/hars-al-talabat.html` | يُعاد توليدهما بـ `node build.js` (لا يُعدّلان يدوياً). |
| `order-guard/README.md` | توثيق Postgres، المتغيرات البيئية، التشغيل المحلي، الترحيل، والنسخ الاحتياطي. |
| إعداد خدمة Render (`hars-al-tالابات`) | ربط `DATABASE_URL` الداخلي لـ Managed PostgreSQL، وإضافة متغيرات الجلسة، **مع الإبقاء على نفس النطاق**. |

## 2. الملفات الجديدة التي ستُنشأ

| الملف | الدور |
|---|---|
| `order-guard/docs/PHASE1_SPEC.md` | هذه الوثيقة. |
| `order-guard/server/db/schema.sql` | تعريف الجداول والفهارس والقيود والصلاحيات. |
| `order-guard/server/db/pool.js` | تجمع اتصالات `pg` مع SSL وtimeout ومعالجة الأخطاء. |
| `order-guard/server/db/migrate.js` | تطبيق ترحيلات مُرقّمة (`schema_migrations`) بشكل idempotent. |
| `order-guard/server/auth.js` | تجزئة كلمات المرور (`crypto.scrypt` + ملح عشوائي + `timingSafeEqual`)، إصدار/تحقق الجلسات، الأدوار. |
| `order-guard/server/middleware.js` | `requireAuth`، `requireRole`، `loadWorkspace`، CSRF/Origin، حدّ الطلبات، ترويسات الأمان. |
| `order-guard/server/routes/auth.js` | `/api/auth/register`, `/login`, `/logout`, `/me`, `/account/delete`, `/account/export`. |
| `order-guard/server/routes/workspace.js` | `/api/workspaces`, `/api/workspaces/:id/members`, `/api/state` (بدل مفتاح المتصفح). |
| `order-guard/server/routes/public.js` | `/c/:token`, `/o/:publicKey`, `/api/public-order`, `/api/confirm/:token` (نفس العقد الحالي). |
| `order-guard/server/routes/audit.js` | قراءة سجل العمليات للمالك فقط (صفحة/نقطة مخصّصة). |
| `order-guard/server/scripts/export-store.js` | تصدير `store.json` إلى JSON مؤرّخ + حساب checksum قبل الترحيل. |
| `order-guard/server/scripts/migrate-legacy.js` | ترحيل `store.json` → Postgres مع تقرير مطابقة وعدم حذف المصدر. |
| `order-guard/server/scripts/backup.js` / `restore-check.js` | `pg_dump` + اختبار استعادة على قاعدة منفصلة. |
| `order-guard/tests/phase1-acceptance.js` | اختبارات القبول الآلية (انظر البند 6). |
| `order-guard/server/.env.example` | أسماء المتغيرات فقط بلا قيم سرية. |

---

## 3. تصميم قاعدة البيانات (PostgreSQL)

### المبادئ الحاكمة
- كل جدول يخصّ متجراً يحمل `workspace_id` **غير قابل للفقدان** (`NOT NULL` + FK)، وتُستخرج قيمة `workspace_id` من **الجلسة المصادَق عليها** لا من مدخلات الطلب.
- المفاتيح العامة القديمة (`/o/:publicKey`) تُخزّن في `public_links` بصلاحية واحدة: إنشاء طلب، ولا تمنح أي قراءة.
- `audit_logs` للإلحاق فقط: لا `UPDATE` ولا `DELETE` لحساب التطبيق (`REVOKE UPDATE, DELETE ON audit_logs FROM app_user`).
- الأرقام والهواتف تُخزّن بصيغة موحّدة (`normalizeDzPhone` → `0[567]\d{8}`) مع إبقاء النص الأصلي في `raw_phone` عند الحاجة.

### الجداول والعلاقات

```
users (1) ──< workspace_members >── (1) workspaces (1) ──< orders
                                            │                 │
                                            ├──< public_links  ├──< order_events
                                            ├──< customers ────┘
                                            ├──< carrier_rates
                                            ├──< expenses
                                            └──< audit_logs
users (1) ──< sessions
workspaces (1) ──< subscriptions ──> plans
```

| الجدول | الأعمدة الأساسية | القيود / الفهارس |
|---|---|---|
| `users` | `id uuid PK`, `email citext/text UNIQUE`, `phone_norm text UNIQUE`, `password_hash text`, `status text` (`active/suspended/deleted`), `created_at`, `deleted_at` | فهرس على `email`، `phone_norm`؛ لا يُحذف الصف فعلياً إلا عند الإتلاف النهائي |
| `sessions` | `id uuid PK`, `user_id FK`, `token_hash char(64) UNIQUE`, `expires_at`, `device_label`, `created_at`, `revoked_at` | فهرس على `token_hash` و`expires_at`؛ تنظيف دوري للمنتهية |
| `workspaces` | `id uuid PK`, `name text`, `settings jsonb`, `lang text`, `legacy_key_hash char(64) UNIQUE` (للفترة الانتقالية فقط), `created_at`, `updated_at` | `settings` يستوعب `carriers`, `quickReplies`, `offerPrice`, `northReturnCost`, `saharaReturnCost`, `packaging`, `labor`… |
| `workspace_members` | `workspace_id FK`, `user_id FK`, `role text` (`owner/staff/readonly`), `created_at` | `PRIMARY KEY (workspace_id, user_id)`؛ فهرس على `user_id` |
| `public_links` | `id uuid PK`, `workspace_id FK`, `public_key text UNIQUE`, `kind text` (`cod`), `active bool`, `created_at`, `revoked_at` | `public_key` يقابل `codKey` القديم أو يُولَّد عند غيابه |
| `customers` | `id uuid PK`, `workspace_id FK`, `phone_norm text`, `name text`, `created_at`, `updated_at` | `UNIQUE (workspace_id, phone_norm)` — التوحيد **داخل المتجر فقط** لا عبر المتاجر |
| `orders` | `id uuid PK`, `workspace_id FK`, `customer_id FK`, `legacy_id text`, `code text`, `created_at`, `customer text`, `phone text`, `phone_norm text`, `wilaya text`, `commune text`, `product text`, `qty int`, `unit_price numeric`, `channel text`, `carrier text`, `ship_type text`, `ship_fee numeric`, `status text`, `tracking text`, `notes text`, `source text`, `confirmed_at timestamptz`, `returned_reason text`, `confirm_token char(32) UNIQUE`, `confirm_decision text`, `confirm_at timestamptz`, `raw_json jsonb` | `UNIQUE (workspace_id, code)`؛ فهارس: `(workspace_id, created_at DESC)`, `(workspace_id, status)`, `(workspace_id, phone_norm)`, `(confirm_token)`؛ `raw_json` يضمن عدم فقدان أي حقل قديم غير متوقع |
| `order_events` | `id bigserial PK`, `workspace_id FK`, `order_id FK`, `actor text` (`customer/system/user_id`), `event_type text`, `payload jsonb`, `created_at` | فهرس `(workspace_id, order_id, created_at)` |
| `carriers` / `carrier_rates` | `carrier_rates(workspace_id, carrier_id, wilaya, fee)` | `PRIMARY KEY (workspace_id, carrier_id, wilaya)`؛ تُستخرج من `settings.carriers` عند الترحيل |
| `expenses` | `id uuid PK`, `workspace_id FK`, `kind text`, `amount numeric`, `note`, `spent_at`, `created_at` | فهرس `(workspace_id, spent_at)` (جاهزة للمرحلة 3، لا تُملأ الآن) |
| `audit_logs` | `id bigserial PK`, `workspace_id FK NULL`, `user_id FK NULL`, `action text`, `target_type text`, `target_id text`, `ip_hash char(64)`, `created_at`, `meta jsonb` | فهرس `(workspace_id, created_at DESC)`؛ للإلحاق فقط، بلا بيانات حساسة في `meta` |
| `plans` / `subscriptions` | `plans(id, code, price_dzd, order_limit, …)` / `subscriptions(workspace_id, plan_id, status, usage_reset_at)` | تُهيّأ بنية فقط؛ تفعيل الباقات والحدود في المرحلة 4 |
| `schema_migrations` | `version text PK`, `applied_at` | لضمان idempotency |

**ملاحظة التوافق:** `confirm_token` و`public_key` يُنقلان **بنفس القيم الحرفية** من `store.json`، حتى تبقى كل روابط `/c/:token` و`/o/:publicKey` المرسلة سابقاً صالحة دون تغيير.

---

## 4. آلية تسجيل الدخول والجلسات

1. **إنشاء حساب:** بريد أو هاتف جزائري + كلمة مرور (≥ 10 محارف). التجزئة بـ `crypto.scrypt` مع ملح عشوائي 16 بايت لكل مستخدم، ومقارنة بـ `timingSafeEqual`. لا تُخزَّن كلمة المرور نصاً ولا تُرسل في أي سجل.
2. **تسجيل الدخول:** التحقق من الهاش → إنشاء رمز عشوائي 32 بايت → تخزين `SHA-256(token)` فقط في `sessions` → إرسال الرمز في كوكي `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800` (7 أيام). لا يُخزّن الرمز في `localStorage`.
3. **كل طلب خاص:** `requireAuth` يقرأ الكوكي، يجزّئه، يبحث في `sessions` مع `expires_at > now()` و`revoked_at IS NULL`، ثم يحدّد `workspace_id` من عضوية المستخدم. **أي `workspace_id` أو `key` يأتي في جسم الطلب أو الاستعلام يُتجاهل تماماً للعمليات الخاصة.**
4. **الخروج / إلغاء الجلسة:** `UPDATE sessions SET revoked_at = now()` ومسح الكوكي. إلغاء جميع جلسات المستخدم عند تغيير كلمة المرور أو تعليق الحساب.
5. **الأدوار:**
   - `owner`: كل شيء، بما فيه دعوة/إزالة الموظفين، تصدير البيانات، وحذف الحساب.
   - `staff`: عرض وإنشاء/تعديل الطلبات وإرسال التأكيد، بلا إدارة أعضاء ولا حذف حساب.
   - `readonly`: عرض فقط.
6. **CSRF:** `SameSite=Lax` + التحقق من ترويسة `Origin` (أو `Sec-Fetch-Site`) على كل طلب `POST/PUT/PATCH/DELETE` خاص، ورفض الطلبات القادمة من نطاق آخر.
7. **حماية إضافية:** حدّ طلبات على `/api/auth/login` (مثلاً 10/دقيقة/IP + 5 محاولات فاشلة/15 دقيقة/حساب)، وتسجيل أحداث الدخول والخروج والفشل في `audit_logs` دون تخزين كلمات المرور أو الرموز.
8. **التخلّي التدريجي عن المفاتيح القديمة:** أثناء الترحيل فقط تُقبل `?key=` للقراءة المقارنة في سكربت التحقق، ثم تُغلق نهائياً بعد القطع (cutover). `orderguard_shop_key` و`orderguard_cod_key` يُحذفان من المتصفح بعد أول دخول ناجح.
9. **المسارات العامة تبقى بلا جلسة:**
   - `/o/:publicKey` → يبحث في `public_links` → نموذج إنشاء طلب فقط.
   - `/api/public-order` → `INSERT order` واحد مرتبط بـ `workspace_id`، مع حدّ 12/دقيقة/IP ومنع تكرار هاتف نشط.
   - `/c/:token` و`/api/confirm/:token` → تحديث `confirm_decision` للطلب الذي يطابق `confirm_token` فقط، بلا وصول لأي بيانات أخرى.

---

## 5. طريقة ترحيل بيانات المتاجر الحالية

### الإدخال
- **النسخة الحيّة المتاحة فعلاً:** `backups\live-store-2026-12-28.json` (تصدير من متصفح صاحب المتجر؛ يحتوي `shopKey` و`codKey` و`rev` و`state` كاملاً، ومطابق للخادم الحيّ).
- إن توفّر ملف `store.json` الكامل من قرص Render لاحقاً، يدعم `migrate-legacy.js` صيغتين: ملف `{"workspaces": {...}}` الكامل، أو ملف/ملفات تصدير `live-store-*.json` الفردية.
- النسخة الاحتياطية المرجعية للمرحلة 0: `backups\phase0-backup-2026-12-28-140215`.

### خريطة التحويل (`migrate-legacy.js`)
| القديم | الجديد |
|---|---|
| `workspaces[legacyKey]` | صف في `workspaces` + `legacy_key_hash = SHA-256(legacyKey)`، ثم يُحذف العمود/الاستخدام بعد فترة انتقالية |
| `ws.codKey` أو `randomKey()` جديد إن غاب | صف في `public_links` بنفس `public_key` |
| `ws.state.settings` | `workspaces.settings` + استخراج `carriers` إلى `carrier_rates` |
| `ws.state.lang`, `demo` | `workspaces.lang`، ولا يُنقل `demo` إلا إذا كان `false` فعلياً |
| `order` (كل حقوله) | صف في `orders` مع نسخ `confirmToken` → `confirm_token` و`confirmDecision` و`confirmAt` كما هي، و`raw_json =Order كاملاً` |
| `(workspace_id, phone_norm)` مستخلص من الطلبات | صفوف `customers` (توحيد داخل المتجر فقط) + `orders.customer_id` |
| تغيّرات الحالة/القرار | صفوف `order_events` استناداً إلى `confirmedAt` و`confirmAt` إن وُجدا (دون اختراع أحداث غير مسجّلة) |

### قواعد عدم فقدان البيانات
- **لا حذف ولا تعديل لـ `store.json` الأصلي أبداً**؛ السكربت للقراءة فقط.
- الترحيل داخل **معاملة واحدة** (`BEGIN … COMMIT`)؛ أي خطأ → `ROLLBACK` ويبقى الملف والقاعدة كما كانا.
- السكربت قابل لإعادة التشغيل (idempotent): يعتمد على `legacy_id` و`UNIQUE`، فلا يُنشئ طلبات مكررة.
- **تقرير مطابقة إلزامي قبل القطع:** عدد المتاجر، عدد الطلبات لكل متجر، مجموع `unit_price*qty + ship_fee`، عدد رموز التأكيد الفريدة، وعدد المفاتيح العامة → يجب أن تتطابق 1:1 مع `store.json`.
- **نافذة تجميد قصيرة (maintenance/read-only):** أثناء النسخ النهائي والترحيل والقطع يُمنع الكتابة على النسخة القديمة لمنع تضارب الكتابات، مع رسالة واضحة للمستخدم. البديل (dual-write) أعلى خطأً ولا يُعتمد في أول ترحيل.
- **حساب مالك لكل متجر قديم:** بما أن المتاجر القديمة بلا بريد/هاتف مالك، يُنشئ السكربت حسابات مؤقتة بمعرّف مرتبط بـ `legacy_key_hash`، ويُلزم المالك عند أول دخول بتعيين بريد/هاتف وكلمة مرور (أو يربط المتجر بحساب جديد عبر رمز دعوة لمرة واحدة يُسلَّم يدوياً لصاحب المتجر). **لا يُخترع بريد أو رقم هاتف لأي مالك.**

---

## 6. اختبارات القبول المطلوبة (`tests/phase1-acceptance.js`)

لا يُعتبر المرحلة 1 مكتملة إلا بنجاح كل بند **عملياً** على قاعدة Postgres حقيقية (محلية أو Render) لا بمجرد قراءة الكود:

| # | الاختبار | معيار النجاح |
|---|---|---|
| 1 | إنشاء حساب → تسجيل دخول → `/api/me` → تسجيل خروج | كوكي `HttpOnly/Secure/SameSite`، `/api/me` يفشل بعد الخروج، وإلغاء الجلسة يُبطلها فوراً |
| 2 | إنشاء متجر جديد + دعوة موظف بدور `staff` وآخر `readonly` | الصلاحيات تُفرض فعلياً: `readonly` لا يكتب، `staff` لا يحذف حساباً ولا يضيف عضواً |
| 3 | عزل المتاجر | حساب المتجر (أ) لا يقرأ ولا يعدّل طلبات (ب) **حتى لو أرسل `workspace_id` أو `key` الخاص بـ(ب)** → 403/404، ولا تسريب في أي استجابة |
| 4 | دورة الطلبات | إنشاء/تعديل/تغيير حالة/حذف طلب، مع بقاء `confirm_token` بعد التعديل، وتطابق الأعداد مع `audit_logs` |
| 5 | استمرارية البيانات | إعادة تشغيل الخادم (أو إعادة نشر) → كل الحسابات والمتاجر والطلبات موجودة كما هي |
| 6 | استعادة نسخة احتياطية | `pg_dump` ثم الاستعادة على قاعدة منفصلة → مطابقة أعداد الطلبات والمبالغ ورموز التأكيد، ونجاح `/api/health` عليه |
| 7 | المسارات العامة | `/o/:publicKey` ينشئ طلباً بلا جلسة، `/c/:token` و`/api/confirm/:token` يحدّثان القرار، و`/api/state?key=<publicKey>` مرفوض |
| 8 | الترحيل | تقرير المطابقة 1:1 مع `store.json`، وإعادة تشغيل `migrate-legacy.js` لا يُنشئ صفوفاً مكررة |
| 9 | حذف الحساب والبيانات | بعد الحذف: لا طلبات ولا عملاء ولا جلسات ولا روابط عامة نشطة، واستجابة `/c/:token` و`/o/:publicKey` ترفض، مع سجل إلحاقي بلا PII |
| 10 | الأمان والحدود | CSP وXFO وHEAD / فعّالة، تزوير أول `X-Forwarded-For` لا يكسر الحد، ومحاولة تعديل `audit_logs` مرفوضة على مستوى DB |

---

## 7. ترتيب التنفيذ خطوة بخطوة

| الخطوة | العمل | بوابة الانتقال |
|---|---|---|
| 1 | استكمال التثبيت: نسخ `phase0-backup` إلى مكان دائم، تصدير `store.json` الحيّ خارج Render، إلغاء المفاتيح القديمة وإصدار بدائل | البند 0 مكتمل بالكامل |
| 2 | إنشاء Managed PostgreSQL على Render، تفعيل SSL ونسخ احتياطية يومية، وربط `DATABASE_URL` بالخدمة **كمتغير فقط دون تبديل الكود بعد** | اتصال `psql`/`pg` ناجح من الخدمة |
| 3 | كتابة `schema.sql` + `migrate.js` + `pool.js` وتطبيقها على قاعدة فارغة محلية ثم على Render | `schema_migrations` مسجّلة، لا أخطاء، اختبار صلاحيات `audit_logs` |
| 4 | كتابة `auth.js` و`middleware.js` و`routes/auth.js` مع اختباراتها المستقلة | البنود 1 و2 و9 من الاختبارات ناجحة |
| 5 | كتابة `routes/workspace.js` و`routes/public.js` مع الإبقاء على عقد `/c/` و`/o/` | البنود 3 و4 و7 ناجحة على قاعدة منفصلة |
| 6 | `export-store.js` + `migrate-legacy.js` + **تجربة الترحيل والاستعادة على نسخة طبق الأصل من `store.json` الحيّ** | تقرير المطابقة 1:1 + إعادة التشغيل بلا تكرار + البند 6 و8 ناجحة |
| 7 | تعديل `app.js` / `index.html` / `styles.css` لاستعمال الجلسات بدل المفاتيح، وبناء الحزمتين | واجهة تسجيل الدخول تعمل، لا `orderguard_shop_key` جديد يُنشأ |
| 8 | **نافذة تجميد قصيرة معلنة** → تصدير نهائي → تشغيل الترحيل على الإنتاج → تحويل الخدمة للكود الجديد | كل اختبارات القبول 1–10 ناجحة على النطاق الحيّ، وروابط تأكيد قديمة حقيقية ما زالت تعمل |
| 9 | توثيق `README.md`، تنظيف المفاتيح القديمة من المتصفحات بعد مدة معلنة، ومراجعة أمنية | لا اعتماد متبقٍ على `store.json` للكتابة؛ الملف الأصلي محفوظ للرجوع فقط |

---

## 8. شروط التوقف والرجوع إلى النسخة الاحتياطية

**يُوقف التنفيذ فوراً ويُرجَع إلى المرحلة 0 إذا تحقق أي مما يلي:**
1. فشل تصدير `store.json` الحيّ أو تعذّر التحقق من SHA-256 الخاص به.
2. أي اختلاف في تقرير المطابقة (عدد المتاجر/الطلبات/المبالغ/رموز التأكيد/المفاتيح العامة) بين `store.json` وPostgres.
3. فشل اختبار استعادة النسخة الاحتياطية، أو فشل استمرار البيانات بعد إعادة التشغيل.
4. تمكّن أي مستخدم من قراءة أو تعديل متجر آخر في اختبار العزل، أو تسريب بيانات حساسة في استجابة/سجل.
5. توقّف `/api/health` أو فشل `/c/:token` أو `/o/:publicKey` لأي رابط كان يعمل قبل الترحيل.
6. ظهور خطأ في `persist`/الترحيل أثناء الكتابة، أو تجاوز زمن نافذة التجميد المحددة.

**إجراء الرجوع (Rollback) — خطوات محفوظة مسبقاً:**
1. إعادة نشر الكوميت `68ee43fb` (`hars-al-talabat-server`) عبر Render Dashboard أو API (`POST /v1/services/srv-dcp4m1t9fdbs73amoptg/deploys` بـ `commitId`).
2. التأكد من existence `store.json` ونسخه الاحتياطية على قرص الخدمة؛ إن تضرر القرص يُستعاد `store.json` من النسخة المصدَّرة خارج Render (أو من `phase0-backup-...` للبيانات المحلية) قبل بدء الخادم.
3. التحقق من `/api/health`، `GET /`، `/c/:token`، `/o/:publicKey`، ومطابقة أعداد الطلبات مع التصدير النهائي.
4. إبقاء قاعدة Postgres نفسها غير محذوفة حتى يُثبت أن النسخة القديمة مستقرة، ثم تحليل السبب قبل أي محاولة ثانية.

> **لا يُحذف `store.json` ولا نظام التخزين القديم قبل نجاح الترحيل واختبار الاستعادة وتأكيد الاستقرار على النطاق الحيّ.**
