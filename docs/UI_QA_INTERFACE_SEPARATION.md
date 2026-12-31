
## مراجعة فصل واجهات HARES

تاريخ المراجعة: 2026-12-31

### عناوين الواجهات

- `/` و`/about`: صفحة تعريف HARES ثنائية اللغة وفهرسة محركات البحث.
- `/merchant`: بوابة وواجهة مالك المتجر.
- `/team`: بوابة وواجهة الموظف/القارئ، بلا تسجيل ذاتي. بعد الدخول يوجه الخادم الواجهة إلى المسار الملائم للدور.
- `/admin`: تشغيل المنصة بواجهة مستقلة وجلسة منصة.
- `/s/:slug`: متجر الزبون. بقيت `/o/:publicKey` و`/c/:token` متاحة للتوافق.

### تعديلات

- أنشأت `site.html` بتصميم تعريفي يشرح المنصة والأدوار وسير الطلب، مع العربية والفرنسية.
- ضبطت خادم HTTP لتقديم الموقع التعريفي من الجذر، والتاجر والفريق من مسارات مستقلة، وإعادة توجيه صفحات HTML القديمة إلى المسارات الجديدة.
- أضفت SEO canonical وOpen Graph وبيانات Schema للبرنامج، وروبوتات وفهرس موقع للصفحة العامة.
- أنشأت تطبيق موظف مستقلاً في `team.html` و`server/static/team.css` و`server/static/team.js`، بهوية بحرية/سماوية وشاشة دخول بلا تسجيل ذاتي.
- يحمّل `/team` ملفات الموظف وحدها؛ ويقدم قائمة الطلبات والبحث والتصفية والتفاصيل والتواصل عبر واتساب وتأكيد الطلب أو تعذّر التأكيد ونقله إلى التجهيز. اختيار مساحة الفريق يمر عبر `x-workspace-id`، وتبقى صلاحيات الكتابة محكومة على الخادم.
- حسّنت صفحة إدارة المنصة بتدرج كحلي/أخضر بحري، بطاقات وتبويبات واستجابة للهاتف.
- وثقت خريطة الروابط والقيود في `docs/INTERFACE_MAP.md`.

### الملفات

`site.html`, `team.html`, `server/static/team.css`, `server/static/team.js`, `server/server.js`, `server/store-seo.js`, `server/routes/store.js`, `server/pages-admin.js`, `app.js`, `styles.css`, `tests/browser-local-check.js`, `tests/functional-local-smoke.js`, `tests/m3-dashboard-check.js`, `docs/INTERFACE_MAP.md`.

### التحقق

- فحوص صياغة JavaScript للخادم والتطبيق والاختبارات نجحت.
- `node build.js` نجح.
- `npm run test:local --prefix server -- --browser-check` نجح: Phase 1 ‏68/68، M3 ‏41/41، M4 ‏50/50، نسخ/استعادة، حد مشترك بين عمليتي خادم، 2FA، صلاحيات التاجر والموظف، الصفحة العامة RTL/LTR، sitemap، لوحة المنصة، رحلات المتجر والسلة والتأكيد.
- لقطات: `docs/ui-qa/public-home-ar.png`, `docs/ui-qa/public-home-fr.png`, `docs/ui-qa/platform-admin-ar.png`, `docs/ui-qa/employee-ar-dashboard.png`, `docs/ui-qa/employee-ar-mobile.png`.

### القيود

واجهة الفريق تغطي عمليات الطلب اليومية، وليست بديلاً عن واجهة المالك لإدارة الكتالوج والقوالب والإعدادات. الواجهة العامة للزبون مستقلة عبر محرك المتجر الحالي. لم يُنشر التغيير. إذا تغير النطاق، حدّث canonical داخل `site.html`، و`HARES_PUBLIC_ORIGIN` في بيئة النشر.
