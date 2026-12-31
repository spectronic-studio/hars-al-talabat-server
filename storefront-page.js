const { SCENES, renderHeroScene, renderFeaturedScene } = require('./storefront-scenes');
const { sceneArtwork } = require('./storefront-artwork');

function renderStoreBody(data, { escHtml, safeImg, coverArtwork, productCard, t }) {
  const s = data.store, sec = data.sections, copy = sec.design || {};
  const l = (ar, fr) => t(data.lang, ar, fr);
  const scene = (SCENES[s.template] || SCENES['editorial-quiet']).key;
  const search = data.search || '';
  const filtered = Boolean(search || data.category || data.available);
  const catalogUrl = (changes = {}) => {
    const params = new URLSearchParams({ lang: data.lang || 'ar' });
    for (const [key, value] of Object.entries({ q: search, category: data.category, sort: data.sort, available: data.available, ...changes })) {
      if (value) params.set(key, String(value));
    }
    return `/s/${encodeURIComponent(s.slug)}?${escHtml(params.toString())}#products`;
  };
  const filters = `<form class="catalog-filters" action="/s/${encodeURIComponent(s.slug)}#products" method="get">
    <input type="hidden" name="lang" value="${escHtml(data.lang || 'ar')}">
    <label>${l('البحث', 'Recherche')}<input name="q" value="${escHtml(search)}" placeholder="${l('اسم المنتج', 'Nom du produit')}"></label>
    <label>${l('التصنيف', 'Catégorie')}<select name="category"><option value="">${l('كل التصنيفات', 'Toutes les catégories')}</option>
      ${data.categories.map(c => `<option value="${escHtml(c.slug)}" ${data.category === c.slug ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}</select></label>
    <label>${l('الترتيب', 'Tri')}<select name="sort">${[['',l('الأحدث','Récents')],['price_asc',l('السعر تصاعدياً','Prix croissant')],['price_desc',l('السعر تنازلياً','Prix décroissant')],['name',l('الاسم','Nom')]].map(([v,n]) => `<option value="${v}" ${data.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="availability-filter"><input type="checkbox" name="available" value="1" ${data.available ? 'checked' : ''}> ${l('المتوفر فقط', 'En stock')}</label>
    <button class="btn" type="submit">${l('تطبيق', 'Appliquer')}</button>
    ${filtered || data.sort ? `<a href="${catalogUrl({q:'',category:'',sort:'',available:''})}">${l('مسح الفلاتر', 'Effacer les filtres')}</a>` : ''}
  </form>`;
  const heroCopy = `<div class="hero-copy">
    <p class="hero-eyebrow"><span class="eyebrow-line"></span>${escHtml(copy.eyebrow || l('مجموعة المتجر', 'Collection de la boutique'))}</p>
    <h1>${escHtml(copy.headline || s.name)}</h1>
    <p class="hero-description">${escHtml(copy.tagline || s.description || l('اكتشف منتجات المتجر وتسوّق مباشرة.', 'Découvrez les produits de la boutique.'))}</p>
    ${sec.hidden.includes('products') ? '' : `<a class="btn hero-cta" href="#products">${l('اكتشف المنتجات', 'Découvrir les produits')} <span aria-hidden="true">↗</span></a>`}
  </div>`;
  const visual = `<div class="hero-visual">${safeImg(s.coverUrl) ? `<img class="hero-cover" src="${escHtml(safeImg(s.coverUrl))}" alt="" fetchpriority="high">` : sceneArtwork(scene)}</div>`;
  const searchForm = sec.hidden.includes('products') ? '' : `<form class="scene-search" action="/s/${encodeURIComponent(s.slug)}#products" method="get">
    <input type="hidden" name="lang" value="${escHtml(data.lang || 'ar')}">
    <label for="catalog-search">${l('ابحث في المنتجات', 'Rechercher un produit')}</label>
    <div><input id="catalog-search" name="q" value="${escHtml(search)}" placeholder="${l('اسم المنتج', 'Nom du produit')}"><button class="btn" type="submit">${l('بحث', 'Rechercher')} ↗</button></div>
  </form>`;
  const pageUrl = page => {
    return catalogUrl({ page });
  };
  const parts = {
    hero: renderHeroScene(s.template, { copy: heroCopy, visual, name: s.name, total: data.total, search: searchForm, l, esc: escHtml }),
    categories: data.categories.length ? `<section class="section"><div class="wrap"><h2>${l('التصنيفات', 'Catégories')}</h2><div class="chips">${data.categories.map(c => `<a class="chip" href="${catalogUrl({category:c.slug})}" ${data.category === c.slug ? 'aria-current="true"' : ''}>${escHtml(c.name)}</a>`).join('')}</div></div></section>` : '',
    featured: filtered ? '' : renderFeaturedScene(s.template, { products: data.products.filter(p => p.stock > 0), card: (p, i) => productCard(p, s.slug, data.lang, scene, i), l, hideProducts: sec.hidden.includes('products') }),
    products: `<section class="section products-section" id="products"><div class="wrap">
      <div class="section-heading"><div><p class="section-kicker">${l('تصفح المتجر', 'La boutique')}</p><h2>${l('جميع المنتجات', 'Tous les produits')}</h2></div>
      <span class="section-count">${escHtml(data.total)} ${l('منتج', 'articles')}</span></div>
      ${filters}
      ${data.products.length ? `<div class="grid">${data.products.map(p => productCard(p, s.slug, data.lang, scene)).join('')}</div>` : `<p class="empty">${l('لا توجد منتجات متاحة حالياً.', 'Aucun produit disponible.')}</p>`}
      ${data.total > data.limit ? `<nav class="pager" aria-label="${l('الصفحات', 'Pages')}">
        ${data.page > 1 ? `<a class="btn secondary" href="${pageUrl(data.page - 1)}">${l('السابق', 'Précédent')}</a>` : ''}
        ${data.page * data.limit < data.total ? `<a class="btn secondary" href="${pageUrl(data.page + 1)}">${l('التالي', 'Suivant')}</a>` : ''}
      </nav>` : ''}
    </div></section>`
  };
  return `<main>${sec.order.filter(k => k !== 'announcement' && !sec.hidden.includes(k)).map(k => parts[k] || '').join('')}</main>`;
}

module.exports = { renderStoreBody };
