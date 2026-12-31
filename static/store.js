/* قالب «متجر تحريري هادئ» — سلة متعددة وإتمام طلب COD؛ الأسعار والمخزون تُحسم على الخادم */
(() => {
  const data = JSON.parse(document.getElementById('store-data')?.textContent || '{}');
  const slug = data.store?.slug || '';
  const fr = document.documentElement.lang === 'fr';
  const l = (ar, french) => fr ? french : ar;
  const currency = l('دج', 'DA');
  const suffix = fr ? '?lang=fr' : '';
  const key = 'hares_cart_' + slug;
  const parseCart = value => {
    try {
      const v = JSON.parse(value || '[]');
      return Array.isArray(v) ? v.filter(x => x && typeof x.productId === 'string' && Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 20).slice(0, 20) : [];
    } catch (_) { return []; }
  };
  const cart = parseCart((() => { try { return localStorage.getItem(key); } catch (_) { return ''; } })());
  const save = () => { try { localStorage.setItem(key, JSON.stringify(cart)); } catch (_) {} };
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n || 0).toLocaleString(fr ? 'fr-DZ' : 'ar-DZ') + ' ' + currency;

  const drawer = $('#drawer'), backdrop = $('#backdrop'), alertBox = $('#checkout-alert');
  const rail = $('.feature-rail');
  if (rail) {
    const prev = $('[data-rail-prev]'), next = $('[data-rail-next]');
    const rtl = document.documentElement.dir === 'rtl';
    const updateRail = () => {
      const bounds = rail.getBoundingClientRect();
      const first = rail.firstElementChild?.getBoundingClientRect();
      const last = rail.lastElementChild?.getBoundingClientRect();
      if (!first || !last || !prev || !next) return;
      prev.disabled = rtl ? first.right <= bounds.right + 2 : first.left >= bounds.left - 2;
      next.disabled = rtl ? last.left >= bounds.left - 2 : last.right <= bounds.right + 2;
    };
    const moveRail = direction => rail.scrollBy({
      left: direction * (rtl ? -1 : 1) * rail.clientWidth * .75,
      behavior: document.body.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
    prev?.addEventListener('click', () => moveRail(-1));
    next?.addEventListener('click', () => moveRail(1));
    rail.addEventListener('scroll', updateRail, { passive: true });
    window.addEventListener('resize', updateRail);
    updateRail();
  }
  const stepButtons = document.querySelectorAll('.steps button');
  let idem = null;
  let currentQuote = null, reviewedQuote = null, quoteSequence = 0, formRevision = 0, submitting = false;
  let closeTimer = null, previousFocus = null;
  const depthMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let activeCard = null, tiltFrame = 0, pointer = null;
  document.addEventListener('pointermove', e => {
    if (!depthMotion.matches || document.body.dataset.motion === 'off' || e.pointerType !== 'mouse') return;
    const card = e.target.closest('.card');
    if (!card) return;
    activeCard = card; pointer = { x: e.clientX, y: e.clientY };
    if (tiltFrame) return;
    tiltFrame = requestAnimationFrame(() => {
      tiltFrame = 0;
      if (!activeCard || !pointer) return;
      const box = activeCard.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (pointer.x - box.left) / box.width));
      const y = Math.max(0, Math.min(1, (pointer.y - box.top) / box.height));
      const strength = document.body.dataset.motion === 'expressive' ? 6 : 3;
      activeCard.style.setProperty('--tilt-x', (0.5 - y) * strength + 'deg');
      activeCard.style.setProperty('--tilt-y', (x - 0.5) * strength + 'deg');
      activeCard.style.setProperty('--gloss-x', x * 100 + '%');
      activeCard.style.setProperty('--gloss-y', y * 100 + '%');
    });
  });
  document.addEventListener('pointerout', e => {
    const card = e.target.closest('.card');
    if (!card || card.contains(e.relatedTarget)) return;
    for (const prop of ['--tilt-x', '--tilt-y', '--gloss-x', '--gloss-y']) card.style.removeProperty(prop);
    if (activeCard === card) { activeCard = null; pointer = null; }
  });
  function setStep(step) {
    drawer.dataset.step = step;
    stepButtons.forEach(b => { if (b.dataset.step === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  }
  function openDrawer(step = 'cart') {
    const wasHidden = drawer.hidden;
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    drawer.classList.remove('is-closing'); backdrop.classList.remove('is-closing');
    if (wasHidden) previousFocus = document.activeElement;
    setStep(step); drawer.hidden = false; backdrop.hidden = false; document.body.style.overflow = 'hidden';
    if (step === 'cart' && cart.length) refreshCart();
    if (wasHidden) $('#close-cart')?.focus({ preventScroll: true });
    else if (step === 'checkout') $('#checkout-form [name="customer"]')?.focus({ preventScroll: true });
  }
  function closeDrawer() {
    if (drawer.hidden || closeTimer || submitting) return;
    const finish = () => {
      drawer.hidden = true; backdrop.hidden = true; document.body.style.overflow = '';
      drawer.classList.remove('is-closing'); backdrop.classList.remove('is-closing');
      closeTimer = null;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      previousFocus = null;
    };
    if (document.body.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    drawer.classList.add('is-closing'); backdrop.classList.add('is-closing');
    closeTimer = setTimeout(finish, 180);
  }
  $('#open-cart')?.addEventListener('click', () => openDrawer('cart'));
  $('#close-cart')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (drawer.hidden) return;
    if (e.key === 'Escape') { closeDrawer(); return; }
    if (e.key !== 'Tab') return;
    const focusable = Array.from(drawer.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)'))
      .filter(el => el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  stepButtons.forEach(b => b.addEventListener('click', () => {
    if (b.dataset.step === 'cart') { setStep('cart'); refreshCart(); }
    if (b.dataset.step === 'checkout' && cart.length && currentQuote && !currentQuote.issues.length) openDrawer('checkout');
    if (b.dataset.step === 'review' && reviewedQuote) setStep('review');
  }));

  function findProduct(id) {
    return (data.products || []).find(p => p.id === id) || (data.product && data.product.id === id ? data.product : null);
  }
  function addToCart(productId, variantId = null, qty = 1) {
    const p = findProduct(productId);
    if (!p) return false;
    const v = variantId ? (p.variants || []).find(x => x.id === variantId) : null;
    const price = v ? v.price : p.price;
    const max = v ? v.stock : p.stock;
    const name = v ? `${p.name} — ${v.name}` : p.name;
    const line = cart.find(x => x.productId === productId && x.variantId === variantId);
    const want = (line ? line.qty : 0) + qty;
    if (want > Math.min(max, 20) || (!line && cart.length >= 20)) { showMessage(l('الكمية المطلوبة تتجاوز الحد المتاح', 'Quantité supérieure à la limite disponible')); return false; }
    if (line) line.qty = want; else cart.push({ productId, variantId, name, price, qty, max });
    cartChanged(); save(); renderCart(); return true;
  }
  document.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', () => {
    const p = document.querySelector('#pdp') ? data.product : findProduct(btn.dataset.add);
    if (!p) return;
    const selected = document.querySelector('.opt[aria-pressed="true"]');
    const variantId = p.variants?.length ? selected?.dataset.variant : null;
    if (p.variants?.length && !variantId) return;
    const qty = Math.max(1, Number($('#pdp-qty')?.value) || 1);
    const added = addToCart(p.id, variantId, qty);
    openDrawer('cart');
    if (!added) showMessage(l('الكمية المطلوبة تتجاوز الحد المتاح', 'Quantité supérieure à la limite disponible'));
  }));
  document.querySelectorAll('.opt').forEach(btn => btn.addEventListener('click', () => {
    btn.parentElement.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', 'false'));
    btn.setAttribute('aria-pressed', 'true');
    const variant = data.product?.variants?.find(v => v.id === btn.dataset.variant);
    if (!variant) return;
    const price = $('.pdp-price .price'), compare = $('.pdp-price .compare'), badge = $('.pdp-stock .badge');
    if (price) price.textContent = money(variant.price);
    if (compare) compare.hidden = Number(data.product.compareAt) <= variant.price;
    if (badge) {
      badge.className = 'badge ' + (variant.stock <= 0 ? 'bad' : variant.stock <= 3 ? 'warn' : 'ok');
      badge.textContent = variant.stock <= 0 ? l('■ غير متاح', '■ Indisponible') : variant.stock <= 3
        ? l('● متبقي ', '● Restant ') + variant.stock : l('● متاح', '● Disponible');
    }
    const qty = $('#pdp-qty');
    if (qty) qty.value = 1;
  }));
  document.querySelectorAll('[data-gallery-index]').forEach(btn => btn.addEventListener('click', () => {
    const img = $('#pdp-main-image'), thumb = btn.querySelector('img');
    if (!img || !thumb) return;
    img.src = thumb.src;
    const images = (data.product?.images || []).filter(i => {
      const url = new URL(i.url, location.origin);
      return url.href === thumb.src;
    });
    img.alt = images[0]?.alt || data.product?.name || '';
    document.querySelectorAll('[data-gallery-index]').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
  }));
  $('#qty-minus')?.addEventListener('click', () => { const o = $('#pdp-qty'); o.value = Math.max(1, (Number(o.value) || 1) - 1); });
  $('#qty-plus')?.addEventListener('click', () => {
    const o = $('#pdp-qty'), selected = document.querySelector('.opt[aria-pressed="true"]');
    const variant = data.product?.variants?.find(v => v.id === selected?.dataset.variant);
    const max = variant?.stock ?? data.product?.stock ?? 1;
    o.value = Math.max(1, Math.min(20, max, (Number(o.value) || 1) + 1));
  });

function cartChanged() {
  currentQuote = null; reviewedQuote = null; quoteSequence++; idem = null;
}
function showMessage(message) {
  alertBox.textContent = message || '';
  alertBox.className = message ? 'alert err' : 'alert';
}
function cartItems() {
  return cart.map(x => ({ productId: x.productId, variantId: x.variantId || null, qty: x.qty }));
}
function sameLine(a, b) {
  return a.productId === b.productId && (a.variantId || null) === (b.variantId || null);
}
function totalsHtml(quote) {
  return `<div class="summary-row"><span>${l('المجموع الفرعي','Sous-total')}</span><strong>${money(quote.subtotal)}</strong></div>
    ${quote.discount > 0 ? `<div class="summary-row"><span>${l('الخصم','Réduction')}</span><strong>−${money(quote.discount)}</strong></div>` : ''}
    <div class="summary-row"><span>${l('التوصيل','Livraison')}</span><strong>${quote.shipFee == null ? l('اختر الولاية','Choisir la wilaya') : money(quote.shipFee)}</strong></div>
    ${quote.total == null ? '' : `<div class="summary-row total"><span>${l('الإجمالي','Total')}</span><strong>${money(quote.total)}</strong></div>`}`;
}
function renderCart() {
  $('#cart-count').textContent = String(cart.reduce((s, x) => s + x.qty, 0));
  const box = $('#cart-lines'), sum = $('#cart-subtotal');
  const ready = Boolean(currentQuote && !currentQuote.issues.length);
  $('#to-checkout').disabled = !cart.length || !ready;
  document.querySelector('.steps [data-step="review"]').disabled = !reviewedQuote;
  document.querySelector('.steps [data-step="checkout"]').disabled = !cart.length || !ready;
  if (!cart.length) {
    box.innerHTML = '<p class="empty">' + l('السلة فارغة؛ اختر منتجاً للبدء.', 'Votre panier est vide.') + '</p>';
    sum.textContent = money(0);
    return;
  }
  box.innerHTML = cart.map((x, i) => {
    const issue = currentQuote?.issues.find(v => sameLine(v, x));
    return `<div class="line"><div><div class="line-name">${esc(x.name)}</div><div class="line-meta">${money(x.price)} ${l('للواحد','l’unité')}</div>
      ${issue ? `<p class="cart-issue">${l('الكمية أو الخيار لم يعد متاحاً','Quantité ou variante indisponible')}</p>
        <button type="button" data-fix="${i}">${issue.max > 0 ? l('تعديل للكمية المتاحة','Ajuster au stock') : l('إزالة المنتج','Retirer le produit')}</button>` : ''}
      <div class="line-qty"><button type="button" data-dec="${i}" aria-label="${l('إنقاص الكمية','Diminuer la quantité')}">−</button>
      <span>${x.qty}</span><button type="button" data-inc="${i}" aria-label="${l('زيادة الكمية','Augmenter la quantité')}">+</button>
      <button type="button" data-del="${i}">${l('حذف','Supprimer')}</button></div></div><div class="price">${money(x.price * x.qty)}</div></div>`;
  }).join('');
  sum.textContent = money(cart.reduce((s, x) => s + x.price * x.qty, 0));
}
async function refreshCart(wilaya = '') {
  if (!cart.length) { currentQuote = null; renderCart(); return null; }
  const sequence = ++quoteSequence;
  currentQuote = null; reviewedQuote = null; renderCart();
  try {
    const r = await fetch('/api/store/' + encodeURIComponent(slug) + '/quote', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cartItems(), wilaya, discountCode: wilaya ? ($('#checkout-form')?.elements.discountCode.value || '') : '' })
    });
    const q = await r.json();
    if (sequence !== quoteSequence) return null;
    if (!r.ok || !q.ok) {
      if (q.error === 'discount unavailable') {
        showMessage(l('رمز الخصم غير متاح لهذه السلة.', 'Ce code de réduction est indisponible pour ce panier.'));
        return null;
      }
      throw new Error('quote');
    }
    let priceChanged = false;
    for (const item of cart) {
      const line = q.lines.find(v => sameLine(v, item));
      if (line) {
        if (Number(item.price) !== line.unitPrice) priceChanged = true;
        item.name = line.name; item.price = line.unitPrice; item.max = Math.min(20, line.max);
      }
    }
    currentQuote = q; save(); renderCart();
    $('#checkout-totals').innerHTML = totalsHtml(q);
    if (priceChanged) showMessage(l('تم تحديث أسعار السلة. راجع الإجمالي قبل التأكيد.', 'Les prix du panier ont été actualisés. Vérifiez le total.'));
    return q;
  } catch (_) {
    if (sequence === quoteSequence) showMessage(l('تعذّر تحديث السلة. أعد المحاولة.', 'Impossible d’actualiser le panier. Réessayez.'));
    return null;
  }
}
$('#cart-lines')?.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = Number(b.dataset.inc ?? b.dataset.dec ?? b.dataset.del ?? b.dataset.fix);
  const line = cart[i]; if (!line) return;
  if (b.dataset.fix != null) {
    const issue = currentQuote?.issues.find(v => sameLine(v, line));
    if (!issue) return;
    if (issue.max > 0) line.qty = Math.min(20, issue.max); else cart.splice(i, 1);
  } else if (b.dataset.del != null) cart.splice(i, 1);
  else if (b.dataset.inc != null) {
    if (line.qty >= Math.min(20, line.max)) { showMessage(l('الكمية المتاحة محدودة','Stock disponible limité')); return; }
    line.qty++;
  } else line.qty = Math.max(1, line.qty - 1);
  cartChanged(); save(); showMessage(''); renderCart(); refreshCart();
});
$('#to-checkout')?.addEventListener('click', () => {
  if (!currentQuote || currentQuote.issues.length) return;
  showMessage(''); openDrawer('checkout');
  refreshCart($('#checkout-form [name="wilaya"]').value);
});
$('#refresh-cart')?.addEventListener('click', () => { showMessage(''); refreshCart(); });
window.addEventListener('storage', e => {
  if (e.key !== key || submitting) return;
  cart.splice(0, cart.length, ...parseCart(e.newValue));
  cartChanged(); renderCart();
  if (!drawer.hidden) { setStep('cart'); refreshCart(); }
});

  function utmFromUrl() {
    const q = new URLSearchParams(location.search);
    const current = ['utm_source','utm_medium','utm_campaign','utm_content'].reduce((m, k) => { if (q.get(k)) m[k] = q.get(k).slice(0, 80); return m; }, {});
    try {
      const storageKey = 'hares_campaign_' + slug;
      if (Object.keys(current).length) { sessionStorage.setItem(storageKey, JSON.stringify(current)); return current; }
      return JSON.parse(sessionStorage.getItem(storageKey) || '{}');
    } catch (_) { return current; }
  }
  if (slug) {
    fetch('/api/store/' + encodeURIComponent(slug) + '/attribution', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...utmFromUrl(), landingPath: location.pathname + location.search })
    }).catch(() => {});
  }

function errorMessage(code) {
  const errors = {
    'insufficient stock': ['الكمية المطلوبة لم تعد متاحة. راجع السلة.', 'Stock insuffisant. Vérifiez le panier.'],
    'product unavailable': ['أحد المنتجات لم يعد متاحاً.', 'Un produit est indisponible.'],
    'variant unavailable': ['أحد الخيارات لم يعد متاحاً.', 'Une variante est indisponible.'],
    'variant required': ['اختر خيار المنتج مجدداً.', 'Choisissez une variante.'],
    'missing fields': ['أكمل بيانات الطلب بشكل صحيح.', 'Complétez les coordonnées.'],
    'invalid wilaya': ['اختر ولاية صحيحة.', 'Choisissez une wilaya valide.'],
    'total changed': ['تغيّر الإجمالي. راجع السعر الجديد قبل الإرسال.', 'Le total a changé. Vérifiez le nouveau montant.'],
    'discount unavailable': ['رمز الخصم غير متاح لهذه السلة.', 'Ce code de réduction est indisponible pour ce panier.'],
    'idempotency conflict': ['تغيّرت بيانات الطلب. راجع الطلب مجدداً.', 'La commande a changé. Vérifiez-la à nouveau.'],
    'rate limited': ['حاول مجدداً بعد قليل.', 'Veuillez réessayer plus tard.']
  };
  return errors[code] ? l(...errors[code]) : l('تعذّر إرسال الطلب. حاول مجدداً.', 'Envoi impossible, veuillez réessayer.');
}
function renderReview(q, fields) {
  const lines = q.lines.map(x => `<div class="summary-row"><span>${esc(x.name)} × ${x.qty}</span><strong>${money(x.lineTotal)}</strong></div>`).join('');
  const address = [fields.customer, fields.phone, fields.wilaya, fields.commune, fields.address, fields.notes].filter(Boolean).map(esc).join('<br>');
  $('#review-details').innerHTML = `<div>${lines}</div><div class="review-address">${address}</div>${totalsHtml(q)}
    <p class="hint">${l('الدفع عند الاستلام','Paiement à la livraison')}</p>`;
}
const checkoutForm = $('#checkout-form');
checkoutForm?.addEventListener('input', () => {
  reviewedQuote = null; idem = null; formRevision++;
  document.querySelector('.steps [data-step="review"]').disabled = true;
});
checkoutForm?.elements.wilaya.addEventListener('change', e => refreshCart(e.target.value));
checkoutForm?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!cart.length) return;
  showMessage('');
  const fields = Object.fromEntries(new FormData(checkoutForm));
  const revision = formRevision;
  const button = $('#review-order'); button.disabled = true;
  const q = await refreshCart(fields.wilaya);
  button.disabled = false;
  if (!q || revision !== formRevision) return;
  if (q.issues.length) { openDrawer('cart'); showMessage(errorMessage('insufficient stock')); return; }
  reviewedQuote = { quote: q, fields };
  renderReview(q, fields); renderCart(); setStep('review');
  $('#submit-order').focus({ preventScroll: true });
});
$('#edit-checkout')?.addEventListener('click', () => openDrawer('checkout'));
$('#submit-order')?.addEventListener('click', async () => {
  if (!reviewedQuote || !cart.length || submitting) return;
  submitting = true; showMessage('');
  const btn = $('#submit-order'); btn.disabled = true;
  stepButtons.forEach(b => { b.disabled = true; });
  $('#close-cart').disabled = true; $('#edit-checkout').disabled = true;
  drawer.setAttribute('aria-busy', 'true');
  btn.textContent = l('جارٍ إرسال الطلب…', 'Envoi en cours…');
  idem = idem || (crypto.randomUUID ? crypto.randomUUID() : 'idem-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  const { quote, fields } = reviewedQuote;
  try {
    const r = await fetch('/api/store/' + encodeURIComponent(slug) + '/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
      body: JSON.stringify({ items: cartItems(), ...fields, utm: utmFromUrl(), idempotencyKey: idem, expectedTotal: quote.total })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) {
      if (['total changed','discount unavailable','insufficient stock','product unavailable','variant unavailable','variant required'].includes(j.error)) {
        reviewedQuote = null; idem = null;
        openDrawer('checkout'); await refreshCart(fields.wilaya);
      }
      showMessage(errorMessage(j.error)); return;
    }
    $('#success-code').textContent = j.code;
    $('#success-total').textContent = money(j.total ?? quote.total);
    $('#success-fee').textContent = money(j.shipFee ?? quote.shipFee);
    $('#success-confirm').href = '/c/' + j.confirmToken + suffix;
    $('#success-track').href = '/s/' + encodeURIComponent(slug) + '/order/' + j.confirmToken + suffix;
    cart.length = 0; cartChanged(); save(); renderCart(); checkoutForm.reset(); setStep('success');
  } catch (_) {
    showMessage(errorMessage());
  } finally {
    submitting = false; btn.disabled = false; btn.textContent = l('تأكيد وإرسال الطلب', 'Confirmer et envoyer');
    $('#close-cart').disabled = false; $('#edit-checkout').disabled = false;
    stepButtons.forEach(b => { b.disabled = false; }); drawer.removeAttribute('aria-busy'); renderCart();
  }
});
const storeReportForm = $('[data-store-report]');
storeReportForm?.addEventListener('submit', async e => {
  e.preventDefault();
  const status = storeReportForm.querySelector('[data-report-status]');
  const button = storeReportForm.querySelector('button[type="submit"]');
  const fields = new FormData(storeReportForm);
  button.disabled = true;
  status.textContent = l('جارٍ إرسال البلاغ…', 'Envoi du signalement…');
  try {
    const response = await fetch('/api/store/' + encodeURIComponent(slug) + '/report', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: fields.get('category'), details: fields.get('details') })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || 'request failed');
    storeReportForm.reset();
    status.textContent = l('تم استلام البلاغ لمراجعته.', 'Signalement reçu pour examen.');
  } catch (_) {
    status.textContent = l('تعذر إرسال البلاغ. حاول لاحقاً.', 'Envoi impossible. Réessayez plus tard.');
  } finally { button.disabled = false; }
});
  renderCart();
})();
