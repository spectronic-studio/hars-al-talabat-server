# نقطة التوقف — HARES

## متابعة توافق النسخ الاحتياطي مع مخطط أقدم

- حدّث `scripts/backup.js` ليكتشف جداول المخطط الحالي داخل `current_schema()`، ويضمّن كل الجداول الموجودة فعلياً بدلاً من افتراض أن كل جداول أحدث إصدار مطبقة. يرفض النسخ إذا غاب `schema_migrations`.
- يحافظ ترتيب إخراج الجداول على ترتيب الاعتماديات في `db/tables.js`، ثم يضيف أي جداول إضافية مرتبة أبجدياً. أسماء الجداول تتحقق قبل إدراجها في الاستعلام.
- التحقق: `npm run build` ناجح، `npm run test:security` ناجح، و`npm run test:local` ناجح بما فيه النسخ المنطقي واختبار الاستعادة في المخطط المعزول.
- قاعدة الإنتاج قبل الترحيل كانت على إصدارين قديمين ولا تحتوي `stores`. أُخذت نسخة مشفرة محلياً من الجداول الـ15 الموجودة، ثم اجتازت `scripts/restore-check.js` على قاعدة PGlite محلية معزولة مع مطابقة 1:1 لكل الجداول؛ تشمل النسخة سجلات مستخدم ومساحة عمل وتدقيق.
- قاعدة IP المؤقتة أضيفت بموافقة المالك لعملية النسخ فقط ثم أزيلت، وتأكدت الواجهة من بقاء قاعدة الوصول القديمة وحدها. لم يجر أي اتصال كتابة أو migration على الإنتاج ولم يحدث نشر.
- الخطوة التالية هي أخذ موافقة وقت التنفيذ لفتح قاعدة IP مؤقتة جديدة خاصة بتطبيق migrations M3–M20، ثم تنفيذ `node db/migrate.js` والتحقق من M20 وإزالة القاعدة فوراً. لا تُشغّل migration قبل إعادة فتح الاتصال المصرح به.
- ملف النسخة المشفر ومفتاحه المحلي المحمي بـDPAPI موجودان خارج المستودع في مجلد مستندات HARES-production-backups؛ لا تنقل النسخة أو المفتاح إلى Git.
- التغيير المحلي غير committed؛ commit الحالي عند بدء هذا التحديث `2233f7c`.

## M19 — حساب وواجهة مالك المنصة

- دور `platform_owner` محمي عن أدوار موظفي المنصة. ينشأ محلياً عبر `npm run owner:bootstrap --prefix server` بمدخل كلمة مرور مخفي في Terminal، والبريد الافتراضي هو `spectronic.studio1@gmail.com`.
- أضيفت صفحة `/owner` لإدارة الحسابات التشغيلية، وحالة المتاجر، وصيانة/تقاعد القوالب. `/admin` يبقى لوحة التشغيل ويقبل جلسة المالك كذلك.
- حذف مساحة العمل دائم ويتطلب slug مطابقاً، مع سجل تدقيق. الصيانة والتقاعد لا يحذفان ملفات القوالب أو سجلات شراء المتاجر.
- ترحيل M19 (`server/db/schema-m19.sql`) يضيف دور المالك الوحيد وحالة دورة حياة القوالب. يجب تطبيق migration قبل تشغيل الخادم الجديد.
- دليل الإعداد والصلاحيات: `docs/PLATFORM_OWNER.md`.
- لم يُنشأ الحساب فعلياً في قاعدة بيانات نشر ولم يُطبق M19 على staging/production؛ يلزم تنفيذ الترحيل والـ bootstrap على قاعدة المنصة المقصودة.

## M18 — استحقاقات القوالب والباقات

- أضيفت 3 قوالب أساسية للخطة المجانية و9 قوالب متخصصة مميزة بعد M20، مع حماية اختيار القالب على الخادم وخيارات مميزة لتنسيق صفحات المنتج.
- يدير مسؤول المنصة أسعار القوالب وتفعيل الشراء من تبويب «القوالب المميزة». الطلب الفردي ينتظر مراجعة الدفع اليدوية وإدخال مرجع فريد. لا يوجد تكامل دفع آلي.
- أضيف `server/db/schema-m18.sql` وجداول `template_catalog` و`template_purchases` مع فهارس منع الطلبات/المراجع المكررة. تستحق المتاجر القائمة قالبها المميز الحالي عبر grant من نوع `legacy`.
- أضيفت واجهة إدارة الأسعار والطلبات في `/admin`، واستحقاقات القوالب إلى لوحة التاجر، وثلاثة تنسيقات PDP مميزة (`gallery`, `editorial`, `technical`).
- وثيقة التشغيل: `docs/TEMPLATE_SUBSCRIPTION_MODEL.md`.
- تغييرات قاعدة الاختبار المحلية المؤقتة تمنح Pro لاختبارات القوالب ثم تعيد الخطة المجانية قبل بقية الاختبارات.
- الحالة: التغييرات غير committed؛ المجلد لا يحتوي مستودع Git صالحاً. لم تطبق على الإنتاج أو staging. الخطوة التالية: اجتياز مجموعة الاختبارات المحلية و`--browser-check` ثم مراجعة الناتج النهائي.

## الحالة

نجحت اختبارات الرحلة الوظيفية المحلية والمتصفح وبناء HTML وفحص صياغة 55 ملف JavaScript. التفاصيل في [تقرير الواجهة](docs/UI_QA_PHASE1.md) و[خط الأساس](docs/PHASE1_LOCAL_BASELINE.md).

عُولجت نصوص لوحة المتجر بالفرنسية وترجمة واجهة المتجر والسلة والتأكيد والتتبع، وتحسين شريط الهاتف ورسائل نجاح الحفظ. اختُبر التسجيل وإنشاء المتجر والمنتج وإتمام الطلب وتأكيده وظهوره في اللوحة.

## حدود الاعتماد

لم تُختبر بيئة الإنتاج أو الأحمال أو جميع شاشات التطبيق. لم تُعتمد Phase 1 بالكامل، وتبقى المراجعة الأمنية لدى مختص وترتيبات الاستعادة في بيئة التشغيل من مسؤوليات الاعتماد.

## الخطوة التالية

بعد اعتماد المرحلة الأولى، يبدأ البناء التدريجي وفق `docs/FINAL_PRODUCT_ROADMAP.md` مع الحفاظ على رحلة البيع الحالية. لا توجد تعديلات على بيانات الإنتاج.

## بناء القوالب

أضيفت ثلاثة قوالب فعلية قابلة للاختيار من لوحة المتجر مع حفظ التصميم والألوان وترتيب الأقسام. التفاصيل في [دليل القوالب](docs/STORE_TEMPLATES.md). نجح اختبار الرحلة المحلية واختيار القالب وحفظه وعرضه بأربعة مقاسات. لقطات المحرر والبوتيك في `docs/ui-qa/`.

## إعادة التشغيل

من مجلد المشروع شغّل `node build.js` ثم `node tests/functional-local-smoke.js --browser-check`.

## Phase 3 — الكتالوج

اكتملت وظائف الكتالوج المحلية الموضحة في [دليل المرحلة الثالثة](docs/PHASE3_CATALOG.md). أضيف ترحيل M6 ويجب تطبيقه قبل تشغيل النسخة الجديدة. نجحت اختبارات الرحلة والمتصفح محلياً. التخزين الحالي للصور في قاعدة البيانات، وتبقى دراسة التخزين الخارجي واختبارات الأحمال عند تجهيز الإنتاج.

## Phase 4 — رحلة البيع

اكتملت رحلة الدفع عند الاستلام محلياً، بما فيها تحديث السلة وعرض التوصيل ومراجعة الإجمالي قبل تسجيل الطلب. نجحت اختبارات الرحلة والمتصفح. التفاصيل في [تقرير المرحلة الرابعة](docs/PHASE4_CHECKOUT_REPORT.md). الخطوة التالية Phase 5 للتأكيد والشحن وتتبع التوصيل.

## Phase 5 — التأكيد والتوصيل

اكتملت دورة الشحن اليدوي والمحاكاة والتتبع محلياً ونجحت اختبارات الرحلة والمتصفح. يلزم تطبيق M7 عبر `node db/migrate.js` من مجلد `server`. يبقى تكامل شركة التوصيل الحي معلقاً على الوثائق الرسمية وحساب اختبار. التفاصيل في [تقرير المرحلة الخامسة](docs/PHASE5_FULFILLMENT_REPORT.md).

## Phase 6 — التحليلات والتسويق

اكتملت التقارير والحملات وأكواد الخصم محلياً ونجحت اختبارات الرحلة والمتصفح. يلزم تطبيق M8 باستخدام node db/migrate.js من مجلد server قبل التشغيل. التفاصيل في [تقرير المرحلة السادسة](docs/PHASE6_ANALYTICS_MARKETING.md).

## Phase 7 — الاشتراكات والباقات

اكتملت دورة الاشتراك اليدوية وحدود الخطط محلياً. نجحت اختبارات الرحلة والمتصفح والنسخ والاستعادة. يلزم تطبيق M9 عبر node db/migrate.js من مجلد server. تفاصيل التشغيل والافتراضات في [تقرير المرحلة السابعة](docs/PHASE7_SUBSCRIPTIONS.md).

## HARES 2.0 — دفعة التنفيذ الأولى

أضيف النشر التلقائي بمسار المنصة وأساس SEO وبداية مركز التأكيد. نجحت اختبارات الرحلة والمتصفح محلياً. يلزم ترحيل M10 وضبط HARES_PUBLIC_ORIGIN عند النشر. لم يتم النشر على الإنتاج. التفاصيل والمهام المتبقية في docs/HARES_2_EXECUTION_01.md.


## HARES 2.0 — استيراد الطلبات

أضيف استيراد النصوص ومعاينة السطور وتأكيدها، ونجحت اختبارات الرحلة والمتصفح محلياً. التفاصيل والحدود في docs/HARES_2_EXECUTION_02.md. الخطوة التالية تكامل شركة التوصيل عند توفر وثائقها وحساب اختبار.


## HARES 2.0 — مطابقة التوصيل ومؤشرات الطلبات

أضيف تسجيل المطابقة اليدوية للتحصيل وملخص الحالات وتاريخ الهاتف داخل المتجر. نجحت الاختبارات المحلية. التفاصيل في docs/HARES_2_EXECUTION_03.md. الربط الحي مع Yalidine ينتظر وثائق رسمية وحساب اختبار.


## HARES 2.0 — بيانات ربط التاجر

أضيف حفظ مفاتيح شركة التوصيل مشفرة لكل مساحة عمل، وحصر الكتابة بالمالك، وفصل الحساب. أضيف M12 وتحديث النسخ والاستعادة. نجح اختبار محلي شامل. قبل النشر يلزم تطبيق M12 وضبط HARES_CONNECTION_KEY في إعداد أسرار البيئة مع نسخة محفوظة مستقلة منه. لا يوجد تفعيل خارجي أو DNS بعد. التقرير docs/HARES_2_EXECUTION_04.md. لم يُنشر العمل. تعذر فحص Git لعدم وجود مستودع في المسار الحالي.


## HARES 2.0 — ربط ذاتي ومفاتيح التوصيل

أضيف واجهة إدارة ربط لكل مساحة عمل، وتخزين بيانات Yalidine مشفرة AES-256-GCM، وقيود المالك وسجل تدقيق بلا أسرار. أضيف M11 وM12. نجح build واختبار الرحلة والمتصفح مع التحقق من عزل المستأجرين والصلاحيات والنسخ والاستعادة. يلزم ضبط HARES_CONNECTION_KEY وتطبيق M12 قبل نشر هذا الإصدار. الاتصال الفعلي بالناقل وربط DNS/TLS ما زالا غير مفعلين. لم يتم النشر. التقرير docs/HARES_2_EXECUTION_04.md. تعذر تنظيف مجلد اختبار مؤقت بسبب منع الوصول إلى ملف Crashpad، وتعذر فحص Git لأن المستودع غير موجود في المسار.

## HARES 2.0 — إدارة الاشتراكات وتقارير الحملات (آخر تحديث)

أضيفت مؤشرات إدارة المنصة، وطلبات الاشتراك، وبلاغات المتاجر التي يستطيع العميل إرسالها والتاجر الرد عليها ومسؤول المنصة إيقاف نشرها مؤقتاً بسبب موثق. اكتملت كذلك صفحات هبوط الحملات، كلفة الحملة، واستعادة نسخ تصميم المتجر (التفاصيل في `docs/HARES_2_EXECUTION_05.md`). نجح `node build.js` و`node tests/functional-local-smoke.js --browser-check`؛ Phase 1: 67/67، M4: 42/42، مع النسخ والاستعادة وواجهات RTL/LTR واختبار واجهة البلاغ. عُزل عنوان اختبار المتصفح عن rate-limit الخاص ببقية الاختبارات المحلية بعد اكتشاف أن تجميع طلبات localhost كان يسبب 429 في رحلة الدفع. يلزم نشر مدروس وتطبيق M13–M16 بعد نسخة احتياطية مشفرة واختبار استعادة. تكامل DNS/TLS والناقل ما زال ينتظر بيئة DNS ومرجع API وحساب اختبار رسمي. لا يوجد مستودع Git في المسار الحالي.

## استكمال أساس الأمان والنسخ (آخر تحديث)

أصبحت نسخ `server/scripts/backup.js` مشفرة AES-256-GCM وتتطلب مفتاحاً مستقلاً `HARES_BACKUP_KEY` من 32 بايت بصيغة hex، وتُكتب ذرياً دون استبدال ملف سابق. أضيف `npm run backup:scheduled` كهدف لجدولة الاستضافة و`npm run release:preflight` لفحص قراءة فقط قبل الإصدار. نجح preflight على قاعدة محلية مرحّلة حتى M16 وفشل مغلقاً عند إعدادات ناقصة. لا تضع المفتاح مع ملف النسخة أو داخل قاعدة البيانات. جرى كذلك جعل تحديث/حذف عضويات workspace معاملات متسلسلة، وإضافة M16 لبلاغات المتاجر. اختبارات آخر تشغيل: Phase 1 (67/67)، M4 (42/42)، التشفير والاستعادة، والرحلة المرئية بما فيها واجهة البلاغ ورد التاجر. اضبط مفتاح النسخ وجدولة المهمة فعلياً في الاستضافة؛ لم تُطبق migrations على الإنتاج ولم يحدث نشر. انظر `docs/OPERATIONS_BACKUP_RELEASE.md`.

## متابعة البناء الداخلي — آخر تحديث

- أضيف مصدر IP موثوق مضبوط صراحةً، حُميت صفحتا المنتجات والمتجر القديمتان من HTML المخزّن، أُعيد فحص رتبة العضوية عند تبديل مساحة العمل في API المنتجات، وفُعّل التحقق من شهادات TLS لقاعدة البيانات. تغطي ذلك اختبارات أمن وعزل جديدة.
- أضيف `npm run retention`؛ المهمة تحترم `PGSCHEMA` عبر `SET search_path` صريحاً، وتُبقي audit وinventory وmetrics. أضيف اختبار مخطط مؤقت لهذا السلوك.
- أضيف `npm run test:local` و`npm run test:security` وworkflow محلي في `.github/workflows/ci.yml`. لم يُشغّل workflow على مستودع بعيد لعدم وجود Git في المسار.
- آخر تحقق بعد التغيير: بناء HTML ناجح، رحلة محلية ناجحة، Phase 1 (67/67)، M3 (40/40)، M4 (42/42)، النسخ والاستعادة. فحص صياغة 77 ملف JavaScript ناجح.
- بقيت أعمال داخلية موثقة في `docs/INTERNAL_BUILD_STATUS.md`: تقوية CSP وإزالة inline تدريجياً، rate limiting مشترك، 2FA واسترداد الحساب، سياسة احتفاظ معتمدة، وتشغيل CI/staging فعلي. لم ننفذ ربط DNS أو الناقل أو الدفع التلقائي.
- فحص `npm audit` محجوب بسبب تعذر الوصول إلى سجل npm؛ لم تُدّعَ سلامة الاعتماديات من النشرات الحالية. لا نشر ولا ترحيل إنتاج في هذه الدفعة.

## تجديد لوحة التحكم والبناء المحلي

- أضيفت مقدمة رئيسية جديدة للوحة التاجر في `app.js` و`styles.css`: اسم المتجر وحالة التأكيد مأخوذان من البيانات الحقيقية، اختصارات للطلبات والتأكيد، ورسم درع بطبقات عمق بسيطة. لها تخطيط هاتف وRTL/LTR وتستجيب لتفضيل تقليل الحركة.
- أعاد `node build.js` توليد `hars-al-talabat.html` و`server/hars-al-talabat.html`.
- تم التحقق عبر `node tests/functional-local-smoke.js --browser-check`: Phase 1 (67/67)، M3 (40/40)، M4 (42/42)، الاحتفاظ، النسخ والاستعادة، المتصفح، القوالب، والطلب حتى تأكيده. اللقطات الحالية: `docs/ui-qa/desktop-ar.png` و`docs/ui-qa/mobile-ar-dashboard.png`.
- ما زال البناء الداخلي غير مكتمل: أعمال CSP و2FA واسترداد الحساب وrate limit المشترك وبيئة staging موثقة في `docs/INTERNAL_BUILD_STATUS.md`. لم ننشر ولم نطبّق migrations على الإنتاج.

## M17 — CSP و2FA وحدود الطلبات المشتركة

- الهدف: تقوية CSP، إضافة تحقق TOTP واسترداد العامل الثاني، وجعل rate limits مشتركة بين نسخ الخادم. CI وstaging الخارجيان يحتاجان اتصالاً ومستودعاً وبيانات بيئة غير موجودة في مجلد العمل الحالي.
- الملفات الأساسية: `server/middleware.js`, `server/security/totp.js`, `server/security/account-security.js`, `server/routes/auth.js`, `server/routes/platform.js`, `server/pages-admin.js`, `server/db/schema-m17.sql`, `server/db/migrate.js`, `server/scripts/retention.js`, `server/scripts/restore-check.js`, `tests/account-security-check.js`, `tests/totp-check.js`, `tests/functional-local-smoke.js`, `tests/m4-platform-check.js`.
- CSP يضيف nonce عشوائياً لكل HTML response ويزيل `unsafe-inline` من `script-src`. `style-src 'unsafe-inline'` باقٍ لأن واجهات المشروع تحوي أنماطاً مضمنة؛ انقلها قبل تشديدها.
- 2FA يستخدم TOTP مع سر مشفر AES-256-GCM عبر `HARES_CONNECTION_KEY`، ورموز استرداد أحادية الاستخدام، وتأكيد كلمة المرور عند الإعداد أو الإيقاف، وإبطال الجلسات وتسجيل أحداث التدقيق. رموز الاسترداد تعالج فقد تطبيق المصادقة؛ استعادة كلمة المرور تحتاج قناة بريد أو SMS موثقة وغير مهيأة حالياً.
- أضيف تغيير كلمة مرور للتاجر ومسؤول المنصة عبر `server/security/password.js`: كلمة المرور الحالية مطلوبة، والحد الأدنى 12 محرفاً، ثم تُلغى كل الجلسات ويسجل الحدث. لا يوجد حتى الآن reset للمنسي عبر بريد/SMS.
- M17 يضيف `account_security` و`rate_limit_windows`. تنظف مهمة retention النوافذ المنتهية ومواد إعداد TOTP المؤقتة التي تجاوزت صلاحيتها. فشل PostgreSQL يؤدي إلى رفض المسارات المحددة بدلاً من تعطيل الحد.
- الاختبارات: `node build.js`; `npm run test:security --prefix server`; `npm run test:local --prefix server -- --browser-check`. آخر تشغيل نجح في Phase 1 (68/68)، M3 (40/40)، M4 (50/50)، فحوص TOTP/2FA وتغيير كلمة المرور، النسخ والاستعادة، وحد 90/91 طلباً عبر خادمين مستقلين، وفحص المتصفح RTL/LTR والهاتف والتجارة.
- لم تُشغّل CI على GitHub ولم يُنشر إلى staging أو production. لا يوجد `.git` أو remote في `C:\Users\Drache shop\Desktop\project`، ولا توجد أسرار أو عنوان staging في البيئة. لا توجد تغييرات على قاعدة الإنتاج.
- الحالة: تغييرات غير committed؛ لا يمكن تسجيل commit hash دون مستودع Git. الخطوة التالية خارج هذا workspace: إتاحة checkout مربوط بالمستودع ثم دفع التغييرات لتشغيل GitHub Actions، وتوفير قاعدة وخدمة staging مستقلة وبياناتهما لتطبيق M17 والتحقق من preflight والنشر إليها. لا تنشر إلى الإنتاج ضمن هذه الخطوة.


## تحديث التصميم — واجهة التاجر

- طُبّق نظام ألوان HARES أخضر بحري/نعناعي على لوحة التاجر، مع أسطح محايدة ووضع داكن محفوظ محلياً.
- أضيفت انتقالات هادئة مع دعم `prefers-reduced-motion`، وتحسين حالات التركيز وتباين الأسطح والحقول.
- راجع اللقطات في `docs/ui-qa/desktop-ar.png`, `docs/ui-qa/desktop-ar-dark.png`, و`docs/ui-qa/mobile-ar-dashboard.png`.
- تحقق البناء والرحلة المحلية بعد آخر تعديل: Phase 1 (68/68)، M3 (40/40)، M4 (50/50)، وفحوص الأمان والنسخ والاستعادة والواجهة والتجارة. لم يتم النشر.

## فصل الواجهات والصفحة العامة

- `site.html` هي الصفحة الرئيسية التعريفية؛ يقدم الخادم هذه الصفحة في `/` و`/about`، بينما انتقلت لوحة التاجر إلى `/merchant` ومدخل الفريق إلى `/team`.
- لوحة المنصة `/admin` مستقلة بجلستها وتصميمها، وتستمر واجهة الزبون على `/s/:slug` وروابط `/o/` و`/c/` القديمة.
- ميّزت مساحة الموظف بصرياً، وربطت الأقسام المرئية بالدور وصلاحيات `orders:write` و`settings:write`. الخادم يبقى نقطة فرض الصلاحيات.
- أضيفت خريطة الموقع العامة وSEO للصفحة الرئيسية؛ عند استخدام نطاق غير الحالي يجب تحديث canonical و`HARES_PUBLIC_ORIGIN`.
- نتائج التحقق: Phase 1 ‏68/68، M3 ‏41/41، M4 ‏50/50، اختبار RTL/LTR والتجاوب والصفحة العامة وإدارة المنصة ودخول الموظف، بالإضافة إلى رحلة المتجر والطلب والتأكيد.
- لم يحدث نشر.

## واجهة فريق مستقلة — آخر تحديث

- فصلت `/team` إلى صفحة دخول وتطبيق مستقلين في `team.html` و`server/static/team.css` و`server/static/team.js`؛ لم تعد تحمّل حزمة لوحة التاجر. سجّلت ملفات الأصول والمسار في `server/server.js`.
- واجهة الفريق تدعم اختيار عضوية الموظف، عرض وبحث وتصفية الطلبات، تفاصيل الطلب، فتح واتساب وتسجيل التواصل، تأكيد الطلب أو تسجيل تعذّر تأكيده، ونقل المؤكد إلى التجهيز. القارئ لا يرى أزرار التغيير، وAPI تظل تفرض الصلاحية فعلياً.
- حدّثت اختبار المتصفح ليغطي شاشة دخول الفريق المنفصلة، وتسجيل الدخول كموظف، تأكيد طلب حقيقي في قاعدة الاختبار، ودخول قارئ مع التحقق من إخفاء أفعال التغيير. أضيفت لقطتا `docs/ui-qa/employee-ar-dashboard.png` و`docs/ui-qa/employee-ar-mobile.png`.
- التحقق: `node --check` لملفات JS المعدلة، و`npm run test:local --prefix server -- --browser-check` نجح بكود خروج 0. Phase 1 ‏68/68، M3 ‏41/41، M4 ‏50/50، ونجحت رحلات القوالب والتجارة والنسخ/الاستعادة و2FA وحد الطلبات بين عمليتي خادم والمتصفح، ومنها فصل الفريق والقراءة فقط.
- لم يحدث نشر. يبقى نطاق الفريق مركزاً على العمليات اليومية للطلبات؛ إدارة القوالب والمنتجات والاشتراكات تبقى لدى المالك في `/merchant`.

## محاكاة عزل المتاجر والقوالب — آخر تحديث

- وسّعت `tests/browser-local-check.js` لإنشاء عشرة مستخدمين ومساحات عمل ومتاجر منفصلة على قاعدة PGlite المؤقتة، ولكل متجر قالب ومنتج فريدان.
- تحققت من ظهور بيانات كل متجر وحدها، نجاح قراءة منتجه من API ورفض منتج متجر آخر بـ404، CSP nonce، وعمل صفحة المتجر وصفحة المنتج في Edge على 1280 و390px بلا تجاوز أفقي. نجحت القوالب العشرة: editorial, atelier, catalog, runway, beauty, tech, artisan, heritage, pro, electro؛ واختبرت `digital-workspace` بتبديل قالب متجر الاختبار الأول بعد الدورة.
- التحقق الكامل `npm run test:local --prefix server -- --browser-check` انتهى بكود خروج 0: Phase 1 68/68، M3 41/41، M4 50/50، الأمن والنسخ/الاستعادة، وواجهات المتصفح بما فيها عزل المتاجر والقوالب.
- تقرير الأدلة والحدود: `docs/MULTISTORE_TEMPLATE_SIMULATION.md`. لقطات القوالب: `docs/ui-qa/multi-store-<template>.png`، بما فيها `multi-store-digital-workspace.png`.
- هذا اختبار محلي معزول فقط؛ لا نشر أو اتصال بقاعدة الإنتاج.
# SOOS direction follow-up — M20 and owner reports

## Goal and acceptance
- Surface store abuse reports in the dedicated platform-owner area and provide owner-only review actions.
- Add a purpose-built children's storefront template without changing the shared commerce engine or existing template entitlements.
- Keep schema change additive and make the backup restore check understand the new migration.

## Files changed
- `server/pages-owner-reports.js`, `server/pages-owner.js`, `server/server.js`: dedicated `/owner/reports` route and responsive RTL review UI using existing platform report APIs.
- `server/db/schema-m20.sql`, `server/db/migrate.js`, `server/db/store-data.js`, `server/db/template-access.js`, `server/server.js`, `server/scripts/bootstrap-platform-owner.js`: M20 registration and `playroom-kids` template allowlisting.
- `server/storefront-scenes.js`, `server/storefront-artwork.js`, `server/static/store-scenes.css`: original children's hero, product composition, illustration, and responsive styling.
- `server/scripts/restore-check.js`: applies M20 in isolated restore verification.
- `tests/platform-owner-page-check.js`, `tests/m4-platform-check.js`, `tests/functional-local-smoke.js`, `tests/browser-local-check.js`: report and template coverage.
- `docs/STORE_TEMPLATES.md`: added template description.

## Verification
- `npm run test:local --prefix server`: passed after M20, including Phase 1 (68/68), M3 (41/41), M4 (62/62), migration repeat, backup restore, shared rate limiting, the owner reports page/API, and twelve template render/layout-style checks.
- `npm run test:security --prefix server`: passed (password hashing, TOTP, IP trust, backup encryption and release preflight checks).
- `node --check` passed for changed server, migration, dashboard and test JavaScript.
- Browser suite was attempted multiple times and stops at its merchant navigation setup waiting for `#hares-store-panel [data-hp-tab]`; error state shows the store-setup/PIN/tour surface. It does not reach template viewport tests, so browser visual verification remains incomplete.

## Risks / next step
- No production database was changed and no deployment occurred. M20 must be applied through the normal reviewed migration process before serving `playroom-kids` in any deployed environment.
- Git metadata is unavailable in this workspace; changes are uncommitted and have no commit hash.
- Finish browser verification and inspect the final diff/status when a Git checkout becomes available.

## Visual refresh — public HARES site and storefront themes

### Goal and files changed
- Added per-template default palettes and a restrained depth/interaction layer to the twelve storefront families in `static/store-scenes.css`. Explicit merchant colors still override defaults, tracked through `data-default-theme` in `pages-store.js`.
- Refined the visual language and responsive navigation of the public page in `site.html`; the mobile menu is keyboard labelled and updates `aria-expanded`.
- Expanded `tests/browser-local-check.js` to exercise isolated template entitlements and all twelve store/product pages before the unrelated merchant dashboard setup, including responsive overflow and unique palette checks.
- Refreshed public and template screenshots in `docs/ui-qa/public-home-{ar,fr,mobile}.png`, `docs/ui-qa/multi-store-*.png`, and `docs/ui-qa/templates-contact-sheet.png`.

### Verification
- `npm run build`: passed.
- `npm run test:local`: passed, including Phase 1 68/68, M3 41/41, M4 62/62, security primitives, backup/restore and shared rate limiting.
- `$env:HARES_BROWSER_VISUAL_ONLY='1'; npm run test:local -- --browser-check`: passed. It includes Phase 1 (68/68), M3 (41/41), M4 (62/62), security primitives, backup/restore, shared rate limit, public Arabic/French page checks, responsive menu interactions, eleven isolated workspaces, all twelve store and product pages at 1280px, 390px and 320px, and unique default palettes.
- Measured primary/button foreground contrast for the twelve defaults: minimum 5.19:1. `git diff --check`, `node --check pages-store.js`, `node --check tests/browser-local-check.js`, and `npm run build`: passed.
- The full browser suite without `HARES_BROWSER_VISUAL_ONLY=1` still stops later in merchant dashboard navigation at `#hares-store-panel [data-hp-tab]`; the visual-only path exits after the public site and storefront checks pass.

### Risks and next step
- No deployment or production database operation was performed. Changes are local and uncommitted.

## Render release blocker — 2026-12-31

- Commits `5899396` and `6e2c272` reached Render, but their deploys failed before serving the new version.
- The `6e2c272` log confirms the PostgreSQL TLS issue was passed; startup now fails because migration `2026-12-30-m6-catalog` is absent from the connected database (`assertM6Schema`).
- Local TLS handling keeps encrypted connections, permits unverified certificates only for Render private Postgres hosts, and verifies ordinary/local and public Render hosts.
- `db/migrate.js` now uses `MIGRATION_DATABASE_URL` only when run as the migration CLI; importing it in the web server retains the least-privilege `DATABASE_URL`.
- `npm run test:security` passed; targeted `npm run test:local -- --browser-check` passed including M20 migration repeat, acceptance, tenant isolation, and all twelve template browser layouts at 1280/390/320px.
- No production database migration was run and no recent backup was verified from this workspace.
- Next: create/verify an encrypted production backup, run `MIGRATION_DATABASE_URL=<owner URL> npm run migrate` once using the database owner connection and the production `PGSCHEMA`, then trigger a deploy of the latest `main` commit and verify `/api/health` plus the new public/storefront responses.

## Free hosted migration path — 2027-01-01

- Added `.github/workflows/production-database-migrate.yml`, a manual GitHub Actions path for encrypted backup, isolated restore verification, migration, and M20 verification. It requires an explicit `apply_migrations=true` dispatch, limits token permissions to read-only source checkout, and retains only the encrypted backup artifact for seven days.
- Updated backup and restore-check scripts to use the shared Render-aware TLS options. The migration CLI already consumes `MIGRATION_DATABASE_URL` and the ordinary app still uses its least-privilege `DATABASE_URL`.
- `npm run test:security` passed. `npm run test:local` passed, including fresh/repeat M20 migration, local commerce, tenant isolation, platform owner functions, backup/restore, and shared rate-limit coverage. `git diff --check` passed.
- Current checkout is the linked GitHub repository. GitHub Actions repository secret `MIGRATION_DATABASE_URL` was created, but the attempted replacement with Render's copied external URL triggered GitHub's email identity confirmation. The existing value is not verified and must not be used for migration. `HARES_BACKUP_KEY` is not yet configured. Do not dispatch the migration workflow until both secrets are saved and verified.
- The workflow was not dispatched: GitHub required account email re-verification before its repository secrets could be corrected. Production work was completed directly from the workstation instead, using the reviewed migration CLI. See the verified outcome below.

## Production migration and Render deployment — 2027-01-01

- Created an encrypted pre-migration production backup with the existing DPAPI-protected backup key. Restore verification matched all 15 backed-up tables, including 453 audit rows.
- Applied production migrations through M20 (`2027-01-05-m20-kids-template`) using the migration database connection and Render TLS helper. Queried the migration registry afterward and confirmed M20.
- Deployed GitHub `main` commit `49e39352f6c559ac0a44457dc19d427b95d8075e` to Render. Render reported a successful live deploy; `https://hars-al-talabat.onrender.com/api/health` returned `ok: true` with PostgreSQL storage.
- Removed the temporary workstation IP `41.105.40.56/32` from the database-specific inbound rules after migration. The page now lists only the pre-existing `41.105.149.120/32` rule. Workspace-level inbound access remains broader and should be reviewed separately in Render.
- Verification before production operation: GitHub hosted CI passed; `npm run test:security`, `npm run test:local`, and `npm run build` passed. The GitHub manual workflow remains unconfigured for use because its secret replacement was blocked by GitHub email verification; it was not dispatched.
- Security follow-up completed: the Render external database URL had been exposed in a browser automation result. The owner rotated credentials and reported deleting the old credential. After that deletion, the live health endpoint still returned `ok: true` with PostgreSQL storage, confirming the application remained connected. Do not reuse or publish the exposed URL.

## Live URL verification and deployment recovery — 2027-01-01

- Live checks returned HTTP 200 for `/`, `/about`, `/merchant`, `/team`, `/admin`, `/owner`, and `/owner/reports`; the health endpoint returned PostgreSQL-backed `ok: true`. Storefronts require an actual published store slug at `/s/:slug`.
- `/sitemap.xml` returned 503 with `public origin not configured`. `store-seo.js` now uses validated `HARES_PUBLIC_ORIGIN`, then Render's `RENDER_EXTERNAL_URL` as a fallback, so deployments on Render produce absolute SEO and sitemap URLs without a manual custom-domain setting.
- Added `tests/store-seo-origin-check.js` for explicit-origin precedence, Render fallback, and invalid explicit-origin fallback. `npm run test:security`, `npm run test:local`, `npm run build`, and `git diff --check` passed locally.
- Render's most recent deploy for `e64ab88` failed at startup because `DATABASE_URL` was absent. Dashboard inspection showed the current variable name was malformed (`DATABASE_URL` was concatenated with database-name text); the last successful deployment remains `49e3935`. No Render environment change was saved during this follow-up.
- Security follow-up required before the next deployment: the application-role database URL appeared in a browser accessibility result during this inspection. Treat that app-role password as exposed. The owner must rotate that app-role password, set the fresh internal URL under the exact `DATABASE_URL` key in Render, and then deploy the latest `main`. Do not enter or repeat that secret in chat or agent output. After owner action, verify startup, `/api/health`, and `/sitemap.xml`.
