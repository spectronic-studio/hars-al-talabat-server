/*
 * حارس الطلبات — خادم التأكيد الخفيف
 * Node.js بدون اعتماديات خارجية: يخزّن الطلبات ويقدّم صفحة تأكيد للزبون،
 * فإذا ضغط الزبون «أكّد» ينتقل الطلب تلقائياً إلى طابور البائع المؤكّد.
 *
 * التشغيل: node server.js  (المنفذ الافتراضي 8787، أو PORT من البيئة)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
// DATA_DIR صريح عند ربط قرص دائم (Render Persistent Disk: /var/data)؛ افتراضياً مجلد data المحلي
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const APP_CANDIDATES = [
  path.join(__dirname, '..', 'hars-al-talabat.html'),
  path.join(__dirname, 'hars-al-talabat.html'),
  path.join(__dirname, 'index.html')
];
const APP_FILE = APP_CANDIDATES.find(p => fs.existsSync(p)) || APP_CANDIDATES[0];

fs.mkdirSync(DATA_DIR, { recursive: true });
let store = { workspaces: {} };
try {
  store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (!store || typeof store !== 'object' || !store.workspaces) store = { workspaces: {} };
} catch (_) {}

let writeChain = Promise.resolve();
let lastSnapshotAt = 0;
try {
  const bdir = path.join(DATA_DIR, 'backups');
  if (fs.existsSync(bdir)) {
    const files = fs.readdirSync(bdir).filter(f => f.endsWith('.json'));
    if (files.length) lastSnapshotAt = Math.max(...files.map(f => fs.statSync(path.join(bdir, f)).mtimeMs));
  }
} catch (_) {}
function maybeSnapshot() {
  if (!Object.keys(store.workspaces || {}).length) return;
  if (Date.now() - lastSnapshotAt < 20 * 3600 * 1000) return;
  lastSnapshotAt = Date.now();
  try {
    const bdir = path.join(DATA_DIR, 'backups');
    fs.mkdirSync(bdir, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    fs.copyFileSync(DATA_FILE, path.join(bdir, `store-${stamp}.json`));
    const files = fs.readdirSync(bdir).filter(f => f.startsWith('store-') && f.endsWith('.json')).sort();
    while (files.length > 14) fs.unlinkSync(path.join(bdir, files.shift()));
  } catch (err) { console.error('snapshot error:', err.message); }
}
function persist() {
  writeChain = writeChain.then(() => {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
    maybeSnapshot();
  }).catch(err => console.error('persist error:', err.message));
  return writeChain;
}

/* حماية من الإغراق: حد طلبات للنقاط العامة (طلب COD وتأكيد الزبون) لكل IP */
/* لا نثق بأول قيمة في X-Forwarded-For لأنها قابلة للتزوير من العميل:
   Cloudflare يضع CF-Connecting-IP، وRender يلحق عنوان العميل بآخر X-Forwarded-For. */
function clientIp(req) {
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cf) return cf;
  const real = String(req.headers['x-real-ip'] || '').trim();
  if (real) return real;
  const hops = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (hops.length) return hops[hops.length - 1];
  return String(req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}
const rateHits = new Map();
function rateLimited(req, max = 12, windowMs = 60000) {
  const ip = clientIp(req);
  const now = Date.now();
  const arr = (rateHits.get(ip) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { rateHits.set(ip, arr); return true; }
  arr.push(now);
  rateHits.set(ip, arr);
  if (rateHits.size > 5000) rateHits.clear();
  return false;
}

/* سياسة أمان محتوى متوافقة مع الحزمة المفردة (inline bundle)؛ تمنع تحميل سكربتات/أنماط خارجية والتضمين */
const CSP = "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const SEC_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': CSP
};

function json(res, code, obj, extra = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    ...SEC_HEADERS,
    ...extra
  });
  res.end(body);
}
function html(res, code, body) {
  res.writeHead(code, {
    'Content-Type': 'text/html; charset=utf-8',
    ...SEC_HEADERS
  });
  res.end(body);
}
function readBody(req, limit = 3 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const chunks = [];
    req.on('data', c => {
      n += c.length;
      if (n > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (_) { reject(new Error('invalid json')); }
    });
    req.on('error', reject);
  });
}
function validKey(k) { return typeof k === 'string' && /^[A-Za-z0-9_-]{12,64}$/.test(k); }
function ensureTokens(state) {
  if (!state || !Array.isArray(state.orders)) return;
  for (const o of state.orders) {
    if (typeof o !== 'object' || !o) continue;
    if (!o.confirmToken || !/^[a-f0-9]{24,64}$/.test(o.confirmToken)) {
      o.confirmToken = crypto.randomBytes(16).toString('hex');
    }
  }
}
function findByToken(token) {
  for (const [key, ws] of Object.entries(store.workspaces)) {
    const order = (ws.state?.orders || []).find(o => o.confirmToken === token);
    if (order) return { key, ws, order };
  }
  return null;
}

const WILAYA_NAMES = ['أدرار','الشلف','الأغواط','أم البواقي','باتنة','بجاية','بسكرة','بشار','البليدة','البويرة','تمنراست','تبسة','تلمسان','تيارت','تيزي وزو','الجزائر','الجلفة','جيجل','سطيف','سعيدة','سكيكدة','سيدي بلعباس','عنابة','قالمة','قسنطينة','المدية','مستغانم','المسيلة','معسكر','ورقلة','وهران','البيض','إليزي','برج بوعريريج','بومرداس','الطارف','تندوف','تيسمسيلت','الوادي','خنشلة','سوق أهراس','تيبازة','ميلة','عين الدفلى','النعامة','عين تموشنت','غرداية','غليزان','تيميمون','برج باجي مختار','أولاد جلال','بني عباس','عين صالح','عين قزام','تقرت','جانت','المغير','المنيعة'];
function escHtml(v){ return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function normalizeDzPhone(p){
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('213')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^[567]\d{8}$/.test(d) ? '0' + d : null;
}
function nextOrderCode(orders){
  const nums = (orders || []).map(o => Number(String(o.code || '').replace(/\D/g, '')) || 0);
  return 'OG-' + String(Math.max(0, ...nums) + 1).padStart(4, '0');
}

/* صفحة طلب COD العامة — الزبون يملؤها، والطلب يدخل لوحة الحارس مباشرة */
function orderPage(key, src, publicKey) {
  const ws = store.workspaces[key];
  const s = ws?.state?.settings || {};
  const isFr = s.lang === 'fr';
  const shop = s.shopName || 'حارس الطلبات';
  const product = s.codProduct || '';
  const price = Number(s.codUnitPrice) || 0;
  const money = n => Math.round(Number(n) || 0).toLocaleString('fr-DZ') + (isFr ? ' DA' : ' دج');
  const feeFor = w => {
    const carrierId = s.defaultCarrier || 'yalidine';
    const c = (s.carriers || []).find(x => x.id === carrierId);
    let fee = c?.presets?.[w] != null ? Number(c.presets[w]) : Number(s.defaultShipFee || 700);
    return fee;
  };
  const wilayaOptions = WILAYA_NAMES.map(w => `<option value="${escHtml(w)}">${escHtml(w)}</option>`).join('');
  const feeOptions = WILAYA_NAMES.map(w => `<option value="${escHtml(w)}" data-fee="${feeFor(w)}">${escHtml(w)}</option>`).join('');
  const L = isFr ? {
    title: 'Commander — paiement à la livraison', sub: 'Remplissez le formulaire, on vous confirme avant l’envoi',
    name: 'Nom complet', phone: 'Téléphone', wilaya: 'Wilaya', commune: 'Commune', qty: 'Quantité',
    product: 'Article', notes: 'Remarque (facultatif)', send: 'Commander maintenant',
    delivery: 'Livraison estimée', total: 'Total à payer à la livraison', cod: 'Paiement à la livraison',
    ok: 'Merci ! Votre commande est reçue. La boutique vous confirmera avant l’envoi.',
    errPhone: 'Numéro invalide (format algérien attendu : 05/06/07…).',
    errWilaya: 'Choisissez une wilaya des 58.', errReq: 'Remplissez tous les champs.',
    errNet: 'Erreur réseau, réessayez.'
  } : {
    title: 'اطلب الآن — الدفع عند الاستلام', sub: 'عمّر الاستمارة، والمتجر يؤكّد معاك قبل ما يُرسل الطرد',
    name: 'الاسم الكامل', phone: 'رقم الهاتف', wilaya: 'الولاية', commune: 'البلدية', qty: 'الكمية',
    product: 'المنتج', notes: 'ملاحظة (اختياري)', send: 'أرسل الطلب الآن',
    delivery: 'أجرة التوصيل', total: 'المجموع عند الاستلام', cod: 'الدفع عند الاستلام',
    ok: 'شكراً! وصلنا طلبك. المتجر راح يؤكّد معاك قبل الإرسال.',
    errPhone: 'رقم هاتف غير صالح (المتوقّع بصيغة جزائرية: 05 / 06 / 07…).',
    errWilaya: 'اختر الولاية من القائمة (58 ولاية).', errReq: 'عمّر كل الخانات.',
    errNet: 'خطأ في الشبكة، أعد المحاولة.'
  };
  return `<!doctype html><html lang="${isFr ? 'fr' : 'ar'}" dir="${isFr ? 'ltr' : 'rtl'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F6F1E9">
<title>${escHtml(L.title)} · ${escHtml(shop)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#F6F1E9;color:#3A322A;font:16px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif;padding:20px 16px 40px}
.wrap{max-width:480px;margin:14px auto 0}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;color:#5B432E;font-size:15px;margin-bottom:12px}
.shield{width:34px;height:34px;border-radius:10px;background:#7A5A3C;color:#F6F1E9;display:grid;place-items:center;font-size:18px}
.card{background:#fff;border:1px solid #E4DACB;border-radius:20px;padding:24px;box-shadow:0 12px 32px #7A5A3C14}
h1{font-size:21px;margin:0 0 6px;color:#4A3726}.sub{margin:0 0 18px;color:#7A6E61;font-size:14px}
.badge{display:inline-block;background:#EFE6D8;color:#6B5037;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:700;margin-bottom:14px}
.prod{background:#FBF7F0;border:1px solid #EFE6D8;border-radius:14px;padding:14px 16px;margin-bottom:18px;display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.prod strong{font-size:16px;color:#4A3726}.prod .price{color:#5B432E;font-weight:800;white-space:nowrap}
.field{margin-bottom:12px}.field label{display:block;font-size:13px;color:#8A7E70;margin-bottom:5px;font-weight:600}
.field input,.field select{width:100%;border:1px solid #DDD2BE;border-radius:12px;padding:13px 14px;font:16px system-ui,"Segoe UI",Tahoma,sans-serif;background:#fff;color:#3A322A}
.row2{display:grid;grid-template-columns:1fr 110px;gap:10px}
.totals{border-top:2px solid #E4DACB;margin-top:18px;padding-top:14px}
.totals .t{display:flex;justify-content:space-between;padding:4px 0;color:#7A6E61;font-size:14px}
.totals .t.grand{font-size:18px;font-weight:800;color:#5B432E}
.btn{width:100%;border:0;border-radius:14px;padding:16px;font:700 17px system-ui,"Segoe UI",Tahoma,sans-serif;cursor:pointer;background:#6E5136;color:#fff;margin-top:18px}
.btn:hover{background:#5B432E}.btn:disabled{opacity:.6;cursor:wait}
.err{color:#B03A2E;font-size:13px;margin:10px 0 0}.hint{color:#9A8E80;font-size:12px;margin-top:4px}
.done{text-align:center;padding:20px 6px}.done .ic2{width:56px;height:56px;border-radius:50%;background:#E5EFE5;color:#2E7D4F;display:grid;place-items:center;font-size:28px;margin:0 auto 12px}
.done p{margin:0;font-weight:700;color:#4A3726}
</style></head><body>
<div class="wrap">
  <div class="brand"><span class="shield">✓</span><span>${escHtml(shop)}</span></div>
  <div class="card">
    ${product ? `<span class="badge">${escHtml(L.cod)}</span>` : ''}
    <h1>${escHtml(L.title)}</h1>
    <p class="sub">${escHtml(L.sub)}</p>
    <form id="f" novalidate>
      ${product ? `<div class="prod"><strong>${escHtml(product)}</strong>${price ? `<span class="price">${money(price)}</span>` : ''}</div>` : ''}
      <div class="field"><label>${L.name}</label><input id="cname" required autocomplete="name"></div>
      <div class="field"><label>${L.phone}</label><input id="cphone" required inputmode="tel" dir="ltr" style="text-align:left" placeholder="05xxxxxxxx"></div>
      <div class="row2">
        <div class="field"><label>${L.wilaya}</label><select id="cwilaya" required><option value="">—</option>${wilayaOptions}</select></div>
        <div class="field"><label>${L.qty}</label><input id="cqty" type="number" min="1" max="20" value="1"></div>
      </div>
      <div class="field"><label>${L.commune}</label><input id="ccommune" required></div>
      <div class="field"><label>${L.notes}</label><input id="cnotes"></div>
      <div class="totals">
        ${price ? `<div class="t"><span>${escHtml(L.product)}</span><span id="tProd">${money(price)}</span></div>` : ''}
        <div class="t"><span>${escHtml(L.delivery)}</span><span id="tFee">—</span></div>
        <div class="t grand"><span>${escHtml(L.total)}</span><span id="tTotal">—</span></div>
      </div>
      <p id="err" class="err" hidden></p>
      <button class="btn" id="send" type="submit">${escHtml(L.send)}</button>
    </form>
    <div id="done" class="done" hidden><div class="ic2">✓</div><p>${escHtml(L.ok)}</p></div>
  </div>
</div>
<select id="fees" hidden>${feeOptions}</select>
<script>
(function(){
  var KEY = ${JSON.stringify(publicKey || key)};
  var SRC = ${JSON.stringify(String(src || '').slice(0, 80))};
  var PRICE = ${price};
  var fees = {};
  document.querySelectorAll('#fees option').forEach(function(o){ fees[o.value] = Number(o.dataset.fee) || 700; });
  var wilaya = document.getElementById('cwilaya'), qty = document.getElementById('cqty');
  function upd(){
    var w = wilaya.value, q = Math.max(1, Math.min(20, Number(qty.value) || 1));
    var fee = fees[w];
    document.getElementById('tFee').textContent = fee == null ? '—' : fee.toLocaleString('fr-DZ') + ${JSON.stringify(isFr ? ' DA' : ' دج')};
    document.getElementById('tProd').textContent = (PRICE * q).toLocaleString('fr-DZ') + ${JSON.stringify(isFr ? ' DA' : ' دج')};
    document.getElementById('tTotal').textContent = fee == null ? '—' : (PRICE * q + fee).toLocaleString('fr-DZ') + ${JSON.stringify(isFr ? ' DA' : ' دج')};
  }
  wilaya.addEventListener('change', upd); qty.addEventListener('input', upd); upd();
  document.getElementById('f').addEventListener('submit', function(ev){
    ev.preventDefault();
    var err = document.getElementById('err');
    function fail(msg){ err.hidden = false; err.textContent = msg; }
    err.hidden = true;
    var name = document.getElementById('cname').value.trim();
    var phone = document.getElementById('cphone').value.trim();
    var commune = document.getElementById('ccommune').value.trim();
    if(!name || !phone || !commune) return fail(${JSON.stringify(L.errReq)});
    if(!wilaya.value) return fail(${JSON.stringify(L.errWilaya)});
    var digits = phone.replace(/\\D/g, '');
    if(digits.startsWith('213')) digits = digits.slice(3);
    if(digits.startsWith('0')) digits = digits.slice(1);
    if(!/^[567]\\d{8}$/.test(digits)) return fail(${JSON.stringify(L.errPhone)});
    var btn = document.getElementById('send'); btn.disabled = true;
    fetch('/api/public-order', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
      key: KEY, customer: name, phone: '0' + digits, wilaya: wilaya.value, commune: commune,
      qty: Math.max(1, Math.min(20, Number(qty.value) || 1)),
      notes: document.getElementById('cnotes').value.trim(), source: SRC
    })}).then(function(r){ return r.json(); }).then(function(d){
      if(!d.ok) throw new Error(d.error || 'err');
      document.getElementById('f').hidden = true;
      document.getElementById('done').hidden = false;
    }).catch(function(){ btn.disabled = false; fail(${JSON.stringify(L.errNet)}); });
  });
})();
</script></body></html>`;
}

/* صفحة تأكيد الزبون — خفيفة، عربية، تعمل على الموبايل بلا أي ملفات خارجية */
function confirmPage(token) {
  const found = findByToken(token);
  const order = found?.order;
  const shop = found?.ws?.state?.settings?.shopName || 'حارس الطلبات';
  const lang = found?.ws?.state?.settings?.lang === 'fr' ? 'fr' : 'ar';
  const isFr = lang === 'fr';
  const dec = order?.confirmDecision || null;
  const decision = dec === 'confirmed' ? 'confirmed' : dec === 'declined' ? 'declined' : 'pending';
  const total = order ? (Number(order.qty) || 1) * (Number(order.unitPrice) || 0) + (Number(order.shipFee) || 0) : 0;
  const money = n => Math.round(Number(n) || 0).toLocaleString('fr-DZ') + (isFr ? ' DA' : ' دج');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = isFr ? {
    title: 'Confirmation de commande',
    sub: 'Confirmez avant l’expédition pour éviter tout refus',
    shop: 'Boutique', code: 'N° de commande', product: 'Article', qty: 'Quantité',
    where: 'Livraison', total: 'Montant à payer à la livraison', cod: 'Paiement à la livraison',
    confirm: 'Je confirme ma commande', decline: 'Je me désiste',
    doneOk: 'Merci ! Votre commande est confirmée. Le colis partira au plus vite.',
    doneNo: 'Merci, votre désistement est enregistré. Le colis ne sera pas expédié.',
    bad: 'Ce lien est invalide ou expiré.',
    note: 'Votre confirmation est transmise directement à la boutique.'
  } : {
    title: 'تأكيد الطلب قبل الإرسال',
    sub: 'أكّد طلبك الآن حتى ما يرجعش الطرد عليك ولا علينا',
    shop: 'المتجر', code: 'رقم الطلب', product: 'المنتج', qty: 'الكمية',
    where: 'التوصيل إلى', total: 'المبلغ الواجب دفعه عند الاستلام', cod: 'الدفع عند الاستلام',
    confirm: 'أكّد طلبي', decline: 'تراجعت عن الطلب',
    doneOk: 'شكراً لك، تم تأكيد طلبك. سنرسل الطرد قريباً إن شاء الله.',
    doneNo: 'شكراً لك، سجّلنا تراجعك ولن نرسل الطرد.',
    bad: 'هذا الرابط غير صالح أو انتهت صلاحيته.',
    note: 'تأكيدك يصل مباشرة إلى المتجر، بلا مكالمة ولا رسالة إضافية.'
  };

  if (!order) {
    return `<!doctype html><html lang="${lang}" dir="${isFr ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${L.title}</title>
<style>body{margin:0;background:#F6F1E9;color:#3A322A;font:16px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}.card{background:#fff;border:1px solid #E4DACB;border-radius:18px;padding:32px;max-width:420px;text-align:center;box-shadow:0 10px 30px #7A5A3C14}h1{font-size:20px;margin:0 0 8px;color:#5B432E}p{margin:0;color:#7A6E61}</style></head><body><div class="card"><h1>${L.bad}</h1></div></body></html>`;
  }

  const rows = `
    <div class="row"><span>${L.code}</span><strong dir="ltr">${esc(order.code || '—')}</strong></div>
    <div class="row"><span>${L.product}</span><strong>${esc(order.product || '—')} × ${esc(order.qty || 1)}</strong></div>
    <div class="row"><span>${L.where}</span><strong>${esc(order.commune ? order.commune + ' / ' : '')}${esc(order.wilaya || '—')}</strong></div>
    <div class="row total"><span>${L.total}</span><strong>${money(total)}</strong></div>`;

  const actions = decision === 'pending' ? `
    <div class="actions">
      <button id="yes" class="btn ok">${L.confirm}</button>
      <button id="no" class="btn no">${L.decline}</button>
    </div>
    <p id="err" class="err" hidden></p>` : `
    <div class="done ${decision === 'confirmed' ? 'ok' : 'no'}">
      <div class="done-icon">${decision === 'confirmed' ? '✓' : '✕'}</div>
      <p>${decision === 'confirmed' ? L.doneOk : L.doneNo}</p>
    </div>`;

  return `<!doctype html><html lang="${lang}" dir="${isFr ? 'ltr' : 'rtl'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F6F1E9">
<title>${L.title} · ${esc(shop)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#F6F1E9;color:#3A322A;font:16px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif;padding:20px 16px 40px}
.wrap{max-width:460px;margin:18px auto 0}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;color:#5B432E;font-size:15px;margin-bottom:14px}
.shield{width:34px;height:34px;border-radius:10px;background:#7A5A3C;color:#F6F1E9;display:grid;place-items:center;font-size:19px}
.card{background:#fff;border:1px solid #E4DACB;border-radius:20px;padding:24px;box-shadow:0 12px 32px #7A5A3C14}
h1{font-size:21px;margin:0 0 6px;color:#4A3726;line-height:1.4}
.sub{margin:0 0 20px;color:#7A6E61;font-size:14px}
.badge{display:inline-block;background:#EFE6D8;color:#6B5037;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:700;margin-bottom:16px}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:14px;padding:12px 0;border-top:1px solid #F0E9DE}
.row span{color:#8A7E70;font-size:13px}.row strong{text-align:end;font-size:15px;color:#3A322A}
.row.total{margin-top:6px;border-top:2px solid #E4DACB;padding-top:16px}
.row.total strong{font-size:22px;color:#5B432E}
.actions{display:grid;gap:10px;margin-top:24px}
.btn{border:0;border-radius:14px;padding:16px;font:700 16px system-ui,"Segoe UI",Tahoma,sans-serif;cursor:pointer;transition:.15s}
.btn.ok{background:#6E5136;color:#fff}.btn.ok:hover{background:#5B432E}
.btn.no{background:#F6F1E9;color:#7A6E61;border:1px solid #E4DACB}.btn.no:hover{background:#EDE4D5}
.btn:disabled{opacity:.6;cursor:wait}
.err{color:#B03A2E;font-size:13px;margin:10px 0 0}
.done{text-align:center;padding:22px 10px 8px}.done-icon{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-size:28px;margin:0 auto 12px;background:#E5EFE5;color:#2E7D4F}
.done.no .done-icon{background:#F7E6E4;color:#B03A2E}.done p{margin:0;font-weight:600;color:#4A3726}
.note{text-align:center;color:#9A8E80;font-size:12px;margin-top:16px}
</style></head><body>
<div class="wrap">
  <div class="brand"><span class="shield">✓</span><span>${esc(shop)}</span></div>
  <div class="card">
    <span class="badge">${L.cod}</span>
    <h1>${L.title}</h1>
    <p class="sub">${L.sub}</p>
    ${rows}
    ${actions}
  </div>
  <p class="note">${L.note}</p>
</div>
<script>
(function(){
  var token = ${JSON.stringify(token)};
  function send(decision, btn){
    btn.disabled = true;
    fetch('/api/confirm/' + encodeURIComponent(token), {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({decision:decision})
    }).then(function(r){ return r.json(); }).then(function(d){
      if(!d.ok) throw new Error(d.error || 'err');
      location.reload();
    }).catch(function(e){
      btn.disabled = false;
      var err = document.getElementById('err');
      if(err){ err.hidden = false; err.textContent = ${JSON.stringify(isFr ? 'Erreur, réessayez.' : 'تعذّر الإرسال، أعد المحاولة.')}; }
    });
  }
  var yes = document.getElementById('yes'), no = document.getElementById('no');
  if(yes) yes.addEventListener('click', function(){ send('confirmed', yes); });
  if(no) no.addEventListener('click', function(){ send('declined', no); });
})();
</script></body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = url.pathname;

    if ((req.method === 'GET' || req.method === 'HEAD') && p === '/api/health') {
      if (req.method === 'HEAD') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...SEC_HEADERS }); return res.end(); }
      return json(res, 200, { ok: true, service: 'hars-al-talabat' });
    }

    if (req.method === 'GET' && p === '/api/state') {
      const key = url.searchParams.get('key');
      if (!validKey(key)) return json(res, 400, { ok: false, error: 'invalid key' });
      const ws = store.workspaces[key];
      if (!ws) return json(res, 404, { ok: false, error: 'not found' });
      return json(res, 200, { ok: true, rev: ws.rev, updatedAt: ws.updatedAt, state: ws.state });
    }

    if (req.method === 'POST' && p === '/api/state') {
      const body = await readBody(req);
      if (!validKey(body.key) || !body.state || !Array.isArray(body.state.orders) || !body.state.settings)
        return json(res, 400, { ok: false, error: 'invalid payload' });
      ensureTokens(body.state);
      const ws = store.workspaces[body.key];
      if (ws && Number.isFinite(body.baseRev) && body.baseRev < ws.rev)
        return json(res, 409, { ok: false, error: 'conflict', rev: ws.rev, state: ws.state });
      const rev = (ws ? ws.rev : 0) + 1;
      const codKey = (typeof body.codKey === 'string' && validKey(body.codKey) && body.codKey !== body.key) ? body.codKey : (ws?.codKey || null);
      store.workspaces[body.key] = { rev, updatedAt: Date.now(), state: body.state, codKey };
      await persist();
      return json(res, 200, { ok: true, rev });
    }

    const op = p.match(/^\/o\/([A-Za-z0-9_-]{12,64})$/);
    if (req.method === 'GET' && op) {
      // المفتاح العام (للزبائن) أو الخاص (توافق خلفي) — كلاهما يفتح صفحة الطلب فقط،
      // لكن قراءة البيانات /api/state تقبل المفتاح الخاص وحده.
      const byCod = Object.entries(store.workspaces).find(([, w]) => w.codKey === op[1]);
      const privKey = store.workspaces[op[1]] ? op[1] : (byCod ? byCod[0] : null);
      if (!privKey) return html(res, 404, '<h1>404</h1>');
      return html(res, 200, orderPage(privKey, url.searchParams.get('src') || '', op[1]));
    }

    if (req.method === 'POST' && p === '/api/public-order') {
      if (rateLimited(req)) return json(res, 429, { ok: false, error: 'rate limited' });
      const body = await readBody(req, 8192);
      if (!validKey(body.key)) return json(res, 400, { ok: false, error: 'invalid key' });
      const byCodEntry = Object.entries(store.workspaces).find(([, w]) => w.codKey === body.key);
      const ws = store.workspaces[body.key] || (byCodEntry ? byCodEntry[1] : null);
      if (!ws) return json(res, 404, { ok: false, error: 'not found' });
      const customer = String(body.customer || '').trim().slice(0, 80);
      const commune = String(body.commune || '').trim().slice(0, 80);
      const wilaya = String(body.wilaya || '').trim();
      const phone = normalizeDzPhone(body.phone);
      if (!customer || !commune) return json(res, 400, { ok: false, error: 'missing fields' });
      if (!WILAYA_NAMES.includes(wilaya)) return json(res, 400, { ok: false, error: 'invalid wilaya' });
      if (!phone) return json(res, 400, { ok: false, error: 'invalid phone' });
      const s = ws.state.settings || {};
      const dup = (ws.state.orders || []).some(o => normalizeDzPhone(o.phone) === phone && !['cancelled', 'returned', 'delivered'].includes(o.status));
      if (dup) return json(res, 409, { ok: false, error: 'duplicate active order' });
      const carrierId = s.defaultCarrier || 'yalidine';
      const c = (s.carriers || []).find(x => x.id === carrierId);
      let fee = c?.presets?.[wilaya] != null ? Number(c.presets[wilaya]) : Number(s.defaultShipFee || 700);
      const src = String(body.source || '').trim().slice(0, 80);
      const order = {
        id: 'w' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
        code: nextOrderCode(ws.state.orders),
        createdAt: new Date().toISOString(),
        customer, phone, wilaya, commune,
        product: s.codProduct || 'طلب من صفحة الطلب',
        qty: Math.max(1, Math.min(20, Number(body.qty) || 1)),
        unitPrice: Number(s.codUnitPrice) || 0,
        channel: src ? `منشور: ${src}` : 'صفحة الطلب COD',
        carrier: carrierId, shipType: 'domicile', shipFee: fee,
        status: 'wait', notes: String(body.notes || '').slice(0, 200),
        tracking: '', confirmedAt: null, returnedReason: null,
        confirmToken: crypto.randomBytes(16).toString('hex'),
        confirmDecision: null, confirmAt: null, source: src || 'cod-page'
      };
      ws.state.orders.push(order);
      ws.rev += 1;
      ws.updatedAt = Date.now();
      await persist();
      return json(res, 201, { ok: true, rev: ws.rev, code: order.code, confirmToken: order.confirmToken });
    }

    const cm = p.match(/^\/api\/confirm\/([a-f0-9]{24,64})$/i);
    if (req.method === 'POST' && cm) {
      if (rateLimited(req, 30)) return json(res, 429, { ok: false, error: 'rate limited' });
      const body = await readBody(req, 4096);
      const decision = body.decision === 'confirmed' ? 'confirmed' : body.decision === 'declined' ? 'declined' : null;
      if (!decision) return json(res, 400, { ok: false, error: 'invalid decision' });
      const found = findByToken(cm[1].toLowerCase());
      if (!found) return json(res, 404, { ok: false, error: 'not found' });
      const o = found.order;
      // لا ن retrospectively تغيّر طلباً شُحن أو سُلّم أو رُفض سابقاً
      if (['shipped', 'delivered', 'returned'].includes(o.status))
        return json(res, 200, { ok: true, alreadyFinal: true });
      if (o.confirmDecision == null) {
        o.confirmDecision = decision;
        o.confirmAt = new Date().toISOString();
        if (decision === 'confirmed') {
          o.status = 'confirmed';
          o.confirmedAt = o.confirmAt;
        } else {
          o.status = 'cancelled';
          o.returnedReason = o.returnedReason || 'تراجع الزبون قبل الإرسال';
        }
        found.ws.rev += 1;
        found.ws.updatedAt = Date.now();
        await persist();
      }
      return json(res, 200, { ok: true, rev: found.ws.rev });
    }

    const cp = p.match(/^\/c\/([a-f0-9]{24,64})$/i);
    if (req.method === 'GET' && cp) return html(res, 200, confirmPage(cp[1].toLowerCase()));

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/' || p === '/index.html' || p === '/app.html')) {
      if (!fs.existsSync(APP_FILE)) return html(res, 500, '<h1>App bundle missing — run node build.js</h1>');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...SEC_HEADERS });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(APP_FILE).pipe(res);
      return;
    }

    return json(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    return json(res, 500, { ok: false, error: err.message || 'server error' });
  }
});

server.listen(PORT, HOST, () => console.log(`حارس الطلبات: http://${HOST}:${PORT}`));
