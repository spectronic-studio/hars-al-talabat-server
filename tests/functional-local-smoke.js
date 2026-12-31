// Functional smoke test using a fresh, disposable local PGlite database only.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hares-smoke-'));
const children = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}
function launch(args, cwd, env) {
  const child = spawn(process.execPath, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const record = { child, log: '' };
  child.stdout.on('data', b => { record.log = (record.log + b).slice(-8000); });
  child.stderr.on('data', b => { record.log = (record.log + b).slice(-8000); });
  child.on('error', e => { record.log += e.message; });
  children.push(child);
  return record;
}
async function waitPort(port, record) {
  for (let i = 0; i < 150; i++) {
    if (record.child.exitCode !== null) throw new Error('Process exited: ' + record.log);
    const ready = await new Promise(resolve => {
      const s = net.connect(port, '127.0.0.1');
      s.once('connect', () => { s.destroy(); resolve(true); });
      s.once('error', () => resolve(false));
    });
    if (ready) return;
    await delay(200);
  }
  throw new Error('Startup timed out: ' + record.log);
}
async function main() {
  const dbPort = await freePort();
  const appPort = await freePort();
  const backupCrypto = spawnSync(process.execPath, ['tests/backup-crypto-check.js'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (backupCrypto.status !== 0) throw new Error('Backup encryption failed: ' + (backupCrypto.stderr || backupCrypto.stdout));
  console.log(backupCrypto.stdout.trim());
  const clientIp = spawnSync(process.execPath, ['tests/client-ip-check.js'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (clientIp.status !== 0) throw new Error('Client IP trust check failed: ' + (clientIp.stderr || clientIp.stdout));
  console.log(clientIp.stdout.trim());
  const releasePreflight = spawnSync(process.execPath, ['tests/release-preflight-check.js'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (releasePreflight.status !== 0) throw new Error('Release preflight check failed: ' + (releasePreflight.stderr || releasePreflight.stdout));
  console.log(releasePreflight.stdout.trim());
  const ownerPage = spawnSync(process.execPath, ['tests/platform-owner-page-check.js'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (ownerPage.status !== 0) throw new Error('Platform owner page failed: ' + (ownerPage.stderr || ownerPage.stdout));
  console.log(ownerPage.stdout.trim());
  const env = { ...process.env, DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`, PGSSLMODE: 'disable', PGPOOL_MAX: '1', PGSCHEMA: ' ', HOST: '127.0.0.1', PORT: String(appPort), COOKIE_SECURE: 'false', HARES_PROXY_IP_HEADER: 'x-forwarded-for', HARES_CONNECTION_KEY: crypto.randomBytes(32).toString('hex'), HARES_BACKUP_KEY: crypto.randomBytes(32).toString('hex'), HARES_PUBLIC_ORIGIN: `http://127.0.0.1:${appPort}` };
  const cli = path.join(root, 'dev-db/node_modules/@electric-sql/pglite-socket/dist/scripts/server.js');
  const db = launch([cli, `--db=${path.join(temp, 'db')}`, `--port=${dbPort}`, '--host=127.0.0.1', '--max-connections=10', '-e', 'pgcrypto'], path.join(root, 'dev-db'), env);
  await waitPort(dbPort, db);
  const migration = spawnSync(process.execPath, ['db/migrate.js'], { cwd: root, env, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (migration.status !== 0) throw new Error('Migration failed: ' + (migration.stderr || migration.error?.message || 'unknown'));
  console.log('PASS fresh local schema migration');
  const repeat = spawnSync(process.execPath, ['db/migrate.js'], { cwd: root, env, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (repeat.status !== 0) throw new Error('Repeat migration failed: ' + (repeat.stderr || repeat.error?.message || 'unknown'));
  console.log('PASS repeat local schema migration');
  const retention = spawnSync(process.execPath, ['tests/retention-check.js'], { cwd: root, env, encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (retention.status !== 0) throw new Error('Session retention check failed: ' + (retention.stderr || retention.error?.message || retention.stdout));
  console.log(retention.stdout.trim());
  const preflight = spawnSync(process.execPath, ['scripts/release-preflight.js'], { cwd: root,
    env: { ...env, HARES_RELEASE_TARGET: 'staging' }, encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (preflight.status !== 0) throw new Error('Staging preflight failed: ' + (preflight.stderr || preflight.stdout || 'unknown'));
  console.log(preflight.stdout.trim());
  const app = launch(['server.js'], root, env);
  await waitPort(appPort, app);
  const base = `http://127.0.0.1:${appPort}`;
  let cookie = '';
  async function request(route, method = 'GET', body) {
    const response = await fetch(base + route, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const content = await response.text();
    if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${content.slice(0, 300)}`);
    return { response, data: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(content) : content };
  }
  await request('/api/health');
  console.log('PASS local health');
  const registration = await request('/api/auth/register', 'POST', { identifier: 'smoke@example.test', password: 'LocalSmokeExample123!', shopName: 'Smoke Store' });
  cookie = (registration.response.headers.get('set-cookie') || '').split(';')[0];
  if (!cookie) throw new Error('Registration did not establish a session');
  console.log('PASS merchant registration');
  await request('/api/merchant/store', 'POST', { name: 'Smoke Store', slug: 'smoke-store', published: true });
  // The template cycle intentionally exercises all paid themes; grant Pro only
  // inside this disposable local test database, never in application code.
  const testDb = new (require('../node_modules/pg').Client)({ connectionString: env.DATABASE_URL, ssl: false });
  await testDb.connect();
  const workspace = (await request('/api/auth/me')).data.workspaceId;
  const pro = await testDb.query("SELECT id FROM plans WHERE code='pro'");
  if (!pro.rowCount) throw new Error('Local Pro plan seed is missing');
  await testDb.query("INSERT INTO subscriptions(workspace_id,plan_id,status,period_start,period_end,usage_count,usage_reset_at) VALUES($1,$2,'active',now(),now()+interval '1 month',0,date_trunc('month',now())) ON CONFLICT(workspace_id) DO UPDATE SET plan_id=EXCLUDED.plan_id,status='active',period_start=EXCLUDED.period_start,period_end=EXCLUDED.period_end", [workspace, pro.rows[0].id]);
  await testDb.end();
  const access = await request('/api/merchant/templates');
  if (!access.data.plan.features.premium_templates) throw new Error('Disposable Pro test entitlement was not applied: ' + JSON.stringify(access.data.plan));
  const templateScenes = require('../storefront-scenes').SCENES;
  const sceneCss = fs.readFileSync(path.join(root, 'static', 'store-scenes.css'), 'utf8');
  for (const template of ['editorial-quiet', 'boutique-atelier', 'catalog-clear', 'fashion-runway', 'beauty-studio', 'tech-slate', 'artisan-pantry', 'heritage-luxe', 'modern-pro', 'electro-circuit', 'digital-workspace', 'playroom-kids']) {
    await request('/api/merchant/store', 'PATCH', { template, sections: { design: { density: 'spacious', imageRatio: 'square', headline: 'Maison Test', coverPosition: 'right', radiusPx: 0, heroPx: 420, motion: 'off', glass: 'off' } } });
    const rendered = await request('/s/smoke-store');
    const renderChecks = ['data-template="' + template + '"', 'data-image-ratio="square"', '<h1>Maison Test</h1>', 'data-cover-position="right"', '--custom-radius:0px', 'data-motion="off"'];
    if (renderChecks.some(check => !rendered.data.includes(check))) throw new Error('Template rendering mismatch: ' + template + ' missing ' + renderChecks.filter(check => !rendered.data.includes(check)).join(', '));
    const scene = templateScenes[template]?.key;
    if (!scene || !rendered.data.includes('scene--' + scene) || !sceneCss.includes('data-template="' + template + '"')) {
      throw new Error('Template identity/layout styling missing: ' + template + ' (' + scene + ')');
    }
  }
  await request('/api/merchant/store', 'PATCH', { sections: { hidden: ['announcement'] } });
  const customized = await request('/api/merchant/store');
  if (customized.data.store.template !== 'playroom-kids' || customized.data.store.sections.design.density !== 'spacious') throw new Error('Design settings were not retained');
  await request('/api/merchant/store', 'PATCH', { template: 'editorial-quiet', sections: { hidden: [] } });
  console.log('PASS twelve templates and detailed design settings persistence');
  const resetPlanDb = new (require('../node_modules/pg').Client)({ connectionString: env.DATABASE_URL, ssl: false });
  await resetPlanDb.connect();
  const freePlan = await resetPlanDb.query("SELECT id FROM plans WHERE code='free'");
  await resetPlanDb.query("UPDATE subscriptions SET plan_id=$2,status='active',period_start=NULL,period_end=NULL WHERE workspace_id=$1", [workspace, freePlan.rows[0].id]);
  await resetPlanDb.end();
  const product = await request('/api/merchant/products', 'POST', { name: 'Test product', price: 1200, stock: 5, active: true });
  const id = product.data.product.id;
  console.log('PASS store and product creation');
  const page = await request('/s/smoke-store');
  if (!page.data.includes('Test product')) throw new Error('Product missing from storefront');
  await request('/api/merchant/store', 'PATCH', { template: 'catalog-clear' });
  const matching = await request('/s/smoke-store?q=Test%20product');
  const missing = await request('/s/smoke-store?q=NoMatchingProduct');
  if (!matching.data.includes('Test product') || missing.data.includes('class="card"') ||
      !matching.data.includes('name="q"')) throw new Error('Catalog search mismatch');
  await request('/api/merchant/store', 'PATCH', { template: 'editorial-quiet' });
  console.log('PASS catalog search and empty result');
  const quote = await request('/api/store/smoke-store/quote', 'POST', { items: [{ productId: id, qty: 2 }], wilaya: 'الجزائر' });
  if (quote.data.subtotal !== 2400 || quote.data.total !== 2400 + quote.data.shipFee || quote.data.issues.length)
    throw new Error('Checkout quote mismatch');
  const limited = await request('/api/store/smoke-store/quote', 'POST', { items: [{ productId: id, qty: 6 }] });
  if (limited.data.issues[0]?.max !== 5 || limited.data.shipFee !== null) throw new Error('Cart stock issue missing');
  const changed = await fetch(base + '/api/store/smoke-store/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: [{ productId: id, qty: 2 }], customer: 'Test Buyer', phone: '0550011224',
      wilaya: 'الجزائر', commune: 'الجزائر الوسطى', address: 'Test address', expectedTotal: 1 })
  });
  if (changed.status !== 409 || (await changed.json()).error !== 'total changed') throw new Error('Changed total was not reviewed');
  console.log('PASS checkout quote, delivery fee, stock feedback and changed total');
  const order = await request('/api/store/smoke-store/orders', 'POST', { items: [{ productId: id, qty: 2 }], customer: 'Test Buyer', phone: '0550011224', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', address: 'Test address' });
  if (!order.data.code) throw new Error('Order code missing');
  const orders = await request('/api/merchant/orders');
  if (!orders.data.orders.some(o => o.code === order.data.code)) throw new Error('Order missing from dashboard');
  console.log('PASS storefront checkout and merchant order list');
  await request('/api/confirm/' + order.data.confirmToken, 'POST', { decision: 'confirmed' });
  const confirmed = await request('/api/merchant/orders');
  if (!confirmed.data.orders.some(o => o.code === order.data.code && o.status === 'confirmed')) throw new Error('Confirmation not reflected in dashboard');
  console.log('PASS customer confirmation reflected in dashboard');
  const analytics = await request('/api/merchant/analytics');
  if (analytics.data.totals.ordersCount !== 1) throw new Error('Unexpected analytics order count');
  console.log('PASS analytics order count');
  const catalog = await request('/api/merchant/products');
  if (Number(catalog.data.products.find(p => p.id === id)?.stock) !== 3) throw new Error('Unexpected remaining stock');
  console.log('PASS checkout stock update');
  const category = await request('/api/merchant/categories', 'POST', { name: 'Clothes', slug: 'clothes' });
  const categories = await request('/api/merchant/categories');
  if (!categories.data.categories.some(c => c.id === category.data.category.id)) throw new Error('Category missing');
  const variant = await request(`/api/merchant/products/${id}/variants`, 'POST', { name: 'Blue', stock: 4, priceOverride: 1300, options: { color: 'blue' } });
  const image = await request(`/api/merchant/products/${id}/images`, 'POST', { url: 'https://example.test/product.png', alt: 'Product' });
  const publicProduct = await request(`/api/store/smoke-store/products/${id}`);
  if (!publicProduct.data.product.variants.some(v => v.id === variant.data.variant.id) || !publicProduct.data.product.images.length || !image.data.image.id) throw new Error('Catalog details missing');
  console.log('PASS categories, variant and image display');
  await request('/api/merchant/products/' + id, 'PATCH', { categoryIds: [category.data.category.id], description: 'Updated description', compareAtPrice: 1500 });
  const secondImage = await request(`/api/merchant/products/${id}/images`, 'POST', { url: 'https://example.test/second.png' });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aJ0AAAAASUVORK5CYII=';
  const upload = await request(`/api/merchant/products/${id}/media`, 'POST', { base64: png, alt: 'Uploaded' });
  const imageResponse = await fetch(base + upload.data.image.url);
  if (imageResponse.headers.get('content-type') !== 'image/png' ||
      Buffer.from(await imageResponse.arrayBuffer()).toString('base64') !== png) throw new Error('Image upload failed');
  await request(`/api/merchant/products/${id}/images/${secondImage.data.image.id}`, 'PATCH', { primary: true });
  await request(`/api/merchant/products/${id}/variants/${variant.data.variant.id}`, 'PATCH', { stock: 6, priceOverride: 1400 });
  const filtered = await request('/api/store/smoke-store?category=clothes&sort=price_asc&available=1');
  if (filtered.data.total !== 1 || filtered.data.products[0].images[0].url !== 'https://example.test/second.png' ||
      filtered.data.products[0].variants[0].price !== 1400) throw new Error('Catalog edits or filters failed');
  const variantOnly = await request('/api/merchant/products', 'POST', { name: 'Variant only', price: 500, stock: 0, categoryIds: [category.data.category.id] });
  const large = await request(`/api/merchant/products/${variantOnly.data.product.id}/variants`, 'POST', { name: 'Large', stock: 3 });
  const sorted = await request('/api/store/smoke-store?category=clothes&sort=price_asc&available=1');
  if (sorted.data.total !== 2 || sorted.data.products[0].id !== variantOnly.data.product.id || sorted.data.products[0].stock !== 3)
    throw new Error('Variant availability or sorting failed');
  const mixed = await request('/api/store/smoke-store/quote', 'POST', {
    items: [{ productId: id, variantId: variant.data.variant.id, qty: 2 },
      { productId: variantOnly.data.product.id, variantId: large.data.variant.id, qty: 1 }], wilaya: 'الجزائر'
  });
  if (mixed.data.lines.length !== 2 || mixed.data.subtotal !== 3300 || mixed.data.issues.length)
    throw new Error('Mixed variant cart quote mismatch');
  const variantOrder = await request('/api/store/smoke-store/orders', 'POST', {
    items: [{ productId: variantOnly.data.product.id, variantId: large.data.variant.id, qty: 2 }],
    customer: 'Variant Buyer', phone: '0550011227', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', address: 'Test address'
  });
  const remaining = await request(`/api/store/smoke-store/products/${variantOnly.data.product.id}`);
  if (remaining.data.product.variants[0].stock !== 1) throw new Error('Variant order stock mismatch');
  await request('/api/confirm/' + variantOrder.data.confirmToken, 'POST', { decision: 'declined' });
  const restored = await request(`/api/store/smoke-store/products/${variantOnly.data.product.id}`);
  if (restored.data.product.variants[0].stock !== 3) throw new Error('Declined order stock not restored');
  const orderPath = '/api/merchant/orders/' + order.data.orderId;
  await request(orderPath + '/shipment', 'POST', { adapter: 'manual', carrier: 'Yalidine', tracking: 'TEST-TRACK-001' });
  for (const status of ['shipped','in_transit','delivered','returned'])
    await request(orderPath + '/status', 'POST', { status, reason: status === 'returned' ? 'Customer return' : '' });
  const fulfillment = await request('/api/merchant/orders?limit=100');
  const shipped = fulfillment.data.orders.find(o => o.id === order.data.orderId);
  if (shipped.status !== 'returned' || shipped.shipment.status !== 'returned' || shipped.tracking !== 'TEST-TRACK-001')
    throw new Error('Shipment status did not follow order');
  const tracking = await request('/s/smoke-store/order/' + order.data.confirmToken);
  if (!tracking.data.includes('TEST-TRACK-001') || !tracking.data.includes('tracking-timeline')) throw new Error('Tracking timeline missing');
  const simulationOrder = await request('/api/store/smoke-store/orders', 'POST', {
    items: [{ productId: variantOnly.data.product.id, variantId: large.data.variant.id, qty: 1 }],
    customer: 'Simulation Buyer', phone: '0550011228', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', address: 'Test address'
  });
  await request('/api/merchant/orders/' + simulationOrder.data.orderId + '/status', 'POST', { status: 'confirmed' });
  const simulation = await request('/api/merchant/orders/' + simulationOrder.data.orderId + '/shipment', 'POST', { adapter: 'simulated' });
  if (simulation.data.shipment.adapter !== 'simulated') throw new Error('Shipment simulation failed');
  const savedCampaign = await request('/api/merchant/campaigns', 'POST', { name: 'spring', source: 'instagram', medium: 'social' });
  const discount = await request('/api/merchant/discounts', 'POST', { code: 'SPRING10', kind: 'percent', value: 10, maxUses: 1 });
  const discountedCart = { items: [{ productId: variantOnly.data.product.id, variantId: large.data.variant.id, qty: 1 }], wilaya: 'الجزائر', discountCode: 'spring10' };
  const discountedQuote = await request('/api/store/smoke-store/quote', 'POST', discountedCart);
  if (discountedQuote.data.discount !== 50 || discountedQuote.data.total !== 450 + discountedQuote.data.shipFee) throw new Error('Discount quote mismatch');
  const discountedOrder = await request('/api/store/smoke-store/orders', 'POST', { ...discountedCart,
    customer: 'Campaign Buyer', phone: '0550011229', commune: 'الجزائر الوسطى', address: 'Test address',
    expectedTotal: discountedQuote.data.total, utm: { utm_source: 'instagram', utm_campaign: 'spring' } });
  const exhausted = await fetch(base + '/api/store/smoke-store/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(discountedCart) });
  if (exhausted.status !== 400) throw new Error('Discount limit not enforced');
  const fixed = await request('/api/merchant/discounts', 'POST', { code: 'FIXED25', kind: 'fixed', value: 25, minSubtotal: 500 });
  const fixedQuote = await request('/api/store/smoke-store/quote', 'POST', { ...discountedCart, discountCode: 'FIXED25' });
  if (fixedQuote.data.discount !== 25) throw new Error('Fixed discount mismatch');
  const expired = await request('/api/merchant/discounts', 'POST', { code: 'EXPIRED', kind: 'percent', value: 5, endsAt: '2000-01-01' });
  for (const code of ['EXPIRED', 'MISSING']) {
    const response = await fetch(base + '/api/store/smoke-store/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...discountedCart, discountCode: code }) });
    if (response.status !== 400) throw new Error('Unavailable discount accepted');
  }
  const confirmDiscount = await request('/c/' + discountedOrder.data.confirmToken);
  if (!confirmDiscount.data.includes((450 + discountedQuote.data.shipFee).toLocaleString('fr-DZ'))) throw new Error('Discounted confirmation total missing');
  const marketing = await request('/api/merchant/marketing');
  if (!marketing.data.campaigns.some(c => c.id === savedCampaign.data.item.id) || marketing.data.discounts.find(d => d.id === discount.data.item.id)?.uses !== 1) throw new Error('Marketing persistence failed');
  const campaignReport = await request('/api/merchant/analytics');
  if (!campaignReport.data.byCampaign.some(c => c.campaign === 'spring') || !campaignReport.data.byDay.length) throw new Error('Campaign report missing');
  await request('/api/merchant/discounts/' + discount.data.item.id, 'PATCH', { active: false });
  await request('/api/merchant/campaigns/' + savedCampaign.data.item.id, 'PATCH', { active: false });
  await request('/api/merchant/orders/' + discountedOrder.data.orderId + '/status', 'POST', { status: 'cancelled', reason: 'Test cleanup' });
  console.log('PASS saved campaigns, discount quote, redemption limit, toggles and campaign reports');
  console.log('PASS confirmation decline, stock restoration, shipment lifecycle, tracking and simulation');
  await request(`/api/merchant/products/${variantOnly.data.product.id}`, 'PATCH', { active: false });
  console.log('PASS category assignment, image ordering, variant edits, availability and price sorting');
  await request('/api/merchant/inventory/moves', 'POST', { productId: id, delta: 2, reason: 'manual_restock' });
  const moves = await request('/api/merchant/inventory/moves');
  if (!moves.data.moves.length) throw new Error('Inventory movement missing');
  const campaign = await request('/api/merchant/campaigns/link?source=instagram&campaign=launch');
  if (!campaign.data.links[0].url.includes('utm_source=instagram')) throw new Error('Campaign link missing');
  const expense = await request('/api/merchant/expenses', 'POST', { kind: 'ads', amount: 250 });
  const expenses = await request('/api/merchant/expenses');
  if (!expenses.data.expenses.some(e => e.id === expense.data.expense.id)) throw new Error('Expense missing');
  await request('/api/merchant/expenses/' + expense.data.expense.id, 'DELETE');
  console.log('PASS inventory movements, campaign link and expense lifecycle');
  const subscriptions = spawnSync(process.execPath, ['tests/subscription-lifecycle-check.js'], { cwd: root, env: { ...env, HARES_DISPOSABLE_TEST: '1' }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (subscriptions.status !== 0) throw new Error('Subscription lifecycle failed: ' + (subscriptions.stderr || subscriptions.error?.message));
  console.log(subscriptions.stdout.trim());
  await new Promise(resolve => { app.child.once('exit', resolve); app.child.kill(); });
  const restarted = launch(['server.js'], root, env);
  await waitPort(appPort, restarted);
  const persisted = await request('/api/merchant/orders');
  if (!persisted.data.orders.some(o => o.code === order.data.code && o.status === 'returned')) throw new Error('Order missing after restart');
  console.log('PASS order persistence after application restart');
  const key = registration.data.publicKey;
  const legacyPage = await request('/o/' + key);
  if (typeof legacyPage.data !== 'string') throw new Error('Legacy order page missing');
  const legacy = await request('/api/public-order', 'POST', { key, customer: 'Legacy Buyer', phone: '0550011225', wilaya: 'الجزائر', commune: 'الجزائر الوسطى', qty: 1 });
  await request('/c/' + legacy.data.confirmToken);
  await request('/api/confirm/' + legacy.data.confirmToken, 'POST', { decision: 'declined' });
  const legacyOrders = await request('/api/merchant/orders');
  if (!legacyOrders.data.orders.some(o => o.code === legacy.data.code && o.status === 'cancelled')) throw new Error('Legacy cancellation missing from dashboard');
  console.log('PASS legacy order page and customer response');
  const phase1 = spawnSync(process.execPath, ['tests/phase1-acceptance.js'], { cwd: root, env: { ...env, BASE_URL: base }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (phase1.status !== 0) throw new Error('Phase 1 acceptance failed: ' + (phase1.stderr || phase1.error?.message || phase1.stdout));
  console.log(phase1.stdout.trim());
  const extended = spawnSync(process.execPath, ['tests/extended-commerce-check.js'], { cwd: root, env: { ...env, BASE_URL: base, HARES_DISPOSABLE_TEST: '1' }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (extended.status !== 0) throw new Error('Extended commerce failed: ' + (extended.stderr || extended.error?.message || extended.stdout));
  console.log(extended.stdout.trim());
  const dashboard = spawnSync(process.execPath, ['tests/m3-dashboard-check.js'], { cwd: root, env: { ...env, BASE_URL: base }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (dashboard.status !== 0) throw new Error('Dashboard security and tenant checks failed: ' + (dashboard.stderr || dashboard.error?.message || dashboard.stdout));
  console.log(dashboard.stdout.trim());
  const platform = spawnSync(process.execPath, ['tests/m4-platform-check.js'], { cwd: root, env: { ...env, BASE_URL: base }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (platform.status !== 0) throw new Error('Platform administration failed: ' + (platform.stderr || platform.error?.message || platform.stdout));
  console.log(platform.stdout.trim());
  const accountSecurity = spawnSync(process.execPath, ['tests/account-security-check.js'], { cwd: root, env: { ...env, BASE_URL: base }, encoding: 'utf8', timeout: 60000, windowsHide: true });
  if (accountSecurity.status !== 0) throw new Error('Account security failed: ' + (accountSecurity.stderr || accountSecurity.error?.message || accountSecurity.stdout));
  console.log(accountSecurity.stdout.trim());
  const backup = path.join(temp, 'backup.json');
  for (const [script, label] of [['scripts/backup.js', 'logical backup'], ['scripts/restore-check.js', 'restore comparison']]) {
    const result = spawnSync(process.execPath, [script, backup], { cwd: root, env, encoding: 'utf8', timeout: 60000, windowsHide: true });
    if (result.status !== 0) throw new Error(label + ' failed: ' + (result.stderr || result.error?.message || result.stdout || 'unknown'));
    console.log('PASS ' + label);
  }
  const secondPort = await freePort();
  const secondEnv = { ...env, PORT: String(secondPort), HARES_PUBLIC_ORIGIN: `http://127.0.0.1:${secondPort}` };
  const second = launch(['server.js'], root, secondEnv);
  await waitPort(secondPort, second);
  let shared429 = false;
  for (let i = 0; i < 91; i++) {
    const port = i % 2 ? secondPort : appPort;
    const response = await fetch(`http://127.0.0.1:${port}/s/smoke-store`, { headers: { 'x-forwarded-for': '198.51.100.201' } });
    if (i < 90 && response.status !== 200) throw new Error(`Shared rate limit rejected early at request ${i + 1}: ${response.status}`);
    if (i === 90) shared429 = response.status === 429;
    await response.arrayBuffer();
  }
  if (!shared429) throw new Error('Two server processes did not share the 90-request storefront limit');
  console.log('PASS PostgreSQL rate limit is shared across two live server processes (90 allowed, 91st blocked)');
  const totp = spawnSync(process.execPath, ['tests/totp-check.js'], { cwd: root, env, encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (totp.status !== 0) throw new Error('TOTP primitive checks failed: ' + (totp.stderr || totp.stdout));
  console.log(totp.stdout.trim());
  if (process.argv.includes('--browser-check')) {
    try { await require('./browser-local-check').checkBrowser(base, temp, env); }
    catch (e) { console.error(restarted.log); throw e; }
  }
}
main().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(async () => {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    await new Promise(resolve => { child.once('exit', resolve); child.kill(); setTimeout(resolve, 3000).unref(); });
  }
  const resolved = path.resolve(temp);
  if (path.dirname(resolved) === path.resolve(os.tmpdir()) && path.basename(resolved).startsWith('hares-smoke-')) {
    try { fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { console.error('Temporary directory retained:', resolved); }
  }
});
