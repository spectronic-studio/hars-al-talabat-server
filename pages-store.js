/* قالب «متجر تحريري هادئ»: عرض فقط، بلا أي قواعد تسعير أو مخزون */
const { escHtml, WILAYA_NAMES } = require('./pages');
const { normalizeTemplate, normalizeDesign, normalizeTheme } = require('./db/store-data');
const { renderBrandMark } = require('./storefront-scenes');
const t = (lang, ar, fr) => lang === 'fr' ? fr : ar;
const suffix = lang => lang === 'fr' ? '?lang=fr' : '';

function jsonData(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
function themeStyle(theme) {
  return ':root{' + Object.entries(theme).map(([k, v]) => `${k}:${v}`).join(';') + '}';
}
function safeImg(url) {
  const s = String(url || '').trim();
  return /^\/(assets|uploads|img|media)\/[A-Za-z0-9._/-]+$/.test(s) || /^https:\/\/[A-Za-z0-9.-]+\/[A-Za-z0-9._~/%?&=-]+$/.test(s) ? s : null;
}
function priceHtml(p, lang) {
  const cur = t(lang, 'دج', 'DA');
  const compare = p.compareAt && Number(p.compareAt) > p.price
    ? `<span class="compare">${Number(p.compareAt).toLocaleString('ar-DZ')} ${cur}</span>` : '';
  return `<span class="price">${Number(p.price).toLocaleString('ar-DZ')} <small>${cur}</small></span>${compare}`;
}
function stockBadge(p, lang) {
  const n = Number(p.stock);
  if (n <= 0) return `<span class="badge bad">■ ${t(lang, 'غير متاح', 'Indisponible')}</span>`;
  if (n <= 3) return `<span class="badge warn">● ${t(lang, 'متبقي', 'Restant')} ${n}</span>`;
  return `<span class="badge ok">● ${t(lang, 'متاح', 'Disponible')}</span>`;
}
function productCard(p, slug, lang, scene = 'journal', index = 0) {
  const img = safeImg(p.images?.[0]?.url);
  const href = `/s/${encodeURIComponent(slug)}/products/${encodeURIComponent(p.slug)}` + suffix(lang);
  const media = img
    ? `<img src="${escHtml(img)}" alt="${escHtml(p.images[0].alt || p.name)}" loading="lazy">`
    : `<span class="ph" aria-hidden="true">${escHtml(String(p.name || '').slice(0, 1))}</span>`;
  const title = `<h3 class="card-title"><a href="${escHtml(href)}">${escHtml(p.name)}</a></h3>`;
  const price = `<div class="card-price">${priceHtml(p, lang)}</div>`;
  const detail = ['slate', 'industrial', 'workspace', 'catalog'].includes(scene)
    ? `<div class="card-detail">${p.sku ? escHtml(p.sku) : stockBadge(p, lang)}</div>`
    : '';
  const number = ['journal', 'lookbook', 'craft', 'heritage'].includes(scene)
    ? `<span class="card-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>` : '';
  return `<article class="card" data-card-scene="${scene}">
    ${number}
    <div class="card-media"><a href="${escHtml(href)}" aria-label="${escHtml(p.name)}">${media}</a></div>
    <div class="card-body">
      <div class="card-heading">${title}${price}</div>
      ${detail || `<div class="card-stock">${stockBadge(p, lang)}</div>`}
      <div class="card-foot">
        ${p.variants?.length && p.stock > 0 ? `<a class="btn" href="${escHtml(href)}">${t(lang, 'اختر الخيار', 'Choisir une variante')}</a>` : `<button type="button" class="btn" data-add="${escHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>
          ${p.variants?.length ? t(lang, 'اختر الخيار في صفحة المنتج', 'Choisir une variante') : p.stock <= 0 ? t(lang, 'غير متاح', 'Indisponible') : t(lang, 'أضف إلى السلة', 'Ajouter au panier')}
        </button>`}
      </div>
    </div></article>`;
}
function shell({ title, theme, slug, data, body, productLayout = 'standard' }) {
  const lang = data.lang || 'ar';
  const l = (ar, fr) => t(lang, ar, fr);
  const design = normalizeDesign(data.sections?.design);
  const template = normalizeTemplate(data.store.template);
  const baseTheme = normalizeTheme(normalizeTheme({})), activeTheme = normalizeTheme(theme);
  const defaultTheme = Object.keys(baseTheme).every(key => activeTheme[key] === baseTheme[key]);
  const safeProductLayout = ['standard', 'gallery', 'editorial', 'technical'].includes(productLayout) ? productLayout : 'standard';
  const designAttrs = Object.entries(design).filter(([key, value]) => typeof value === 'string' && !['headline', 'tagline', 'eyebrow'].includes(key))
    .map(([key, value]) => ` data-${key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${value}"`).join('');
  const dimensions = { radiusPx: 'radius', gapPx: 'gap', sectionPx: 'section', titlePx: 'title', heroPx: 'hero' };
  const customStyles = Object.entries(dimensions).filter(([key]) => design[key] != null)
    .map(([key, name]) => `--custom-${name}:${design[key]}px`).join(';');
  const customFlags = Object.entries(dimensions).filter(([key]) => design[key] != null)
    .map(([, name]) => ` data-custom-${name}="true"`).join('');
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'fr' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="icon" href="data:,">
<title>${escHtml(title)}</title>
${require('./store-seo').head(data)}
<link rel="stylesheet" href="/assets/tokens.css">
<link rel="stylesheet" href="/assets/components.css">
<link rel="stylesheet" href="/assets/store.css">
<link rel="stylesheet" href="/assets/store-scenes.css">
<style>${themeStyle(theme)}</style>
</head>
<body data-template="${template}" data-default-theme="${defaultTheme}" data-product-layout="${safeProductLayout}"${designAttrs}${customFlags} style="${customStyles}">
${data.sections?.hidden?.includes('announcement') ? '' : `<div class="announce">${l('تسوق بسهولة · الدفع عند الاستلام', 'Paiement à la livraison')}</div>`}
<header class="sh"><div class="wrap sh-in">
  <a class="brand" href="/s/${encodeURIComponent(slug)}${suffix(lang)}">
    ${safeImg(data.store.logoUrl) ? `<img src="${escHtml(safeImg(data.store.logoUrl))}" alt="">` : renderBrandMark(template)}
    <span>${escHtml(data.store.name)}</span>
  </a>
  <nav class="shop-nav" aria-label="${l('تصفح المتجر', 'Navigation boutique')}">
    ${data.sections?.hidden?.includes('featured') ? '' : `<a href="/s/${encodeURIComponent(slug)}${suffix(lang)}#featured">${l('المختارات', 'Sélection')}</a>`}
    ${data.sections?.hidden?.includes('products') ? '' : `<a href="/s/${encodeURIComponent(slug)}${suffix(lang)}#products">${l('كل المنتجات', 'Tous les produits')}</a>`}
  </nav>
  <a class="btn secondary" href="?lang=${lang === 'fr' ? 'ar' : 'fr'}" lang="${lang === 'fr' ? 'ar' : 'fr'}">${lang === 'fr' ? 'عربي' : 'FR'}</a>
  <button type="button" class="cart-btn" id="open-cart" aria-label="${l('فتح السلة', 'Ouvrir le panier')}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>${l('السلة', 'Panier')} <span class="count" id="cart-count">0</span></button>
</div></header>
${body}
<div class="drawer-backdrop" id="backdrop" hidden></div>
<aside class="drawer" id="drawer" data-step="cart" role="dialog" aria-modal="true" aria-label="${l('السلة وإتمام الطلب', 'Panier et commande')}" hidden>
  <div class="drawer-head"><h2>${l('سلة الطلب', 'Panier')}</h2><button type="button" class="icon-btn" id="close-cart" aria-label="${l('إغلاق', 'Fermer')}">✕</button></div>
  <div class="steps">
    <button type="button" data-step="cart" aria-current="step">1 · ${l('السلة', 'Panier')}</button>
    <button type="button" data-step="checkout">2 · ${l('البيانات', 'Coordonnées')}</button>
    <button type="button" data-step="review">3 · ${l('المراجعة', 'Vérification')}</button>
  </div>
  <div class="drawer-scroll">
    <div class="alert" id="checkout-alert" role="status" aria-live="polite"></div>
    <div class="shopping">
      <div id="cart-lines"></div>
      <div class="summary-row"><span>${l('المجموع الفرعي', 'Sous-total')}</span><strong id="cart-subtotal">0 ${l('دج', 'DA')}</strong></div>
      <p class="hint">${l('تُحسب رسوم التوصيل عند إتمام الطلب حسب الولاية.', 'Les frais de livraison dépendent de la wilaya et seront affichés avant l’envoi.')}</p>
      <button type="button" class="btn secondary block" id="refresh-cart">${l('تحديث السلة', 'Actualiser le panier')}</button>
      <button type="button" class="btn block" id="to-checkout" disabled>${l('متابعة لإتمام الطلب', 'Passer la commande')}</button>
    </div>
    <div class="checkout">
      <form id="checkout-form">
        <label class="field"><span>${l('الاسم الكامل *', 'Nom complet *')}</span><input name="customer" required maxlength="80" autocomplete="name"></label>
        <label class="field"><span>${l('رقم الهاتف *', 'Téléphone *')}</span><input name="phone" required inputmode="tel" maxlength="30" autocomplete="tel" placeholder="05XXXXXXXX"></label>
        <label class="field"><span>${l('الولاية *', 'Wilaya *')}</span><select name="wilaya" required><option value="">${l('اختر الولاية', 'Choisir la wilaya')}</option>${WILAYA_NAMES.map(w => `<option value="${escHtml(w)}">${escHtml(w)}</option>`).join('')}</select></label>
        <label class="field"><span>${l('البلدية *', 'Commune *')}</span><input name="commune" required maxlength="80"></label>
        <label class="field"><span>${l('العنوان بالتفصيل', 'Adresse détaillée')}</span><input name="address" maxlength="200"></label>
        <label class="field"><span>${l('ملاحظة اختيارية', 'Note facultative')}</span><textarea name="notes" maxlength="200"></textarea></label>
          <label class="field"><span>${l('رمز الخصم (اختياري)', 'Code de réduction (facultatif)')}</span><input name="discountCode" maxlength="40" autocomplete="off" dir="ltr"></label>
        <div class="checkout-totals" id="checkout-totals" aria-live="polite"></div>
        <button type="submit" class="btn block" id="review-order">${l('مراجعة الطلب', 'Vérifier la commande')}</button>
        <p class="hint">${l('الدفع عند الاستلام (COD) · لا يلزم إنشاء حساب · قد يتواصل معك التاجر لتأكيد الطلب.', 'Paiement à la livraison · Aucun compte requis · Le commerçant peut vous contacter.')}</p>
      </form>
    </div>
    <div class="review">
      <h3>${l('مراجعة الطلب', 'Vérification de la commande')}</h3>
      <div id="review-details"></div>
      <button type="button" class="btn block" id="submit-order">${l('تأكيد وإرسال الطلب', 'Confirmer et envoyer')}</button>
      <button type="button" class="btn secondary block" id="edit-checkout">${l('تعديل البيانات', 'Modifier les coordonnées')}</button>
    </div>
    <div class="success">
      <div class="alert ok">${l('تم تسجيل طلبك بنجاح على الخادم.', 'Votre commande a été enregistrée.')}</div>
      <p>${l('رقم الطلب:', 'Numéro de commande :')} <span class="order-code" id="success-code"></span></p>
      <div class="summary-row"><span>${l('الإجمالي شامل التوصيل', 'Total avec livraison')}</span><strong id="success-total"></strong></div>
      <div class="summary-row"><span>${l('رسوم التوصيل', 'Frais de livraison')}</span><span id="success-fee"></span></div>
      <p class="hint">${l('قد يتواصل معك التاجر لتأكيد الطلب قبل الإرسال.', 'Le commerçant peut vous contacter avant l’envoi.')}</p>
      <p><a class="btn secondary" id="success-confirm" href="#">${l('تأكيد أو تعديل الطلب', 'Confirmer la commande')}</a></p>
      <p><a id="success-track" href="#">${l('متابعة حالة الطلب', 'Suivre la commande')}</a></p>
    </div>
  </div>
</aside>
<footer class="sf"><div class="wrap sf-in">
  <span>${escHtml(data.store.contact?.phone ? l('للتواصل: ', 'Contact : ') + data.store.contact.phone : l('شكراً لتسوقك من ', 'Merci de votre visite chez ') + data.store.name)}</span>
  <span class="powered">${l('يعمل بواسطة HARES', 'Propulsé par HARES')} · <a href="/api/privacy" rel="noopener">${l('الخصوصية', 'Confidentialité')}</a></span>
  <details class="store-report"><summary>${l('الإبلاغ عن مشكلة في المتجر', 'Signaler un problème avec cette boutique')}</summary>
    <form data-store-report><label>${l('نوع البلاغ', 'Motif')}<select name="category" required>
      <option value="illegal_content">${l('محتوى أو منتجات غير قانونية', 'Contenu ou produits illégaux')}</option>
      <option value="counterfeit">${l('اشتباه تقليد أو تزوير', 'Contrefaçon présumée')}</option>
      <option value="fraud">${l('اشتباه احتيال', 'Fraude présumée')}</option>
      <option value="privacy">${l('مشكلة خصوصية', 'Problème de confidentialité')}</option>
      <option value="other">${l('سبب آخر', 'Autre motif')}</option>
    </select></label><label>${l('التفاصيل (20 حرفاً على الأقل)', 'Détails (20 caractères minimum)')}<textarea name="details" minlength="20" maxlength="2000" required></textarea></label>
    <button class="btn secondary" type="submit">${l('إرسال البلاغ', 'Envoyer le signalement')}</button><p data-report-status role="status" aria-live="polite"></p></form>
  </details>
</div></footer>
<script id="store-data" type="application/json">${jsonData(data)}</script>
<script src="/assets/store.js" defer></script>
<script src="/assets/metrics.js" defer></script>
</body></html>`;
}

function coverArtwork() {
  return `<div class="hero-art" aria-hidden="true">
    <svg viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <linearGradient id="art-wall" x2="1" y2="1"><stop stop-color="var(--color-background)"/><stop offset="1" stop-color="var(--color-accent)"/></linearGradient>
        <linearGradient id="art-fold" x1="0" y1="0" x2=".9" y2=".85">
          <stop stop-color="var(--color-accent)"/><stop offset=".46" stop-color="var(--color-primary)"/><stop offset=".72" stop-color="var(--color-primary-hover)"/><stop offset="1" stop-color="var(--color-accent)"/>
        </linearGradient>
        <filter id="art-grain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/></filter>
      </defs>
      <path fill="url(#art-wall)" d="M0 0h900v600H0z"/>
      <path fill="var(--color-accent)" opacity=".55" d="M-40 490C170 380 180 100 410 76S770 265 960 110V640H-40z"/>
      <path fill="url(#art-fold)" d="M-80 560C120 503 189 286 307 178C420 75 552 104 643 210C732 315 820 293 960 193V650H-80z"/>
      <path fill="none" stroke="var(--color-background)" stroke-opacity=".32" stroke-width="2" d="M-60 547C133 482 202 279 318 180C427 87 551 111 640 215"/>
      <path fill="var(--color-primary)" opacity=".42" d="M-40 620C200 519 313 377 493 358C657 340 764 485 960 358V650H-40z"/>
      <path fill="var(--color-primary)" opacity=".58" d="M90 630C301 478 418 425 562 447S817 510 950 419V650z"/>
      <path fill="#fff" opacity=".09" filter="url(#art-grain)" d="M0 0h900v600H0z"/>
    </svg>
  </div>`;
}

function renderStorePage(data) {
  const { renderStoreBody } = require('./storefront-page');
  const body = renderStoreBody(data, { escHtml, safeImg, coverArtwork, productCard, t });
  const category = (data.categories || []).find(c => c.slug === data.category);
  return shell({ title: category ? category.name + ' — ' + data.store.name : data.store.seoTitle || data.store.name,
    theme: data.theme, slug: data.store.slug, data, body });
}

function renderCampaignPage(data, campaign) {
  const lang = data.lang || 'ar', l = (ar, fr) => t(lang, ar, fr), slug = data.store.slug;
  const product = campaign.product;
  const body = `<main class="wrap pdp campaign-landing"><div class="pdp-info">
    <p class="hero-eyebrow">${l('حملة خاصة من', 'Offre de la boutique')} · ${escHtml(data.store.name)}</p>
    <h1>${escHtml(campaign.title)}</h1>
    ${campaign.copy ? `<p class="pdp-desc">${escHtml(campaign.copy).replace(/\n/g, '<br>')}</p>` : ''}
    ${product ? `<article class="card campaign-product">
      ${safeImg(product.images?.[0]?.url) ? `<img src="${escHtml(safeImg(product.images[0].url))}" alt="${escHtml(product.images[0].alt || product.name)}" loading="lazy">` : ''}
      <div class="card-body"><h2>${escHtml(product.name)}</h2><p>${priceHtml(product, lang)}</p>
        <a class="btn" href="/s/${encodeURIComponent(slug)}/products/${encodeURIComponent(product.slug)}${suffix(lang)}">${l('اكتشف المنتج', 'Découvrir le produit')}</a></div>
    </article>` : `<a class="btn" href="/s/${encodeURIComponent(slug)}${suffix(lang)}#products">${l('تصفح منتجات المتجر', 'Voir les produits')}</a>`}
    <p><a href="/s/${encodeURIComponent(slug)}${suffix(lang)}">${l('العودة إلى المتجر', 'Retour à la boutique')}</a></p>
  </div></main>`;
  return shell({ title: campaign.title + ' — ' + data.store.name, theme: data.theme, slug, data: { ...data, campaign }, body });
}

function renderProductPage(data, product) {
  const s = data.store, l = (ar, fr) => t(data.lang, ar, fr);
  const layout = ['gallery', 'editorial', 'technical'].includes(product.pageStyle) ? product.pageStyle : 'standard';
  const variants = product.variants || [], selected = variants.find(v => v.stock > 0);
  const images = (product.images || []).filter(i => safeImg(i.url));
  const media = images.length
    ? `<img id="pdp-main-image" src="${escHtml(images[0].url)}" alt="${escHtml(images[0].alt || product.name)}">`
    : `<span class="ph" aria-hidden="true">${escHtml(String(product.name || '').slice(0, 1))}</span>`;
  const body = `<main class="wrap pdp pdp--${layout}" id="pdp">
    <div class="pdp-gallery">
      <div class="pdp-media">${media}</div>
      ${images.length > 1 ? `<div class="pdp-thumbnails" aria-label="${l('صور المنتج','Images du produit')}">
        ${images.map((im, i) => `<button type="button" data-gallery-index="${i}" aria-pressed="${i === 0}" aria-label="${l('صورة','Image')} ${i + 1}"><img src="${escHtml(im.url)}" alt=""></button>`).join('')}
      </div>` : ''}
    </div>
    <div class="pdp-info">
      <p><a href="/s/${encodeURIComponent(s.slug)}${suffix(data.lang)}">${l('← العودة إلى', '← Retour à')} ${escHtml(s.name)}</a></p>
      <h1>${escHtml(product.name)}</h1>
      <div class="pdp-price">${priceHtml({ ...product, price: selected?.price ?? product.price }, data.lang)}</div>
      <div class="pdp-stock">${stockBadge({ stock: selected?.stock ?? product.stock }, data.lang)}</div>
      ${product.description ? `<p class="pdp-desc">${escHtml(product.description)}</p>` : ''}
      ${variants.length ? `<fieldset class="pdp-variants"><legend>${l('اختر الخيار', 'Choisir une variante')}</legend><div class="options">
        ${variants.map(v => `<button type="button" class="opt" data-variant="${escHtml(v.id)}" aria-pressed="${v.id === selected?.id}" ${v.stock <= 0 ? 'disabled' : ''}>${escHtml(v.name)} · ${money(v.price, data.lang)}</button>`).join('')}
      </div></fieldset>` : ''}
      <div class="pdp-actions">
        <div class="qty"><button type="button" id="qty-minus" aria-label="${l('إنقاص', 'Diminuer')}">−</button><output id="pdp-qty">1</output><button type="button" id="qty-plus" aria-label="${l('زيادة', 'Augmenter')}">+</button></div>
        <button type="button" class="btn block" data-add="${escHtml(product.id)}" ${product.stock <= 0 || (variants.length && !selected) ? 'disabled' : ''}>${l('أضف إلى السلة', 'Ajouter au panier')}</button>
      </div>
      <p class="hint">${l('الدفع عند الاستلام · تُتحقق الأسعار والمخزون على الخادم قبل تسجيل الطلب.', 'Paiement à la livraison · Prix et stock vérifiés avant enregistrement.')}</p>
    </div>
  </main>`;
  return shell({ title: product.name + ' — ' + s.name, theme: data.theme, slug: s.slug, data: { ...data, product }, body, productLayout: layout });
}

function money(n, lang) { return Number(n || 0).toLocaleString(lang === 'fr' ? 'fr-DZ' : 'ar-DZ') + (lang === 'fr' ? ' DA' : ' دج'); }

const STATUS = {
  wait: ['● جديد', 'warn'], new: ['● جديد', 'warn'], await_confirm: ['● ينتظر التأكيد', 'warn'],
  confirmed: ['✓ مؤكد', 'ok'], ready: ['✓ جاهز للشحن', 'ok'], shipment_created: ['✓ تم إنشاء الشحنة', 'ok'],
  shipped: ['✓ تم الشحن', 'ok'], in_transit: ['✓ في الطريق', 'ok'], delivered: ['✓ تم التسليم', 'ok'],
  cancelled: ['✕ ملغي', 'bad'], returned: ['✕ مرتجع', 'bad']
};
function renderTrackingPage(data, order) {
  const l = (ar, fr) => t(data.lang, ar, fr);
  const frStatus = { wait: '● Nouveau', new: '● Nouveau', await_confirm: '● En attente de confirmation', confirmed: '✓ Confirmée', ready: '✓ Prête à expédier', shipment_created: '✓ Expédition créée', shipped: '✓ Expédiée', in_transit: '✓ En transit', delivered: '✓ Livrée', cancelled: '✕ Annulée', returned: '✕ Retournée' };
  const [arLabel, tone] = STATUS[order.status] || ['● ' + escHtml(order.status), 'warn'];
  const label = data.lang === 'fr' ? frStatus[order.status] || arLabel : arLabel;
  const body = `<main class="wrap section"><h1>${l('متابعة الطلب', 'Suivi de commande')} ${escHtml(order.code)}</h1>
    <p><span class="badge ${tone}">${label}</span></p>
    <p>${l('عدد المنتجات:', 'Nombre de produits :')} ${escHtml(order.itemsCount)} ${order.total != null ? '· ' + l('الإجمالي: ', 'Total : ') + money(order.total, data.lang) : ''}</p>
      ${order.tracking ? `<p>${l('شركة التوصيل', 'Transporteur')} · ${escHtml(order.carrier)}<br>${l('رقم التتبع', 'Numéro de suivi')} · <strong dir="ltr">${escHtml(order.tracking)}</strong></p>` : ''}
      <ol class="tracking-timeline">${(order.history || []).map(e => {
        const status = STATUS[e.status] || STATUS.new;
        const french = frStatus[e.status] || frStatus.new;
        const date = new Date(e.at);
        return `<li><strong>${data.lang === 'fr' ? french : status[0]}</strong> <time datetime="${escHtml(date.toISOString())}">${escHtml(date.toLocaleString(data.lang === 'fr' ? 'fr-DZ' : 'ar-DZ'))}</time></li>`;
      }).join('')}</ol>
    <p><a href="/s/${encodeURIComponent(data.store.slug)}${suffix(data.lang)}">${l('العودة إلى المتجر', 'Retour à la boutique')}</a></p>
  </main>`;
  return shell({ title: l('متابعة الطلب', 'Suivi de commande') + ' — ' + data.store.name, theme: data.theme, slug: data.store.slug, data: { ...data, noindex: true }, body });
}

module.exports = { renderStorePage, renderProductPage, renderCampaignPage, renderTrackingPage, safeImg };
