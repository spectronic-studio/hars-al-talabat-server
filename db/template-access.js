const { query, withTx } = require('./pool');
const subscriptions = require('./subscriptions');
const fail = (status, message, code = '') => Object.assign(new Error(message), { status, code });

const FREE_TEMPLATES = ['editorial-quiet', 'catalog-clear', 'modern-pro'];
const PREMIUM_TEMPLATES = [
  ['boutique-atelier', 'بوتيك أتيليه', 'أزياء فاخرة ومتاجر بوتيك', 'fashion'],
  ['fashion-runway', 'مدرج الموضة', 'ألبسة عصرية وشبابية', 'fashion'],
  ['beauty-studio', 'استوديو الجمال', 'عطور ومستحضرات عناية وتجميل', 'beauty'],
  ['tech-slate', 'تقنية داكنة', 'إلكترونيات وإكسسوارات تقنية', 'technology'],
  ['artisan-pantry', 'دار الحرف', 'حرف يدوية وأطعمة ومنتجات محلية', 'artisan'],
  ['heritage-luxe', 'دار الإرث', 'ساعات وعطور وملابس بطابع Old Money', 'luxury'],
  ['electro-circuit', 'دائرة كهربائية', 'أجهزة كهربائية وإلكترونية', 'electrical'],
  ['digital-workspace', 'مساحة رقمية', 'حواسيب وبرمجيات ومنتجات رقمية', 'digital'],
  ['playroom-kids', 'عالم الصغار', 'ألعاب أطفال وهدايا وملابس للصغار', 'kids']
].map(([code, name, audience, category]) => ({ code, name, audience, category }));
const PREMIUM_CODES = PREMIUM_TEMPLATES.map(t => t.code);
const PRODUCT_LAYOUTS = [
  { code: 'standard', name: 'كلاسيكي', premium: false },
  { code: 'gallery', name: 'معرض بصري', premium: true },
  { code: 'editorial', name: 'قصة تحريرية', premium: true },
  { code: 'technical', name: 'مواصفات تقنية', premium: true }
];

function hasAllTemplates(plan) {
  return plan?.features?.premium_templates === true;
}
function ownsTemplate(entitlements, code) {
  return entitlements.some(item => item.template_code === code && item.status === 'active');
}
async function canUseTemplate(client, workspaceId, code) {
  if (FREE_TEMPLATES.includes(code)) return true;
  if (!PREMIUM_CODES.includes(code)) return false;
  const catalog = await client.query('SELECT lifecycle_status FROM template_catalog WHERE template_code=$1', [code]);
  if (!catalog.rowCount || catalog.rows[0].lifecycle_status !== 'active') return false;
  const plan = await subscriptions.locked(client, workspaceId);
  if (hasAllTemplates(plan)) return true;
  const result = await client.query(`SELECT 1 FROM template_purchases
    WHERE workspace_id=$1 AND template_code=$2 AND status='active' LIMIT 1`, [workspaceId, code]);
  return result.rowCount > 0;
}
async function assertTemplateAccess(client, workspaceId, code) {
  if (!(await canUseTemplate(client, workspaceId, code))) {
    throw fail(403, 'template requires a purchase or premium plan', 'template_locked');
  }
}
async function assertProductLayoutAccess(client, workspaceId, layout) {
  if (layout === 'standard') return;
  if (!PRODUCT_LAYOUTS.some(item => item.code === layout)) throw fail(400, 'invalid product page layout', 'invalid_product_layout');
  const plan = await subscriptions.locked(client, workspaceId);
  if (plan.features?.advanced_product_pages === true) return;
  const store = await client.query('SELECT template FROM stores WHERE workspace_id=$1', [workspaceId]);
  if (!store.rowCount || !(await canUseTemplate(client, workspaceId, store.rows[0].template))) {
    throw fail(403, 'premium product pages require a premium template or plan', 'product_layout_locked');
  }
}
async function requireProductLayoutAccess(workspaceId, layout) {
  return withTx(client => assertProductLayoutAccess(client, workspaceId, layout));
}

async function access(workspaceId) {
  return withTx(async client => {
    const plan = await subscriptions.locked(client, workspaceId);
    const store = await client.query('SELECT template FROM stores WHERE workspace_id=$1', [workspaceId]);
    const purchases = await client.query(`SELECT template_code,status,grant_source,price_dzd
      FROM template_purchases WHERE workspace_id=$1 AND status IN ('active','pending')`, [workspaceId]);
    const prices = await client.query('SELECT template_code,price_dzd,purchasable,lifecycle_status FROM template_catalog ORDER BY template_code');
    const byPrice = new Map(prices.rows.map(row => [row.template_code, row]));
    const allTemplates = [
      ...FREE_TEMPLATES.map(code => ({ code, tier: 'basic', included: true, owned: true, available: true, pending: false, priceDzd: 0, purchasable: false })),
      ...PREMIUM_TEMPLATES.map(template => {
        const price = byPrice.get(template.code) || {};
        const entitlement = purchases.rows.find(item => item.template_code === template.code);
        const planIncluded = hasAllTemplates(plan);
        const active = price.lifecycle_status !== 'maintenance' && price.lifecycle_status !== 'retired';
        return { ...template, tier: 'premium', included: planIncluded, owned: ownsTemplate(purchases.rows, template.code),
          pending: entitlement?.status === 'pending', priceDzd: Number(price.price_dzd || 0),
          purchasable: !!price.purchasable && Number(price.price_dzd) > 0,
          lifecycleStatus: price.lifecycle_status || 'active', available: active && (planIncluded || ownsTemplate(purchases.rows, template.code)) };
      })
    ];
    const currentTemplate = store.rows[0]?.template || FREE_TEMPLATES[0];
    const currentTemplateIncluded = FREE_TEMPLATES.includes(currentTemplate) || hasAllTemplates(plan) || ownsTemplate(purchases.rows, currentTemplate);
    return { plan: { code: plan.code, name: plan.name, features: plan.features || {} }, templates: allTemplates,
      currentTemplate, productLayoutsEnabled: plan.features?.advanced_product_pages === true || currentTemplateIncluded,
      productLayouts: PRODUCT_LAYOUTS };
  });
}

async function requestPurchase(workspaceId, userId, code) {
  return withTx(async client => {
    const plan = await subscriptions.locked(client, workspaceId);
    if (!PREMIUM_CODES.includes(code)) throw fail(400, 'template is not individually purchasable', 'invalid_template');
    if (hasAllTemplates(plan)) throw fail(409, 'premium plan already includes all templates', 'already_included');
    const prior = await client.query(`SELECT id,status FROM template_purchases
      WHERE workspace_id=$1 AND template_code=$2 AND status IN ('pending','active')`, [workspaceId, code]);
    if (prior.rowCount) throw fail(409, prior.rows[0].status === 'active' ? 'template already owned' : 'template purchase is already pending', 'purchase_exists');
    const price = await client.query('SELECT price_dzd,purchasable,lifecycle_status FROM template_catalog WHERE template_code=$1', [code]);
    if (price.rowCount && price.rows[0].lifecycle_status !== 'active') throw fail(409, 'template is unavailable for maintenance', 'template_unavailable');
    if (!price.rowCount || !price.rows[0].purchasable || Number(price.rows[0].price_dzd) <= 0) {
      throw fail(409, 'template price is not configured yet', 'template_price_unconfigured');
    }
    try {
      const result = await client.query(`INSERT INTO template_purchases(workspace_id,template_code,price_dzd,requested_by)
        VALUES($1,$2,$3,$4) RETURNING id,status,price_dzd,requested_at`, [workspaceId, code, price.rows[0].price_dzd, userId]);
      return result.rows[0];
    } catch (error) {
      if (error.code === '23505') throw fail(409, 'template purchase is already pending or active', 'purchase_exists');
      throw error;
    }
  });
}

async function updatePrice(code, body, adminId) {
  if (!PREMIUM_CODES.includes(code)) throw fail(404, 'unknown premium template', 'unknown_template');
  const price = Number(body.priceDzd);
  const purchasable = body.purchasable === true;
  if (!Number.isSafeInteger(price) || price < 0 || price > 100000000 || (purchasable && price <= 0)) {
    throw fail(400, 'set a positive valid price before enabling purchases', 'invalid_template_price');
  }
  const result = await query(`UPDATE template_catalog SET price_dzd=$2,purchasable=$3,updated_by=$4,updated_at=now()
    WHERE template_code=$1 RETURNING template_code,price_dzd,purchasable,updated_at`, [code, price, purchasable, adminId]);
  return result.rows[0];
}
async function listCatalog() {
  const rows = await query(`SELECT c.template_code,c.price_dzd,c.purchasable,c.lifecycle_status,c.updated_at,
      count(p.id) FILTER(WHERE p.status='active')::int AS purchased_count,
      count(p.id) FILTER(WHERE p.status='pending')::int AS pending_count
    FROM template_catalog c LEFT JOIN template_purchases p ON p.template_code=c.template_code
    GROUP BY c.template_code,c.price_dzd,c.purchasable,c.updated_at ORDER BY c.template_code`);
  return PREMIUM_TEMPLATES.map(template => ({ ...template, ...(rows.rows.find(row => row.template_code === template.code) || {}) }));
}
async function updateLifecycle(code, lifecycleStatus, adminId) {
  if (!PREMIUM_CODES.includes(code)) throw fail(404, 'unknown premium template', 'unknown_template');
  if (!['active','maintenance','retired'].includes(lifecycleStatus)) throw fail(400, 'invalid template lifecycle status', 'invalid_template_status');
  const result = await query(`UPDATE template_catalog SET lifecycle_status=$2,updated_by=$3,updated_at=now()
    WHERE template_code=$1 RETURNING template_code,lifecycle_status,updated_at`, [code, lifecycleStatus, adminId]);
  if (!result.rowCount) throw fail(404, 'unknown premium template', 'unknown_template');
  return result.rows[0];
}
async function pendingPurchases() {
  const result = await query(`SELECT p.id,p.workspace_id,p.template_code,p.price_dzd,p.requested_at,w.name AS workspace_name,u.email AS requested_by
    FROM template_purchases p JOIN workspaces w ON w.id=p.workspace_id LEFT JOIN users u ON u.id=p.requested_by
    WHERE p.status='pending' ORDER BY p.requested_at LIMIT 200`);
  return result.rows;
}
async function resolvePurchase(id, approve, reference, adminId) {
  return withTx(async client => {
    const current = await client.query('SELECT * FROM template_purchases WHERE id=$1 FOR UPDATE', [id]);
    if (!current.rowCount || current.rows[0].status !== 'pending') throw fail(404, 'pending template request not found', 'not_found');
    const ref = String(reference || '').trim().slice(0, 100);
    if (approve && !ref) throw fail(400, 'payment reference required', 'payment_reference_required');
    if (approve) {
      try {
        const result = await client.query(`UPDATE template_purchases SET status='active',payment_reference=$2,approved_by=$3,resolved_at=now()
          WHERE id=$1 RETURNING id,workspace_id,template_code,status,price_dzd`, [id, ref, adminId]);
        return result.rows[0];
      } catch (error) { if (error.code === '23505') throw fail(409, 'payment reference already recorded', 'duplicate_payment_reference'); throw error; }
    }
    const result = await client.query(`UPDATE template_purchases SET status='rejected',approved_by=$2,resolved_at=now()
      WHERE id=$1 RETURNING id,workspace_id,template_code,status,price_dzd`, [id, adminId]);
    return result.rows[0];
  });
}

module.exports = { FREE_TEMPLATES, PREMIUM_TEMPLATES, PREMIUM_CODES, PRODUCT_LAYOUTS, canUseTemplate,
  assertTemplateAccess, assertProductLayoutAccess, requireProductLayoutAccess, access, requestPurchase, updatePrice, updateLifecycle, listCatalog, pendingPurchases, resolvePurchase };
