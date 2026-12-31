// Storefront compositions. Each scene owns its hero and collection presentation.
const SCENES = {
  'editorial-quiet': { key: 'journal', count: 4, kicker: ['دفتر المتجر', 'Carnet de la boutique'] },
  'boutique-atelier': { key: 'gallery', count: 6, kicker: ['معرض المجموعة', 'Galerie de la collection'] },
  'catalog-clear': { key: 'catalog', count: 4, kicker: ['دليل المنتجات', 'Répertoire des produits'] },
  'fashion-runway': { key: 'lookbook', count: 4, kicker: ['كتاب الإطلالات', 'Carnet de silhouettes'] },
  'beauty-studio': { key: 'beauty', count: 3, kicker: ['مختبر الجمال', 'Studio de beauté'] },
  'tech-slate': { key: 'slate', count: 6, kicker: ['عرض التقنية', 'Sélection technologique'] },
  'artisan-pantry': { key: 'craft', count: 4, kicker: ['حكاية المنتجات', 'Histoire des produits'] },
  'heritage-luxe': { key: 'heritage', count: 4, kicker: ['مجموعة التراث', 'Collection héritage'] },
  'modern-pro': { key: 'business', count: 4, kicker: ['اختيارات الأعمال', 'Sélection professionnelle'] },
  'electro-circuit': { key: 'industrial', count: 6, kicker: ['الأجهزة والمعدات', 'Appareils et équipements'] },
  'digital-workspace': { key: 'workspace', count: 4, kicker: ['مساحة المنتجات الرقمية', 'Espace informatique'] },
  'playroom-kids': { key: 'playroom', count: 5, kicker: ['عالم الصغار', 'Le monde des petits'] }
};

function renderBrandMark(template) {
  const marks = {
    'editorial-quiet': '<path d="M5 4h12v16H5zM8 8h6m-6 4h6m-6 4h4"/>',
    'boutique-atelier': '<path d="M12 2l9 10-9 10L3 12zM7 12h10M12 6v12"/>',
    'catalog-clear': '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    'fashion-runway': '<path d="M4 20L12 3l8 17M7 14h10"/>',
    'beauty-studio': '<path d="M12 3c0 5-7 8-7 13a7 7 0 0014 0c0-5-7-8-7-13z"/>',
    'tech-slate': '<path d="M2 12h4l3-8 5 16 3-8h5"/>',
    'artisan-pantry': '<path d="M8 4h8l-1 6c7 5 5 11-3 11s-10-6-3-11zM7 15h10"/>',
    'heritage-luxe': '<circle cx="12" cy="12" r="9"/><path d="M12 5v7l5 3"/>',
    'modern-pro': '<path d="M3 18V9l9-5 9 5v9l-9 4zM3 9l9 5 9-5m-9 5v8"/>',
    'electro-circuit': '<path d="M13 2L5 14h6l-1 8 9-13h-7z"/>',
    'digital-workspace': '<rect x="2" y="4" width="20" height="15" rx="2"/><path d="M2 8h20m-16-2h1m2 0h1m2 13v3m-4 0h8"/>',
    'playroom-kids': '<path d="M12 3l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 8.2l5-.7z"/><circle cx="19" cy="18" r="2"/><circle cx="5" cy="18" r="2"/>'
  };
  return '<svg class="brand-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (marks[template] || marks['editorial-quiet']) + '</svg>';
}

function renderHeroScene(template, { copy, visual, name, total, search, l, esc }) {
  const scene = SCENES[template] || SCENES['editorial-quiet'];
  const label = l(...scene.kicker);
  const index = `<div class="scene-index"><span>${esc(label)}</span><span>${esc(total)} ${l('منتج', 'articles')}</span></div>`;
  const rule = `<div class="scene-rule" aria-hidden="true"><i></i><i></i><i></i></div>`;
  const layouts = {
    journal: `${index}<div class="wrap hero-inner journal-spread">${copy}${visual}</div>`,
    gallery: `<div class="wrap hero-inner gallery-stage">${visual}${copy}</div>`,
    catalog: `<div class="wrap hero-inner catalog-mast">${copy}${search}</div>`,
    lookbook: `<div class="wrap hero-inner lookbook-spread">${visual}<div class="lookbook-caption">${copy}${index}</div></div>`,
    beauty: `<div class="wrap hero-inner beauty-ritual"><div class="beauty-halo">${visual}</div>${copy}</div>`,
    slate: `<div class="wrap hero-inner slate-console">${copy}<div class="console-visual">${visual}</div>${index}</div>`,
    craft: `<div class="wrap hero-inner craft-story">${visual}<div class="craft-copy">${index}${copy}</div></div>`,
    heritage: `<div class="wrap hero-inner heritage-frame"><div class="heritage-heading">${rule}${copy}${rule}</div><div class="heritage-plate">${visual}</div></div>`,
    business: `<div class="wrap hero-inner business-modules">${copy}<div class="business-panel">${visual}${index}</div></div>`,
    industrial: `<div class="wrap hero-inner industrial-bay"><div class="industrial-copy">${index}${copy}</div><div class="industrial-display">${visual}</div></div>`,
    workspace: `<div class="wrap hero-inner workspace-layout">${copy}<div class="workspace-window"><div class="window-bar" aria-hidden="true"><i></i><i></i><i></i></div>${visual}</div>${search}</div>`,
    playroom: `<div class="wrap hero-inner playroom-world"><div class="playroom-copy">${index}${copy}${search}</div><div class="playroom-stage"><span class="playroom-orbit orbit-one" aria-hidden="true"></span><span class="playroom-orbit orbit-two" aria-hidden="true"></span>${visual}<span class="playroom-star star-one" aria-hidden="true">✦</span><span class="playroom-star star-two" aria-hidden="true">✦</span></div></div>`
  };
  return `<section class="hero scene--${scene.key}" aria-label="${esc(name)}">${layouts[scene.key]}</section>`;
}

function renderFeaturedScene(template, { products, card, l, hideProducts }) {
  if (!products.length) return '';
  const scene = SCENES[template] || SCENES['editorial-quiet'];
  const items = products.slice(0, scene.count);
  const cards = items.map((p, i) => card(p, i));
  const heading = `<div class="section-heading"><div><p class="section-kicker">${l(...scene.kicker)}</p><h2>${l('من مختاراتنا', 'Notre sélection')}</h2></div>
    ${hideProducts ? '' : `<a class="section-link" href="#products">${l('عرض الكل', 'Tout voir')} ↗</a>`}</div>`;
  const layouts = {
    journal: `<div class="feature-layout journal-pages"><div class="journal-lead">${cards[0]}</div><div class="journal-notes">${cards.slice(1).join('')}</div></div>`,
    gallery: `<div class="rail-controls"><button type="button" data-rail-prev aria-label="${l('السابق', 'Précédent')}">←</button><button type="button" data-rail-next aria-label="${l('التالي', 'Suivant')}">→</button></div><div class="feature-rail" tabindex="0" aria-label="${l('معرض المنتجات', 'Galerie de produits')}">${cards.join('')}</div>`,
    catalog: `<div class="feature-layout catalog-rows">${cards.join('')}</div>`,
    lookbook: `<div class="feature-layout lookbook-pages">${cards.join('')}</div>`,
    beauty: `<div class="feature-layout beauty-trio"><div class="beauty-lead">${cards[0]}</div><div class="beauty-pair">${cards.slice(1).join('')}</div></div>`,
    slate: `<div class="feature-layout slate-grid">${cards.join('')}</div>`,
    craft: `<div class="feature-layout craft-mosaic"><div class="craft-lead">${cards[0]}</div><div class="craft-pair">${cards.slice(1).join('')}</div></div>`,
    heritage: `<div class="feature-layout heritage-gallery">${cards.join('')}</div>`,
    business: `<div class="feature-layout business-grid">${cards.join('')}</div>`,
    industrial: `<div class="feature-layout industrial-list">${cards.join('')}</div>`,
    workspace: `<div class="feature-layout workspace-grid"><div class="workspace-lead">${cards[0]}</div><div class="workspace-tiles">${cards.slice(1).join('')}</div></div>`,
    playroom: `<div class="feature-layout playroom-parade"><div class="playroom-lead">${cards[0]}</div><div class="playroom-toys">${cards.slice(1).join('')}</div></div>`
  };
  return `<section class="section featured-section scene-feature--${scene.key}" id="featured"><div class="wrap">${heading}${layouts[scene.key]}</div></section>`;
}

module.exports = { SCENES, renderHeroScene, renderFeaturedScene, renderBrandMark };
