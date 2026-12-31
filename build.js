/* يجمع index.html + styles.css + app.js في ملف واحد مستقل قابل للنشر بأي رابط */
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css  = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
const js   = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

if (/<\/style/i.test(css) || /<\/script/i.test(js)) {
  throw new Error('يحتوي الملف على وسم إغلاق داخل المحتوى');
}

const out = html
  .replace('<link rel="stylesheet" href="styles.css" />', () => `<style>\n${css}\n</style>`)
  .replace('<script src="app.js"></script>', () => `<script>\n${js}\n</script>`);

if (out.includes('href="styles.css"') || out.includes('src="app.js"')) {
  throw new Error('تعذّر تضمين كل الملفات');
}

const targets = [path.join(dir, 'hars-al-talabat.html')];
if (fs.existsSync(path.join(dir, 'server'))) targets.push(path.join(dir, 'server', 'hars-al-talabat.html'));
for (const target of targets) {
  fs.writeFileSync(target, out, 'utf8');
  console.log(`تم بناء ${target} (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB)`);
}
