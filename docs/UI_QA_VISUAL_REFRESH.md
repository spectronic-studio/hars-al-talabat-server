# HARES — مراجعة تحديث التصميم

التاريخ: 2026-12-31

## اتجاه التصميم

جمعت لوحة التاجر بين مساحة عمل هادئة وواضحة، تنقل جانبي داكن قابل للطي، وأفعال رئيسية بارزة. استُلهمت هذه المبادئ من إعادة تنظيم Shopify Admin ومن إعداد سلة المرشد للتصميم؛ التطبيق النهائي يستخدم رموز وألوان HARES الخاصة ولا ينسخ واجهة أي منصة.

المراجع: [Shopify Admin refresh](https://changelog.shopify.com/posts/see-the-shopify-admin-s-new-look)، [Salla guided store design](https://help.salla.sa/article/تصميم-متجرك-بخطوات-مرشدة-wizard/x1ekticd98qayilujgns1nia)، [Salla interactive design editor](https://help.salla.sa/article/صمم-متجرك-بكل-حواسك-بأسلوب-تفاعلي/acr9nvtaygh1im3cd72e19fx).

## ما تغيّر

- توحيد ألوان واجهة التاجر: خلفية محايدة، أسطح بيضاء، أخضر بحري للأفعال، نعناعي للتأكيد، وألوان حالات واضحة.
- إضافة وضع داكن متناسق محفوظ على المتصفح مع زر تبديل وتسميات وصول مناسبة.
- تحسين التدرجات والإضاءة في بطاقة الترحيب، وإضافة حركة خفيفة للبطاقات.
- عرض مؤشرات الأداء قبل الإضافة السريعة لتحسين التسلسل البصري.
- ضبط بطاقة الإضافة السريعة ومدخلاتها للوضع الداكن بعد مراجعة اللقطة.
- إضافة حلقات تركيز مرئية ودعم تقليل الحركة حسب إعداد الجهاز.
- تحديث الرموز والتصميم المولّد والملفات المجمعة.

## الملفات الأساسية

`styles.css`, `index.html`, `app.js`, `docs/TOKENS.json`, `tokens.css`, `server/static/tokens.css`, `hars-al-talabat.html`, `server/hars-al-talabat.html`, `tests/browser-local-check.js`.

## التحقق

- `node build.js` — ناجح.
- `node --check app.js` و`node --check tests/browser-local-check.js` — ناجحان.
- `npm run test:local --prefix server -- --browser-check` — ناجح بالكامل: Phase 1 68/68، M3 40/40، M4 50/50، النسخ والاستعادة، حد PostgreSQL المشترك عبر خادمين (90 طلباً ناجحاً ثم 91 مرفوض)، TOTP وكلمات المرور، RTL/LTR، العرض المتجاوب، القوالب والطلب والتأكيد.
- لقطات الواجهة: `docs/ui-qa/desktop-ar.png`, `docs/ui-qa/desktop-ar-dark.png`, `docs/ui-qa/desktop-fr-merchant.png`, `docs/ui-qa/mobile-ar-dashboard.png`.

## حدود النتيجة

هذه مراجعة وتعديلات محلية. لم يُنشر التغيير، ولم تُشغّل CI على مستودع بعيد أو staging، ولم يُختبر على بيانات إنتاجية.
