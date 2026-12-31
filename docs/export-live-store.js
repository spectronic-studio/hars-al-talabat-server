/* تصدير نسخة كاملة من بيانات المتجر الحيّ دون الحاجة إلى Render Shell ولا تعديل الكود.
   يُنفَّذ داخل Console في صفحة https://hars-al-talabat.onrender.com فقط.
   للقراءة فقط: لا يعدّل ولا يحذف أي طلب.
   الملف الناتج يحتوي على مفتاح المتجر الخاص + العام + كل الطلبات؛ احفظه خارج Render ولا تشاركه. */
(async () => {
  const key = new URLSearchParams(location.search).get('key') || localStorage.getItem('orderguard_shop_key');
  const codKey = localStorage.getItem('orderguard_cod_key');
  if (!key) { console.error('لا يوجد مفتاح متجر في هذا المتصفح. افتح الموقع بالرابط الذي تستعمله لإدارة متجرك ثم أعد المحاولة.'); return; }
  const r = await fetch('/api/state?key=' + encodeURIComponent(key), { cache: 'no-store' });
  const d = await r.json();
  if (!r.ok || !d?.state) { console.error('فشل القراءة من الخادم:', d); return; }
  const out = {
    exportedAt: new Date().toISOString(),
    origin: location.origin,
    shopKey: key,
    codKey: codKey || null,
    rev: d.rev,
    updatedAt: d.updatedAt,
    state: d.state
  };
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'live-store-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  console.log('تم التصدير:', (d.state.orders || []).length, 'طلباً · rev =', d.rev, '· المتجر:', d.state.settings?.shopName || '—');
})();
