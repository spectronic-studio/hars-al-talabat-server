/* فحص وتصدير ملف المتجر القديم (store.json أو نسخة JSON منه) دون طباعة المفاتيح.
   تشغيل: node scripts/export-store.js [input.json] [--out normalized.json] */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function argsOf(argv) {
  const out = { input: argv[0] || path.join(__dirname, '..', 'data', 'store.json'), out: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') out.out = argv[++i];
    else if (!argv[i].startsWith('--') && i !== 0) out.input = argv[i];
  }
  return out;
}
function inspect(raw) {
  const d = JSON.parse(raw);
  const state = d.state || d;
  if (!state || !Array.isArray(state.orders) || !state.settings) throw new Error('ليس ملف متجر صالحاً');
  const orders = state.orders;
  const tokens = new Set(orders.map(o => String(o.confirmToken || '')).filter(Boolean));
  return {
    format: d.format || d.origin || 'legacy-store.json',
    rev: d.rev ?? state.rev ?? null,
    demo: !!state.demo,
    shops: 1,
    orders: orders.length,
    uniqueIds: new Set(orders.map(o => o.id)).size,
    uniqueCodes: new Set(orders.map(o => o.code)).size,
    uniqueConfirmTokens: tokens.size,
    shopKeyLen: String(d.shopKey || '').length,
    codKeyLen: String(d.codKey || '').length,
    settingsKeys: Object.keys(state.settings),
    sha256: crypto.createHash('sha256').update(raw).digest('hex'),
    state
  };
}

if (require.main === module) {
  const a = argsOf(process.argv.slice(2));
  const raw = fs.readFileSync(a.input, 'utf8');
  const info = inspect(raw);
  console.log('ملف المتجر القديم:', a.input);
  const { state, settingsKeys, ...summary } = info;
  console.log('الملخص:', JSON.stringify({ ...summary, settingsKeysCount: settingsKeys.length }, null, 2));
  if (a.out) {
    const safe = { state: { ...state, settings: { ...state.settings } } };
    delete safe.state.settings.shopKey;
    delete safe.state.settings.codKey;
    delete safe.state.settings.shopPinHash;
    fs.mkdirSync(path.dirname(a.out), { recursive: true });
    fs.writeFileSync(a.out, JSON.stringify(safe, null, 2), 'utf8');
    console.log('نسخة طبيعية بلا مفاتيح:', a.out);
  }
}
module.exports = { inspect };
