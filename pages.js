/* صفحتا الزبون العامتان: طلب COD (/o/:publicKey) وتأكيد الطلب (/c/:token) */
const WILAYA_NAMES = ['أدرار','الشلف','الأغواط','أم البواقي','باتنة','بجاية','بسكرة','بشار','البليدة','البويرة','تمنراست','تبسة','تلمسان','تيارت','تيزي وزو','الجزائر','الجلفة','جيجل','سطيف','سعيدة','سكيكدة','سيدي بلعباس','عنابة','قالمة','قسنطينة','المدية','مستغانم','المسيلة','معسكر','ورقلة','وهران','البيض','إليزي','برج بوعريريج','بومرداس','الطارف','تندوف','تيسمسيلت','الوادي','خنشلة','سوق أهراس','تيبازة','ميلة','عين الدفلى','النعامة','عين تموشنت','غرداية','غليزان','تيميمون','برج باجي مختار','أولاد جلال','بني عباس','عين صالح','عين قزام','تقرت','جانت','المغير','المنيعة'];
function escHtml(v){ return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/* تهريب آمن للقيم المضمنة داخل وسم <script> (يمنع </script> في معامل src) */
function js(v){ return JSON.stringify(String(v ?? '')).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026'); }

function orderPage(settings, src, publicKey) {
  const s = settings || {};
  const isFr = s.lang === 'fr';
  const shop = s.shopName || 'حارس الطلبات';
  const product = s.codProduct || '';
  const price = Number(s.codUnitPrice) || 0;
  const money = n => Math.round(Number(n) || 0).toLocaleString('fr-DZ') + (isFr ? ' DA' : ' دج');
  const feeFor = w => {
    const carrierId = s.defaultCarrier || 'yalidine';
    const c = (s.carriers || []).find(x => x.id === carrierId);
    return c?.presets?.[w] != null ? Number(c.presets[w]) : Number(s.defaultShipFee || 700);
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
  var KEY = ${js(publicKey || '')};
  var SRC = ${js(String(src || '').slice(0, 80))};
  var PRICE = ${price};
  var fees = {};
  document.querySelectorAll('#fees option').forEach(function(o){ fees[o.value] = Number(o.dataset.fee) || 700; });
  var wilaya = document.getElementById('cwilaya'), qty = document.getElementById('cqty');
  function upd(){
    var w = wilaya.value, q = Math.max(1, Math.min(20, Number(qty.value) || 1));
    var fee = fees[w], unit = ${js(isFr ? ' DA' : ' دج')};
    document.getElementById('tFee').textContent = fee == null ? '—' : fee.toLocaleString('fr-DZ') + unit;
    document.getElementById('tProd').textContent = (PRICE * q).toLocaleString('fr-DZ') + unit;
    document.getElementById('tTotal').textContent = fee == null ? '—' : (PRICE * q + fee).toLocaleString('fr-DZ') + unit;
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
    if(!name || !phone || !commune) return fail(${js(L.errReq)});
    if(!wilaya.value) return fail(${js(L.errWilaya)});
    var digits = phone.replace(/\\D/g, '');
    if(digits.startsWith('213')) digits = digits.slice(3);
    if(digits.startsWith('0')) digits = digits.slice(1);
    if(!/^[567]\\d{8}$/.test(digits)) return fail(${js(L.errPhone)});
    var btn = document.getElementById('send'); btn.disabled = true;
    fetch('/api/public-order', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({
      key: KEY, customer: name, phone: '0' + digits, wilaya: wilaya.value, commune: commune,
      qty: Math.max(1, Math.min(20, Number(qty.value) || 1)),
      notes: document.getElementById('cnotes').value.trim(), source: SRC
    })}).then(function(r){ return r.json(); }).then(function(d){
      if(!d.ok) throw new Error(d.error || 'err');
      document.getElementById('f').hidden = true;
      document.getElementById('done').hidden = false;
    }).catch(function(){ btn.disabled = false; fail(${js(L.errNet)}); });
  });
})();
</script></body></html>`;
}

function confirmPage(order, shop, lang, token) {
  const isFr = lang === 'fr';
  const L = isFr ? {
    title: 'Confirmation de commande',
    sub: 'Confirmez avant l’expédition pour éviter tout refus',
    shop: 'Boutique', code: 'N° de commande', product: 'Article', qty: 'Quantité',
    where: 'Livraison', total: 'Montant à payer à la livraison', cod: 'Paiement à la livraison',
    confirm: 'Je confirme ma commande', decline: 'Je me désiste',
    doneOk: 'Merci ! Votre commande est confirmée. Le colis partira au plus vite.',
    doneNo: 'Merci, votre désistement est enregistré. Le colis ne sera pas expédié.',
    closed: 'La boutique a déjà mis à jour cette commande.',
    bad: 'Ce lien est invalide ou expiré.',
    note: 'Votre confirmation est transmise directement à la boutique.',
    errNet: 'Erreur, réessayez.'
  } : {
    title: 'تأكيد الطلب قبل الإرسال',
    sub: 'أكّد طلبك الآن حتى ما يرجعش الطرد عليك ولا علينا',
    shop: 'المتجر', code: 'رقم الطلب', product: 'المنتج', qty: 'الكمية',
    where: 'التوصيل إلى', total: 'المبلغ الواجب دفعه عند الاستلام', cod: 'الدفع عند الاستلام',
    confirm: 'أكّد طلبي', decline: 'تراجعت عن الطلب',
    doneOk: 'شكراً لك، تم تأكيد طلبك. سنرسل الطرد قريباً إن شاء الله.',
    doneNo: 'شكراً لك، سجّلنا تراجعك ولن نرسل الطرد.',
    closed: 'حدّث المتجر حالة هذا الطلب بالفعل.',
    bad: 'هذا الرابط غير صالح أو انتهت صلاحيته.',
    note: 'تأكيدك يصل مباشرة إلى المتجر، بلا مكالمة ولا رسالة إضافية.',
    errNet: 'تعذّر الإرسال، أعد المحاولة.'
  };

  if (!order) {
    return `<!doctype html><html lang="${lang}" dir="${isFr ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${L.title}</title>
<style>body{margin:0;background:#F6F1E9;color:#3A322A;font:16px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}.card{background:#fff;border:1px solid #E4DACB;border-radius:18px;padding:32px;max-width:420px;text-align:center;box-shadow:0 10px 30px #7A5A3C14}h1{font-size:20px;margin:0 0 8px;color:#5B432E}p{margin:0;color:#7A6E61}</style></head><body><div class="card"><h1>${L.bad}</h1></div></body></html>`;
  }
  const total = order.raw_json?.total != null ? Number(order.raw_json.total) :
    (Number(order.qty) || 1) * (Number(order.unitPrice ?? order.unit_price) || 0) + (Number(order.shipFee ?? order.ship_fee) || 0);
  const money = n => Math.round(Number(n) || 0).toLocaleString('fr-DZ') + (isFr ? ' DA' : ' دج');
  const dec = order.confirmDecision || order.confirm_decision || null;
  const decision = dec === 'confirmed' ? 'confirmed' : dec === 'declined' ? 'declined' :
    ['wait', 'new', 'await_confirm'].includes(String(order.status || '').toLowerCase()) ? 'pending' : 'closed';
  const rows = `
    <div class="row"><span>${L.code}</span><strong dir="ltr">${escHtml(order.code || '—')}</strong></div>
    <div class="row"><span>${L.product}</span><strong>${escHtml(order.product || '—')} × ${escHtml(order.qty || 1)}</strong></div>
    <div class="row"><span>${L.where}</span><strong>${escHtml(order.commune ? order.commune + ' / ' : '')}${escHtml(order.wilaya || '—')}</strong></div>
    <div class="row total"><span>${L.total}</span><strong>${money(total)}</strong></div>`;
  const actions = decision === 'pending' ? `
    <div class="actions">
      <button id="yes" class="btn ok">${L.confirm}</button>
      <button id="no" class="btn no">${L.decline}</button>
    </div>
    <p id="err" class="err" hidden></p>` : `
    <div class="done ${decision === 'declined' ? 'no' : 'ok'}">
      <div class="done-icon">${decision === 'confirmed' ? '✓' : '✕'}</div>
      <p>${decision === 'confirmed' ? L.doneOk : decision === 'declined' ? L.doneNo : L.closed}</p>
    </div>`;

  return `<!doctype html><html lang="${lang}" dir="${isFr ? 'ltr' : 'rtl'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F6F1E9">
<title>${L.title} · ${escHtml(shop || '')}</title>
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
  <div class="brand"><span class="shield">✓</span><span>${escHtml(shop || 'حارس الطلبات')}</span></div>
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
  var token = ${js(token)};
  function send(decision, btn){
    btn.disabled = true;
    fetch('/api/confirm/' + encodeURIComponent(token), {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({decision:decision})
    }).then(function(r){ return r.json(); }).then(function(d){
      if(!d.ok) throw new Error(d.error || 'err');
      location.reload();
    }).catch(function(){
      btn.disabled = false;
      var err = document.getElementById('err');
      if(err){ err.hidden = false; err.textContent = ${js(L.errNet)}; }
    });
  }
  var yes = document.getElementById('yes'), no = document.getElementById('no');
  if(yes) yes.addEventListener('click', function(){ send('confirmed', yes); });
  if(no) no.addEventListener('click', function(){ send('declined', no); });
})();
</script></body></html>`;
}

module.exports = { WILAYA_NAMES, escHtml, orderPage, confirmPage };
