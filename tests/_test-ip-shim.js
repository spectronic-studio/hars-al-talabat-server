/* اختبارات فقط: يعزل حدّ المعدّلات لكل عملية اختبار بعنوان X-Forwarded-For ثابت،
   دون تعديل حدود الحماية في الخادم. يُحمَّل عبر NODE_OPTIONS=--require ./tests/_test-ip-shim.js */
const orig = globalThis.fetch;
const ip = '127.0.0.' + (20 + (process.pid % 200));
globalThis.fetch = (u, o = {}) => {
  const h = new Headers(o.headers || {});
  if (!h.has('x-forwarded-for')) h.set('x-forwarded-for', ip);
  return orig(u, { ...o, headers: h });
};
