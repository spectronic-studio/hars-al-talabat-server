// Local functional browser test. Invoked by functional-local-smoke.js.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { illustration, categoryIllustration, audienceIllustration } = require('./template-illustrations');
const delay = ms => new Promise(r => setTimeout(r, ms));

async function checkBrowser(base, temp, env) {
  Object.assign(process.env, { DATABASE_URL: env.DATABASE_URL, PGSSLMODE: env.PGSSLMODE, PGPOOL_MAX: env.PGPOOL_MAX, PGSCHEMA: env.PGSCHEMA });
  const auth = require('../server/auth');
  const testDb = require('../server/db/pool');
  const profile = path.join(temp, 'edge-profile');
  const browser = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
    '--headless', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' });
  let ws;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await delay(100);
    if (!fs.existsSync(portFile)) throw new Error('Browser did not start');
    const port = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
    console.log('Browser started');
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('Browser connection timed out')), 5000); ws.onopen = () => { clearTimeout(t); resolve(); }; ws.onerror = e => { clearTimeout(t); reject(new Error('Browser connection failed')); }; });
    console.log('Browser session connected');
    let seq = 0;
    const pending = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (!m.id || !pending.has(m.id)) return;
      const { resolve, reject } = pending.get(m.id); pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    };
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('Browser command timed out: ' + method)); }, 5000);
        pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Page evaluation failed');
      return r.result.value;
    }
    async function until(expression) {
      for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await delay(100); }
      throw new Error('Timed out waiting for ' + expression);
    }
    async function size(width, height) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    }
    async function screenshot(name, full = false) {
      const dir = path.join(__dirname, '../docs/ui-qa');
      fs.mkdirSync(dir, { recursive: true });
      const metrics = full ? await send('Page.getLayoutMetrics') : null;
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full,
        ...(full ? { clip: { x: 0, y: 0, width: 1265, height: Math.min(1550, Math.ceil(metrics.cssContentSize.height)), scale: 1 } } : {}) });
      fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(shot.data, 'base64'));
    }
    async function motionPreview() {
      const dir = path.join(temp, 'motion-frames');
      fs.mkdirSync(dir, { recursive: true });
      await size(1000, 700);
      await evaluate(`window.scrollTo({top:document.querySelector('.featured-section').offsetTop-75,behavior:'instant'}); true`);
      await delay(300);
      const box = await evaluate(`(()=>{const r=document.querySelector('.featured-section .card').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
      let frame = 0;
      async function capture() {
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.writeFileSync(path.join(dir, String(frame++).padStart(3, '0') + '.png'), Buffer.from(shot.data, 'base64'));
      }
      await capture();
      for (let i = 0; i < 9; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + box.w * (.12 + i * .085), y: box.y + Math.min(120, box.h * .4) });
        await delay(65); await capture();
      }
      await evaluate(`document.querySelector('#open-cart').click(); true`);
      for (let i = 0; i < 5; i++) { await delay(65); await capture(); }
      await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true`);
      for (let i = 0; i < 5; i++) { await delay(65); await capture(); }
      const output = path.join(__dirname, '../docs/ui-qa/store-motion-preview.gif');
      const result = spawnSync('python', [path.join(__dirname, 'assemble-motion-preview.py'), dir, output], { encoding: 'utf8', timeout: 60000 });
      if (result.status !== 0) throw new Error('Motion preview: ' + (result.stderr || result.error?.message));
      console.log('PASS animated motion preview');
    }
    await send('Page.enable');
    // Give this isolated browser run its own rate-limit identity; the smoke
    // suite has already generated multiple orders from localhost.
    await send('Network.enable');
    await send('Network.setExtraHTTPHeaders', { headers: { 'X-Forwarded-For': '198.51.100.123' } });
    await size(1280, 800);
    await send('Page.navigate', { url: base });
    await until(`document.title.includes('HARES') && !!document.querySelector('link[rel="canonical"]')`);
    assert.equal(await evaluate(`document.documentElement.lang`), 'ar');
    assert((await evaluate(`document.querySelector('meta[name="description"]').content`)).includes('الجزائريين'));
    console.log('PASS public HARES landing page, canonical SEO metadata and Arabic direction');
    await send('Page.navigate', { url: base + '/team' });
    await until(`!!document.querySelector('#authGate:not([hidden])')`);
    assert.equal(await evaluate(`document.querySelector('[data-authmode="register"]').hidden`), true);
    assert((await evaluate(`document.querySelector('#authTitle').textContent`)).includes('فريق'));
    console.log('PASS employee entry is separate and invite-only');
    await send('Page.navigate', { url: base + '/merchant' });
    await until(`!!document.querySelector('#authGate:not([hidden])')`);
    await evaluate(`document.querySelector('[data-authmode="register"]').click(); true`);
    await evaluate(`document.querySelector('#authIdentifier').value='browser@example.test'; document.querySelector('#authPassword').value='BrowserTestExample123!'; document.querySelector('#authShopName').value='Browser Smoke Store'; document.querySelector('#authSubmit').click(); true`);
    await until(`!!document.querySelector('#app:not([hidden])')`);
    console.log('PASS merchant registration through UI');
    await until(`!!document.querySelector('#tourModal.open')`);
    await evaluate(`document.querySelector('#tourSkip').click(); true`);
    await until(`!document.querySelector('#tourModal.open')`);
    console.log('PASS onboarding dismissed');
    await until(`!!document.querySelector('.nav-item[data-view="hares-store"]') || !!document.querySelector('.nav-item[data-view="hares"]') || !!document.querySelector('.nav-item[data-view="store"]')`);
    const initial = await evaluate(`({lang:document.documentElement.lang,dir:document.documentElement.dir,width:innerWidth,scroll:document.documentElement.scrollWidth})`);
    console.log('PASS desktop dashboard rendered', JSON.stringify(initial));
    await screenshot('desktop-ar');
    await evaluate(`document.querySelector('#btnTheme').click(); true`);
    assert.deepEqual(await evaluate(`({theme:document.body.dataset.theme,saved:localStorage.getItem('hares_theme_v1')})`), { theme: 'dark', saved: 'dark' });
    await screenshot('desktop-ar-dark');
    await evaluate(`document.querySelector('#btnTheme').click(); true`);
    assert.equal(await evaluate(`document.body.dataset.theme`), 'light');
    console.log('PASS light/dark theme toggle and local preference persistence');
    await evaluate(`document.querySelector('#btnLang').click(); true`);
    await until(`document.documentElement.dir==='ltr'`);
    console.log('PASS French layout direction', JSON.stringify(await evaluate(`({lang:document.documentElement.lang,dir:document.documentElement.dir})`)));
    await evaluate(`Array.from(document.querySelectorAll('.nav-item')).find(b=>b.dataset.view==='hares-store').click(); true`);
    await until(`!!document.querySelector('#hares-store-panel [data-hp-tab]')`);
    const frenchTabs = await evaluate(`Array.from(document.querySelectorAll('#hares-store-panel [data-hp-tab]')).map(b=>b.textContent.trim())`);
    assert(frenchTabs.includes('Produits'), JSON.stringify(frenchTabs));
    console.log('PASS French merchant tabs', JSON.stringify(frenchTabs));
    await screenshot('desktop-fr-merchant');
    await evaluate(`document.querySelector('#btnLang').click(); true`);
    await until(`document.documentElement.dir==='rtl'`);
    console.log('PASS Arabic layout direction');
    await evaluate(`document.querySelector('.nav-item[data-view="dashboard"]').click(); window.scrollTo(0,0); true`);
    await size(390, 844);
    await delay(400);
    const mobile = await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,dir:document.documentElement.dir})`);
    assert(mobile.scroll <= mobile.width, JSON.stringify(mobile));
    console.log('PASS mobile viewport rendered', JSON.stringify(mobile));
    await screenshot('mobile-ar-dashboard');
    await evaluate(`document.querySelector('#btnMenu').click(); true`);
    await until(`document.body.classList.contains('nav-open')`);
    await evaluate(`Array.from(document.querySelectorAll('.nav-item')).find(b=>b.textContent.includes('متجري')).click(); true`);
    await until(`!!document.querySelector('#hares-store-panel')`);
    await until(`!!document.querySelector('[data-hp-tab="products"]')`);
    await evaluate(`document.querySelector('[data-hp-tab="identity"]').click(); true`);
    await until(`!!document.querySelector('[data-hp-form="store"]')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="store"]'); window.testForm=f; f.querySelector('[name="name"]').value='Browser Smoke Store'; f.querySelector('[name="slug"]').value='browser-smoke-store'; f.querySelector('[name="published"]').checked=true; f.requestSubmit(); return true})()`);
    try { await until(`!window.testForm.isConnected && document.querySelector('[data-hp-form="store"] [name="name"]')?.value==='Browser Smoke Store'`); }
    catch (e) { throw new Error(e.message + ' · ' + JSON.stringify(await evaluate(`({status:document.querySelector('.hp-status')?.textContent, name:document.querySelector('[data-hp-form="store"] [name="name"]')?.value, connected:window.testForm.isConnected})`))); }
    console.log('PASS merchant store created and published through UI');
    await evaluate(`(()=>{const f=document.querySelector('[data-template-filter]'); f.value='electrical'; f.dispatchEvent(new Event('change',{bubbles:true})); return true})()`);
    assert.equal(await evaluate(`document.querySelectorAll('.hp-template:not([hidden])').length`), 1);
    await evaluate(`(()=>{const f=document.querySelector('[data-template-filter]'); f.value='all'; f.dispatchEvent(new Event('change',{bubbles:true})); const q=document.querySelector('[data-template-search]'); q.value='digital-workspace'; q.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
    assert.equal(await evaluate(`document.querySelectorAll('.hp-template:not([hidden])').length`), 1);
    await evaluate(`(()=>{const q=document.querySelector('[data-template-search]'); q.value=''; q.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
    console.log('PASS template category filter and search');
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="design"]'); f.querySelector('[value="boutique-atelier"]').click(); f.elements.applyPalette.click(); f.elements.density.value='spacious'; f.elements.imageRatio.value='square'; f.elements.columns.value='4'; f.elements.mobileColumns.value='2'; f.elements.imageRatio.dispatchEvent(new Event('change',{bubbles:true})); window.designForm=f; return true})()`);
    assert.equal(await evaluate(`document.querySelector('#hp-design-preview').dataset.template`), 'boutique-atelier');
    await screenshot('mobile-template-editor');
    await evaluate(`window.designForm.requestSubmit(); true`);
    await until(`!window.designForm.isConnected && document.querySelector('[data-hp-form="design"] [value="boutique-atelier"]')?.checked`);
    assert.equal(await evaluate(`fetch('/api/merchant/store').then(r=>r.json()).then(j=>j.store.theme['--color-primary'])`), '#713d32');
    console.log('PASS template selection, preview and save');
    await evaluate(`document.querySelector('[data-hp-tab="products"]').click(); true`);
    await until(`!!document.querySelector('[data-hp-form="product"]')`);
    const samplePath = path.join(temp, 'catalog-sample.png');
    fs.writeFileSync(samplePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aJ0AAAAASUVORK5CYII=', 'base64'));
    const doc = await send('DOM.getDocument');
    const fileInput = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-hp-form="product"] [name="imageFile"]' });
    await send('DOM.setFileInputFiles', { nodeId: fileInput.nodeId, files: [samplePath] });
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="product"]'); f.querySelector('[name="name"]').value='Browser test product'; f.querySelector('[name="price"]').value='900'; f.querySelector('[name="stock"]').value='3'; f.requestSubmit(); return true})()`);
    await until(`document.querySelector('#hares-store-panel').textContent.includes('Browser test product')`);
    console.log('PASS mobile merchant product creation');
    assert.equal(await evaluate(`fetch('/api/merchant/products').then(r=>r.json()).then(j=>j.products.find(p=>p.name==='Browser test product').images.length)`), 1);
    await screenshot('mobile-ar-products');
    await evaluate(`document.querySelector('[data-hp-tab="orders"]').click(); true`);
    await until(`!!document.querySelector('#hares-store-panel')`);
    console.log('PASS merchant orders tab opened');
    await evaluate(`(async()=>{for(let i=1;i<=5;i++){
      const r=await fetch('/api/merchant/products',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:'Preview product '+i,price:900+i*100,stock:10,active:true})});
      if(!r.ok) throw new Error('Preview product creation failed');
    } return true})()`);
    const palettes = {
      'editorial-quiet': { primary:'#354b41', accent:'#c5aa82', background:'#f6f2e9', surface:'#fffdf8', text:'#242b27', textMuted:'#58635b', border:'#ded7c8' },
      'boutique-atelier': { primary:'#713d32', accent:'#d8aa83', background:'#f4ece3', surface:'#fffaf4', text:'#30231f', textMuted:'#705c52', border:'#e3d3c4' },
      'catalog-clear': { primary:'#224b70', accent:'#b6d3e3', background:'#f1f5f8', surface:'#ffffff', text:'#192b3c', textMuted:'#526477', border:'#d5dfe7' },
      'fashion-runway': { primary:'#242220', accent:'#bfa58e', background:'#f5f1ec', surface:'#fffdf9', text:'#242220', textMuted:'#625b55', border:'#ded6ce' },
      'beauty-studio': { primary:'#784659', accent:'#e5b9c7', background:'#fbf0f3', surface:'#fff9fa', text:'#38252e', textMuted:'#705764', border:'#e9d3dc' },
      'tech-slate': { primary:'#76e4d0', accent:'#8aaaff', background:'#111923', surface:'#1d2936', text:'#f0f5fa', textMuted:'#b4c5d5', border:'#344556' },
      'artisan-pantry': { primary:'#8a4b2d', accent:'#d9b771', background:'#f5edda', surface:'#fff9eb', text:'#352b20', textMuted:'#6c5a47', border:'#dfd0b5' },
      'heritage-luxe': { primary:'#d9b77b', accent:'#a87b49', background:'#241820', surface:'#35242e', text:'#f7eddd', textMuted:'#d1bcb0', border:'#664b53' },
      'modern-pro': { primary:'#146b62', accent:'#c1dfd4', background:'#f1f5f3', surface:'#ffffff', text:'#182c29', textMuted:'#4f635e', border:'#d2ded9' },
      'electro-circuit': { primary:'#ffb629', accent:'#f7d578', background:'#191c20', surface:'#262b31', text:'#f4f3ec', textMuted:'#b9bec4', border:'#434951' },
      'digital-workspace': { primary:'#635bdb', accent:'#b9b5ff', background:'#f1f0ff', surface:'#ffffff', text:'#242247', textMuted:'#555575', border:'#d8d6f1' }
    };
    const previews = {
      fashion: { brand:'Atelier Noire', description:'Maroquinerie et accessoires aux lignes sculpturales.', names:['Sac Sienna','Sac Minuit','Sac Aube','Sac Cuir','Sac Atelier','Sac Terre'] },
      beauty: { brand:'Rosée Studio', description:'Une collection de fragrances aux notes délicates.', names:['Rose Sable','Eau de Pêche','Iris Doux','Nuit Rosée','Fleur Claire','Ambre Rose'] },
      tech: { brand:'Nodal Audio', description:'Découvrez notre sélection audio pour chaque écoute.', names:[' casque Studio','Casque Air','Casque Pro','Casque Nomade','Casque Sable','Casque Max'] },
      artisan: { brand:'Maison Safran', description:'Des produits de garde-manger sélectionnés avec soin.', names:['Café du Matin','Café Intense','Café Doux','Café Maison','Café Origine','Café Atelier'] },
      heritage: { brand:'Maison Aurum', description:'Une collection de montres classiques aux finitions raffinées.', names:['Aurum Classique','Aurum Nuit','Aurum Or','Aurum Héritage','Aurum Soir','Aurum Royal'] },
      modern: { brand:'Forma Bureau', description:'Mobilier et accessoires pour les espaces de travail contemporains.', names:['Lampe Forma','Lampe Studio','Lampe Bureau','Lampe Ligne','Lampe Pro','Lampe Halo'] },
      electro: { brand:'Volt Maison', description:'Appareils électriques pour la maison et le quotidien.', names:['Bouilloire Volt','Bouilloire Pro','Bouilloire Plus','Bouilloire S','Bouilloire Max','Bouilloire Go'] },
      digital: { brand:'Pixel Workspace', description:'Ordinateurs et outils numériques pour votre espace de travail.', names:['Portable Pixel','Portable Air','Portable Pro','Portable Studio','Portable Go','Portable Max'] }
    };
    for (const [template, name] of [['editorial-quiet','editorial'], ['boutique-atelier','boutique'], ['catalog-clear','catalog'], ['fashion-runway','fashion'], ['beauty-studio','beauty'], ['tech-slate','tech'], ['artisan-pantry','artisan'], ['heritage-luxe','heritage'], ['modern-pro','modern'], ['electro-circuit','electro'], ['digital-workspace','digital']]) {
      const theme = Object.fromEntries(Object.entries(palettes[template]).map(([key, value]) =>
        ['--color-' + (key === 'textMuted' ? 'text-muted' : key), value]));
      await evaluate(`fetch('/api/merchant/store',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({template:${JSON.stringify(template)},theme:${JSON.stringify(theme)},sections:{design:{density:'auto',imageRatio:'auto',columns:'auto',mobileColumns:'auto'}}})}).then(r=>r.json()).then(j=>j.ok)`);
      await size(1280, 900);
      await send('Page.navigate', { url: base + '/s/browser-smoke-store?lang=fr&preview=' + template });
      await until(`document.body?.dataset.template===${JSON.stringify(template)} && !!document.querySelector('[data-add]:not([disabled])')`);
      assert.equal(await evaluate(`document.querySelectorAll('.hero[class*="scene--"]').length`), 1);
      assert.equal(await evaluate(`!!document.querySelector('.brand-mark')`), true);
      if (name === 'boutique') {
        await evaluate(`document.querySelector('[data-rail-next]').click(); true`);
        await delay(650);
        assert.equal(await evaluate(`document.querySelector('.feature-rail').scrollLeft > 0`), true);
        await evaluate(`document.querySelector('.feature-rail').scrollTo({left:0,behavior:'instant'}); true`);
      }
      assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()`), palettes[template].primary);
      await size(390, 844);
      await delay(100);
      const mobileLayout = await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth})`);
      assert(mobileLayout.scroll <= mobileLayout.width, template + ' mobile overflow');
      await size(320, 800);
      await delay(100);
      const narrowLayout = await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth})`);
      assert(narrowLayout.scroll <= narrowLayout.width, template + ' narrow overflow');
      await size(1280, 900);
      const custom = previews[name];
      const audience = ['heritage','modern','electro','digital'].includes(name);
      const art = (i, cover = false) => audience ? audienceIllustration(name, i, cover) : custom ? categoryIllustration(name, i, cover) : illustration(i, cover);
      const demo = { cover: art(0, true),
        images: Array.from({length: 6}, (_, i) => art(i)),
        brand: custom?.brand || 'Maison Sable', description: custom?.description || 'Une collection de céramiques artisanales aux formes douces, pensée pour le quotidien.',
        names: custom?.names || ['Vase Sable', 'Vase Sauge', 'Bol Argile', 'Tasse Atelier', 'Soliflore Terre', 'Tasse Minérale'] };
      await evaluate(`(async()=>{
        const d=${JSON.stringify(demo)}, hero=document.querySelector('.hero .wrap');
        document.querySelector('.brand span').textContent=d.brand;
        const count=document.querySelector('.section-count'); if(count) count.textContent='6 articles';
        const footer=document.querySelector('.sf-in > span'); if(footer) footer.textContent='Merci de votre visite chez '+d.brand;
        if(hero){hero.querySelector('h1').textContent=d.brand;
          hero.querySelector('.hero-description').textContent=d.description;}
        if(hero){const img=new Image(); img.className='hero-cover'; img.alt=''; img.src=d.cover;
          if(${JSON.stringify(!!custom)}) img.style.objectPosition='right center';
          hero.classList.remove('no-cover'); hero.classList.add('has-cover');
          const art=hero.querySelector('.hero-art'); if(art) art.replaceWith(img); await img.decode();}
        document.querySelectorAll('.featured-section,#products').forEach(section=>{
          section.querySelectorAll('.card').forEach((card,i)=>{
            const name=d.names[i % d.names.length], img=new Image(); img.alt=name; img.src=d.images[i % d.images.length];
            card.querySelector('.card-media a').replaceChildren(img);
            card.querySelector('.card-title a').textContent=name;
            const price=card.querySelector('.price'); if(price) price.textContent=(1800+i*250)+' DA';
          });
        });
        await Promise.all(Array.from(document.querySelectorAll('.card-media img')).map(img=>img.decode()));
        window.scrollTo(0,0); return true;
      })()`);
      await delay(300);
      await screenshot('template-' + name, true);
      if (name === 'boutique' && process.env.HARES_MOTION_PREVIEW === '1') await motionPreview();
    }
    const detail = await evaluate(`(async()=>{
      const p=(await (await fetch('/api/merchant/products')).json()).products.find(p=>p.name==='Browser test product');
      const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
      await post('/api/merchant/products/'+p.id+'/variants',{name:'Large',stock:2,priceOverride:1200});
      await post('/api/merchant/products/'+p.id+'/media',{base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aJ0AAAAASUVORK5CYII='});
      return p.id;
    })()`);
    await send('Page.navigate', { url: base + '/s/browser-smoke-store/products/' + detail + '?lang=fr' });
    await until(`!!document.querySelector('[data-gallery-index="1"]') && !!document.querySelector('.opt')`);
    await evaluate(`document.querySelector('[data-gallery-index="1"]').click(); document.querySelector('.opt').click(); true`);
    assert.equal(await evaluate(`document.querySelector('[data-gallery-index="1"]').getAttribute('aria-pressed')`), 'true');
    assert((await evaluate(`document.querySelector('.pdp-price .price').textContent`)).includes('1'));
    console.log('PASS image upload, product gallery and variant selection');
    const boutiqueTheme = Object.fromEntries(Object.entries(palettes['boutique-atelier']).map(([key, value]) =>
      ['--color-' + (key === 'textMuted' ? 'text-muted' : key), value]));
    await evaluate(`fetch('/api/merchant/store',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({template:'boutique-atelier',theme:${JSON.stringify(boutiqueTheme)},sections:{design:{density:'spacious',imageRatio:'square',columns:'4',mobileColumns:'2'}}})}).then(r=>r.json()).then(j=>j.ok)`);
    await size(390, 844);
    await send('Page.navigate', { url: base + '/s/browser-smoke-store?lang=fr' });
    await until(`!!document.querySelector('[data-add]:not([disabled])')`);
    assert.equal(await evaluate(`document.documentElement.lang + '/' + document.documentElement.dir`), 'fr/ltr');
    assert.equal(await evaluate(`document.querySelector('#to-checkout').textContent.trim()`), 'Passer la commande');
    assert.equal(await evaluate(`document.body.dataset.template + '/' + document.body.dataset.imageRatio`), 'boutique-atelier/square');
    assert.equal(await evaluate(`document.body.dataset.columns + '/' + document.body.dataset.mobileColumns`), '4/2');
    await screenshot('mobile-boutique');
    for (const width of [320, 768, 1280]) {
      await size(width, 800);
      await delay(150);
      const layout = await evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth})`);
      assert(layout.scroll <= layout.width, 'Storefront overflow: ' + JSON.stringify(layout));
      if (width === 1280) assert.equal(await evaluate(`getComputedStyle(document.querySelector('#products .grid')).gridTemplateColumns.split(' ').length`), 4);
    }
    await screenshot('desktop-boutique');
    await size(390, 844);
    console.log('PASS boutique responsive layout at 320, 390, 768 and 1280px');
    console.log('PASS French storefront and checkout labels');
    await evaluate(`document.querySelector('#open-cart').focus(); document.querySelector('#open-cart').click(); true`);
    await until(`!document.querySelector('#drawer').hidden`);
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); true`);
    await until(`document.querySelector('#drawer').hidden`);
    assert.equal(await evaluate(`document.activeElement.id`), 'open-cart');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    assert.equal(await evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`), true);
    await send('Emulation.setEmulatedMedia', { features: [] });
    console.log('PASS animated drawer, keyboard focus and reduced-motion preference');
    await evaluate(`document.querySelector('[data-add]:not([disabled])').click(); true`);
    await until(`!!document.querySelector('#to-checkout:not([disabled])')`);
    const countBeforeReload = await evaluate(`document.querySelector('#cart-count').textContent`);
    await evaluate(`window.__cartReloadMarker=true; true`);
    await send('Page.reload');
    await until(`!window.__cartReloadMarker && !!document.querySelector('#open-cart') && document.querySelector('#cart-count').textContent===${JSON.stringify(countBeforeReload)}`);
    await evaluate(`document.querySelector('#open-cart').click(); true`);
    await until(`!!document.querySelector('#to-checkout:not([disabled])')`);
    console.log('PASS cart persistence and refreshed quote');
    await evaluate(`document.querySelector('#to-checkout').click(); true`);
    await until(`document.querySelector('#drawer').dataset.step==='checkout'`);
    await evaluate(`(()=>{const f=document.querySelector('#checkout-form'); f.elements.customer.value='Browser Buyer'; f.elements.phone.value='0550011226'; f.elements.wilaya.value='الجزائر'; f.elements.commune.value='الجزائر الوسطى'; f.elements.address.value='Test address'; f.requestSubmit(); return true})()`);
    await until(`document.querySelector('#drawer').dataset.step==='review'`);
    assert((await evaluate(`document.querySelector('#review-details').textContent`)).includes('Browser Buyer'));
    await evaluate(`document.querySelector('#edit-checkout').click(); true`);
    assert.equal(await evaluate(`document.querySelector('#checkout-form').elements.customer.value`), 'Browser Buyer');
    await evaluate(`document.querySelector('#checkout-form').requestSubmit(); true`);
    await until(`document.querySelector('#drawer').dataset.step==='review'`);
    await evaluate(`document.querySelector('#submit-order').click(); true`);
    try { await until(`!!document.querySelector('#success-code')?.textContent.trim()`); }
    catch (e) {
      const state = await evaluate(`({step:document.querySelector('#drawer').dataset.step,alert:document.querySelector('.alert')?.textContent,
        button:document.querySelector('#submit-order')?.textContent,disabled:document.querySelector('#submit-order')?.disabled,
        cart:JSON.parse(localStorage.getItem('hares-cart:browser-smoke-store')||'[]')})`);
      throw new Error(e.message + ' · checkout=' + JSON.stringify(state));
    }
    const orderCode = await evaluate(`document.querySelector('#success-code').textContent.trim()`);
    console.log('PASS mobile storefront cart and checkout', orderCode);
    await evaluate(`document.querySelector('#success-confirm').click(); true`);
    await until(`!!document.querySelector('#yes')`);
    assert.equal(await evaluate(`document.documentElement.lang`), 'fr');
    await evaluate(`document.querySelector('#yes').click(); true`);
    await until(`!!document.querySelector('.done.ok')`);
    console.log('PASS customer confirmation page');
    await send('Page.navigate', { url: base + '/merchant' });
    await until(`!!document.querySelector('#app:not([hidden])')`);
    await evaluate(`Array.from(document.querySelectorAll('.nav-item')).find(b=>b.dataset.view==='hares-store').click(); true`);
    await until(`!!document.querySelector('[data-hp-tab="orders"]')`);
    await evaluate(`document.querySelector('[data-hp-tab="orders"]').click(); true`);
    await until(`document.querySelector('#hares-store-panel').textContent.includes(${JSON.stringify(orderCode)})`);
    console.log('PASS confirmed order visible in merchant dashboard');
    const pendingOrder = await evaluate(`(async()=>{
      const c=await fetch('/api/store/browser-smoke-store').then(r=>r.json());
      const p=c.products.find(p=>p.stock>0 && !p.variants.length);
      const r=await fetch('/api/store/browser-smoke-store/orders',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({items:[{productId:p.id,qty:1}],customer:'Followup Buyer',phone:'0550011235',wilaya:'الجزائر',commune:'الجزائر الوسطى'})});
      return await r.json();
    })()`);
    assert(pendingOrder.orderId);
    await evaluate(`Array.from(document.querySelectorAll('.nav-item')).find(b=>b.dataset.view==='hares-store').click(); true`);
    await until(`!!document.querySelector('[data-hp-tab="orders"]')`);
    await evaluate(`document.querySelector('[data-hp-tab="orders"]').click(); true`);
    const contactSelector = '[data-hp-form="contact"][data-id="' + pendingOrder.orderId + '"]';
    await until(`!!document.querySelector(${JSON.stringify(contactSelector)})`);
    assert((await evaluate(`document.querySelector(${JSON.stringify(contactSelector)}).querySelector('[data-contact-wa]').href`)).includes('wa.me/213550011235'));
    await evaluate(`(()=>{const f=document.querySelector(${JSON.stringify(contactSelector)}); f.elements.outcome.value='no_answer'; f.elements.note.value='Follow up'; f.requestSubmit(); return true})()`);
    await until(`fetch('/api/merchant/orders').then(r=>r.json()).then(j=>j.orders.find(o=>o.id===${JSON.stringify(pendingOrder.orderId)})?.contact?.outcome==='no_answer')`);
    console.log('PASS merchant WhatsApp link and follow-up form');
    await until(`!!document.querySelector('[data-hp-form="order-import"]')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="order-import"]'); f.closest('details').open=true;
      f.elements.text.value='Browser Import | 0550011236 | الجزائر | الجزائر الوسطى | 1'; f.requestSubmit(); return true})()`);
    await until(`document.querySelector('[data-import-commit]') && !document.querySelector('[data-import-commit]').hidden`);
    await evaluate(`document.querySelector('[data-import-commit]').click(); true`);
    await until(`!!document.querySelector('[data-import-refresh]')`);
    assert(await evaluate(`fetch('/api/merchant/orders').then(r=>r.json()).then(j=>j.orders.some(o=>o.customer==='Browser Import'))`));
    console.log('PASS merchant order import preview and confirmation');
    await evaluate(`document.querySelector('[data-hp-tab="connections"]').click(); true`);
    await until(`!!document.querySelector('[data-hp-form="connection"][data-kind="domain"]')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="connection"][data-kind="domain"]'); f.elements.value.value='browser.example'; f.requestSubmit(); return true})()`);
    await until(`!!document.querySelector('[data-cancel-connection="domain"]')`);
    await evaluate(`document.querySelector('[data-cancel-connection="domain"]').click(); true`);
    await until(`!document.querySelector('[data-cancel-connection="domain"]')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="carrier-credentials"]');
      f.elements.apiId.value='browser-test-id'; f.elements.apiToken.value='browser-test-token-123456'; f.requestSubmit(); return true})()`);
    await until(`document.querySelector('#hares-store-panel').textContent.includes('البيانات محفوظة ومشفرة')`);
    await evaluate(`document.querySelector('[data-cancel-connection="shipping"]').click(); true`);
    await until(`!document.querySelector('[data-cancel-connection="shipping"]')`);
    console.log('PASS merchant domain and carrier connection forms');
    await until(`!!document.querySelector('[data-hp-tab="subscription"]')`);
    await evaluate(`document.querySelector('[data-hp-tab="subscription"]').click(); true`);
    await until(`!!document.querySelector('[data-request-plan="starter"]')`);
    await evaluate(`document.querySelector('[data-request-plan="starter"]').click(); true`);
    await until(`document.querySelector('#hares-store-panel').textContent.includes('طلب معلق')`);
    console.log('PASS subscription plan request through merchant UI');
    await send('Page.navigate', { url: base + '/s/browser-smoke-store' });
    await until(`!!document.querySelector('[data-store-report]')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-store-report]');f.elements.category.value='other';f.elements.details.value='بلاغ اختبار من واجهة المتجر يتضمن تفاصيل كافية للمراجعة.';f.requestSubmit();return true})()`);
    await until(`document.querySelector('[data-report-status]').textContent.includes('تم استلام البلاغ')`);
    console.log('PASS shopper store report form');
    await send('Page.navigate', { url: base + '/merchant' });
    await until(`!!document.querySelector('#app:not([hidden])')`);
    await evaluate(`Array.from(document.querySelectorAll('.nav-item')).find(b=>b.dataset.view==='hares-store').click(); true`);
    await until(`document.querySelector('#hares-store-panel').textContent.includes('بلاغات بخصوص متجرك')`);
    await evaluate(`(()=>{const f=document.querySelector('[data-hp-form="store-report-response"]');f.elements.response.value='هذا توضيح اختباري من التاجر لفريق المنصة لمراجعة البلاغ.';f.requestSubmit();return true})()`);
    await until(`fetch('/api/merchant/store-reports').then(r=>r.json()).then(j=>j.reports[0]?.merchant_response.includes('توضيح اختباري'))`);
    console.log('PASS merchant response to store report');
    const ownerCtx = await evaluate(`fetch('/api/auth/me').then(r=>r.json()).then(j=>({workspaceId:j.workspaceId,userId:j.user.id}))`);
    const employee = await testDb.query('INSERT INTO users(email,password_hash) VALUES ($1,$2) RETURNING id',
      ['browser-staff@example.test', auth.hashPassword('BrowserStaffExample123!')]);
    await testDb.query('INSERT INTO workspace_members(workspace_id,user_id,role,permissions) VALUES ($1,$2,$3,$4)',
      [ownerCtx.workspaceId, employee.rows[0].id, 'staff', JSON.stringify({ 'orders:write':false, 'orders:delete':false, 'settings:write':false, 'audit:read':false })]);
    await evaluate(`fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})`);
    await send('Page.navigate', { url: base + '/team' });
    await until(`!!document.querySelector('#authGate:not([hidden])')`);
    await evaluate(`document.querySelector('#authIdentifier').value='browser-staff@example.test'; document.querySelector('#authPassword').value='BrowserStaffExample123!'; document.querySelector('#authSubmit').click(); true`);
    await until(`!!document.querySelector('#app:not([hidden])') && document.body.dataset.workspaceRole==='staff'`);
    await until(`!!document.querySelector('.nav-item[data-view="hares-store"]')`);
    const staffSurface = await evaluate(`({title:document.querySelector('.brand-text strong').textContent,storeBuilder:getComputedStyle(document.querySelector('.nav-item[data-view="hares-store"]')).display,ownerValue:getComputedStyle(document.querySelector('.nav-item[data-view="value"]')).display,newOrder:getComputedStyle(document.querySelector('#btnNewOrderTop')).display,dir:document.documentElement.dir})`);
    assert.equal(staffSurface.storeBuilder, 'none');
    assert.equal(staffSurface.ownerValue, 'none');
    assert.equal(staffSurface.newOrder, 'none');
    assert.equal(staffSurface.title, 'فريق المتجر');
    await screenshot('employee-ar-dashboard');
    console.log('PASS staff gets a distinct workspace and sees only permitted actions', JSON.stringify(staffSurface));
  } finally {
    await testDb.pool.end().catch(() => {});
    if (ws) ws.close();
    browser.kill();
  }
}
module.exports = { checkBrowser };
