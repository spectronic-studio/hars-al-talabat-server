# HARES — عقد البناء (مرجع مختصر للجلسات والوكلاء)

> المصدر: وثيقة الرؤية النهائية (1328 سطراً) مُكثَّفة هنا. عند التعارض تُرجَع الرؤية الأصلية؛ عند التعارض مع الإنتاج القائم يُطبَّق ما في قسم «القرارات المعتمدة» أدناه.

## 1. الثوابت غير القابلة للمخالفة
1. الهاتف أولاً؛ وضوح المنتج والسعر والطلب قبل الزخرفة.
2. كل متجر مستقل في هويته وبياناته (`workspace_id`)، ومحرك تجارة مركزي واحد.
3. القالب منفصل عن بيانات التاجر ومنطق التجارة؛ لا تُكرَّر قواعد العمل داخل القوالب.
4. السعر والمخزون والصلاحيات تُحسَم على الخادم فقط؛ لا يُعتمد على المتصفح.
5. لا تسريب بين المتاجر، ولا تعديل على `audit_logs` (إلحاق فقط)، ولا أسرار في الواجهة أو المستودع.
6. لا ميزة تقنية بلا مشكلة حقيقية، ولا نشر إنتاجي بلا اعتماد صريح.
7. لا وعود بـ«رفض صفري» أو «انعدام المرتجعات»؛ التأكيد يقلّل المخاطر ولا يلغيها.

## 2. القرارات المعتمدة (2026-12-29)
| القرار | التفصيل |
|---|---|
| `order_items` **إضافة لا استبدال** | تُضاف لدعم السلة متعددة المنتجات، وتبقى أعمدة `orders` القديمة (`product`, `qty`, `unit_price`) صالحة للتوافق مع `/o/` و`/c/` والاختبارات القائمة. |
| `/api/state` للتوافق مؤقتاً | يبقى للوحة المرحلة 1 فقط؛ **يُمنع** أي مسار جديد من تعديل الطلبات أو المخزون أو الأسعار عبره. البديل: REST مركزي. |
| مسارات المتجر | `/s/:slug` و`/s/:slug/products/:slug` جديدة؛ `/o/:publicKey` و`/c/:token` تبقى تعمل كما هي. |
| أدوار المنصة | `platform_admin` و`confirmation_agent` في جدول/آلية منفصلة عن `workspace_members`؛ لا صلاحيات عامة للتاجر. |
| قالب أول واحد | «متجر تحريري هادئ» (انظر `TOKENS.json`)، قابل للتوسع لاحقاً بمحرك واحد. |
| البيئة | كل التطوير والاختبار على PGlite محلية `127.0.0.1:55433`؛ الإنتاج لا يُمسّ ولا يُنشر قبل اعتماد كل مرحلة. |

## 3. نموذج البيانات
### 3.1 القائم (المرحلة 1 — `db/schema.sql`، 15 جدولاً)
`schema_migrations`, `users`, `sessions`, `workspaces`, `workspace_members`, `public_links`, `customers`, `products`, `orders`, `order_events`, `carrier_rates`, `expenses`, `audit_logs`, `plans`, `subscriptions`.
- `products`: `id, workspace_id, sku, name, price, stock, active, raw_json, created_at, updated_at`.
- `orders`: مفتاح `(workspace_id, id)`، `code, customer, phone, phone_norm, wilaya, commune, product(text), qty, unit_price, channel, carrier, ship_type, ship_fee, status, tracking, notes, source, confirmed_at, returned_reason, confirm_token, confirm_decision, confirm_at, customer_id, raw_json, created_at`. **لا يوجد `updated_at`** (إصلاحه في M0 أو إزالة الإشارة إليه).
- `audit_logs`: `REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC`؛ دور التطبيق `hars_app` يملك `SELECT, INSERT` فقط.

### 3.2 الإضافات التراكمية (M1 — `db/schema-additive.sql`، بلا تعديل جدول قائم إلا إضافة أعمدة آمنة)
| الجدول | الأعمدة الأساسية | القيد |
|---|---|---|
| `stores` | `id uuid`, `workspace_id` UNIQUE FK, `slug` UNIQUE, `name`, `description`, `logo_url`, `cover_url`, `theme jsonb`, `sections jsonb`, `contact jsonb`, `published bool`, `template text DEFAULT 'editorial-quiet'`, `created_at`, `updated_at` | slug: `[a-z0-9-]{2,60}`، محجوز: `api, o, c, s, admin, assets` |
| `categories` | `id uuid`, `workspace_id` FK, `name`, `slug`, `sort int`, `active bool` | `UNIQUE(workspace_id, slug)` |
| `product_images` | `id uuid`, `workspace_id` FK, `product_id` FK, `url`, `alt`, `sort int` | تحقق من `url` داخلي/آمن فقط في M2 |
| `product_variants` | `id uuid`, `workspace_id` FK, `product_id` FK, `name`, `sku`, `price_override numeric`, `stock int`, `options jsonb`, `active bool` | `price_override >= 0`, `stock >= 0` |
| `order_items` | `id uuid`, `workspace_id` FK, `order_id text`, `product_id uuid FK SET NULL`, `variant_id uuid FK SET NULL`, `name_snapshot`, `options_snapshot jsonb`, `unit_price numeric`, `qty int`, `line_total numeric` | `FK (workspace_id, order_id) → orders`, سعر لقطة لا يُقرأ من المتصفح |
| `order_attribution` | `order_id text`, `workspace_id uuid`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `landing_path`, `first_seen_at`, `PK (workspace_id, order_id)` | يُسجَّل من أول زيارة ويُربط بالطلب؛ لا يُستخدم لإثبات مالي |
| `inventory_moves` | `id bigserial`, `workspace_id`, `product_id`, `variant_id`, `delta int`, `reason text`, `order_id text`, `actor`, `created_at` | سجل حركات المخزون (خصم/إعادة/تعديل يدوي) |

**الخصم الذري:** عند إنشاء طلب من المتجر: `SELECT ... FOR UPDATE` للمنتجات/الخيارات داخل معاملة واحدة ← تحقق السعر من DB ← تحقق المخزون ← خصم ← إدراج `orders` + `order_items` + `inventory_moves` + `order_attribution` + `order_events` + `audit_logs`. عند الإلغاء/الإرجاع: إعادة المخزون بنفس الآلية مع `reason='cancel_return'`، ومنع الإعادة المكررة (حالة سابقة للطلب).

**إضافات M4 (`schema-m4.sql`)**: `platform_roles` و`platform_sessions` منفصلتان عن `workspace_members`/`og_session`؛ `shipments` بمحوّلات مسجّلة في الكود (`manual`, `simulated`)؛ فهرس فريد لحدث `inventory_restored`؛ باقات `free/starter/pro` و`subscriptions.usage_count` تُحصى عند إنشاء طلب المتجر.

## 4. عقد API
### 4.1 قائم ومحمي
- `auth`: `GET /api/auth/me`, `POST /api/auth/register|login|logout|sessions/revoke|account/delete`, `GET /api/auth/sessions`.
- `workspace`: `GET/POST /api/state`, `GET/POST /api/workspaces`, `GET/POST/PATCH/DELETE /api/workspaces/:uuid/members`, `GET /api/account/export`, `GET /api/audit`, `GET /api/analytics`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/ship`.
- `public`: `GET /o/:publicKey`, `POST /api/public-order`, `GET /c/:token`, `POST /api/confirm/:token`, `GET /api/public-products` (محلي).
- `products` (محلي غير منشور): `GET/POST /api/products`, `GET/PATCH/DELETE /api/products/:uuid`, `POST /api/products/:uuid/stock`.

### 4.2 جديد في M2/M3 (كلها خادمية التحقق، `workspace_id` من الجلسة لا من الطلب)
- `GET /s/:slug`، `GET /s/:slug/products/:slug`، `GET /api/store/:slug` (بيانات هوية + قالب + تصنيفات + منتجات نشطة، pagination).
- `POST /api/store/:slug/orders` → `{ items:[{productId, variantId?, qty}], customer, phone, wilaya, commune, address?, notes?, idempotencyKey }`؛ يستقبل `Idempotency-Key` أو `idempotencyKey`؛ يرجع `{ ok, orderId, code, confirmToken, total, shipFee }` فقط بعد الالتزام؛ لا يُرجع نجاحاً وهمياً.
- `GET /api/store/:slug/order/:confirmToken` لمتابعة حالة الطلب دون حساب (حقل محدود).
- `GET/POST/PATCH /api/merchant/store` (تخصيص الهوية والألوان/Accepts theme + فحص تباين آلي).
- `GET/POST/PATCH/DELETE /api/merchant/categories`, `/api/merchant/products`, `/api/merchant/products/:id/variants`, `/api/merchant/products/:id/images`, `/api/merchant/inventory/moves`.
- `GET /api/merchant/campaigns/link` (مُولّد روابط UTM) + `GET /api/merchant/attribution`.
- كل مسار جديد: `originOk` للكتابة، `rateLimit` للمسارات العامة، `audit()` للأحداث الحساسة، رسائل خطأ عربية/فرنسية لا تكشف تفاصيل داخلية.

- **جديد في M4**: `POST /api/platform/login|logout` (كوكie `hp_session`)، `GET /api/platform/me|queue|workspaces|shipments|audit|states`، `POST /api/platform/orders/:id/confirm|status`، `POST /api/platform/shipments`، `PATCH /api/platform/workspaces/:uuid/plan`، وصفحة `/admin` المستقلة.

## 5. آلة حالات الطلب (10 حالات)
`new` جديد → `await_confirm` ينتظر التأكيد → `confirmed` مؤكد → `ready` جاهز للشحن → `shipment_created` تم إنشاء الشحنة → `shipped` تم الشحن → `in_transit` في الطريق → `delivered` تم التسليم؛ و`cancelled` ملغي / `returned` مرتجع من أي حالة قبل التسليم النهائي وفق قواعد انتقال صريحة على الخادم (جدول انتقالات ثابت، لا accepts عشوائي من المتصفح).
التوافق: الحالات القديمة `wait→new`، `confirmed→confirmed`، `ready→ready`، `shipped→shipped`، `delivered→delivered`، `cancelled→cancelled`، `returned→returned`؛ يبقى `wait` مقبولاً للقراءة والكتابة القديمة حتى انتهاء التوافق.

## 6. بوابات القبول (تُشغَّل على PGlite المحلية)
| البوابة | المعيار |
|---|---|
| `node tests/acceptance-all.js` | 117/117 ناجح، 0 فاشل (المرحلة 1 لا تتراجع) |
| `node tests/m1-schema-check.js` | إضافات M1 مطبّقة، `assertSchema()` يمر، الاستعادة 1:1 في مخطط معزول |
| `node tests/m2-storefront-check.js` | سلة متعددة + تحقق خادمي من السعر/المخزون + idempotency + خصم ذري + ظهور الطلب في اللوحة + `/c/:token` |
| `node tests/m3-dashboard-check.js` | كل وحدة جديدة باختبار API + فحص عزل workspace + تباين الألوان |
| فحص أمني | لا أسرار، CSP، Origin، XSS، عزل `x-workspace-id`، `audit_logs` للإلحاق فقط |

## 7. ملكية الملفات (لتقسيم العمل على وكلاء بلا تعارض)
| الوحدة | الملفات المسموح بها فقط |
|---|---|
| القاعدة | `server/db/schema-additive.sql`, `server/db/migrate.js`, `server/db/*.js` |
| محرك المتجر | `server/routes/store.js`, `server/db/store-orders.js`, `server/pages-store.js`, `storefront/*` |
| لوحة التاجر | `order-guard/views/*.js`, `order-guard/styles.store.css`, `server/routes/merchant.js` |
| التصميم | `docs/TOKENS.json`, `order-guard/tokens.css` (مُولَّد) |
| الإنتاج | `gh-repo/` لا يُعدَّل ولا يُدفع إلا بأمر صريح بعد اختبار محلي كامل |

## 8. المراحل
- **M0** تثبيت المسودة (إصلاح `updated_at` + اختبارات `/api/products` و`/api/public-products` و`/api/analytics`).
- **M1** ترحيل إضافي للجداول (بلا تعديل مدمر).
- **M2** محرك المتجر «القلب الإبداعي»: `/s/:slug`، صفحة منتج، سلة متعددة، Checkout COD خادمي، نجاح حقيقي.
- **M3** لوحة التاجر بالدلتا (مُحمّلة بعد `app.js` دون إعادة كتابة 2156 سطراً).
- **M4** تشغيل المنصة (أدوار منفصلة، لوحة إدارة، شحن كـ adapter، حدود باقات).
- **M5** الخفة والقياس والامتثال وترقية DB قبل `2027-01-27`.
