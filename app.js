/* ============================================================
   حارس الطلبات — تطبيق إدارة طلبات التجار وتقليل المرتجعات
   المرحلة 1: حسابات وجلسات وقاعدة PostgreSQL دائمة (RTL عربي / LTR فرنسي)
   ============================================================ */
(() => {
  'use strict';

  const KEY = 'orderguard_v1';
  const THEME_KEY = 'hares_theme_v1';
  const $ = s => document.querySelector(s);

  const WILAYAS = [
    ['01','أدرار','sahara'],['02','الشلف','north'],['03','الأغواط','sahara'],['04','أم البواقي','north'],
    ['05','باتنة','north'],['06','بجاية','north'],['07','بسكرة','sahara'],['08','بشار','sahara'],
    ['09','البليدة','north'],['10','البويرة','north'],['11','تمنراست','sahara'],['12','تبسة','sahara'],
    ['13','تلمسان','north'],['14','تيارت','north'],['15','تيزي وزو','north'],['16','الجزائر','north'],
    ['17','الجلفة','sahara'],['18','جيجل','north'],['19','سطيف','north'],['20','سعيدة','north'],
    ['21','سكيكدة','north'],['22','سيدي بلعباس','north'],['23','عنابة','north'],['24','قالمة','north'],
    ['25','قسنطينة','north'],['26','المدية','north'],['27','مستغانم','north'],['28','المسيلة','north'],
    ['29','معسكر','north'],['30','ورقلة','sahara'],['31','وهران','north'],['32','البيض','sahara'],
    ['33','إليزي','sahara'],['34','برج بوعريريج','north'],['35','بومرداس','north'],['36','الطارف','north'],
    ['37','تندوف','sahara'],['38','تيسمسيلت','north'],['39','الوادي','sahara'],['40','خنشلة','sahara'],
    ['41','سوق أهراس','north'],['42','تيبازة','north'],['43','ميلة','north'],['44','عين الدفلى','north'],
    ['45','النعامة','sahara'],['46','عين تموشنت','north'],['47','غرداية','sahara'],['48','غليزان','north'],
    ['49','تيميمون','sahara'],['50','برج باجي مختار','sahara'],['51','أولاد جلال','sahara'],['52','بني عباس','sahara'],
    ['53','عين صالح','sahara'],['54','عين قزام','sahara'],['55','تقرت','sahara'],['56','جانت','sahara'],
    ['57','المغير','sahara'],['58','المنيعة','sahara']
  ];
  const SAHARA = new Set(WILAYAS.filter(w => w[2] === 'sahara').map(w => w[1]));
  const WILAYA_NAMES = WILAYAS.map(w => w[1]);
  // الأسماء الفرنسية المعتمدة في حقول Yalidine (للتصدير)
  const WILAYA_FR = {
    'أدرار':'Adrar','الشلف':'Chlef','الأغواط':'Laghouat','أم البواقي':'Oum El Bouaghi',
    'باتنة':'Batna','بجاية':'Béjaïa','بسكرة':'Biskra','بشار':'Béchar','البليدة':'Blida',
    'البويرة':'Bouira','تمنراست':'Tamanrasset','تبسة':'Tébessa','تلمسان':'Tlemcen',
    'تيارت':'Tiaret','تيزي وزو':'Tizi Ouzou','الجزائر':'Alger','الجلفة':'Djelfa',
    'جيجل':'Jijel','سطيف':'Sétif','سعيدة':'Saïda','سكيكدة':'Skikda',
    'سيدي بلعباس':'Sidi Bel Abbes','عنابة':'Annaba','قالمة':'Guelma','قسنطينة':'Constantine',
    'المدية':'Médéa','مستغانم':'Mostaganem','المسيلة':"M'Sila",'معسكر':'Mascara',
    'ورقلة':'Ouargla','وهران':'Oran','البيض':'El Bayadh','إليزي':'Illizi',
    'برج بوعريريج':'Bordj Bou Arréridj','بومرداس':'Boumerdès','الطارف':'El Tarf',
    'تندوف':'Tindouf','تيسمسيلت':'Tissemsilt','الوادي':'El Oued','خنشلة':'Khenchela',
    'سوق أهراس':'Souk Ahras','تيبازة':'Tipaza','ميلة':'Mila','عين الدفلى':'Aïn Defla',
    'النعامة':'Naâma','عين تموشنت':'Aïn Témouchent','غرداية':'Ghardaïa','غليزان':'Relizane',
    'تيميمون':'Timimoun','برج باجي مختار':'Bordj Badji Mokhtar','أولاد جلال':'Ouled Djellal',
    'بني عباس':'Béni Abbès','عين صالح':'In Salah','عين قزام':'In Guezzam','تقرت':'Touggourt',
    'جانت':'Djanet','المغير':"El M'Ghair",'المنيعة':'El Meniaa'
  };

  const STATUSES = {
    new:       { ar:'جديد',          fr:'Nouveau',    cls:'new' },
    wait:      { ar:'بانتظار التأكيد', fr:'À confirmer', cls:'wait' },
    confirmed: { ar:'مؤكد',          fr:'Confirmé',   cls:'confirmed' },
    shipped:   { ar:'مُرسل',         fr:'Expédié',    cls:'shipped' },
    delivered: { ar:'مُسلَّم',        fr:'Livré',      cls:'delivered' },
    returned:  { ar:'مرتجع',         fr:'Retourné',   cls:'returned' },
    cancelled: { ar:'ملغى',          fr:'Annulé',     cls:'cancelled' }
  };
  const RETURN_REASONS = {
    refuse:   { ar:'رفض عند الباب', fr:'Refus à la livraison' },
    address:  { ar:'عنوان خاطئ',   fr:'Adresse erronée' },
    noanswer: { ar:'ما جاوبش الهاتف', fr:'Téléphone injoignable' },
    change:   { ar:'تراجع الزبون',  fr:'Désistement' },
    other:    { ar:'سبب آخر',       fr:'Autre' }
  };

  const I18N = {
    ar: {
      brandSub:'تأكيد قبل الإرسال · مرتجعات أقل',
      navDashboard:'لوحة التحكم', navOrders:'كل الطلبات', navConfirm:'طابور التأكيد',
      navReturns:'المرتجعات والتكلفة', navReplies:'الردود الجاهزة', navCarriers:'شركات التوصيل',
      navValue:'العائد والسعر', navSettings:'الإعدادات',
      quickTitle:'إضافة سريعة باللصق', quickHint:'الصق رسالة زبون واحدة (سطر واحد يكفي) ثم اضغط Enter',
      quickPlaceholder:'مثال: أمينة بن عمر 0771421890 البليدة قبطة صيف 4800',
      quickAdd:'أضف للطابور', batchSlips:'طباعة بونات المؤكدة', track:'التتبّع',
      offerHeadline:'سعر واحد بسيط.. يردّه الطرد الأول اللي ما رجعش',
      offerSub:'احسبها بنفسك بالدينار: اشتراك شهري ثابت، بلا عمولة على الطلبات، بلا عقد، وبياناتك محفوظة عندك.',
      sidebarTip:'رفض واحد يكلّفك 600 إلى 1000 دج. تأكيد واحد قبل الإرسال يمنعه.',
      newOrder:'طلب جديد',
      dashTitle:'لوحة التحكم', dashSub:'نظرة سريعة على طلباتك وخسائر المرتجعات',
      ordersTitle:'كل الطلبات', ordersSub:'تتبّع الطلب من أول رسالة حتى التسليم',
      confirmTitle:'طابور التأكيد', confirmSub:'أكّد مع الزبون قبل ما تودّع الطرد عند الناقل',
      returnsTitle:'المرتجعات والتكلفة', returnsSub:'اعرف أين تضيع فلوسك بالدينار',
      repliesTitle:'الردود الجاهزة', repliesSub:'ردّ على أكثر أسئلة الزبائن بنقرة واحدة',
      valueTitle:'العائد والسعر', valueSub:'احسب بالدينار كم يوفّر لك التأكيد قبل الإرسال',
      carriersTitle:'شركات التوصيل', carriersSub:'أجرة التوصيل الإرشادية وخيارات الربط',
      settingsTitle:'الإعدادات', settingsSub:'بيانات المتجر، تكلفة الرفض، ونص التأكيد',
      kpiToday:'طلبات اليوم', kpiWait:'بانتظار التأكيد', kpiReturnRate:'نسبة المرتجعات',
      kpiLoss:'خسارة المرتجعات', kpiSaved:'توفير تقديري', kpiOrders:'إجمالي الطلبات',
      last7:'آخر 7 أيام', topWilayas:'الولايات الأكثر رجوعاً', quick:'خطوات سريعة',
      openQueue:'فتح طابور التأكيد', exportSlips:'تصدير بونات التوصيل',
      orderNo:'الطلب', customer:'الزبون', product:'المنتج', destination:'الوجهة',
      carrier:'الناقل', cod:'المبلغ عند الاستلام', status:'الحالة', actions:'الإجراءات',
      search:'ابحث بالاسم، الهاتف، المنتج، الولاية...', all:'الكل', exportCSV:'تصدير CSV',
      pasteImport:'استيراد باللصق', exportYalidine:'تصدير Yalidine',
      emptyTitle:'لا توجد طلبات بعد',
      emptyDesc:'أضف أول طلب أو حمّل البيانات التجريبية من الإعدادات',
      wa:'واتساب', confirmBtn:'تأكيد', slip:'البون', edit:'تعديل', delete:'حذف',
      copy:'نسخ النص', openWa:'فتح واتساب', customerConfirmed:'الزبون أكّد', customerRefused:'الزبون تراجع',
      queueWait:'بانتظار التأكيد', queueReady:'مؤكدة · جاهزة للإرسال', queueSent:'مُرسلة',
      totalLoss:'إجمالي الخسارة', avgCost:'متوسط تكلفة الرفض', returnCount:'عدد المرتجعات',
      lossByWilaya:'الخسارة حسب الولاية', reason:'السبب', cost:'التكلفة', date:'التاريخ',
      save:'حفظ', cancel:'إلغاء', demo:'بيانات تجريبية', demoNote:'هذه بيانات تجريبية للتجربة فقط — امسحها من الإعدادات قبل الاستخدام الحقيقي.',
      howTitle:'كيف يمنع «حارس الطلبات» رجوع الطرد؟',
      how1:'اجمع الطلبات من Instagram وWhatsApp في مكان واحد',
      how2:'أرسل رسالة تأكيد قصيرة قبل الإرسال (هذي هي الخطوة اللي تمنع الرفض)',
      how3:'اطبع بون التوصيل وشوف صافي ربحك بعد تكلفة المرتجعات'
    },
    fr: {
      brandSub:'Confirmation avant envoi · moins de retours',
      navDashboard:'Tableau de bord', navOrders:'Toutes les commandes', navConfirm:'File de confirmation',
      navReturns:'Retours & coûts', navReplies:'Réponses prêtes', navCarriers:'Transporteurs',
      navValue:'Valeur & prix', navSettings:'Paramètres',
      sidebarTip:'Un colis refusé coûte 600 à 1 000 DA. Une confirmation avant envoi l’évite.',
      newOrder:'Nouvelle commande',
      dashTitle:'Tableau de bord', dashSub:'Vue rapide sur vos commandes et pertes',
      ordersTitle:'Toutes les commandes', ordersSub:'Suivi de la commande jusqu’à la livraison',
      confirmTitle:'File de confirmation', confirmSub:'Confirmez avec le client avant le dépôt',
      returnsTitle:'Retours & coûts', returnsSub:'Voyez où part votre argent, en dinars',
      repliesTitle:'Réponses prêtes', repliesSub:'Répondez aux questions fréquentes en un clic',
      valueTitle:'Valeur & prix', valueSub:'Calculez en dinars ce que la confirmation avant envoi économise',
      carriersTitle:'Transporteurs', carriersSub:'Tarifs indicatifs et options d’intégration',
      settingsTitle:'Paramètres', settingsSub:'Boutique, coût de retour et modèle de message',
      kpiToday:'Commandes du jour', kpiWait:'À confirmer', kpiReturnRate:'Taux de retour',
      kpiLoss:'Perte des retours', kpiSaved:'Économie estimée', kpiOrders:'Total commandes',
      last7:'7 derniers jours', topWilayas:'Wilayas les plus retournées', quick:'Actions rapides',
      openQueue:'Ouvrir la confirmation', exportSlips:'Exporter les bons',
      orderNo:'Commande', customer:'Client', product:'Produit', destination:'Destination',
      carrier:'Transporteur', cod:'Montant à encaisser', status:'Statut', actions:'Actions',
      search:'Rechercher nom, téléphone, produit, wilaya...', all:'Tous', exportCSV:'Exporter CSV',
      pasteImport:'Importer par collage', exportYalidine:'Exporter Yalidine',
      emptyTitle:'Aucune commande', emptyDesc:'Ajoutez une commande ou chargez les données de démo',
      wa:'WhatsApp', confirmBtn:'Confirmer', slip:'Bon', edit:'Modifier', delete:'Supprimer',
      copy:'Copier', openWa:'Ouvrir WhatsApp', customerConfirmed:'Client a confirmé', customerRefused:'Client s’est désisté',
      queueWait:'À confirmer', queueReady:'Confirmées · à expédier', queueSent:'Expédiées',
      totalLoss:'Perte totale', avgCost:'Coût moyen d’un refus', returnCount:'Nombre de retours',
      lossByWilaya:'Perte par wilaya', reason:'Motif', cost:'Coût', date:'Date',
      save:'Enregistrer', cancel:'Annuler', demo:'Données de démo', demoNote:'Données de démonstration uniquement — à effacer avant usage réel.',
      howTitle:'Comment OrderGuard évite les retours ?',
      how1:'Centralisez les commandes Instagram et WhatsApp au même endroit',
      how2:'Envoyez une courte confirmation avant l’envoi (l’étape clé)',
      how3:'Imprimez le bon et suivez votre marge nette après coût des retours',
      quickTitle:'Ajout rapide par collage', quickHint:'Collez un message client (une ligne suffit) puis appuyez sur Entrée',
      quickPlaceholder:'Ex. : Karim Bouzid 0662337104 Sétif Hoodie noir 3200',
      quickAdd:'Ajouter à la file', batchSlips:'Imprimer les bons confirmés', track:'Suivi',
      offerHeadline:'Un prix simple… rentabilisé dès le premier colis évité',
      offerSub:'Faites le calcul vous-même : abonnement mensuel fixe, aucune commission par commande, sans contrat, et vos données restent chez vous.'
    }
  };

  const DEFAULT_SETTINGS = {
    shopName: 'متجري',
    shopPhone: '',
    northReturnCost: 800,
    saharaReturnCost: 1800,
    packaging: 100,
    labor: 60,
    confirmAr: 'السلام عليكم {name}، تأكيد طلبك من {shop}: {product} بـ {total} دج، التوصيل إلى {commune} / {wilaya}. نأكد معاك اليوم قبل ما نرسل الطرد؟',
    confirmFr: 'Bonjour {name}, confirmation de votre commande chez {shop} : {product} — {total} DA, livraison à {commune} / {wilaya}. On confirme avec vous aujourd’hui avant l’envoi ?',
    trackAr: 'السلام عليكم {name}، طلبك {code} خرج للتوصيل مع {carrier}. رقم التتبّع: {tracking} — المبلغ عند الاستلام {total} دج.',
    trackFr: 'Bonjour {name}, votre commande {code} est expédiée avec {carrier}. Numéro de suivi : {tracking} — à encaisser {total} DA.',
    offerPrice: 9900,
    quickReplies: [
      { id:'price', title:'السعر', text:'السلام عليكم، السعر ساري كما هو في المنشور، والتوصيل يُدفع عند الاستلام حسب الولاية. تحب نأكد لك المقاس/اللون ونرسلك الطرد؟' },
      { id:'ship', title:'التوصيل والدفع', text:'نوصّل لكل الولايات (58 ولاية)، والدفع عند الاستلام. الأجرة تختلف حسب الولاية ونوع التوصيل (للمنزل أو Stop-desk). اكتبلي ولايتك ونعطيك الأجرة بالضبط.' },
      { id:'delay', title:'مدة التوصيل', text:'التوصيل غالباً بين 24 و72 ساعة حسب الولاية، ونرسلك رقم التتبّع فور ما نودّع الطرد. نأكد معاك الطلب اليوم باش ما يتأخرش.' },
      { id:'confirm', title:'تأكيد الطلب', text:'تأكيد طلبك: {product} بـ {total} دج إلى {commune} / {wilaya}. نرسلو اليوم؟ ردّ بـ «أكيد» أو «تراجعت».' },
      { id:'tracking', title:'رقم التتبّع', text:'طلبك {code} خرج للتوصيل مع {carrier}، رقم التتبّع: {tracking}. المبلغ عند الاستلام {total} دج.' },
      { id:'cancel', title:'تراجع الزبون', text:'تم إلغاء طلبك بناءً على ردّك، ما أرسلناش الطرد. إذا ترجعت لاحقاً نخدمك بكل سرور.' }
    ],
    carriers: [
      { id:'yalidine', name:'Yalidine', note:'58 ولاية · API متاحة', presets:{ 'الجزائر':590, 'البليدة':700, 'وهران':800, 'سطيف':800, 'تندوف':1650, 'إليزي':1650 } },
      { id:'zr', name:'ZR Express', note:'المدن الكبرى · API متاحة', presets:{ 'الجزائر':600, 'البليدة':700, 'وهران':800, 'سطيف':800, 'تندوف':1700 } },
      { id:'maystro', name:'Maystro Delivery', note:'حجم كبير · API متاحة', presets:{ 'الجزائر':550, 'البليدة':700, 'وهران':800, 'سطيف':800 } },
      { id:'procolis', name:'Procolis', note:'API موحّدة لعدة ناقلين', presets:{ 'الجزائر':600, 'البليدة':700 } },
      { id:'poste', name:'Algérie Poste', note:'تغطية واسعة · بلا API', presets:{ 'الجزائر':250, 'البليدة':300, 'وهران':350 } }
    ],
    defaultShipFee: 700,
    defaultCarrier: 'yalidine',
    codProduct: '',
    codUnitPrice: 0,
    codNote: '',
    shopPinHash: ''
  };

  /* ---------- الحالة ---------- */
  let state = load();
  let ui = {
    view: 'dashboard',
    filters: { q:'', status:'all', carrier:'all', wilaya:'all', channel:'all' },
    editingId: null,
    confirmId: null,
    slipId: null,
    trackId: null
  };

  /* ---------- الجلسة ومزامنة الخادم (رابط تأكيد الزبون يُحدّث اللوحة تلقائياً) ---------- */
  let sync = {
    authed: false,
    online: false,
    role: '',
    permissions: {},
    workspaceId: '',
    publicKey: '',
    wsOverride: '',
    rev: 0,
    timer: null,
    pushTimer: null,
    pushing: false,
    suppress: false,
    user: null,
    workspaces: []
  };
  function randomKey(n = 16){
    const b = new Uint8Array(n);
    if(globalThis.crypto?.getRandomValues) crypto.getRandomValues(b);
    else for(let i=0;i<n;i++) b[i] = Math.floor(Math.random()*256);
    return Array.from(b, x => x.toString(16).padStart(2,'0')).join('');
  }
  function ensureTokens(){
    let changed = false;
    state.orders.forEach(o => {
      if(!o.confirmToken || !/^[a-f0-9]{24,64}$/.test(o.confirmToken)){
        o.confirmToken = randomKey(16);
        changed = true;
      }
    });
    return changed;
  }
  function confirmLink(o){
    if(!sync.authed || !o?.confirmToken) return '';
    return `${location.origin}/c/${o.confirmToken}`;
  }
  function codOrderLink(src = ''){
    if(!sync.authed || !sync.publicKey) return '';
    const q = src ? `?src=${encodeURIComponent(src)}` : '';
    return `${location.origin}/o/${sync.publicKey}${q}`;
  }
  async function apiFetch(path, opts = {}){
    const headers = { ...(opts.headers || {}) };
    if(sync.wsOverride) headers['x-workspace-id'] = sync.wsOverride;
    const r = await fetch(path, { cache:'no-store', credentials:'same-origin', ...opts, headers });
    const ct = r.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await r.json() : null;
    return { ok: r.ok, status: r.status, data };
  }
  function applyRemote(remote, announce = true){
    const before = new Map(state.orders.map(o => [o.id, o.confirmDecision]));
    state = remote.state;
    sync.rev = remote.rev;
    if(remote.publicKey) sync.publicKey = remote.publicKey;
    if(remote.workspaceId) sync.workspaceId = remote.workspaceId;
    if(remote.role) sync.role = remote.role;
    if(remote.permissions) sync.permissions = remote.permissions;
    sync.suppress = true;
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(_){}
    sync.suppress = false;
    if(announce){
      state.orders.forEach(o => {
        const prev = before.get(o.id);
        if(o.confirmDecision && o.confirmDecision !== prev){
          toast(o.confirmDecision === 'confirmed'
            ? `الزبون ${o.customer} أكّد طلبه ${o.code} عبر الرابط ✓`
            : `الزبون ${o.customer} تراجع عن الطلب ${o.code}`);
        }
      });
    }
    render();
  }
  async function pushState(){
    if(!sync.authed || sync.suppress || sync.pushing || sync.role === 'readonly') return;
    sync.pushing = true;
    const had = ensureTokens();
    try{
      const r = await apiFetch('/api/state', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ state, baseRev: sync.rev })
      });
      if(r.ok && r.data?.rev){ sync.rev = r.data.rev; sync.online = true; }
      else if(r.status === 409 && r.data?.state){ applyRemote(r.data, false); }
      else if(r.status === 401){ showAuthGate(); }
      else { sync.online = false; }
      if(had && !sync.suppress){ try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(_){} }
    }catch(_){ sync.online = false; }
    finally{ sync.pushing = false; updateSyncBadge(); }
  }
  function schedulePush(){
    if(!sync.authed || sync.role === 'readonly') return;
    clearTimeout(sync.pushTimer);
    sync.pushTimer = setTimeout(pushState, 350);
  }
  async function pollState(){
    if(!sync.authed || document.hidden) return;
    try{
      const r = await apiFetch('/api/state');
      if(r.ok && r.data?.state && Number(r.data.rev) > sync.rev) applyRemote(r.data, true);
      else if(r.status === 401){ showAuthGate('انتهت الجلسة، سجّل الدخول مجدداً'); }
      else if(r.status === 404){ showAuthGate('متجر غير متاح'); }
      sync.online = r.ok;
      updateSyncBadge();
    }catch(_){ sync.online = false; updateSyncBadge(); }
  }
  function updateSyncBadge(){
    const el = document.getElementById('syncBadge');
    if(!el) return;
    const role = sync.role === 'owner' ? (state.lang==='fr'?'propriétaire':'مالك')
      : sync.role === 'staff' ? (state.lang==='fr'?'employé':'موظف')
      : sync.role === 'readonly' ? (state.lang==='fr'?'lecture seule':'قراءة فقط') : '';
    el.textContent = sync.online
      ? (state.lang === 'fr' ? `Connecté${role?' · '+role:''} · synchro auto` : `متصل${role?' · '+role:''} · التأكيد يُحدّث تلقائياً`)
      : (sync.authed ? (state.lang === 'fr' ? 'Hors ligne' : 'غير متصل') : '');
    el.hidden = !sync.authed;
  }
  function showAuthGate(msg = '', mode = 'login'){
    sync.authed = false; sync.online = false;
    document.body.dataset.workspaceRole = location.pathname === '/team' ? 'staff' : 'owner';
    clearInterval(sync.timer);
    document.querySelectorAll('.modal-wrap.open').forEach(m => closeModal(m.id));
    document.getElementById('app').hidden = true;
    document.getElementById('authGate').hidden = false;
    const err = document.getElementById('authError');
    if(msg){ err.textContent = msg; err.hidden = false; } else { err.hidden = true; }
    setAuthMode(mode);
  }
  function setAuthMode(mode){
    const teamEntry = location.pathname === '/team';
    const reg = mode === 'register' && !teamEntry;
    document.querySelectorAll('[data-authmode]').forEach(b => b.classList.toggle('active', b.dataset.authmode === mode));
    document.querySelectorAll('[data-authmode="register"]').forEach(b => { b.hidden = teamEntry; });
    document.getElementById('authTitle').textContent = teamEntry
      ? (state.lang === 'fr' ? 'Connexion de l’équipe' : 'دخول فريق المتجر')
      : reg ? 'أنشئ حساب متجرك' : 'ادخل إلى متجرك';
    document.getElementById('authSub').textContent = teamEntry
      ? (state.lang === 'fr' ? 'Accès réservé aux membres invités par le propriétaire de la boutique.' : 'هذه المساحة لأعضاء الفريق الذين دعاهم مالك المتجر.')
      : reg
      ? 'حساب دائم لك ولأعضائك، وبياناتك محفوظة على خادم آمن.'
      : 'بياناتك محفوظة على خادم دائم، وتبقى معك من أي جهاز.';
    document.getElementById('authSubmit').textContent = teamEntry
      ? (state.lang === 'fr' ? 'Se connecter' : 'دخول الفريق') : reg ? 'إنشاء الحساب والمتجر' : 'دخول';
    document.getElementById('authShopField').hidden = !reg;
    document.getElementById('auth2faField').hidden = true;
    document.getElementById('auth2faCode').value = '';
    document.getElementById('authPassword').autocomplete = reg ? 'new-password' : 'current-password';
    document.getElementById('authError').hidden = true;
  }
  async function submitAuth(e){
    e.preventDefault();
    const err = document.getElementById('authError');
    err.hidden = true;
    const mode = document.querySelector('[data-authmode].active')?.dataset.authmode || 'login';
    const identifier = document.getElementById('authIdentifier').value.trim();
    const password = document.getElementById('authPassword').value;
    const shopName = document.getElementById('authShopName').value.trim();
    const btn = document.getElementById('authSubmit');
    btn.disabled = true;
    try{
      const r = await apiFetch(mode === 'register' ? '/api/auth/register' : '/api/auth/login', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ identifier, password, shopName, totpCode: document.getElementById('auth2faCode').value.trim() })
      });
      if(!r.ok || !r.data?.ok) {
        if(r.data?.code === 'two_factor_required') {
          document.getElementById('auth2faField').hidden = false;
          document.getElementById('auth2faCode').focus();
        }
        throw new Error(r.data?.error || 'تعذّر إتمام الطلب');
      }
      try{ localStorage.removeItem(KEY); }catch(_){}
      sync.wsOverride = '';
      document.getElementById('authPassword').value = '';
      document.getElementById('auth2faCode').value = '';
      await initSync();
    }catch(ex){
      err.textContent = ex.message;
      err.hidden = false;
    }finally{ btn.disabled = false; }
  }
  async function initSync(){
    try{
      const me = await apiFetch('/api/auth/me');
      if(!me.ok || !me.data?.ok){ showAuthGate(); return; }
      sync.authed = true; sync.online = true;
      sync.user = me.data.user;
      sync.role = me.data.role || '';
      sync.permissions = me.data.permissions || {};
      sync.workspaces = me.data.workspaces || [];
      if(sync.wsOverride){
        const match = sync.workspaces.find(w => w.id === sync.wsOverride);
        if(!match) sync.wsOverride = '';
      }
      const r = await apiFetch('/api/state');
      if(!r.ok || !r.data?.state){ showAuthGate('تعذّر تحميل بيانات المتجر'); return; }
      const teamPath = location.pathname === '/team';
      const shouldUseTeam = sync.role !== 'owner';
      if(teamPath !== shouldUseTeam){ location.replace(shouldUseTeam ? '/team' : '/merchant'); return; }
      document.title = shouldUseTeam ? 'مساحة فريق المتجر | HARES' : 'مساحة التاجر | HARES';
      document.getElementById('authGate').hidden = true;
      document.getElementById('app').hidden = false;
      applyRemote(r.data, false);
      sync.timer = setInterval(pollState, 6000);
      document.addEventListener('visibilitychange', () => { if(!document.hidden) pollState(); });
      updateSyncBadge();
      render();
      maybeLock().then(() => { if(sync.role === 'owner') maybeShowTour(); });
    }catch(_){ sync.online = false; showAuthGate('تعذّر الاتصال بالخادم'); }
  }

  function load(){
    try{
      const raw = localStorage.getItem(KEY);
      if(raw){
        const s = JSON.parse(raw);
        if(s && Array.isArray(s.orders) && s.settings){
          s.settings = { ...structuredClone(DEFAULT_SETTINGS), ...s.settings };
          if(!Array.isArray(s.settings.quickReplies) || !s.settings.quickReplies.length)
            s.settings.quickReplies = structuredClone(DEFAULT_SETTINGS.quickReplies);
          s.orders.forEach(o => { if(o.tracking == null) o.tracking = ''; });
          return s;
        }
      }
    }catch(e){}
    // لا بيانات تجريبية تلقائياً في النسخة الإنتاجية؛ التحميل التجريبي يبقى اختيارياً صريحاً من الإعدادات
    return { settings: structuredClone(DEFAULT_SETTINGS), orders: [], demo:false };
  }
  function save(){
    if(!sync.suppress){
      if(sync.authed && sync.role === 'readonly'){ toast('دورك للقراءة فقط: لا يمكن تعديل البيانات'); return; }
      try{ localStorage.setItem(KEY, JSON.stringify(state)); }
      catch(e){ toast('تعذّر الحفظ في المتصفح، صدّر نسخة احتياطية من الإعدادات'); }
      schedulePush();
    }
  }
  function t(k){ return I18N[state.lang || 'ar'][k] || k; }
  function esc(v){
    return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function money(n){ return Math.round(Number(n)||0).toLocaleString('fr-DZ') + (state.lang === 'fr' ? ' DA' : ' دج'); }
  function statusLabel(s){ return STATUSES[s] ? STATUSES[s][state.lang || 'ar'] : s; }
  function reasonLabel(r){ return RETURN_REASONS[r] ? RETURN_REASONS[r][state.lang || 'ar'] : (r || '—'); }
  function isoDay(d){ const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; }
  function daysAgo(n){ const d = new Date(); d.setDate(d.getDate()-n); return localISO(d); }
  function localISO(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:00`; }
  function orderTotal(o){ return (Number(o.qty)||1) * (Number(o.unitPrice)||0) + (Number(o.shipFee)||0); }
  function rtoCost(o){
    const s = state.settings;
    return (SAHARA.has(o.wilaya) ? Number(s.saharaReturnCost) : Number(s.northReturnCost))
      + Number(s.packaging || 0) + Number(s.labor || 0);
  }
  function nextCode(){
    const nums = state.orders.map(o => Number(String(o.code||'').replace(/\D/g,'')) || 0);
    return 'OG-' + String(Math.max(0, ...nums) + 1).padStart(4,'0');
  }
  function normalizePhone(p){
    let d = String(p||'').replace(/\D/g,'');
    if(d.startsWith('213')) d = d.slice(3);
    if(d.startsWith('0')) d = d.slice(1);
    return /^[567]\d{8}$/.test(d) ? '213' + d : null;
  }
  function whatsappUrl(o){
    const intl = normalizePhone(o.phone);
    if(!intl) return null;
    return `https://wa.me/${intl}?text=${encodeURIComponent(confirmMessage(o))}`;
  }
  function fillTemplate(tpl, o){
    const s = state.settings;
    return String(tpl || '')
      .replace(/\{name\}/g, o.customer || '')
      .replace(/\{shop\}/g, s.shopName || '')
      .replace(/\{product\}/g, `${o.product || ''} × ${o.qty || 1}`)
      .replace(/\{total\}/g, money(orderTotal(o)).replace(' دج','').replace(' DA',''))
      .replace(/\{wilaya\}/g, o.wilaya || '')
      .replace(/\{commune\}/g, o.commune || '')
      .replace(/\{code\}/g, o.code || '')
      .replace(/\{carrier\}/g, carrierName(o.carrier))
      .replace(/\{tracking\}/g, o.tracking || '—')
      .replace(/\{confirmLink\}/g, confirmLink(o));
  }
  function confirmMessage(o){
    const s = state.settings;
    let msg = fillTemplate(state.lang === 'fr' ? s.confirmFr : s.confirmAr, o);
    const link = confirmLink(o);
    if(link && !msg.includes('{confirmLink}') && !msg.includes(link)){
      msg += state.lang === 'fr'
        ? `\n\nConfirmez votre commande en un clic : ${link}`
        : `\n\nأكّد طلبك بضغطة واحدة من هنا: ${link}`;
    }
    return msg;
  }
  function trackMessage(o){
    const s = state.settings;
    return fillTemplate(state.lang === 'fr' ? (s.trackFr || DEFAULT_SETTINGS.trackFr) : (s.trackAr || DEFAULT_SETTINGS.trackAr), o);
  }
  function carrierName(id){
    const c = state.settings.carriers.find(x => x.id === id);
    return c ? c.name : (id || '—');
  }
  function suggestedFee(carrierId, wilaya, shipType, cfg = DEFAULT_SETTINGS){
    const c = cfg.carriers.find(x => x.id === carrierId);
    let fee = c && c.presets && c.presets[wilaya] != null ? Number(c.presets[wilaya]) : Number(cfg.defaultShipFee || 700);
    if(shipType === 'stopdesk') fee = Math.max(0, fee - 140);
    return fee;
  }
  function toast(msg){
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<svg class="ic"><use href="#i-check"/></svg><span>${esc(msg)}</span>`;
    box.appendChild(el);
    setTimeout(() => { el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(()=>el.remove(),320); }, 3200);
  }

  /* ---------- بيانات تجريبية واقعية ---------- */
  function makeDemoOrders(){
    const rows = [
      ['أمينة بن عمر','0771 42 18 90','الجزائر','أولاد يعيش','قبطة صيف × 2',2,2400,'Instagram','yalidine','domicile','delivered',0,'اللون أسود'],
      ['ياسين بوعلام','0662 33 71 04','البليدة','أولاد يعيش','عطر أو دي بارفان',1,4800,'Instagram','yalidine','domicile','confirmed',1,'يتصل قبل التوصيل'],
      ['سارة حمداني','0558 90 12 43','وهران','السانيا','فساتين سهرة',1,6500,'WhatsApp','zr','domicile','returned',2,'رفض عند الباب'],
      ['محمد أمين زروقي','0770 11 65 28','سطيف','سطيف','هودي رياضي',1,3200,'Instagram','yalidine','stopdesk','shipped',1,''],
      ['نادية بلقاسم','0540 39 95 00','تلمسان','تلمسان','طقم ملابس أطفال',1,3900,'Facebook','maystro','domicile','wait',0,''],
      ['كريم بوزيد','0691 77 44 12','تيزي وزو','تيزي وزو','سماعات بلوتوث',1,5400,'Instagram','yalidine','domicile','confirmed',0,''],
      ['ليلى شريف','0554 13 45 65','قسنطينة','قسنطينة','حقيبة يد',1,4100,'WhatsApp','zr','stopdesk','delivered',3,''],
      ['عبد الرحمان طيبي','0775 33 50 70','الجزائر','براقي','مستلزمات قطط',3,1200,'Instagram','yalidine','domicile','wait',0,''],
      ['فاطمة الزهراء عيساوي','0661 28 90 15','تندوف','تندوف','جاكيت شتوي',1,7200,'Instagram','yalidine','domicile','returned',4,'رفض عند الباب'],
      ['أمال قاسمي','0550 81 22 67','البليدة','بوفاريك','مجموعة عناية بالبشرة',1,3600,'WhatsApp','yalidine','domicile','confirmed',1,''],
      ['بلال منصوري','0772 44 10 93','عنابة','عنابة','حذاء رياضي',1,5900,'Instagram','maystro','domicile','wait',0,'المقاس 42'],
      ['سميرة حداد','0561 26 91 92','إليزي','إليزي','طقم هدايا',1,4400,'Instagram','yalidine','domicile','returned',5,'ما جاوبش الهاتف'],
      ['يوسف كريمي','0655 70 31 88','الجزائر','حيدرة','ساعة يد',1,6800,'Facebook','procolis','domicile','shipped',2,''],
      ['مريم لعريبي','0778 56 03 21','ميلة','ميلة','فساتين أطفال',2,1850,'Instagram','yalidine','stopdesk','delivered',6,''],
      ['هبة نسيم','0558 93 45 65','البويرة','عين بسام','إكسسوارات',2,950,'Instagram','yalidine','domicile','new',0,'']
    ];
    return rows.map((r,i) => {
      const fee = suggestedFee(r[8], r[2], r[9], DEFAULT_SETTINGS);
      const o = {
        id: 'd'+i, code: 'OG-' + String(1001+i), createdAt: daysAgo(r[11]),
        customer:r[0], phone:r[1], wilaya:r[2], commune:r[3], product:r[4],
        qty:r[5], unitPrice:r[6], channel:r[7], carrier:r[8], shipType:r[9],
        shipFee: fee, status:r[10], notes:r[12], confirmedAt:null, returnedReason:null
      };
      if(['confirmed','shipped','delivered'].includes(o.status)) o.confirmedAt = o.createdAt;
      if(o.status === 'returned') o.returnedReason = /ما جاوبش/.test(r[12]) ? 'noanswer' : 'refuse';
      return o;
    });
  }

  /* ---------- التوجيه ---------- */
  const VIEWS = {
    dashboard: { title:'dashTitle', sub:'dashSub', render:renderDashboard },
    orders:    { title:'ordersTitle', sub:'ordersSub', render:renderOrders },
    confirm:   { title:'confirmTitle', sub:'confirmSub', render:renderConfirm },
    returns:   { title:'returnsTitle', sub:'returnsSub', render:renderReturns },
    replies:   { title:'repliesTitle', sub:'repliesSub', render:renderReplies },
    carriers:  { title:'carriersTitle', sub:'carriersSub', render:renderCarriers },
    value:     { title:'valueTitle', sub:'valueSub', render:renderValue },
    settings:  { title:'settingsTitle', sub:'settingsSub', render:renderSettings }
  };

  function render(){
    const v = VIEWS[ui.view] || VIEWS.dashboard;
    const isOwner = sync.role === 'owner';
    const canWriteOrders = isOwner || !!sync.permissions['orders:write'];
    const canWriteSettings = isOwner || !!sync.permissions['settings:write'];
    document.body.dataset.workspaceRole = isOwner ? 'owner' : (sync.role || 'staff');
    document.querySelector('.brand-text strong').textContent = isOwner ? 'حارس الطلبات' : 'فريق المتجر';
    document.querySelector('.brand-text span').textContent = isOwner
      ? (state.lang === 'fr' ? 'ESPACE MARCHAND · PILOTAGE' : 'مساحة التاجر · إدارة المتجر')
      : (state.lang === 'fr' ? 'ESPACE ÉQUIPE · OPÉRATIONS' : 'مساحة الفريق · تشغيل الطلبات');
    document.querySelector('#btnAccount span').textContent = isOwner
      ? (state.lang === 'fr' ? 'Compte' : 'الحساب') : (state.lang === 'fr' ? 'Mon compte' : 'حسابي');
    const teamTip = document.querySelector('.tip-card p');
    if(teamTip && !isOwner) teamTip.textContent = state.lang === 'fr'
      ? 'Votre espace est limité aux tâches et autorisations accordées par le propriétaire.'
      : 'مساحة الفريق تعرض المهام والصلاحيات التي منحها مالك المتجر.';
    document.querySelectorAll('.nav-item').forEach(b => {
      const ownerOnly = b.dataset.view === 'value';
      const settingsRestricted = b.dataset.view === 'settings' && !canWriteSettings;
      const carrierRestricted = b.dataset.view === 'carriers' && !canWriteSettings;
      const storeBuilderRestricted = b.dataset.view === 'hares-store' && !isOwner;
      b.hidden = !isOwner && (ownerOnly || settingsRestricted || carrierRestricted || storeBuilderRestricted);
    });
    document.getElementById('btnNewOrderSide').hidden = !canWriteOrders;
    document.getElementById('btnNewOrderTop').hidden = !canWriteOrders;
    if(!isOwner && ui.view === 'value') ui.view = 'dashboard';
    if(!canWriteSettings && ui.view === 'settings') ui.view = 'dashboard';
    document.documentElement.lang = state.lang || 'ar';
    document.documentElement.dir = state.lang === 'fr' ? 'ltr' : 'rtl';
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.getElementById('viewTitle').textContent = !isOwner && ui.view === 'dashboard'
      ? (state.lang === 'fr' ? 'Espace équipe' : 'مساحة فريق المتجر') : t(v.title);
    document.getElementById('viewSubtitle').textContent = !isOwner && ui.view === 'dashboard'
      ? (state.lang === 'fr' ? 'Commandes et tâches autorisées par le propriétaire' : 'الطلبات والمهام التي سمح بها مالك المتجر') : t(v.sub);
    document.getElementById('btnLang').textContent = state.lang === 'fr' ? 'عربي' : 'FR';
    const themeButton = document.getElementById('btnTheme');
    const isDark = document.body.dataset.theme === 'dark';
    themeButton.setAttribute('aria-label', isDark ? (state.lang === 'fr' ? 'Activer le thème clair' : 'تفعيل الوضع الفاتح') : (state.lang === 'fr' ? 'Activer le thème sombre' : 'تفعيل الوضع الداكن'));
    themeButton.title = themeButton.getAttribute('aria-label');
    themeButton.innerHTML = `<svg class="ic"><use href="#i-${isDark ? 'sun' : 'moon'}"/></svg>`;
    document.getElementById('todayChip').textContent = new Date().toLocaleDateString(state.lang === 'fr' ? 'fr-DZ' : 'ar-DZ', { weekday:'long', day:'numeric', month:'long' });
    updateSyncBadge();
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === ui.view));
    document.getElementById('badgeOrders').textContent = state.orders.length;
    document.getElementById('badgeConfirm').textContent = state.orders.filter(o => o.status === 'wait' || o.status === 'new').length;
    document.getElementById('badgeReturns').textContent = state.orders.filter(o => o.status === 'returned').length;
    const c = document.getElementById('content');
    c.innerHTML = v.render();
    if(!canWriteOrders) c.querySelector('.quick-add')?.remove();
    c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
    bindViewEvents();
  }

  /* ---------- لوحة التحكم ---------- */
  function renderDashboard(){
    const all = state.orders;
    const today = isoDay(new Date());
    const todayCount = all.filter(o => isoDay(o.createdAt) === today).length;
    const wait = all.filter(o => o.status === 'wait' || o.status === 'new').length;
    const returned = all.filter(o => o.status === 'returned');
    const rate = all.length ? Math.round(returned.length / all.length * 100) : 0;
    const loss = returned.reduce((s,o) => s + rtoCost(o), 0);
    // توفير تقديري: الطلبات المؤكدة قبل الإرسال × 7% (الحد الأدىنى لنطاق 5–10 نقاط) × متوسط تكلفة الرفض
    const confirmedCount = all.filter(o => o.confirmedAt).length;
    const avgCost = returned.length ? loss / returned.length : state.settings.northReturnCost;
    const saved = Math.round(confirmedCount * 0.07 * avgCost);

    // آخر 7 أيام
    const days = [];
    for(let i=6;i>=0;i--){
      const d = new Date(); d.setDate(d.getDate()-i);
      const key = isoDay(d);
      days.push({
        label: d.toLocaleDateString(state.lang==='fr'?'fr-DZ':'ar-DZ',{weekday:'short'}),
        orders: all.filter(o => isoDay(o.createdAt)===key).length,
        returns: all.filter(o => o.status==='returned' && isoDay(o.createdAt)===key).length
      });
    }
    const maxBar = Math.max(1, ...days.map(d => d.orders));
    const bars = days.map(d => `
      <div class="chart-col" title="${d.orders} ${t('kpiToday')} / ${d.returns} ${t('returnCount')}">
        <div class="chart-stack">
          ${d.returns ? `<div class="chart-bar returns" style="height:${Math.max(4,Math.round(d.returns/maxBar*92))}px"></div>` : ''}
          ${d.orders > d.returns ? `<div class="chart-bar orders" style="height:${Math.max(4,Math.round((d.orders-d.returns)/maxBar*92))}px"></div>` : ''}
        </div>
        <span class="chart-lbl">${esc(d.label)}</span>
      </div>`).join('');

    // تقرير آخر 7 أيام: وصل / أُكّد / رجع وسببه / التوفير التقديري
    const weekAgo = daysAgo(7);
    const wk = all.filter(o => o.createdAt >= weekAgo);
    const wkReturned = wk.filter(o => o.status === 'returned');
    const wkConfirmed = wk.filter(o => o.confirmDecision === 'confirmed' || o.confirmedAt);
    const wkByReason = {};
    wkReturned.forEach(o => { const r = o.returnedReason || 'refuse'; wkByReason[r] = (wkByReason[r]||0)+1; });
    const wkSaved = Math.round(wkConfirmed.length * 0.07 * avgCost);
    const wkLoss = wkReturned.reduce((s,o) => s + rtoCost(o), 0);
    const wkReasons = Object.entries(wkByReason).sort((a,b)=>b[1]-a[1]).slice(0,3)
      .map(([r,n]) => `<span class="chip">${esc(reasonLabel(r))} × ${n}</span>`).join(' ') || `<span class="muted">${state.lang==='fr'?'Aucun':'لا شيء'}</span>`;
    const weekCard = `<div class="card" style="margin-bottom:16px">
      <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-grid"/></svg>${state.lang==='fr'?'Bilan des 7 derniers jours':'تقرير آخر 7 أيام'}</div>
      <span class="chip num">${money(wkSaved)} ${state.lang==='fr'?'économisé (est.)':'توفير تقديري'}</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;text-align:center">
        <div><div style="font-size:24px;font-weight:800">${wk.length}</div><div class="cell-sub">${state.lang==='fr'?'Reçues':'طلبات وصلت'}</div></div>
        <div><div style="font-size:24px;font-weight:800;color:var(--ok,#2E7D4F)">${wkConfirmed.length}</div><div class="cell-sub">${state.lang==='fr'?'Confirmées':'أُكّدت قبل الإرسال'}</div></div>
        <div><div style="font-size:24px;font-weight:800;color:var(--bad)">${wkReturned.length}</div><div class="cell-sub">${state.lang==='fr'?'Retournées':'رجعت'}</div></div>
        <div><div style="font-size:24px;font-weight:800">${money(wkLoss)}</div><div class="cell-sub">${state.lang==='fr'?'Perte retours':'خسارة المرتجعات'}</div></div>
      </div>
      <div style="margin-top:12px;font-size:12.5px;color:var(--muted)">${state.lang==='fr'?'Raisons principales :':'أهم أسباب الرفض:'} ${wkReasons}</div>
    </div>`;

    // أعلى الولايات خسارة
    const byWil = {};
    returned.forEach(o => { byWil[o.wilaya] = (byWil[o.wilaya]||0) + rtoCost(o); });
    const top = Object.entries(byWil).sort((a,b)=>b[1]-a[1]).slice(0,5);
    const maxLoss = Math.max(1, ...top.map(x=>x[1]));
    const wilRows = top.length ? top.map(([w,v]) => `
      <div class="bar-row"><span class="name">${esc(w)}</span><span class="val num">${money(v)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(v/maxLoss*100)}%"></div></div></div>`).join('')
      : `<p class="muted">${state.lang==='fr'?'Aucun retour enregistré':'ما كاينش مرتجعات مسجّلة الآن'}</p>`;

    return `<div class="dashboard-view">
      <section class="dashboard-hero" aria-label="${state.lang==='fr'?'Résumé de la boutique':'ملخص المتجر'}">
        <div class="dashboard-hero-copy">
          <div class="dashboard-eyebrow"><span class="dashboard-eyebrow-mark"><svg class="ic"><use href="#i-shield"/></svg></span>HARES <i></i> ${sync.role !== 'owner' ? (state.lang==='fr'?'ESPACE ÉQUIPE':'مساحة الفريق') : (state.lang==='fr'?'ESPACE MARCHAND':'مساحة التاجر')}</div>
          <h2>${state.lang==='fr'?'Bonjour, ':'أهلاً بـ'}<span>${esc(state.settings.shopName || (state.lang==='fr'?'votre boutique':'متجرك'))}</span></h2>
          <p>${state.lang==='fr'?'Votre activité, vos commandes et vos suivis réunis dans un espace clair.':'كل نشاط متجرك وطلباته ومتابعاته في مساحة واحدة واضحة.'}</p>
          <div class="dashboard-hero-bottom">
            <div class="dashboard-pending"><span class="dashboard-pulse"></span><span>${wait ? (state.lang==='fr'?`${wait} commande${wait===1?'':'s'} à confirmer`:`${wait} طلب بانتظار التأكيد`) : (state.lang==='fr'?'Aucune commande à confirmer':'ما كاين حتى طلب ينتظر التأكيد')}</span></div>
            <div class="dashboard-hero-actions">
              <button class="hero-action-primary" data-go="confirm"><svg class="ic"><use href="#i-check-circle"/></svg>${state.lang==='fr'?'Ouvrir la file':'افتح طابور التأكيد'}<span aria-hidden="true">${state.lang==='fr'?'→':'←'}</span></button>
              <button class="hero-action-secondary" data-go="orders">${state.lang==='fr'?'Voir les commandes':'عرض الطلبات'}</button>
            </div>
          </div>
        </div>
        <div class="dashboard-hero-art" aria-hidden="true">
          <div class="hero-orbit hero-orbit-one"></div><div class="hero-orbit hero-orbit-two"></div>
          <div class="hero-shield"><svg class="ic"><use href="#i-shield"/></svg><span></span></div>
          <div class="hero-float hero-float-top"><span class="hero-float-icon"><svg class="ic"><use href="#i-check"/></svg></span><b>${state.lang==='fr'?'Confirmation':'تأكيد العميل'}</b><small>${state.lang==='fr'?'avant expédition':'قبل الإرسال'}</small></div>
          <div class="hero-float hero-float-bottom"><span class="hero-mini-bars"><i></i><i></i><i></i></span><b>${all.length.toLocaleString(state.lang==='fr'?'fr-DZ':'ar-DZ')}</b><small>${state.lang==='fr'?'commandes suivies':'طلباً ضمن متجرك'}</small></div>
        </div>
      </section>
      ${state.demo ? `<div class="note" style="margin:0 0 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span><strong>${t('demo')}:</strong> ${t('demoNote')}</span>
        <button class="btn btn-primary btn-sm" id="btnStartNow" style="margin-inline-start:auto;flex:none">${state.lang==='fr'?'Démarrer ma boutique':'ابدأ بمتجرك'}</button></div>` : ''}
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-top"><span>${t('kpiToday')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-list"/></svg></div></div>
          <div class="kpi-val num">${todayCount}</div><div class="kpi-foot"><strong>${all.length}</strong> ${t('kpiOrders')}</div></div>
        <div class="kpi kpi-warn"><div class="kpi-top"><span>${t('kpiWait')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-check-circle"/></svg></div></div>
          <div class="kpi-val num">${wait}</div><div class="kpi-foot">${state.lang==='fr'?'À traiter avant l’envoi':'تأكدهم قبل ما تبعث'}</div></div>
        <div class="kpi kpi-bad"><div class="kpi-top"><span>${t('kpiReturnRate')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-return"/></svg></div></div>
          <div class="kpi-val num">${rate}<small>%</small></div><div class="kpi-foot">${returned.length} ${t('returnCount')}</div></div>
        <div class="kpi kpi-ok"><div class="kpi-top"><span>${t('kpiSaved')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-wallet"/></svg></div></div>
          <div class="kpi-val num">${money(saved)}</div><div class="kpi-foot">${state.lang==='fr'?'Estimation · 7 pts de retours évités':'تقديري · منع ~7 نقاط رفض'}</div></div>
      </div>
      ${renderQuickAdd()}
      ${weekCard}

      <div class="dash-grid">
        <div class="card">
          <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-grid"/></svg>${t('last7')}</div>
            <div class="chart-legend"><span><i class="dot" style="background:var(--brown-700)"></i>${state.lang==='fr'?'Commandes':'طلبات'}</span><span><i class="dot" style="background:var(--bad)"></i>${state.lang==='fr'?'Retours':'مرتجعات'}</span></div></div>
          <div class="chart">${bars}</div>
        </div>
        <div class="card">
          <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-return"/></svg>${t('topWilayas')}</div>
            <span class="chip num">${money(loss)} ${state.lang==='fr'?'perte':'خسارة'}</span></div>
          <div class="bar-list">${wilRows}</div>
        </div>
      </div>

      <div class="section-head"><h2>${t('quick')}</h2></div>
      <div class="kpi-grid">
        <button class="card" data-go="confirm" style="text-align:right;cursor:pointer">
          <div class="kpi-top"><span>${t('queueWait')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-check-circle"/></svg></div></div>
          <div style="font-weight:800;margin-top:10px;color:var(--brown-900)">${t('openQueue')} ←</div>
        </button>
        <button class="card" data-action="export" style="text-align:right;cursor:pointer">
          <div class="kpi-top"><span>${t('exportCSV')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-download"/></svg></div></div>
          <div style="font-weight:800;margin-top:10px;color:var(--brown-900)">${t('exportSlips')} ←</div>
        </button>
        <button class="card" data-action="new" style="text-align:right;cursor:pointer">
          <div class="kpi-top"><span>${t('newOrder')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-plus"/></svg></div></div>
          <div style="font-weight:800;margin-top:10px;color:var(--brown-900)">${state.lang==='fr'?'Saisir une commande':'أدخل طلباً جديداً'} ←</div>
        </button>
        <button class="card" data-go="returns" style="text-align:right;cursor:pointer">
          <div class="kpi-top"><span>${t('returnsTitle')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-wallet"/></svg></div></div>
          <div style="font-weight:800;margin-top:10px;color:var(--brown-900)">${money(loss)} ←</div>
        </button>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-spark"/></svg>${t('howTitle')}</div></div>
        <div class="kpi-grid" style="gap:12px">
          <div style="padding:6px"><span class="chip num">1</span><p style="margin-top:8px;font-size:12.5px;color:var(--gray-700)">${t('how1')}</p></div>
          <div style="padding:6px"><span class="chip num">2</span><p style="margin-top:8px;font-size:12.5px;color:var(--gray-700)">${t('how2')}</p></div>
          <div style="padding:6px"><span class="chip num">3</span><p style="margin-top:8px;font-size:12.5px;color:var(--gray-700)">${t('how3')}</p></div>
        </div>
      </div></div>`;
  }

  /* ---------- جدول الطلبات ---------- */
  function statusSelect(o){
    return `<select class="filter mini-status" data-id="${o.id}" aria-label="الحالة">
      ${Object.entries(STATUSES).map(([k,v]) => `<option value="${k}" ${o.status===k?'selected':''}>${v[state.lang||'ar']}</option>`).join('')}
    </select>`;
  }
  function filteredOrders(){
    const f = ui.filters, q = f.q.trim().toLowerCase();
    return state.orders.filter(o => {
      if(f.status !== 'all' && o.status !== f.status) return false;
      if(f.carrier !== 'all' && o.carrier !== f.carrier) return false;
      if(f.wilaya !== 'all' && o.wilaya !== f.wilaya) return false;
      if(f.channel !== 'all' && o.channel !== f.channel) return false;
      if(q && !`${o.code} ${o.customer} ${o.phone} ${o.product} ${o.wilaya} ${o.commune}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  function renderOrders(){
    const f = ui.filters;
    const opt = (val,label,selected) => `<option value="${esc(val)}" ${selected?'selected':''}>${esc(label)}</option>`;
    const rows = filteredOrders();
    return `
      <div class="toolbar">
        <div class="search-box"><svg class="ic"><use href="#i-search"/></svg>
          <input id="fSearch" value="${esc(f.q)}" placeholder="${t('search')}" />
        </div>
        <select class="filter" id="fStatus">${opt('all',t('all'),f.status==='all')}${Object.entries(STATUSES).map(([k,v])=>opt(k,v[state.lang||'ar'],f.status===k)).join('')}</select>
        <select class="filter" id="fCarrier">${opt('all',state.lang==='fr'?'Tous transporteurs':'كل الناقلين',f.carrier==='all')}${state.settings.carriers.map(c=>opt(c.id,c.name,f.carrier===c.id)).join('')}</select>
        <select class="filter" id="fWilaya">${opt('all',state.lang==='fr'?'Toutes wilayas':'كل الولايات',f.wilaya==='all')}${WILAYA_NAMES.map(w=>opt(w,w,f.wilaya===w)).join('')}</select>
        <button class="btn btn-soft btn-sm" id="btnPaste"><svg class="ic"><use href="#i-copy"/></svg><span data-i18n="pasteImport">${t('pasteImport')}</span></button>
        <button class="btn btn-ghost btn-sm" id="btnExportCsv"><svg class="ic"><use href="#i-download"/></svg><span data-i18n="exportCSV">${t('exportCSV')}</span></button>
        <button class="btn btn-ghost btn-sm" id="btnExportYalidine"><svg class="ic"><use href="#i-truck"/></svg><span data-i18n="exportYalidine">${t('exportYalidine')}</span></button>
        <button class="btn btn-ghost btn-sm" id="btnBatchSlips"><svg class="ic"><use href="#i-print"/></svg><span>${t('batchSlips')}</span></button>
      </div>
      ${renderQuickAdd()}
      ${rows.length ? `<div class="table-wrap"><table>
        <thead><tr><th>${t('orderNo')}</th><th>${t('customer')}</th><th>${t('product')}</th><th>${t('destination')}</th>
          <th>${t('carrier')}</th><th>${t('cod')}</th><th>${t('status')}</th><th>${t('actions')}</th></tr></thead>
        <tbody>${rows.map(o => `
          <tr>
            <td><strong class="num">${esc(o.code)}</strong><span class="cell-sub">${new Date(o.createdAt).toLocaleDateString('fr-DZ')}</span></td>
            <td class="customer-cell"><strong>${esc(o.customer)}</strong><span class="num" dir="ltr">${esc(o.phone)}</span></td>
            <td><strong>${esc(o.product)}</strong><span class="cell-sub">× ${o.qty} · ${esc(o.channel)}</span></td>
            <td><strong>${esc(o.wilaya)}</strong><span class="cell-sub">${esc(o.commune)}</span></td>
            <td><span class="chip">${esc(carrierName(o.carrier))}</span><span class="cell-sub">${o.shipType==='stopdesk'?'Stop-desk':'منزل'}</span></td>
            <td><strong class="num">${money(orderTotal(o))}</strong><span class="cell-sub">توصيل ${money(o.shipFee)}</span></td>
            <td>${statusSelect(o)}</td>
            <td><div class="row-actions">
              ${['new','wait'].includes(o.status) ? `<button class="btn btn-wa btn-sm" data-wa="${o.id}" title="واتساب"><svg class="ic"><use href="#i-whatsapp"/></svg>${t('wa')}</button>` : ''}
              ${['new','wait'].includes(o.status) ? `<button class="btn btn-ok btn-sm" data-confirm="${o.id}" title="تأكيد"><svg class="ic"><use href="#i-check"/></svg></button>` : ''}
              ${['confirmed','shipped','delivered'].includes(o.status) ? `<button class="btn btn-soft btn-sm" data-track="${o.id}" title="${t('track')}"><svg class="ic"><use href="#i-truck"/></svg>${o.tracking ? '✓' : t('track')}</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-slip="${o.id}" title="بون التوصيل"><svg class="ic"><use href="#i-print"/></svg></button>
              <button class="icon-btn bare" data-edit="${o.id}" title="تعديل"><svg class="ic"><use href="#i-edit"/></svg></button>
              <button class="icon-btn bare" data-del="${o.id}" title="حذف"><svg class="ic"><use href="#i-trash"/></svg></button>
            </div></td>
          </tr>`).join('')}
        </tbody></table></div>`
      : `<div class="card empty"><svg class="ic"><use href="#i-list"/></svg><h3>${t('emptyTitle')}</h3><p>${t('emptyDesc')}</p></div>`}`;
  }

  /* ---------- طابور التأكيد ---------- */
  function queueCard(o, col){
    return `<div class="order-card">
      <div class="oc-top"><div><div class="oc-name">${esc(o.customer)}</div><span class="cell-sub num" dir="ltr">${esc(o.phone)}</span></div>
        <div class="oc-total num">${money(orderTotal(o))}</div></div>
      <div class="oc-line"><strong>${esc(o.product)}</strong> × ${o.qty} · ${esc(o.channel)}</div>
      <div class="oc-line">📍 ${esc(o.commune)} / ${esc(o.wilaya)} · ${esc(carrierName(o.carrier))}</div>
      ${o.confirmDecision === 'confirmed' ? `<div class="oc-line"><span class="chip" style="background:#E5EFE5;color:#2E7D4F">${state.lang==='fr'?'✓ Confirmé par le client':'✓ الزبون أكّد عبر الرابط'}</span></div>` : ''}
      ${o.confirmDecision === 'declined' ? `<div class="oc-line"><span class="chip" style="background:#F7E6E4;color:#B03A2E">${state.lang==='fr'?'Client s’est désisté':'تراجع الزبون عبر الرابط'}</span></div>` : ''}
      ${o.tracking ? `<div class="oc-line"><span class="chip num" dir="ltr">${esc(o.tracking)}</span></div>` : ''}
      ${col==='wait' ? `<div class="oc-actions">
        <button class="btn btn-wa btn-sm" data-wa="${o.id}"><svg class="ic"><use href="#i-whatsapp"/></svg>${t('wa')}</button>
        <button class="btn btn-ok btn-sm" data-quick-confirm="${o.id}"><svg class="ic"><use href="#i-check"/></svg>${t('confirmBtn')}</button>
      </div>` : col==='ready' ? `<div class="oc-actions">
        <button class="btn btn-soft btn-sm" data-track="${o.id}"><svg class="ic"><use href="#i-truck"/></svg>${t('track')}</button>
        <button class="btn btn-soft btn-sm" data-quick-ship="${o.id}"><svg class="ic"><use href="#i-check"/></svg>${state.lang==='fr'?'Expédier':'تم الإرسال'}</button>
        <button class="btn btn-ghost btn-sm" data-slip="${o.id}"><svg class="ic"><use href="#i-print"/></svg>${t('slip')}</button>
      </div>` : `<div class="oc-actions">
        <button class="btn btn-soft btn-sm" data-track="${o.id}"><svg class="ic"><use href="#i-truck"/></svg>${t('track')}</button>
        <button class="btn btn-ghost btn-sm" data-slip="${o.id}"><svg class="ic"><use href="#i-print"/></svg>${t('slip')}</button>
        <button class="btn btn-ok btn-sm" data-quick-deliver="${o.id}"><svg class="ic"><use href="#i-check"/></svg>${state.lang==='fr'?'Livré':'مُسلَّم'}</button>
      </div>`}
    </div>`;
  }
  function renderConfirm(){
    const wait = state.orders.filter(o => o.status==='new'||o.status==='wait');
    const ready = state.orders.filter(o => o.status==='confirmed');
    const sent = state.orders.filter(o => o.status==='shipped');
    const col = (key,title,list,icon) => `
      <div class="queue-col"><div class="queue-head"><h3><svg class="ic"><use href="#i-${icon}"/></svg>${title}</h3><span class="queue-count num">${list.length}</span></div>
      <div class="queue-list">${list.length ? list.map(o=>queueCard(o,key)).join('') : `<p class="muted" style="text-align:center;padding:22px 0">${state.lang==='fr'?'Rien ici':'فارغ'}</p>`}</div></div>`;
    return `<div class="note" style="margin:0 0 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">${sync.authed
      ? (state.lang==='fr'
        ? 'Envoyez le message au client : il confirme en un clic depuis son téléphone, et le colis passe <strong>automatiquement</strong> dans « Confirmées ».'
        : 'أرسل رسالة التأكيد للزبون: يضغط «أكّد طلبي» من موبايله، والطلب ينتقل <strong>تلقائياً</strong> إلى «مؤكّد · جاهز للإرسال» بلا متابعة منك.')
      : (state.lang==='fr'
        ? 'Étape clé : envoyez le message de confirmation au client AVANT de déposer le colis. Cela réduit le taux de refus de 5 à 10 points.'
        : 'الخطوة اللي تفرّق: أرسل رسالة التأكيد للزبون <strong>قبل</strong> ما تودّع الطرد عند الناقل. هذي وحدها تخفّض الرفض 5 إلى 10 نقاط.')}
      <div style="margin-inline-start:auto;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-soft btn-sm" id="btnBatchSlips"><svg class="ic"><use href="#i-print"/></svg>${t('batchSlips')}</button>
        <button class="btn btn-ghost btn-sm" id="btnConfirmYalidine"><svg class="ic"><use href="#i-download"/></svg>${t('exportYalidine')}</button></div></div>
      <div class="kanban">
        ${col('wait',t('queueWait'),wait,'check-circle')}
        ${col('ready',t('queueReady'),ready,'shield')}
        ${col('sent',t('queueSent'),sent,'truck')}
      </div>`;
  }

  /* ---------- المرتجعات ---------- */
  function renderReturns(){
    const ret = state.orders.filter(o => o.status==='returned');
    const total = ret.reduce((s,o)=>s+rtoCost(o),0);
    const avg = ret.length ? total/ret.length : 0;
    const byWil = {};
    ret.forEach(o => { byWil[o.wilaya] = (byWil[o.wilaya]||0)+rtoCost(o); });
    const top = Object.entries(byWil).sort((a,b)=>b[1]-a[1]);
    const max = Math.max(1,...top.map(x=>x[1]));
    return `
      <div class="kpi-grid">
        <div class="kpi kpi-bad"><div class="kpi-top"><span>${t('returnCount')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-return"/></svg></div></div><div class="kpi-val num">${ret.length}</div></div>
        <div class="kpi kpi-bad"><div class="kpi-top"><span>${t('totalLoss')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-wallet"/></svg></div></div><div class="kpi-val num">${money(total)}</div></div>
        <div class="kpi kpi-warn"><div class="kpi-top"><span>${t('avgCost')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-truck"/></svg></div></div><div class="kpi-val num">${money(avg)}</div></div>
        <div class="kpi"><div class="kpi-top"><span>${t('kpiOrders')}</span><div class="kpi-icon"><svg class="ic"><use href="#i-list"/></svg></div></div><div class="kpi-val num">${state.orders.length}</div></div>
      </div>
      <div class="dash-grid">
        <div class="card">
          <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-list"/></svg>${state.lang==='fr'?'Colis retournés':'الطرود المرتجعة'}</div></div>
          ${ret.length ? `<div class="table-wrap" style="box-shadow:none;border:0"><table><thead><tr>
            <th>${t('orderNo')}</th><th>${t('customer')}</th><th>${t('destination')}</th><th>${t('reason')}</th><th>${t('cost')}</th></tr></thead>
            <tbody>${ret.map(o=>`<tr>
              <td class="num">${esc(o.code)}</td><td><strong>${esc(o.customer)}</strong></td>
              <td>${esc(o.commune)} / ${esc(o.wilaya)}</td>
              <td><select class="filter mini-reason" data-id="${o.id}">${Object.entries(RETURN_REASONS).map(([k,v])=>`<option value="${k}" ${o.returnedReason===k?'selected':''}>${v[state.lang||'ar']}</option>`).join('')}</select></td>
              <td><strong class="num" style="color:var(--bad)">${money(rtoCost(o))}</strong></td></tr>`).join('')}</tbody></table></div>`
          : `<p class="muted">${state.lang==='fr'?'Aucun retour':'لا مرتجعات'}</p>`}
        </div>
        <div class="card"><div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-return"/></svg>${t('lossByWilaya')}</div></div>
          <div class="bar-list">${top.length ? top.map(([w,v])=>`<div class="bar-row"><span class="name">${esc(w)}</span><span class="val num">${money(v)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round(v/max*100)}%"></div></div></div>`).join('') : '<p class="muted">—</p>'}</div>
          <div class="note"><strong>${state.lang==='fr'?'Formule du coût':'كيف نحسب التكلفة'}:</strong>
            ${state.lang==='fr'
              ? `Retour Nord ${money(state.settings.northReturnCost)} · Sud/Sahara ${money(state.settings.saharaReturnCost)} + emballage ${money(state.settings.packaging)} + préparation ${money(state.settings.labor)}. Modifiable dans les paramètres.`
              : `رجوع الشمال ${money(state.settings.northReturnCost)} · الصحراء ${money(state.settings.saharaReturnCost)} + تغليف ${money(state.settings.packaging)} + وقت التحضير ${money(state.settings.labor)}. تقدر تعدّلهم من الإعدادات.`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- شركات التوصيل ---------- */
  function renderCarriers(){
    return `<div class="settings-grid">${state.settings.carriers.map(c => `
      <div class="card">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-truck"/></svg>${esc(c.name)}</div><span class="chip">${esc(c.note)}</span></div>
        <div class="form-grid" style="gap:10px">
          ${Object.entries(c.presets||{}).map(([w,fee]) => `
            <label class="field"><span>${esc(w)} (دج)</span>
              <input class="preset-fee" data-carrier="${c.id}" data-wilaya="${esc(w)}" type="number" min="0" value="${fee}" /></label>`).join('')}
        </div>
      </div>`).join('')}</div>
      <div class="note">${state.lang==='fr'
        ? 'Tarifs indicatifs vérifiés fin 2026 (ex. Yalidine : 590 DA Alger / 1 650 DA Tindouf pour 1 kg). Remplacez-les par votre grille contractuelle. Les frais se remplissent automatiquement à la création d’une commande.'
        : 'أجرة إرشادية (مثلاً Yalidine: 590 دج للجزائر و1,650 دج لتندوف لطرد 1 كغ، موثّقة أواخر 2026). بدّلها بأسعار عقدك؛ وتُملأ تلقائياً عند إضافة طلب جديد.'}</div>`;
  }

  /* ---------- الإعدادات ---------- */
  function renderSettings(){
    const s = state.settings;
    return `<div class="settings-grid">
      <div class="card">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-gear"/></svg>${state.lang==='fr'?'Boutique':'بيانات المتجر'}</div></div>
        <div class="form-grid" style="gap:12px">
          <label class="field field-full"><span>${state.lang==='fr'?'Nom de la boutique':'اسم المتجر'}</span><input id="setShopName" value="${esc(s.shopName)}" /></label>
          <label class="field field-full"><span>${state.lang==='fr'?'Téléphone':'رقم المتجر'}</span><input id="setShopPhone" dir="ltr" value="${esc(s.shopPhone)}" /></label>
        </div>
        <div class="section-head" style="margin:18px 0 8px"><h2 style="font-size:13.5px">${state.lang==='fr'?'Page de commande COD':'صفحة طلب COD للزبائن'}</h2></div>
        <div class="form-grid" style="gap:12px">
          <label class="field field-full"><span>${state.lang==='fr'?'Article vedette':'المنتج المعروض في صفحة الطلب'}</span><input id="setCodProduct" value="${esc(s.codProduct || '')}" placeholder="${state.lang==='fr'?'Ex. : Robe d’été':'مثال: فستان صيفي'}" /></label>
          <label class="field"><span>${state.lang==='fr'?'Prix (DA)':'السعر (دج)'}</span><input id="setCodPrice" type="number" value="${s.codUnitPrice || 0}" /></label>
          <label class="field"><span>${state.lang==='fr'?'Remarque':'ملاحظة تظهر للزبون'}</span><input id="setCodNote" value="${esc(s.codNote || '')}" placeholder="${state.lang==='fr'?'Paiement à la livraison':'الدفع عند الاستلام'}" /></label>
          <label class="field field-full"><span>${state.lang==='fr'?'Code PIN du magasin (appareil)':'رمز PIN المتجر (لهذا الجهاز)'}</span><input id="setShopPin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="${s.shopPinHash ? (state.lang==='fr'?'•••• (inchangé si vide)':'•••• (اتركه فارغاً للإبقاء)') : (state.lang==='fr'?'4 chiffres ou plus':'4 أرقام فأكثر')}" /></label>
          ${s.shopPinHash ? `<button class="btn btn-ghost btn-sm" id="btnClearPin" type="button">${state.lang==='fr'?'Retirer le code PIN':'إزالة رمز PIN'}</button>` : ''}
        </div>
        <div class="note" style="margin-top:12px">${state.lang==='fr'
          ? `Stockage serveur : ${sync.online ? 'connecté (synchronisation automatique). Téléchargez aussi une copie JSON avec « Exporter ».' : 'hors ligne — vos données restent dans ce navigateur'}`
          : sync.online
            ? 'التخزين على الخادم: متصل (مزامنة تلقائية). نزّل نسخة JSON من زر «تصدير نسخة» واحتفظ بها عندك أيضاً.'
            : 'غير متصل بالخادم حالياً. التعديلات تبقى في هذا المتصفح حتى يعود الاتصال.'}</div>
        ${sync.authed && sync.publicKey ? `<div class="note" style="margin-top:12px">${state.lang==='fr'
          ? 'Lien à mettre dans vos publications / stories :<br><span dir="ltr" style="word-break:break-all">'
          : 'الرابط الذي تضعه في المنشورات والقصص (الطلب يدخل الحارس مباشرة):<br><span dir="ltr" style="word-break:break-all">'}${esc(codOrderLink())}</span>
          <div style="margin-top:8px"><button class="btn btn-soft btn-sm" id="btnCopyCodLink">${state.lang==='fr'?'Copier le lien':'نسخ رابط صفحة الطلب'}</button>
          <a class="btn btn-ghost btn-sm" href="${esc(codOrderLink())}" target="_blank" rel="noopener">${state.lang==='fr'?'Aperçu':'معاينة الصفحة'}</a></div></div>`
          : `<div class="note" style="margin-top:12px">${state.lang==='fr'
            ? 'La page de commande publique est créée avec votre compte sur le serveur.'
            : 'رابط صفحة الطلب العامة يُنشأ مع حسابك على الخادم بعد تسجيل الدخول.'}</div>`}
        <div class="section-head" style="margin:18px 0 8px"><h2 style="font-size:13.5px">${state.lang==='fr'?'Coût d’un refus':'تكلفة الطرد المرتجع'}</h2></div>
        <div class="form-grid" style="gap:12px">
          <label class="field"><span>${state.lang==='fr'?'Nord (DA)':'الشمال (دج)'}</span><input id="setNorth" type="number" value="${s.northReturnCost}" /></label>
          <label class="field"><span>${state.lang==='fr'?'Sud / Sahara (DA)':'الصحراء (دج)'}</span><input id="setSahara" type="number" value="${s.saharaReturnCost}" /></label>
          <label class="field"><span>${state.lang==='fr'?'Emballage (DA)':'تغليف (دج)'}</span><input id="setPack" type="number" value="${s.packaging}" /></label>
          <label class="field"><span>${state.lang==='fr'?'Préparation (DA)':'وقت التحضير (دج)'}</span><input id="setLabor" type="number" value="${s.labor}" /></label>
          <label class="field field-full"><span>${state.lang==='fr'?'Frais par défaut (DA)':'أجرة توصيل افتراضية (دج)'}</span><input id="setDefaultFee" type="number" value="${s.defaultShipFee}" /></label>
        </div>
        <button class="btn btn-primary" id="btnSaveSettings" style="margin-top:16px"><svg class="ic"><use href="#i-check"/></svg>${state.lang==='fr'?'Enregistrer':'حفظ الإعدادات'}</button>
      </div>
      <div class="card">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-whatsapp"/></svg>${state.lang==='fr'?'Modèle de confirmation':'نص رسالة التأكيد'}</div></div>
        <label class="field"><span>${state.lang==='fr'?'Version arabe':'بالعربية'}</span><textarea id="setTplAr" rows="4">${esc(s.confirmAr)}</textarea></label>
        <label class="field" style="margin-top:12px"><span>${state.lang==='fr'?'Version française':'بالفرنسية'}</span><textarea id="setTplFr" rows="4">${esc(s.confirmFr)}</textarea></label>
        <div class="note"><strong>${state.lang==='fr'?'Variables disponibles':'المتغيرات المتاحة'}:</strong>
          <span dir="ltr">{name} {shop} {product} {total} {wilaya} {commune} {code}</span></div>
        ${sync.role === 'owner' ? `<div class="section-head" style="margin:20px 0 8px"><h2 style="font-size:13.5px">${state.lang==='fr'?'Données':'إدارة البيانات'}</h2></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-ghost btn-sm" id="btnExportJson"><svg class="ic"><use href="#i-download"/></svg>${state.lang==='fr'?'Sauvegarde JSON':'تصدير نسخة'}</button>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer"><svg class="ic"><use href="#i-upload"/></svg>${state.lang==='fr'?'Importer':'استيراد'}<input type="file" id="fileImport" accept="application/json" hidden /></label>
          <button class="btn btn-soft btn-sm" id="btnLoadDemo">${state.lang==='fr'?'Charger démo':'تحميل بيانات تجريبية'}</button>
          <button class="btn btn-danger btn-sm" id="btnClearAll">${state.lang==='fr'?'Tout effacer':'مسح الكل'}</button>
        </div>` : ''}
      </div>
    </div>`;
  }

  /* ---------- إضافة سريعة بسطر واحد ---------- */
  function quickParseOne(raw){
    const txt = String(raw || '').trim();
    if(!txt) return null;
    if(/\n/.test(txt) || /(?:الاسم|Nom|Name|المنتج|Produit|Product|السعر|Prix|Price)\s*[:：]/i.test(txt)){
      const o = parseOrderBlock(txt);
      return { ...o, unitPrice: o.unitPrice || findPrice(txt) };
    }
    const phone = parsePhoneDigits(txt);
    const wm = findWilayaMatch(txt);
    const wilaya = wm.ar;
    const qty = findQty(txt);
    let price = findPrice(txt);
    if(!price){
      const nums = (txt.match(/\d[\d\s.,]*/g) || [])
        .map(x => parseInt(x.replace(/\D/g,''),10))
        .filter(n => n >= 100 && n <= 5000000 && String(n) !== phone);
      price = nums.length ? nums[nums.length-1] : 0;
    }
    const unitPrice = price ? Math.round(price / qty) : 0;
    const pm = txt.match(/(?:\+?213|0)[\s.\-]?[567](?:[\s.\-]?\d){8}/);
    const before = pm ? txt.slice(0, pm.index) : txt;
    const after = pm ? txt.slice(pm.index + pm[0].length) : '';
    const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/(?:الاسم|اسم الزبون|الزبون|العميل|Nom|Name|Client|المنتج|السلعة|Produit|Product)\s*[:：]/gi,' ')
      .replace(/(?:الولاية|البلدية|Wilaya|Commune)\s*[:：]?/gi,' ')
      .replace(new RegExp(escapeRe(wm.key || '__none__'),'gi'),' ')
      .replace(new RegExp(escapeRe(wilaya || '__none__'),'gi'),' ')
      .replace(/\d[\d\s.,]*/g,' ')
      .replace(/[×xX]\s*\d+/g,' ')
      .replace(/[،,:/\-–|]+/g,' ')
      .replace(/\s+/g,' ').trim();
    let customer = clean(before);
    let product = clean(after);
    if(!customer){
      const words = product.split(' ').filter(Boolean);
      customer = words.slice(0,2).join(' ');
      product = words.slice(2).join(' ');
    } else if(!product){
      const words = customer.split(' ').filter(Boolean);
      if(words.length > 2){ customer = words.slice(0,2).join(' '); product = words.slice(2).join(' '); }
    }
    return { customer, phone, wilaya, commune:'', product, qty,
             unitPrice, channel:/whatsapp|واتساب/i.test(txt)?'WhatsApp':'Instagram' };
  }
  function renderQuickAdd(){
    const fr = state.lang === 'fr';
    return `<div class="quick-add">
      <div class="quick-add-head"><strong><svg class="ic"><use href="#i-spark"/></svg>${t('quickTitle')}</strong>
        <span class="muted" style="font-size:11.5px">${t('quickHint')}</span></div>
      <div class="quick-add-row">
        <input id="quickInput" dir="${fr?'ltr':'auto'}" placeholder="${t('quickPlaceholder')}" autocomplete="off" />
        <button class="btn btn-primary btn-sm" id="btnQuickAdd"><svg class="ic"><use href="#i-plus"/></svg>${t('quickAdd')}</button>
      </div>
      <div class="quick-preview" id="quickPreview"></div>
    </div>`;
  }
  function updateQuickPreview(){
    const box = document.getElementById('quickPreview');
    if(!box) return;
    const o = quickParseOne(document.getElementById('quickInput').value);
    if(!o || !o.phone){ box.innerHTML=''; return; }
    const chips = [
      ['الزبون', o.customer], ['الهاتف', o.phone], ['المنتج', o.product],
      ['الكمية', o.qty], ['سعر القطعة', o.unitPrice ? money(o.unitPrice) : '—'], ['الولاية', o.wilaya]
    ].filter(([,v]) => v);
    box.innerHTML = chips.map(([k,v]) => `<span class="chip"><span class="muted">${k}:</span> <b>${esc(v)}</b></span>`).join('');
  }
  function commitQuickAdd(){
    const input = document.getElementById('quickInput');
    const o = quickParseOne(input.value);
    if(!o || !o.phone){ toast('الصق رسالة فيها رقم هاتف صحيح (05 / 06 / 07)'); input.focus(); return; }
    const carrier = state.settings.defaultCarrier || (state.settings.carriers[0] && state.settings.carriers[0].id) || 'yalidine';
    const wilaya = o.wilaya || 'الجزائر';
    state.orders.unshift({
      id:'q'+Date.now()+Math.random().toString(36).slice(2,6),
      code:nextCode(), createdAt:localISO(new Date()),
      customer:o.customer || 'زبون', phone:o.phone, wilaya,
      commune:o.commune || '', product:o.product || 'طلب', qty:Math.max(1,Number(o.qty)||1),
      unitPrice:Math.max(0,Number(o.unitPrice)||0), channel:o.channel || 'Instagram',
      carrier, shipType:'domicile',
      shipFee:suggestedFee(carrier, wilaya, 'domicile', state.settings),
      status:'wait', notes:'إضافة سريعة', tracking:'', confirmedAt:null, returnedReason:null
    });
    state.demo = false; save(); render();
    input.value = ''; updateQuickPreview();
    toast(`تمت إضافة طلب ${o.customer || 'زبون'} إلى طابور التأكيد`);
    setTimeout(()=>{ const el=document.getElementById('quickInput'); if(el) el.focus(); },50);
  }

  /* ---------- الردود الجاهزة ---------- */
  function renderReplies(){
    const replies = state.settings.quickReplies || [];
    const orders = state.orders.filter(o => ['new','wait','confirmed','shipped'].includes(o.status));
    const varHint = state.lang === 'fr'
      ? '{name} {shop} {product} {total} {wilaya} {commune} {code} {carrier} {tracking}'
      : '{name} {shop} {product} {total} {wilaya} {commune} {code} {carrier} {tracking}';
    return `
      <div class="note" style="margin:0 0 16px">${state.lang==='fr'
        ? 'Modifiez les textes selon le ton de votre boutique, puis copiez-les ou envoyez-les directement sur WhatsApp. Les variables sont remplacées automatiquement selon la commande choisie.'
        : 'عدّل النصوص على لهجة متجرك، ثم انسخها أو أرسلها مباشرة في واتساب. المتغيرات تُعبّأ تلقائياً حسب الطلب اللي تختاره.'}
        <div style="margin-top:6px" dir="ltr"><code>${varHint}</code></div></div>
      <div class="card" style="margin-bottom:16px">
        <div class="form-grid" style="align-items:end">
          <label class="field"><span>${state.lang==='fr'?'Tester avec une commande':'جرّب على طلب حقيقي'}</span>
            <select id="replyOrder">${orders.length ? orders.map(o=>`<option value="${o.id}">${esc(o.code)} · ${esc(o.customer)} · ${esc(o.wilaya)}</option>`).join('') : `<option value="">${state.lang==='fr'?'Aucune commande':'لا توجد طلبات'}</option>`}</select></label>
          <button class="btn btn-soft" id="btnSaveReplies"><svg class="ic"><use href="#i-check"/></svg>${state.lang==='fr'?'Enregistrer les textes':'حفظ النصوص'}</button>
          <button class="btn btn-ghost" id="btnResetReplies">${state.lang==='fr'?'Réinitialiser':'استعادة الافتراضي'}</button>
        </div>
      </div>
      <div class="settings-grid">${replies.map((r,i) => `
        <div class="card reply-card">
          <div class="card-head" style="margin:0"><div class="card-title"><svg class="ic"><use href="#i-whatsapp"/></svg>${esc(r.title)}</div>
            <span class="chip num">${i+1}</span></div>
          <textarea class="reply-text" data-i="${i}" rows="4">${esc(r.text)}</textarea>
          <div class="reply-foot">
            <span class="muted" style="font-size:11px">${state.lang==='fr'?'Modifiable':'قابل للتعديل'}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn-ghost btn-sm" data-reply-copy="${i}"><svg class="ic"><use href="#i-copy"/></svg>${state.lang==='fr'?'Copier':'نسخ'}</button>
              <button class="btn btn-wa btn-sm" data-reply-wa="${i}"><svg class="ic"><use href="#i-whatsapp"/></svg>${state.lang==='fr'?'Envoyer':'إرسال'}</button>
            </div>
          </div>
        </div>`).join('')}</div>`;
  }

  /* ---------- حاسبة العائد والسعر ---------- */
  function renderValue(){
    const s = state.settings;
    const price = Number(s.offerPrice) || 9900;
    return `
      <div class="roi-hero">
        <div><h2>${t('offerHeadline')}</h2><p>${t('offerSub')}</p></div>
        <div class="roi-price"><strong class="num">${money(price)}</strong><span>${state.lang==='fr'?'/ mois · sans commission':'/ شهر · بلا عمولة'}</span></div>
      </div>
      <div class="card">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-spark"/></svg>${state.lang==='fr'?'Calculez votre retour sur investissement':'احسب عائدك بالدينار'}</div>
          <span class="chip">${state.lang==='fr'?'Estimation personnalisable':'تقديري · تقدر تعدّل الأرقام'}</span></div>
        <div class="sliders">
          <div class="slider-row"><div class="slider-top"><span>${state.lang==='fr'?'Commandes / mois':'عدد الطلبات شهرياً'}</span><span class="slider-val num" id="vOrdersLbl">250</span></div>
            <input type="range" id="vOrders" min="30" max="1500" step="10" value="250" /></div>
          <div class="slider-row"><div class="slider-top"><span>${state.lang==='fr'?'Panier moyen (DA)':'متوسط سلة الطلب (دج)'}</span><span class="slider-val num" id="vBasketLbl">4500</span></div>
            <input type="range" id="vBasket" min="1000" max="20000" step="100" value="4500" /></div>
          <div class="slider-row"><div class="slider-top"><span>${state.lang==='fr'?'Taux de refus actuel (%)':'نسبة الرفض الحالية (%)'}</span><span class="slider-val num" id="vRateLbl">25%</span></div>
            <input type="range" id="vRate" min="5" max="45" step="1" value="25" /></div>
          <div class="slider-row"><div class="slider-top"><span>${state.lang==='fr'?'Points de refus évités (%)':'نقاط رفض تمنعها التأكيد (%)'}</span><span class="slider-val num" id="vCutLbl">7%</span></div>
            <input type="range" id="vCut" min="3" max="10" step="1" value="7" /></div>
        </div>
        <div class="roi-results" id="roiResults"></div>
        <div class="note" style="margin-top:14px">${state.lang==='fr'
          ? 'Hypothèse prudente : la confirmation avant envoi réduit le taux de refus de 5 à 10 points (source : dz-ecom, 15/07/2026). Le curseur est réglé à 7 points, le bas de la fourchette. Le coût d’un refus utilise vos propres réglages.'
          : 'افتراض متحفّظ: التأكيد قبل الإرسال يخفّض الرفض 5 إلى 10 نقاط (مصدر: dz-ecom، 15/07/2026). المؤشّر مضبوط على 7 نقاط، من أدنى النطاق. تكلفة الرفض محسوبة من إعداداتك أنت.'}</div>
      </div>
      <div class="section-head"><h2>${state.lang==='fr'?'Pourquoi ce prix est facile à accepter':'ليش السعر ما يرفض'}</h2></div>
      <div class="plan-grid">
        <div class="plan"><h3>${state.lang==='fr'?'Sans abonnement':'بدون الاشتراك'}</h3>
          <div class="plan-price num">${state.lang==='fr'?'Perte sèche':'خسارة صافية'}</div>
          <ul>
            <li>${state.lang==='fr'?'Chaque refus coûte le double transport + emballage + préparation':'كل رفض يكلّفك أجرة ذهاب ورجوع + تغليف + تحضير'}</li>
            <li>${state.lang==='fr'?'Le temps perdu à recopier les messages':'وقت ضائع في نسخ الرسائل يدوياً'}</li>
            <li>${state.lang==='fr'?'Aucune visibilité sur la wilaya qui vous fait perdre':'ما تعرفش أي ولاية تخالّفك بالدينار'}</li>
          </ul></div>
        <div class="plan featured"><span class="plan-tag">★ ${state.lang==='fr'?'Le plus rentable':'الأكثر ربحاً'}</span>
          <h3>${state.lang==='fr'?'OrderGuard · Mensuel':'حارس الطلبات · شهري'}</h3>
          <div class="plan-price num">${money(price)}</div>
          <ul>
            <li>${state.lang==='fr'?'Confirmation WhatsApp avant envoi en un clic':'تأكيد واتساب قبل الإرسال بنقرة واحدة'}</li>
            <li>${state.lang==='fr'?'Collage en masse, bons de livraison et export Yalidine':'استيراد باللصق، بونات، وتصدير Yalidine'}</li>
            <li>${state.lang==='fr'?'0 % commission · vos données restent sur votre appareil':'0% عمولة · بياناتك تبقى في جهازك'}</li>
          </ul></div>
        <div class="plan"><h3>${state.lang==='fr'?'Ce qui n’est pas inclus':'ما ليس مشمولاً'}</h3>
          <div class="plan-price num">—</div>
          <ul>
            <li>${state.lang==='fr'?'Pas de paiement en ligne ni de passerelle':'لا بوابة دفع ولا تحصيل إلكتروني'}</li>
            <li>${state.lang==='fr'?'Pas de facturation ni de ERP complexe':'لا فوترة ولا نظام ERP معقّد'}</li>
            <li>${state.lang==='fr'?'Pas de prise en charge des frais transporteurs':'لا يتحمّل أجرة الناقل عنك'}</li>
          </ul></div>
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-head"><div class="card-title"><svg class="ic"><use href="#i-shield"/></svg>${state.lang==='fr'?'Notre engagement, sans promesse impossible':'التزامنا معك — بلا وعود مستحيلة'}</div></div>
        <ul style="margin:0;padding-inline-start:18px;line-height:2;font-size:14px">
          <li>${state.lang==='fr'?'Essai sur vos vraies commandes : activez la confirmation sur 20 commandes réelles avant de payer':'<strong>جرّب على طلباتك الحقيقية أولاً:</strong> فعّل التأكيد على 20 طلباً حقيقياً وشوف بعينيك قبل أي دفع'}</li>
          <li>${state.lang==='fr'?'Annulation à tout moment, sans engagement ni pénalité':'<strong>إلغاء في أي وقت</strong> بضغطة واحدة من الإعدادات، بلا عقد ولا غرامة'}</li>
          <li>${state.lang==='fr'?'Installation faite pour vous : boutique, page COD et transporteur configurés avec vous':'<strong>نفعّل لك كل شيء معك:</strong> المتجر وصفحة الطلب والناقل تُضبط في مكالمة واحدة قصيرة، ما تحتاجش تفهم التقنية'}</li>
          <li>${state.lang==='fr'?'0 % de commission, prix fixe en dinars':'<strong>سعر ثابت بالدينار، 0% عمولة</strong> على طلباتك مهما كثرت'}</li>
          <li>${state.lang==='fr'?'Vos données vous appartiennent : export JSON complet à tout moment':'<strong>بياناتك ملكك:</strong> نسخة JSON كاملة في أي وقت بضغطة، وتنتقل معك حتى لو تركتنا'}</li>
          <li>${state.lang==='fr'?'Chaque magasin est isolé : clé privée propre, lien client séparé, sauvegarde quotidienne serveur':'<strong>متجرك معزول تماماً:</strong> مفتاح خاص بك، رابط زبائن منفصل لا يقرأ بياناتك، ونسخ احتياطي يومي على الخادم'}</li>
        </ul>
        <div class="note" style="margin-top:10px">${state.lang==='fr'
          ? 'Ce que nous ne promettons pas : un taux de refus nul ni des ventes garanties — cela dépend du client, du produit et du transporteur. Nous réduisons ce qui dépend de vous : les commandes non confirmées et les erreurs de saisie.'
          : 'ما لا نعد به بصدق: رفض صفري أو مبيعات مضمونة — فهذا يعتمد على الزبون والمنتج والناقل. نحن نعالج ما بيدك: الطلبات غير المؤكدة وأخطاء الإدخال، ونريك أثره بالدينار في تقريرك الأسبوعي.'}</div>
      </div>
      <div class="card" style="margin-top:16px"><div class="form-grid" style="align-items:end">
        <label class="field"><span>${state.lang==='fr'?'Prix mensuel affiché (DA)':'السعر الشهري المعروض (دج)'}</span>
          <input id="setOfferPrice" type="number" min="0" value="${price}" /></label>
        <button class="btn btn-primary" id="btnSaveOfferPrice"><svg class="ic"><use href="#i-check"/></svg>${state.lang==='fr'?'Enregistrer':'حفظ السعر'}</button>
      </div></div>`;
  }
  function updateRoi(){
    const g = id => Number(document.getElementById(id)?.value || 0);
    const orders = g('vOrders'), basket = g('vBasket'), rate = g('vRate'), cut = g('vCut');
    const price = Number(state.settings.offerPrice) || 9900;
    const labels = {
      Orders: orders.toLocaleString('fr-DZ'),
      Basket: basket.toLocaleString('fr-DZ'),
      Rate: rate + '%',
      Cut: cut + '%'
    };
    Object.entries(labels).forEach(([k,v]) => {
      const el = document.getElementById('v'+k+'Lbl');
      if(el) el.textContent = v;
    });
    const lossPer = Number(state.settings.northReturnCost || 800) + Number(state.settings.packaging || 0) + Number(state.settings.labor || 0);
    const currentLoss = Math.round(orders * (rate/100) * lossPer);
    const avoided = Math.min(rate, cut);
    const grossSaved = Math.round(orders * (avoided/100) * lossPer);
    const revenueSaved = Math.round(orders * (avoided/100) * basket);
    const net = grossSaved - price;
    const days = net > 0 ? Math.ceil(price / (grossSaved / 30)) : null;
    const fr = state.lang === 'fr';
    document.getElementById('roiResults').innerHTML = `
      <div class="roi-box bad"><span>${fr?'Perte mensuelle actuelle':'خسارتك الشهرية الحالية'}</span><strong class="num">${money(currentLoss)}</strong></div>
      <div class="roi-box ok"><span>${fr?'Économie mensuelle estimée':'توفير شهري تقديري'}</span><strong class="num">${money(grossSaved)}</strong></div>
      <div class="roi-box brown"><span>${fr?'Gain net après abonnement':'صافي الربح بعد الاشتراك'}</span><strong class="num">${net>=0?'+':''}${money(net)}</strong></div>
      <div class="roi-box ok"><span>${fr?'Chiffre d’affaires protégé':'مبيعات محميّة من الرفض'}</span><strong class="num">${money(revenueSaved)}</strong></div>
      <div class="roi-box brown"><span>${fr?'Seuil de rentabilité':'نقطة التعادل'}</span><strong class="num">${days ? (fr?`${days} jours`:`${days} يوم`) : (fr?'Non atteint':'ما يتحققش')}</strong></div>
      <div class="roi-box"><span>${fr?'Coût d’un refus (Vos réglages)':'تكلفة الرفض (من إعداداتك)'}</span><strong class="num">${money(lossPer)}</strong></div>`;
  }

  /* ---------- النوافذ ---------- */
  function openModal(id){
    document.getElementById(id).classList.add('open');
    document.getElementById(id).setAttribute('aria-hidden','false');
  }
  function closeModal(id){
    document.getElementById(id).classList.remove('open');
    document.getElementById(id).setAttribute('aria-hidden','true');
  }
  function fillSelects(){
    document.getElementById('wilayaSelect').innerHTML = WILAYAS.map(w => `<option value="${w[1]}">${w[0]} — ${w[1]}</option>`).join('');
    document.getElementById('carrierSelect').innerHTML = state.settings.carriers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    document.querySelector('[name="status"]').innerHTML = Object.entries(STATUSES).map(([k,v])=>`<option value="${k}">${v[state.lang||'ar']}</option>`).join('');
  }
  function openOrderModal(id){
    if(sync.authed && sync.role !== 'owner' && !sync.permissions['orders:write']){
      toast(state.lang === 'fr' ? 'Votre accès ne permet pas de modifier les commandes.' : 'صلاحيتك لا تسمح بتعديل الطلبات.');
      return;
    }
    fillSelects();
    const o = id ? state.orders.find(x => x.id === id) : null;
    ui.editingId = o ? o.id : null;
    document.getElementById('orderModalTitle').textContent = o ? 'تعديل الطلب' : 'طلب جديد';
    const f = document.getElementById('orderForm');
    f.reset();
    const dc = state.settings.defaultCarrier || 'yalidine';
    const d = o || { customer:'', phone:'', wilaya:'الجزائر', commune:'', product:'', qty:1, unitPrice:'', channel:'Instagram',
                     carrier:dc, shipType:'domicile', shipFee:suggestedFee(dc,'الجزائر','domicile', state.settings),
                     status:'wait', tracking:'', notes:'' };
    for(const k of Object.keys(d)){
      const el = f.elements.namedItem(k);
      if(el) el.value = d[k] ?? '';
    }
    f.elements.id.value = o ? o.id : '';
    openModal('orderModal');
    setTimeout(()=>f.elements.customer.focus(),120);
  }
  function submitOrderForm(e){
    e.preventDefault();
    const f = document.getElementById('orderForm');
    const data = Object.fromEntries(new FormData(f).entries());
    const phoneDigits = String(data.phone||'').replace(/\D/g,'');
    if(!/^(0?[567]\d{8}|213[567]\d{8})$/.test(phoneDigits)){
      toast('رقم الهاتف غير صحيح — يجب أن يبدأ بـ 05 أو 06 أو 07 (10 أرقام)');
      f.elements.phone.focus(); return;
    }
    const existing = ui.editingId ? state.orders.find(x=>x.id===ui.editingId) : null;
    // نحتفظ بكل الحقول غير المعدّلة (خصوصاً confirmToken وconfirmDecision وconfirmAt)
    // حتى لا يكسر تعديل الطلب رابط تأكيد الزبون المرسول له.
    const base = existing ? { ...existing } : {
      id: 'o'+Date.now(),
      code: nextCode(),
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      returnedReason: null
    };
    const o = {
      ...base,
      customer: data.customer.trim(),
      phone: data.phone.trim(),
      wilaya: data.wilaya, commune: data.commune.trim(),
      product: data.product.trim(), qty: Math.max(1,Number(data.qty)||1),
      unitPrice: Math.max(0,Number(data.unitPrice)||0),
      channel: data.channel, carrier: data.carrier, shipType: data.shipType,
      shipFee: Math.max(0,Number(data.shipFee)||0),
      status: data.status, tracking: (data.tracking||'').trim(), notes: (data.notes||'').trim(),
      confirmedAt: existing ? existing.confirmedAt : (data.status==='confirmed'||data.status==='shipped'||data.status==='delivered' ? new Date().toISOString() : null),
      returnedReason: existing ? existing.returnedReason : (data.status==='returned' ? 'refuse' : null)
    };
    if(existing) state.orders[state.orders.indexOf(existing)] = o; else state.orders.unshift(o);
    state.demo = false;
    save(); closeModal('orderModal'); render();
    toast(existing ? 'تم تعديل الطلب' : 'تمت إضافة الطلب بنجاح');
  }
  function openConfirmModal(id){
    const o = state.orders.find(x=>x.id===id); if(!o) return;
    ui.confirmId = id;
    const url = whatsappUrl(o);
    document.getElementById('confirmBody').innerHTML = `
      <div class="confirm-meta">
        <span>📦 <strong>${esc(o.code)}</strong> · ${esc(o.customer)}</span>
        <span>📍 ${esc(o.commune)} / ${esc(o.wilaya)}</span>
        <span>💰 <strong class="num">${money(orderTotal(o))}</strong></span>
      </div>
      <div class="confirm-preview" id="confirmText">${esc(confirmMessage(o))}</div>
      ${confirmLink(o) ? `<p class="muted" style="margin:8px 0 0;font-size:12px">${state.lang==='fr'?'Lien de confirmation du client :':'رابط تأكيد الزبون:'} <span dir="ltr">${esc(confirmLink(o))}</span></p>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        ${url ? `<a class="btn btn-wa" href="${url}" target="_blank" rel="noopener"><svg class="ic"><use href="#i-whatsapp"/></svg>${t('openWa')}</a>` : `<span class="chip">رقم الهاتف غير صالح لواتساب</span>`}
        <button class="btn btn-ghost" id="btnCopyMsg"><svg class="ic"><use href="#i-copy"/></svg>${t('copy')}</button>
        ${confirmLink(o) ? `<button class="btn btn-soft" id="btnCopyLink">${state.lang==='fr'?'Copier le lien':'نسخ رابط التأكيد'}</button>` : ''}
      </div>
      <div class="confirm-actions">
        <button class="btn btn-ok" id="btnMarkConfirmed"><svg class="ic"><use href="#i-check"/></svg>${t('customerConfirmed')}</button>
        <button class="btn btn-danger" id="btnMarkRefused">${t('customerRefused')}</button>
      </div>
      <p class="muted" style="margin-top:12px">${state.lang==='fr'?'N’envoyez le colis qu’après la réponse du client.':'ما تبعث الطرد إلا بعد ما يردّ الزبون ويأكّد.'}</p>`;
    openModal('confirmModal');
  }
  function slipHtml(o){
    const s = state.settings;
    return `<div class="slip">
      <div class="slip-head"><div><strong>${esc(s.shopName)}</strong><br/><span>بون توصيل · Bon de livraison</span></div>
        <div style="text-align:left"><strong class="num">${esc(o.code)}</strong><br/><span>${new Date(o.createdAt).toLocaleDateString('fr-DZ')}</span></div></div>
      <div class="slip-grid">
        <div><span>الزبون / Client</span><strong>${esc(o.customer)}</strong></div>
        <div><span>الهاتف / Téléphone</span><strong class="num" dir="ltr">${esc(o.phone)}</strong></div>
        <div><span>الولاية / Wilaya</span><strong>${esc(o.wilaya)}</strong></div>
        <div><span>البلدية / Commune</span><strong>${esc(o.commune)}</strong></div>
        <div><span>المنتج / Produit</span><strong>${esc(o.product)} × ${o.qty}</strong></div>
        <div><span>الناقل / Transporteur</span><strong>${esc(carrierName(o.carrier))} · ${o.shipType==='stopdesk'?'Stop-desk':'Domicile'}</strong></div>
      </div>
      ${o.tracking ? `<div style="margin-top:10px;font-size:12px"><span class="muted">رقم التتبّع / Suivi:</span> <strong class="num" dir="ltr">${esc(o.tracking)}</strong></div>` : ''}
      ${o.notes ? `<div style="margin-top:12px;font-size:12px"><span class="muted">ملاحظات:</span> ${esc(o.notes)}</div>` : ''}
      <div class="slip-cod"><span>المبلغ عند الاستلام / À encaisser</span><span class="num">${money(orderTotal(o))}</span></div>
      <div class="slip-code"><div><strong>${esc(s.shopName)}</strong> ${s.shopPhone ? '· <span class="num" dir="ltr">'+esc(s.shopPhone)+'</span>' : ''}<br/>تأكيد قبل الإرسال · فحص الطرد عند الاستلام</div><div class="slip-bars"></div></div>
    </div>`;
  }
  function openSlip(id){
    const o = state.orders.find(x=>x.id===id); if(!o) return;
    ui.slipId = id;
    document.getElementById('slipBody').innerHTML = slipHtml(o);
    openModal('slipModal');
  }
  function openBatchSlips(){
    const list = state.orders.filter(o => o.status === 'confirmed');
    if(!list.length){ toast('لا توجد طلبات مؤكدة للطباعة'); return; }
    document.getElementById('batchSub').textContent = `${list.length} ${state.lang==='fr'?'bons confirmés':'بون مؤكّد'} · ${state.settings.shopName}`;
    document.getElementById('batchBody').innerHTML = `<div class="batch-slips">${list.map(slipHtml).join('')}</div>`;
    openModal('batchModal');
  }
  function openTrackModal(id){
    const o = state.orders.find(x=>x.id===id); if(!o) return;
    ui.trackId = id;
    document.getElementById('trackSub').textContent = `${o.code} · ${o.customer} · ${esc(o.wilaya)}`;
    document.getElementById('trackInput').value = o.tracking || '';
    renderTrackPreview();
    openModal('trackModal');
    setTimeout(()=>document.getElementById('trackInput').focus(),120);
  }
  function renderTrackPreview(){
    const o = state.orders.find(x=>x.id===ui.trackId); if(!o) return;
    const draft = { ...o, tracking: document.getElementById('trackInput').value.trim() || '—' };
    document.getElementById('trackPreview').textContent = trackMessage(draft);
    const intl = normalizePhone(o.phone);
    document.getElementById('btnTrackWa').href = intl
      ? `https://wa.me/${intl}?text=${encodeURIComponent(trackMessage(draft))}`
      : '#';
  }
  function saveTracking(){
    const o = state.orders.find(x=>x.id===ui.trackId); if(!o) return;
    o.tracking = document.getElementById('trackInput').value.trim();
    save(); renderTrackPreview(); render(); toast('تم حفظ رقم التتبّع');
  }
  function openStartModal(){
    const s = state.settings;
    document.getElementById('startShop').value = s.shopName === 'متجري' ? '' : s.shopName;
    document.getElementById('startPhone').value = s.shopPhone || '';
    document.getElementById('startCarrier').innerHTML = s.carriers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
    document.getElementById('startClearDemo').checked = !!state.demo;
    openModal('startModal');
    setTimeout(()=>document.getElementById('startShop').focus(),120);
  }
  function commitStart(){
    const s = state.settings;
    s.shopName = document.getElementById('startShop').value.trim() || s.shopName;
    s.shopPhone = document.getElementById('startPhone').value.trim();
    const cid = document.getElementById('startCarrier').value;
    if(document.getElementById('startClearDemo').checked){
      state.orders = [];
      state.demo = false;
    }
    s.defaultCarrier = cid;
    save(); closeModal('startModal'); ui.view = 'dashboard'; render();
    toast('جاهز! أضف أول طلب باللصق السريع أو افتح طابور التأكيد');
  }

  /* ---------- التصدير ---------- */
  function download(name, content, type){
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function exportCsv(rows){
    const list = rows || filteredOrders();
    if(!list.length){ toast('لا توجد طلبات للتصدير'); return; }
    const head = ['رقم الطلب','التاريخ','الاسم','الهاتف','الولاية','البلدية','المنتج','الكمية','سعر القطعة','أجرة التوصيل','المبلغ عند الاستلام','الناقل','نوع التوصيل','الحالة','رقم التتبّع','ملاحظات'];
    const cell = v => `"${String(v ?? '').replace(/"/g,'""')}"`;
    const lines = [head.map(cell).join(',')];
    list.forEach(o => lines.push([o.code, isoDay(o.createdAt), o.customer, o.phone, o.wilaya, o.commune,
      o.product, o.qty, o.unitPrice, o.shipFee, orderTotal(o), carrierName(o.carrier),
      o.shipType==='stopdesk'?'Stop-desk':'Domicile', statusLabel(o.status), o.tracking || '', o.notes].map(cell).join(',')));
    download(`حارس-الطلبات-${isoDay(new Date())}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(`تم تصدير ${list.length} طلباً`);
  }

  /* ---------- تصدير بصيغة Yalidine (أسماء الحقول الموثّقة في API) ---------- */
  const COMMUNE_FR = {
    'السانيا':'Sania','أولاد يعيش':'Ouled Yaïch','براقي':'Baraki','حيدرة':'Hydra',
    'باب الزوار':'Bab Ezzouar','أولاد فايت':'Ouled Fayet','برج الكيفان':'Bordj El Kiffan',
    'الحراش':'El Harrach','الشراقة':'Chéraga','درارية':'Draria','زeraldة':'Zéralda',
    'بئر مراد رايس':'Bir Mourad Raïs','بن عكنون':'Ben Aknoun','دالي إبراهيم':'Dely Ibrahim',
    'بوفاريك':'Boufarik','عين بسام':'Aïn Bessem','القبة':'La Casbah','الجزائر الوسطى':'Alger Centre',
    'تلمسان':'Tlemcen','سطيف':'Sétif','وهران':'Oran','عنابة':'Annaba','قسنطينة':'Constantine',
    'البليدة':'Blida','تيزي وزو':'Tizi Ouzou','سيدي بلعباس':'Sidi Bel Abbes','ميلة':'Mila',
    'بجاية':'Béjaïa','البويرة':'Bouira','المدية':'Médéa','الجلفة':'Djelfa','بسكرة':'Biskra',
    'ورقلة':'Ouargla','تندوف':'Tindouf','إليزي':'Illizi','غرداية':'Ghardaïa','الوادي':'El Oued'
  };
  function exportYalidine(rows){
    const source = rows || state.orders;
    const confirmed = source.filter(o => o.status === 'confirmed');
    const list = confirmed.length ? confirmed : source.filter(o => !['returned','cancelled','delivered'].includes(o.status));
    if(!list.length){ toast('لا توجد طلبات جاهزة للتصدير'); return; }
    const head = ['order_id','firstname','familyname','contact_phone','address','to_commune_name',
                  'to_wilaya_name','product_list','price','freeshipping','is_stopdesk','has_exchange','product_to_collect'];
    const cell = v => `"${String(v ?? '').replace(/"/g,'""')}"`;
    const lines = [head.join(',')];
    list.forEach(o => {
      const parts = String(o.customer||'').trim().split(/\s+/);
      const phone = parsePhoneDigits(o.phone);
      lines.push([
        o.code, parts[0]||'', parts.slice(1).join(' '), phone,
        o.commune, COMMUNE_FR[o.commune] || o.commune,
        WILAYA_FR[o.wilaya] || o.wilaya,
        `${o.product} × ${o.qty}`, orderTotal(o),
        0, o.shipType==='stopdesk' ? 1 : 0, 0, ''
      ].map(cell).join(','));
    });
    download(`yalidine-${isoDay(new Date())}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(`تم تصدير ${list.length} طلباً بصيغة Yalidine${confirmed.length ? ' (المؤكدة فقط)' : ''}`);
  }

  /* ---------- الاستيراد باللصق من رسائل Instagram / WhatsApp ---------- */
  function normText(s){
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g,'')
      .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
      .replace(/[éèêë]/g,'e').replace(/[àâä]/g,'a').replace(/ç/g,'c')
      .replace(/[îï]/g,'i').replace(/[ôö]/g,'o').replace(/[ùûü]/g,'u')
      .replace(/['’`\-]/g,'').replace(/\s+/g,' ').trim();
  }
  const WILAYA_ALIASES = (() => {
    const list = [];
    WILAYAS.forEach(([code, ar]) => {
      list.push({ key:normText(ar), ar });
      list.push({ key:normText(WILAYA_FR[ar] || ar), ar });
    });
    list.push({ key:normText('الجزائر العاصمة'), ar:'الجزائر' });
    list.push({ key:normText('الجزائر عاصمة'), ar:'الجزائر' });
    return list.sort((a,b) => b.key.length - a.key.length);
  })();
  function escapeRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
  function parsePhoneDigits(s){
    const m = String(s||'').match(/(?:\+?213|0)[\s.\-]?[567](?:[\s.\-]?\d){8}/);
    if(!m) return '';
    let d = m[0].replace(/\D/g,'');
    if(d.startsWith('213')) d = '0' + d.slice(3);
    if(d.length === 9 && /^[567]/.test(d)) d = '0' + d;
    return /^0[567]\d{8}$/.test(d) ? d : '';
  }
  function findWilayaMatch(s){
    const n = normText(s);
    for(const a of WILAYA_ALIASES){
      if(a.key.length < 4) continue;
      const re = new RegExp('(?:^|[^a-z0-9\\u0600-\\u06ff])(' + escapeRe(a.key) + ')(?:$|[^a-z0-9\\u0600-\\u06ff])');
      const m = n.match(re);
      if(m) return { ar:a.ar, key:a.key };
    }
    const m = String(s).match(/(?:ولاية|wilaya|code)\s*[:：#]?\s*(0?[1-9]|[1-5]\d|58)\b/i);
    if(m){ const w = WILAYAS.find(x => x[0] === String(Number(m[1])).padStart(2,'0')); if(w) return { ar:w[1], key:'' }; }
    return { ar:'', key:'' };
  }
  function findWilaya(s){ return findWilayaMatch(s).ar; }
  function findPrice(s){
    const tagged = String(s).match(/(?:السعر|المبلغ|الإجمالي|المجموع|Total|Prix|Price|Montant)\s*[:：]?\s*([\d][\d\s.,]{1,12})/i);
    const cur = String(s).match(/([\d][\d\s.,]{1,12})\s*(?:د\.?ج|دينار|DA|DZD|dinars?)\b/i);
    const raw = (tagged && tagged[1]) || (cur && cur[1]) || '';
    const val = parseInt(raw.replace(/\D/g,''),10);
    return val > 0 && val <= 5000000 ? val : 0;
  }
  function findQty(s){
    const labeled = String(s).match(/(?:الكمية|كمية|Qt[eé]|Quantit[eé]|Qty)\s*[:：]?\s*(\d{1,3})\b/i);
    const mult = String(s).match(/(?:^|\s)[×xX]\s*(\d{1,3})\b/);
    const n = parseInt((labeled && labeled[1]) || (mult && mult[1]) || '1',10);
    return Math.min(Math.max(n || 1, 1), 999);
  }
  function findLabeled(s, labels){
    const m = String(s).match(new RegExp('(?:^|\\n)\\s*(?:[-*•]?\\s*)?(?:'+labels+')\\s*[:：]\\s*([^\\n]+)','i'));
    return m ? m[1].replace(/\s*[،,؛;]\s*$/,'').trim() : '';
  }
  function splitPasteBlocks(raw){
    const txt = String(raw || '').replace(/\r/g,'').trim();
    if(!txt) return [];
    let blocks = txt.split(/\n\s*(?:[-=_*─]{3,})\s*\n|\n\s*\n+/).map(s=>s.trim()).filter(Boolean);
    if(blocks.length === 1){
      const lines = txt.split('\n');
      const starts = [];
      lines.forEach((l,i)=>{ if(parsePhoneDigits(l)) starts.push(i); });
      if(starts.length > 1){
        blocks = starts.map((st,idx) => lines.slice(idx===0?0:st, starts[idx+1] ?? lines.length).join('\n').trim()).filter(Boolean);
      }
    }
    return blocks.slice(0,60);
  }
  function parseOrderBlock(block){
    const lines = block.split('\n').map(l=>l.trim()).filter(Boolean);
    const phone = parsePhoneDigits(block);
    const wilaya = findWilaya(block);
    const qty = findQty(block);
    const price = findPrice(block);
    const unitIsSingle = /(?:سعر القطعة|ثمن القطعة|prix unitaire|unit price)\s*[:：]/i.test(block);
    const unitPrice = price ? (unitIsSingle ? price : Math.round(price / qty)) : 0;
    let customer = findLabeled(block, 'الاسم|اسم الزبون|الزبون|العميل|Nom|Name|Client');
    let commune = findLabeled(block, 'البلدية|Commune')
      || (block.match(/(?:بلدية|commune(?:\s+de)?)\s*[:：]?\s*([^\n،,؛;]+)/i)||[])[1] || '';
    let product = findLabeled(block, 'المنتج|السلعة|الطلب|Produit|Product|Article|Item');
    const noise = /^(?:الاسم|اسم الزبون|الزبون|العميل|الهاتف|رقم الهاتف|الجوال|الولاية|البلدية|المنتج|السلعة|الكمية|السعر|سعر القطعة|المبلغ|الإجمالي|ملاحظات|Tel|Téléphone|Phone|Nom|Name|Client|Wilaya|Commune|Produit|Product|Qt[eé]|Prix|Price|Total|Montant|Notes)\b/i;
    const junk = /(?:دج|DA|DZD|\+?213|^0[567][\s.\-]?\d|توصيل|livraison|انستغرام|واتساب|whatsapp|instagram|طلب|commande|شكرا|merci)/i;
    const candidates = lines.filter(l => l.length>=3 && l.length<=90 && !junk.test(l) && !noise.test(l) && !findWilaya(l));
    if(!customer) customer = candidates.find(l => /[\u0600-\u06ffA-Za-z]{3,}\s+[\u0600-\u06ffA-Za-z]{2,}/.test(l)) || '';
    if(!product) product = candidates.find(l => l !== customer) || '';
    product = product.replace(/(?:^|\s)[×xX]\s*\d{1,3}\b/g,'').replace(/\s*[-–]\s*\d[\d\s.,]*\s*(?:دج|DA)?\s*$/i,'').trim();
    const channel = /whatsapp|واتساب|\+213/i.test(block) ? 'WhatsApp' : /facebook|فيسبوك/i.test(block) ? 'Facebook' : 'Instagram';
    return { customer:customer.slice(0,60), phone, wilaya, commune:commune.trim().slice(0,40),
             product:product.slice(0,80), qty, unitPrice, channel };
  }
  const PASTE_SAMPLE = `الاسم: أمينة بن عمر
الهاتف: 0771 42 18 90
المنتج: قبطة صيف × 2
الولاية: البليدة
البلدية: أولاد يعيش
السعر: 4800 دج

---
Nom: Karim Bouzid
Téléphone: 0662 33 71 04
Produit: Hoodie noir
Wilaya: Sétif
Commune: Sétif
Prix: 3200 DA
Qté: 1

---
الاسم: ليلى شريف
رقم الهاتف: +213 554 13 45 65
المنتج: حقيبة يد
الولاية: وهران / البلدية: السانيا
السعر: 4100 دج`;
  let pasteRows = [];
  function openPasteModal(){
    pasteRows = [];
    document.getElementById('pasteInput').value = '';
    document.getElementById('pasteResults').innerHTML = '';
    document.getElementById('pasteHint').textContent = '';
    openModal('pasteModal');
    setTimeout(()=>document.getElementById('pasteInput').focus(),120);
  }
  function renderPastePreview(){
    const blocks = splitPasteBlocks(document.getElementById('pasteInput').value);
    const existing = new Set();
    state.orders.forEach(o => {
      if(o.phone) existing.add(normText(o.phone)+'|'+normText(o.product));
      if(o.phone && o.customer) existing.add(normText(o.phone)+'|'+normText(o.customer));
    });
    const seen = new Set();
    pasteRows = blocks.map(b => {
      const o = parseOrderBlock(b);
      const kProd = o.phone ? normText(o.phone)+'|'+normText(o.product) : '';
      const kCus = (o.phone && o.customer) ? normText(o.phone)+'|'+normText(o.customer) : '';
      o.dup = !!(o.phone && (existing.has(kProd) || existing.has(kCus) || seen.has(kProd) || seen.has(kCus)));
      if(o.phone){ seen.add(kProd); seen.add(kCus); }
      o.missingWilaya = !o.wilaya;
      o.include = !o.dup;
      return o;
    });
    const dupCount = pasteRows.filter(o => o.dup).length;
    const noWilayaCount = pasteRows.filter(o => o.missingWilaya).length;
    document.getElementById('pasteHint').textContent = pasteRows.length
      ? `تم استخراج ${pasteRows.length} طلباً — راجع الحقول قبل الإضافة`
        + (dupCount ? ` · ${dupCount} مكرر` : '')
        + (noWilayaCount ? ` · تنبيه: ${noWilayaCount} بلا ولاية (ستُسجَّل «الجزائر» إن لم تعدّلها)` : '')
      : 'الصق رسالة واحدة على الأقل';
    const box = document.getElementById('pasteResults');
    if(!pasteRows.length){ box.innerHTML=''; return; }
    box.innerHTML = `
      <div class="paste-preview"><table>
        <thead><tr><th></th><th>الزبون</th><th>الهاتف</th><th>المنتج</th><th>الكمية</th><th>سعر القطعة</th><th>الولاية</th><th>البلدية</th></tr></thead>
        <tbody>${pasteRows.map((o,i) => `<tr class="${o.dup?'dup':''}">
          <td><input type="checkbox" class="p-inc" data-i="${i}" ${o.include?'checked':''} title="${o.dup?'مكرر':''}" /></td>
          <td><input class="p-cus" data-i="${i}" value="${esc(o.customer)}" placeholder="الاسم" /></td>
          <td><input class="p-pho" data-i="${i}" dir="ltr" value="${esc(o.phone)}" placeholder="0XXXXXXXXX" /></td>
          <td><input class="p-prd" data-i="${i}" value="${esc(o.product)}" placeholder="المنتج" /></td>
          <td style="width:62px"><input class="p-qty" data-i="${i}" type="number" min="1" value="${o.qty}" /></td>
          <td style="width:92px"><input class="p-pri" data-i="${i}" type="number" min="0" value="${o.unitPrice}" /></td>
          <td><select class="p-wil" data-i="${i}" ${o.missingWilaya ? 'style="border-color:var(--bad)" title="الولاية ناقصة — افتراضي: الجزائر"' : ''}><option value="">— (افتراضي: الجزائر)</option>${WILAYA_NAMES.map(w=>`<option value="${w}" ${o.wilaya===w?'selected':''}>${w}</option>`).join('')}</select></td>
          <td><input class="p-com" data-i="${i}" value="${esc(o.commune)}" placeholder="البلدية" /></td>
        </tr>`).join('')}</tbody></table></div>
      <div class="paste-actions">
        <span class="muted">${pasteRows.filter(o=>o.dup).length ? `تم استبعاد ${pasteRows.filter(o=>o.dup).length} طلباً مكرراً تلقائياً` : 'الطلبات الصالحة تُضاف بانتظار التأكيد'}</span>
        <button class="btn btn-primary btn-sm" id="btnCommitPaste"><svg class="ic"><use href="#i-check"/></svg>إضافة المحدد</button>
      </div>`;
    // مزامنة التعديلات مع الحالة
    box.querySelectorAll('[data-i]').forEach(el => el.addEventListener('input', () => {
      const i = Number(el.dataset.i), o = pasteRows[i]; if(!o) return;
      const map = {'p-inc':'include','p-cus':'customer','p-pho':'phone','p-prd':'product','p-qty':'qty','p-pri':'unitPrice','p-wil':'wilaya','p-com':'commune'};
      const key = Object.keys(map).find(k => el.classList.contains(k));
      if(!key) return;
      o[map[key]] = key === 'p-inc' ? el.checked : el.value;
    }));
    box.querySelectorAll('select.p-wil').forEach(el => el.addEventListener('change', () => {
      const o = pasteRows[Number(el.dataset.i)]; if(o) o.wilaya = el.value;
    }));
    box.querySelector('#btnCommitPaste').addEventListener('click', commitPaste);
  }
  function commitPaste(){
    const selected = pasteRows.filter(o => o.include);
    if(!selected.length){ toast('حدد طلباً واحداً على الأقل'); return; }
    const carrier = state.settings.defaultCarrier || (state.settings.carriers[0] && state.settings.carriers[0].id) || 'yalidine';
    let added = 0, skipped = 0;
    selected.forEach(o => {
      const phone = parsePhoneDigits(o.phone);
      if(!phone || !String(o.customer||'').trim() || !String(o.product||'').trim()){ skipped++; return; }
      state.orders.unshift({
        id:'p'+Date.now()+Math.random().toString(36).slice(2,6),
        code:nextCode(), createdAt:localISO(new Date()),
        customer:String(o.customer).trim(), phone,
        wilaya:o.wilaya || 'الجزائر', commune:String(o.commune||'').trim(),
        product:String(o.product).trim(), qty:Math.max(1,Number(o.qty)||1),
        unitPrice:Math.max(0,Number(o.unitPrice)||0), channel:o.channel || 'Instagram',
        carrier, shipType:'domicile',
        shipFee:suggestedFee(carrier, o.wilaya || 'الجزائر', 'domicile', state.settings),
        status:'wait', notes:'استيراد باللصق', tracking:'', confirmedAt:null, returnedReason:null
      });
      added++;
    });
    state.demo = false;
    save(); closeModal('pasteModal'); ui.view = 'confirm'; render();
    toast(added ? `تمت إضافة ${added} طلباً${skipped ? ` (تجاوز ${skipped} ناقص البيانات)` : ''}` : 'لم تُضف طلبات — تحقق من الأرقام والبيانات');
  }

  /* ---------- أحداث العرض ---------- */
  function setStatus(id, status){
    const o = state.orders.find(x=>x.id===id); if(!o) return;
    o.status = status;
    if(status==='confirmed'||status==='shipped'||status==='delivered') o.confirmedAt = o.confirmedAt || new Date().toISOString();
    if(status==='returned') o.returnedReason = o.returnedReason || 'refuse';
    save(); render();
    toast('تم تحديث الحالة: ' + statusLabel(status));
  }
  function bindViewEvents(){
    const $ = s => document.querySelector(s);
    const $$ = s => document.querySelectorAll(s);

    $$('[data-go]').forEach(b => b.addEventListener('click', () => { ui.view = b.dataset.go; render(); }));
    $$('[data-action="new"]').forEach(b => b.addEventListener('click', () => openOrderModal()));
    $$('[data-action="export"]').forEach(b => b.addEventListener('click', () => exportCsv()));
    $$('#btnExportCsv').forEach(b => b.addEventListener('click', () => exportCsv()));
    $$('#btnExportYalidine,#btnConfirmYalidine').forEach(b => b.addEventListener('click', () => exportYalidine()));
    $$('#btnBatchSlips').forEach(b => b.addEventListener('click', openBatchSlips));
    const bp = $('#btnPaste');
    if(bp) bp.addEventListener('click', openPasteModal);
    const bs = $('#btnStartNow');
    if(bs) bs.addEventListener('click', openStartModal);

    const qin = $('#quickInput');
    if(qin){
      qin.addEventListener('input', updateQuickPreview);
      qin.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); commitQuickAdd(); } });
      const qbtn = $('#btnQuickAdd');
      if(qbtn) qbtn.addEventListener('click', commitQuickAdd);
    }
    $$('[data-track]').forEach(b => b.addEventListener('click', () => openTrackModal(b.dataset.track)));

    // الردود الجاهزة
    const sr = $('#btnSaveReplies');
    if(sr) sr.addEventListener('click', () => {
      $$('.reply-text').forEach(ta => {
        const r = state.settings.quickReplies[Number(ta.dataset.i)];
        if(r) r.text = ta.value.trim();
      });
      save(); toast('تم حفظ الردود الجاهزة');
    });
    const rr = $('#btnResetReplies');
    if(rr) rr.addEventListener('click', () => {
      state.settings.quickReplies = structuredClone(DEFAULT_SETTINGS.quickReplies);
      save(); render(); toast('تمت استعادة النصوص الافتراضية');
    });
    $$('[data-reply-copy],[data-reply-wa]').forEach(b => b.addEventListener('click', async () => {
      const r = state.settings.quickReplies[Number(b.dataset.replyCopy ?? b.dataset.replyWa)];
      if(!r) return;
      const oid = $('#replyOrder')?.value;
      const o = state.orders.find(x => x.id === oid);
      const txt = o ? fillTemplate(r.text, o) : fillTemplate(r.text, { customer:'', product:'', qty:1, unitPrice:0, shipFee:0,
        commune:'', wilaya:'', code:'', carrier:'yalidine', tracking:'' });
      if(b.dataset.replyWa){
        const intl = o ? normalizePhone(o.phone) : null;
        if(!intl){ toast('اختر طلباً فيه رقم هاتف صحيح أولاً'); return; }
        window.open(`https://wa.me/${intl}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
        return;
      }
      try{ await navigator.clipboard.writeText(txt); toast('تم نسخ الرد'); }
      catch(_){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('تم نسخ الرد'); }
    }));

    // حاسبة العائد والسعر
    if($('#vOrders')){
      ['vOrders','vBasket','vRate','vCut'].forEach(id => $('#'+id).addEventListener('input', updateRoi));
      updateRoi();
    }
    const spo = $('#btnSaveOfferPrice');
    if(spo) spo.addEventListener('click', () => {
      state.settings.offerPrice = Math.max(0,Number($('#setOfferPrice').value)||0);
      save(); render(); toast('تم حفظ السعر');
    });

    const search = $('#fSearch');
    if(search) search.addEventListener('input', e => { ui.filters.q = e.target.value; render(); $('#fSearch').focus(); });
    ['fStatus','fCarrier','fWilaya'].forEach(id => {
      const el = $('#'+id);
      if(el) el.addEventListener('change', e => {
        ui.filters[{fStatus:'status',fCarrier:'carrier',fWilaya:'wilaya'}[id]] = e.target.value;
        render();
      });
    });
    $$('.mini-status').forEach(sel => sel.addEventListener('change', e => setStatus(e.target.dataset.id, e.target.value)));
    $$('.mini-reason').forEach(sel => sel.addEventListener('change', e => {
      const o = state.orders.find(x=>x.id===e.target.dataset.id); if(o){ o.returnedReason = e.target.value; save(); toast('تم حفظ السبب'); }
    }));
    $$('[data-wa]').forEach(b => b.addEventListener('click', () => openConfirmModal(b.dataset.wa)));
    $$('[data-confirm],[data-quick-confirm]').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.confirm || b.dataset.quickConfirm, 'confirmed')));
    $$('[data-quick-ship]').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.quickShip, 'shipped')));
    $$('[data-quick-deliver]').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.quickDeliver, 'delivered')));
    $$('[data-slip]').forEach(b => b.addEventListener('click', () => openSlip(b.dataset.slip)));
    $$('[data-edit]').forEach(b => b.addEventListener('click', () => openOrderModal(b.dataset.edit)));
    $$('[data-del]').forEach(b => b.addEventListener('click', () => {
      const o = state.orders.find(x=>x.id===b.dataset.del);
      if(o && confirm(`حذف الطلب ${o.code} للزبون ${o.customer}؟`)){
        state.orders = state.orders.filter(x=>x.id!==o.id); save(); render(); toast('تم حذف الطلب');
      }
    }));

    $$('.preset-fee').forEach(inp => inp.addEventListener('change', e => {
      const c = state.settings.carriers.find(x=>x.id===e.target.dataset.carrier);
      if(c){ c.presets[e.target.dataset.wilaya] = Math.max(0,Number(e.target.value)||0); save(); toast('تم حفظ الأجرة'); }
    }));

    const btnSet = $('#btnSaveSettings');
    if(btnSet) btnSet.addEventListener('click', async () => {
      const s = state.settings;
      s.shopName = $('#setShopName').value.trim() || 'متجري';
      s.shopPhone = $('#setShopPhone').value.trim();
      s.northReturnCost = Math.max(0,Number($('#setNorth').value)||0);
      s.saharaReturnCost = Math.max(0,Number($('#setSahara').value)||0);
      s.packaging = Math.max(0,Number($('#setPack').value)||0);
      s.labor = Math.max(0,Number($('#setLabor').value)||0);
      s.defaultShipFee = Math.max(0,Number($('#setDefaultFee').value)||0);
      if($('#setCodProduct')) s.codProduct = $('#setCodProduct').value.trim();
      if($('#setCodPrice')) s.codUnitPrice = Math.max(0,Number($('#setCodPrice').value)||0);
      if($('#setCodNote')) s.codNote = $('#setCodNote').value.trim();
      const pinVal = $('#setShopPin')?.value.trim() || '';
      if(pinVal){
        if(pinVal.length < 4){ toast('رمز PIN قصير جداً (4 أرقام على الأقل)'); return; }
        s.shopPinHash = await hashPin(pinVal);
        try{ sessionStorage.setItem('og_unlocked','1'); }catch(_){}
      }
      s.confirmAr = $('#setTplAr').value.trim() || DEFAULT_SETTINGS.confirmAr;
      s.confirmFr = $('#setTplFr').value.trim() || DEFAULT_SETTINGS.confirmFr;
      save(); render(); toast('تم حفظ الإعدادات');
    });
    const clearPin = $('#btnClearPin');
    if(clearPin) clearPin.addEventListener('click', () => {
      if(!confirm('إزالة رمز PIN من هذا المتجر؟')) return;
      state.settings.shopPinHash = '';
      try{ sessionStorage.removeItem('og_unlocked'); }catch(_){}
      save(); render(); toast('أُزيل رمز PIN');
    });
    const copyCod = $('#btnCopyCodLink');
    if(copyCod) copyCod.addEventListener('click', async () => {
      const txt = codOrderLink();
      if(!txt) return;
      try{ await navigator.clipboard.writeText(txt); toast('تم نسخ رابط صفحة الطلب'); }
      catch(_){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('تم نسخ رابط صفحة الطلب'); }
    });
    const expJson = $('#btnExportJson');
    if(expJson) expJson.addEventListener('click', () => {
      download(`نسخة-حارس-الطلبات-${isoDay(new Date())}.json`, JSON.stringify(state,null,2), 'application/json');
      toast('تم تنزيل النسخة الاحتياطية');
    });
    const imp = $('#fileImport');
    if(imp) imp.addEventListener('change', e => {
      const file = e.target.files[0]; if(!file) return;
      const r = new FileReader();
      r.onload = () => {
        try{
          const s = JSON.parse(r.result);
          if(!Array.isArray(s.orders) || !s.settings) throw 1;
          state = s; save(); render(); toast('تم استيراد النسخة بنجاح');
        }catch(_){ toast('الملف غير صالح'); }
      };
      r.readAsText(file);
    });
    const demo = $('#btnLoadDemo');
    if(demo) demo.addEventListener('click', () => {
      if(!confirm('تحميل البيانات التجريبية سيستبدل الطلبات الحالية. متابعة؟')) return;
      state.orders = makeDemoOrders(); state.demo = true; save(); render(); toast('تم تحميل البيانات التجريبية');
    });
    const clear = $('#btnClearAll');
    if(clear) clear.addEventListener('click', () => {
      if(!confirm('مسح كل الطلبات نهائياً؟ يُنصح بتصدير نسخة احتياطية أولاً.')) return;
      state.orders = []; state.demo = false; save(); render(); toast('تم مسح الطلبات');
    });

    // أزرار داخل نوافذ التأكيد والبون
    const copy = $('#btnCopyMsg');
    if(copy) copy.addEventListener('click', async () => {
      const txt = document.getElementById('confirmText').textContent;
      try{ await navigator.clipboard.writeText(txt); toast('تم نسخ الرسالة'); }
      catch(_){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('تم نسخ الرسالة'); }
    });
    const copyLink = $('#btnCopyLink');
    if(copyLink) copyLink.addEventListener('click', async () => {
      const o = state.orders.find(x => x.id === ui.confirmId);
      const txt = o ? confirmLink(o) : '';
      if(!txt) return;
      try{ await navigator.clipboard.writeText(txt); toast('تم نسخ رابط التأكيد'); }
      catch(_){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('تم نسخ رابط التأكيد'); }
    });
    const mc = $('#btnMarkConfirmed');
    if(mc) mc.addEventListener('click', () => { const id=ui.confirmId; closeModal('confirmModal'); setStatus(id,'confirmed'); });
    const mr = $('#btnMarkRefused');
    if(mr) mr.addEventListener('click', () => { const id=ui.confirmId; closeModal('confirmModal'); setStatus(id,'cancelled'); });
    const ps = $('#btnPrintSlip');
    if(ps) ps.addEventListener('click', () => window.print());
  }

  /* ---------- قفل المتجر PIN (حماية الجهاز المشترك) ---------- */
  async function hashPin(pin){
    const txt = 'og-pin:' + String(pin);
    try{
      if(globalThis.crypto?.subtle){
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
        return 's256:' + Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2,'0')).join('');
      }
    }catch(_){}
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for(let i=0;i<txt.length;i++){ h1 = Math.imul(h1 ^ txt.charCodeAt(i), 0x01000193) >>> 0; h2 = (h2 * 31 + txt.charCodeAt(i)) >>> 0; }
    return 'fnv:' + h1.toString(16) + ':' + h2.toString(16);
  }
  function maybeLock(){
    return new Promise(resolve => {
      const expected = state.settings.shopPinHash || '';
      let unlocked = false;
      try{ unlocked = sessionStorage.getItem('og_unlocked') === '1'; }catch(_){}
      if(!expected || unlocked) return resolve();
      openModal('lockModal');
      const inp = document.getElementById('lockPin');
      const err = document.getElementById('lockErr');
      setTimeout(() => inp?.focus(), 150);
      const tryUnlock = async () => {
        const h = await hashPin(inp.value.trim());
        if(h === expected){
          try{ sessionStorage.setItem('og_unlocked','1'); }catch(_){}
          closeModal('lockModal');
          inp.value = '';
          resolve();
        }else{
          err.hidden = false;
          inp.select();
        }
      };
      document.getElementById('btnUnlock').onclick = tryUnlock;
      inp.onkeydown = e => { if(e.key === 'Enter') tryUnlock(); };
      document.getElementById('btnLockReset').onclick = () => {
        if(!confirm('إعادة ضبط رمز PIN على هذا الجهاز؟ بيانات متجرك على الخادم تبقى كما هي، وفقط قفل الشاشة يُزال.')) return;
        state.settings.shopPinHash = '';
        try{ localStorage.setItem(KEY, JSON.stringify(state)); sessionStorage.removeItem('og_unlocked'); }catch(_){}
        schedulePush();
        closeModal('lockModal');
        toast('أُعيد ضبط رمز PIN');
        resolve();
      };
    });
  }

  /* ---------- جولة أول دخول + مساعد يشرح الأزرار ---------- */
  const TOUR_KEY = 'orderguard_tour_v1';
  const TOUR_STEPS = [
    { icon:'✓', arT:'أهلاً بك في حارس الطلبات', frT:'Bienvenue sur Hars Al Talabat',
      ar:'الفكرة كلها في 3 خطوات: <strong>طلب يوصلك</strong> ← <strong>الزبون يؤكّد بنفسه</strong> ← <strong>تصدّر للناقل</strong>. الجولة تشرح كل زر، وتقدر تعيدها في أي وقت من زر «اشرح لي».',
      fr:'Le principe en 3 étapes : <strong>une commande arrive</strong> ← <strong>le client confirme lui-même</strong> ← <strong>vous exportez chez le transporteur</strong>.' },
    { icon:'✎', arT:'الإضافة السريعة باللصق', frT:'Ajout rapide par collage',
      ar:'في الأعلى: الصق رسالة زبون واحدة من انستغرام أو واتساب واضغط Enter. التطبيق يستخرج الاسم والهاتف والمنتج والسعر والولاية، ويعرضهم كشرائح للمراجعة قبل الإضافة. وزر «استيراد باللصق» يعالج عدة رسائل دفعة واحدة.',
      fr:'Collez le message d’un client (Instagram/WhatsApp) et appuyez sur Entrée : le nom, le téléphone, le produit, le prix et la wilaya sont extraits pour relecture.' },
    { icon:'+', arT:'طلب جديد (يدوي)', frT:'Nouvelle commande (manuelle)',
      ar:'زر «طلب جديد» يفتح نموذجاً كاملاً: الزبون، الهاتف، المنتج، السعر، الولاية، البلدية، الناقل ونوع التوصيل. أجرة التوصيل تُملأ وحدها حسب الولاية.',
      fr:'Le bouton « Nouvelle commande » ouvre un formulaire complet. Les frais de livraison se remplissent selon la wilaya.' },
    { icon:'☰', arT:'كل الطلبات', frT:'Toutes les commandes',
      ar:'هنا كل الطلبات: ابحث بالاسم أو الهاتف، صفِّ بالحالة أو الناقل أو الولاية، غيّر الحالة من القائمة الصغيرة، وعدّل أو احذف أي طلب من أيقوناته.',
      fr:'Recherchez et filtrez par statut, transporteur ou wilaya. Modifiez ou supprimez une commande grâce à ses icônes.' },
    { icon:'✓', arT:'طابور التأكيد + واتساب', frT:'File de confirmation + WhatsApp',
      ar:'هذا قلب التطبيق. زر «واتساب» يفتح رسالة جاهزة باسم الزبون ومنتجه والمبلغ، وفيها رابط تأكيد خاص. أرسلها، ثم انتظر — لا ترسل الطرد للناقل قبل ردّ الزبون.',
      fr:'Le bouton WhatsApp ouvre un message prêt avec un lien de confirmation propre au client. Attendez sa réponse avant tout envoi.' },
    { icon:'♥', arT:'الزبون يؤكّد بنفسه', frT:'Le client confirme lui-même',
      ar:'الزبون يفتح الرابط من موبايله، يرى طلبته بوضوح، ويضغط «أكّد طلبي». فوراً يتحول الطلب عندك إلى «مؤكّد · جاهز للإرسال» وتنبيه يصلك — بلا ما تتابع بيدك. وإن ضغط «تراجعت» يُلغى وحده قبل أي تكلفة.',
      fr:'Le client clique « Je confirme » depuis son téléphone : la commande passe seule en « Confirmée ». S’il se désiste, elle est annulée avant tout coût.' },
    { icon:'🖨', arT:'البونات وتصدير Yalidine', frT:'Bons et export Yalidine',
      ar:'من طابور التأكيد: «طباعة بونات المؤكدة» تطبع كل البونات دفعة واحدة، و«تصدير Yalidine» ينزّل ملف CSV جاهزاً للناقل بالطلبات المؤكدة فقط.',
      fr:'« Imprimer les bons » imprime tous les bons confirmés. « Exporter Yalidine » génère le CSV des commandes confirmées uniquement.' },
    { icon:'⌂', arT:'صفحة طلب COD للزبائن', frT:'Page de commande COD',
      ar:'في الإعدادات: اكتب منتجك وسعره وانسخ رابط صفحة الطلب، ضعه في بايو انستغرام أو تحت منشوراتك. الزبون يعمّر الاسم والهاتف والولاية، والطلب يدخل لوحتك مباشرة. جرّبها من الرابط التجريبي:',
      fr:'Dans les réglages, copiez le lien de votre page de commande et mettez-le dans votre bio ou vos publications. Les commandes arrivent directement sur votre tableau de bord.' },
    { icon:'↺', arT:'المرتجعات، الردود، الإعدادات', frT:'Retours, réponses, réglages',
      ar:'«المرتجعات والتكلفة» تسجّل سبب كل رفض وخسارته بالدينار. «الردود الجاهزة» نصوص جاهزة للنسخ أو واتساب. وفي «الإعدادات»: اسم المتجر، تكاليفك، ناقلونك، نص التأكيد، اللغة، والنسخ الاحتياطي JSON.',
      fr:'« Retours » enregistre chaque refus et son coût en DA. « Réponses rapides » sont prêtes à copier. Les réglages contiennent votre boutique, vos coûts, votre transporteur, la langue et la sauvegarde.' }
  ];
  let tourIdx = 0;
  function tourText(step, which){ return state.lang === 'fr' ? step[which === 't' ? 'frT' : 'fr'] : step[which === 't' ? 'arT' : 'ar']; }
  function renderTourStep(){
    const s = TOUR_STEPS[tourIdx];
    document.getElementById('tourTitle').textContent = state.lang === 'fr' ? 'Visite guidée' : 'جولة سريعة';
    document.getElementById('tourStep').textContent = `${tourIdx + 1} / ${TOUR_STEPS.length}`;
    document.getElementById('tourIcon').textContent = s.icon;
    document.getElementById('tourHead').textContent = tourText(s, 't');
    document.getElementById('tourBody').innerHTML = tourText(s, 'b');
    document.getElementById('tourDots').innerHTML = TOUR_STEPS.map((_, i) =>
      `<span style="width:${i === tourIdx ? 22 : 8}px;height:8px;border-radius:99px;background:${i === tourIdx ? 'var(--brown-700)' : '#DDD2BE'};transition:.2s"></span>`).join('');
    document.getElementById('tourBack').style.visibility = tourIdx === 0 ? 'hidden' : 'visible';
    document.getElementById('tourNext').textContent = tourIdx === TOUR_STEPS.length - 1
      ? (state.lang === 'fr' ? 'Terminer' : 'ابدأ العمل')
      : (state.lang === 'fr' ? 'Suivant' : 'التالي');
    document.getElementById('tourSkip').textContent = state.lang === 'fr' ? 'Passer' : 'تخطي الجولة';
  }
  function finishTour(){
    try{ localStorage.setItem(TOUR_KEY, '1'); }catch(_){}
    closeModal('tourModal');
  }
  function startTour(){
    tourIdx = 0;
    renderTourStep();
    openModal('tourModal');
  }
  function maybeShowTour(){
    let done = false;
    try{ done = localStorage.getItem(TOUR_KEY) === '1'; }catch(_){}
    if(!done) setTimeout(startTour, 700);
  }
  const VIEW_HELP = {
    dashboard: [
      ['الإضافة السريعة باللصق','الصق رسالة زبون (سطر واحد) واضغط Enter: يستخرج التطبيق الاسم والهاتف والمنتج والسعر والولاية للمراجعة.'],
      ['استيراد باللصق','نفس الفكرة لكن لعدة رسائل دفعة واحدة، مع استبعاد المكرر تلقائياً.'],
      ['البطاقات الأربع','طلبات اليوم، بانتظار التأكيد، نسبة المرتجعات، والتوفير التقديري بالدينار.'],
      ['تقرير آخر 7 أيام','كم وصل، كم أُكّد، كم رجع — وأهم أسباب الرفض.'],
      ['أعلى الولايات خسارة','أين تخسر أكثر من المرتجعات، بالدينار.']
    ],
    orders: [
      ['بحث وتصفية','بالنص (اسم/هاتف) أو بالحالة أو الناقل أو الولاية.'],
      ['القائمة الصغيرة','تغيّر حالة الطلب بضغطة: بانتظار، مؤكد، مُرسل، مُسلّم، مرتجع، ملغي.'],
      ['أزرار البطاقة','واتساب (تأكيد)، البون (طباعة)، التعديل والحذف بالقلم وسلة المهملات.']
    ],
    confirm: [
      ['زر واتساب','يفتح رسالة تأكيد جاهزة فيها رابط خاص بالزبون. أرسلها ثم انتظر رده — لا تُرسل الطرد قبل التأكيد.'],
      ['تأكيد (الأخضر)','للحالة التي أكّدت فيها مع الزبون هاتفياً/مباشرة خارج الرابط.'],
      ['تأكّد بالرابط','إذا ضغط الزبون «أكّد طلبي» يتحرك الطلب وحده لعمود «مؤكد» — سترى شارة «الزبون أكّد عبر الرابط».'],
      ['طباعة البونات / تصدير Yalidine','للطبات المؤكدة فقط، جاهزة للإلصاق عند الناقل.']
    ],
    returns: [
      ['تسجيل الرفض','اختر سبب الرفض لكل طرد راجع: التكلفة تُحسب من إعداداتك (أجرة ولاية + تغليف + وقت تحضير).'],
      ['سبب الرفض','يساعدك تكتشف النمط: رقم خاطئ؟ لا يردّ؟ غيّر رأيه؟ ثم تعالج السبب.']
    ],
    replies: [
      ['الردود الجاهزة','اختر طلباً من القائمة لتُملأ المتغيرات (الاسم، المنتج، المبلغ) ثم انسخ أو افتح واتساب.'],
      ['تعديل النصوص','حرّر أي رد بصوت متجرك؛ يُحفظ تلقائياً.']
    ],
    carriers: [
      ['جدول الأجور','أجرة التوصيل لكل ولاية حسب الناقل — تُملأ تلقائياً في الطلبات الجديدة. عدّلها بأسعار عقدك.']
    ],
    value: [
      ['حاسبة العائد','أدخل عدد طلباتك ومتوسط السلة ونسبة الرفض: ترى كم تخسر الآن وكم يوفّر التأكيد، بعد خصم الاشتراك. افتراض متحفظ (7 نقاط) وليس ضمان ربح.']
    ],
    settings: [
      ['بيانات المتجر','اسم المتجر ورقمه — يظهران في البونات والرسائل.'],
      ['صفحة طلب COD','اكتب المنتج المعروض وسعره، ثم انسخ الرابط وضعه في البايو/المنشورات: طلبات الزبائن تدخل لوحتك مباشرة.'],
      ['تكلفة الطرد المرتجع','أرقامك الخاصة لحساب خسارة الرفض بدقة (شمال/صحراء + تغليف + تحضير).'],
      ['نص رسالة التأكيد','عدّل صيغة الرسالة؛ المتغيرات {name} {product} {total}... تُملأ تلقائياً.'],
      ['النسخ الاحتياطي','صدّر JSON كاملاً قبل أي تغيير كبير، أو استورده لاسترجاعه.']
    ]
  };
  function openBot(){
    const fr = state.lang === 'fr';
    const rows = (VIEW_HELP[ui.view] || VIEW_HELP.dashboard).map(([a, b]) =>
      `<div style="padding:10px 0;border-top:1px solid var(--line,#E7DCC8)"><strong style="color:var(--brown-900)">${esc(a)}</strong><div class="muted" style="font-size:13px;margin-top:3px;line-height:1.7">${esc(b)}</div></div>`).join('');
    const link = codOrderLink();
    document.getElementById('botTitle').textContent = fr ? 'Assistant Hars Al Talabat' : 'مساعد حارس الطلبات';
    document.getElementById('botSub').textContent = fr ? 'Voici chaque bouton de cette page' : `أزرار صفحة «${t(VIEWS[ui.view].title)}» مشروحة واحداً واحداً`;
    document.getElementById('botBody').innerHTML = `
      <p class="muted" style="margin:0 0 4px;font-size:13px">${fr ? 'En résumé : commande → confirmation du client → export chez le transporteur.' : 'باختصار: طلب يوصلك ← الزبون يؤكّد بالرابط ← تصدّر للناقل. والآن أزرار هذه الصفحة:'}</p>
      ${rows}
      ${link ? `<div class="note" style="margin-top:14px">${fr ? 'Votre page de commande (à mettre dans votre bio) :' : 'رابط صفحة طلب متجرك (ضعه في البايو):'}<br><span dir="ltr" style="word-break:break-all">${esc(link)}</span></div>` : ''}`;
    document.getElementById('botReplay').textContent = fr ? 'Revoir la visite' : 'إعادة الجولة من الأول';
    document.getElementById('botFabLabel').textContent = fr ? 'Explique-moi' : 'اشرح لي';
    openModal('botModal');
  }

  /* ---------- الحساب: المتاجر، الأعضاء، الجلسات، سجل العمليات، التصدير والحذف ---------- */
  const PERM_OPTS = [
    ['orders:write','تعديل الطلبات'],
    ['orders:delete','حذف الطلبات'],
    ['settings:write','تعديل الإعدادات'],
    ['audit:read','سجل العمليات']
  ];
  function permBoxes(prefix, effective){
    return PERM_OPTS.map(([k, label]) =>
      `<label class="acc-perm"><input type="checkbox" data-perm="${k}" ${effective?.[k] ? 'checked' : ''}/> ${label}</label>`).join('');
  }
  function readPermBoxes(scope){
    const out = {};
    scope.querySelectorAll('input[data-perm]').forEach(cb => { out[cb.dataset.perm] = !!cb.checked; });
    return out;
  }
  async function openAccount(){
    openModal('accountModal');
    document.getElementById('accWho').textContent = sync.user ? (sync.user.email || sync.user.phone || '') : '';
    const body = document.getElementById('accBody');
    body.innerHTML = '<p class="muted">جارٍ تحميل بيانات الحساب...</p>';
    try{
      const [wsR, memR, logR, sessR, meR, secR] = await Promise.all([
        apiFetch('/api/workspaces'),
        apiFetch(`/api/workspaces/${sync.workspaceId}/members`),
        apiFetch('/api/audit'),
        apiFetch('/api/auth/sessions'),
        apiFetch('/api/auth/me'),
        apiFetch('/api/auth/2fa')
      ]);
      if(!wsR.ok) throw new Error('تعذّر تحميل المتاجر');
      if(meR.ok) sync.user = meR.data.user;
      sync.workspaces = wsR.data.workspaces || [];
      const rows = sync.workspaces.map(w => `<div class="acc-row"><span><strong>${esc(w.name)}</strong> · ${w.role === 'owner' ? 'مالك' : w.role === 'staff' ? 'موظف' : 'قراءة فقط'}${w.id === sync.workspaceId ? ' · <b>الحالي</b>' : ''}</span>${w.id !== sync.workspaceId ? `<button class="btn btn-soft btn-sm" data-switch-ws="${w.id}">التبديل</button>` : ''}</div>`).join('');
      const membersBlock = sync.role === 'owner' && memR.ok ? `<div class="acc-block"><h3>أعضاء المتجر الحالي</h3>
        ${(memR.data.members || []).map(m => {
          const eff = m.role === 'owner' ? { 'orders:write':true,'orders:delete':true,'settings:write':true,'audit:read':true }
            : m.role === 'readonly' ? {}
            : { 'orders:write':true,'orders:delete':false,'settings:write':true,'audit:read':false, ...(m.permissions || {}) };
          return `<div class="acc-member" data-member-card="${m.id}">
            <div class="acc-row"><span>${esc(m.email || m.phone_norm || m.id)}</span>
              <select data-member-role="${m.id}" class="acc-role">
                <option value="owner" ${m.role==='owner'?'selected':''}>مالك</option>
                <option value="staff" ${m.role==='staff'?'selected':''}>موظف</option>
                <option value="readonly" ${m.role==='readonly'?'selected':''}>قراءة فقط</option>
              </select>
              ${m.role !== 'owner' ? `<button class="btn btn-ghost btn-sm" data-remove-member="${m.id}">إزالة</button>` : ''}
            </div>
            ${m.role !== 'owner' ? `<div class="acc-perms" data-member-perms="${m.id}">${permBoxes('m-'+m.id, eff)}</div>
              <div class="acc-inline"><button class="btn btn-soft btn-sm" data-save-member="${m.id}">حفظ الصلاحيات</button></div>` : ''}
          </div>`;
        }).join('')}
        <form id="accAddMember" class="acc-inline">
          <input id="accMemberId" required placeholder="بريد العضو أو هاتفه (مسجّل مسبقاً)" />
          <select id="accMemberRole"><option value="staff">موظف</option><option value="readonly">قراءة فقط</option><option value="owner">مالك</option></select>
          <button class="btn btn-soft btn-sm" type="submit">إضافة</button>
        </form>
        <div id="accMemberPerms" class="acc-perms">${permBoxes('add', { 'orders:write':true,'settings:write':true })}</div>
      </div>` : '';
      const sessBlock = sessR.ok ? `<div class="acc-block"><h3>الجلسات النشطة</h3>
        ${(sessR.data.sessions || []).map(s => `<div class="acc-row"><span>${esc(String(s.device_label || 'جهاز').slice(0,70))} · ${esc(String(s.created_at || '').slice(0,16).replace('T',' '))}${s.id === sessR.data.currentSessionId ? ' · <b>هذا الجهاز</b>' : ''}</span>
          ${s.id === sessR.data.currentSessionId ? '' : `<button class="btn btn-ghost btn-sm" data-revoke-session="${s.id}">إنهاء</button>`}</div>`).join('')}
        <div class="acc-inline"><button class="btn btn-ghost btn-sm" id="btnRevokeAll">إنهاء كل الجلسات</button></div>
      </div>` : '';
      const logsBlock = logR.ok ? `<div class="acc-block"><h3>سجل العمليات (آخر 20)</h3><div class="acc-logs">
        ${(logR.data.logs || []).slice(0,20).map(l => `<div>${esc(String(l.created_at || '').slice(0,19).replace('T',' '))} · ${esc(l.action)}${l.target_id ? ' · ' + esc(l.target_id) : ''}</div>`).join('') || '<p class="muted">لا توجد عمليات بعد</p>'}
      </div></div>` : '';
      const effMe = meR.ok ? (meR.data.permissions || {}) : {};
      const permLine = PERM_OPTS.filter(([k]) => effMe[k]).map(([,l]) => l).join(' · ') || 'قراءة فقط';
      const sec = secR.ok ? secR.data.security : { enabled: false, recoveryCodesRemaining: 0 };
      const securityBlock = `<div class="acc-block" id="acc2faBox"><h3>التحقق بخطوتين</h3>
        ${sec.enabled ? `<p class="muted">مفعّل · بقي ${sec.recoveryCodesRemaining} رمز استرداد. أدخل كلمة المرور ورمز المصادقة لإيقافه.</p>
          <form id="acc2faDisable" class="acc-inline"><input name="password" type="password" required autocomplete="current-password" placeholder="كلمة المرور"/><input name="code" required autocomplete="one-time-code" placeholder="رمز التطبيق أو رمز استرداد"/><button class="btn btn-danger btn-sm">إيقاف التحقق</button></form>`
          : `<p class="muted">أضف رمزاً من تطبيق مصادقة عند تسجيل الدخول. احفظ رموز الاسترداد بمكان آمن؛ كل رمز يستخدم مرة واحدة.</p><form id="acc2faStart" class="acc-inline"><input name="password" type="password" required autocomplete="current-password" placeholder="كلمة المرور للتأكيد"/><button class="btn btn-soft btn-sm">إعداد التحقق بخطوتين</button></form>`}
      </div>`;
      body.innerHTML = `
        <div class="acc-block"><h3>${sync.role === 'owner' ? 'متاجرك' : 'المتاجر المتاحة لحسابك'}</h3>${rows}
          ${sync.role === 'owner' ? '<form id="accCreateWs" class="acc-inline"><input id="accWsName" required placeholder="اسم متجر جديد" /><button class="btn btn-soft btn-sm" type="submit">إنشاء متجر</button></form>' : ''}
        </div>
        ${securityBlock}${membersBlock}${sessBlock}${logsBlock}
        <div class="acc-block"><h3>بياناتك وصلاحياتك</h3>
          <p class="muted" style="margin:0 0 8px">${sync.role === 'owner' ? 'مالك المتجر · كل الصلاحيات' : esc(permLine)}</p>
          <div class="acc-inline">
            ${sync.role === 'owner' ? '<button class="btn btn-soft btn-sm" id="btnAccExport">تصدير بيانات المتاجر (JSON)</button>' : ''}
            <button class="btn btn-ghost btn-sm" id="btnAccLogout">تسجيل الخروج</button>
          </div>
          <form id="accPasswordChange" class="acc-inline" style="margin-top:14px">
            <input name="currentPassword" type="password" required autocomplete="current-password" placeholder="كلمة المرور الحالية" />
            <input name="newPassword" type="password" required minlength="12" autocomplete="new-password" placeholder="كلمة مرور جديدة (12 محرفاً على الأقل)" />
            <button class="btn btn-soft btn-sm" type="submit">تغيير كلمة المرور</button>
          </form>
          <form id="accDeleteForm" class="acc-inline" style="margin-top:14px">
            <input id="accDelPass" type="password" required placeholder="كلمة المرور لتأكيد حذف الحساب" />
            <button class="btn btn-ghost btn-sm" type="submit" style="color:var(--bad,#B03A2E)">حذف الحساب وكل بياناته</button>
          </form>
        </div>`;
      bindAccountEvents();
    }catch(err){
      body.innerHTML = `<p class="auth-error">${esc(err.message)}</p>`;
    }
  }
  function bindAccountEvents(){
    $('#acc2faStart')?.addEventListener('submit', async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget);
      const button = e.currentTarget.querySelector('button'); button.disabled = true;
      const r = await apiFetch('/api/auth/2fa/setup', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ password:fd.get('password') }) });
      const box = $('#acc2faBox');
      if(!r.ok) { toast(r.data?.error || 'تعذّر إعداد التحقق'); button.disabled = false; return; }
      box.innerHTML = `<h3>أكمل إعداد تطبيق المصادقة</h3><p class="muted">أضف حساباً يدوياً في تطبيقك باستخدام هذا المفتاح، ثم أدخل الرمز الظاهر فيه.</p><code class="acc-secret" dir="ltr">${esc(r.data.secret)}</code><details><summary>رابط إعداد متوافق</summary><code class="acc-secret" dir="ltr">${esc(r.data.otpauthUrl)}</code></details><form id="acc2faVerify" class="acc-inline"><input name="code" required inputmode="numeric" autocomplete="one-time-code" placeholder="رمز من 6 أرقام"/><button class="btn btn-primary btn-sm">تحقق وفعّل</button></form>`;
      $('#acc2faVerify')?.addEventListener('submit', async ev => {
        ev.preventDefault(); const code = new FormData(ev.currentTarget).get('code');
        const verified = await apiFetch('/api/auth/2fa/verify', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ code }) });
        if(!verified.ok) { toast(verified.data?.error || 'الرمز غير صحيح'); return; }
        box.innerHTML = `<h3>احفظ رموز استرداد الحساب</h3><p class="muted">كل رمز يعمل مرة واحدة. احفظها الآن؛ لن تظهر كاملة مرة أخرى.</p><div class="acc-recovery" dir="ltr">${verified.data.recoveryCodes.map(code => `<code>${esc(code)}</code>`).join('')}</div><button class="btn btn-primary btn-sm" data-2fa-finish>حفظت الرموز</button>`;
        $('[data-2fa-finish]')?.addEventListener('click', () => showAuthGate('تم تفعيل التحقق. سجّل الدخول بكلمة المرور والرمز الجديد.'));
      });
    });
    $('#acc2faDisable')?.addEventListener('submit', async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget);
      const r = await apiFetch('/api/auth/2fa/disable', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ password:fd.get('password'), code:fd.get('code') }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر إيقاف التحقق');
      showAuthGate('تم إيقاف التحقق وإنهاء الجلسات الأخرى. سجّل الدخول من جديد.');
    });
    $('#accPasswordChange')?.addEventListener('submit', async e => {
      e.preventDefault(); const fd = new FormData(e.currentTarget);
      const r = await apiFetch('/api/auth/password/change', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ currentPassword:fd.get('currentPassword'), newPassword:fd.get('newPassword') }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر تغيير كلمة المرور');
      showAuthGate('تغيّرت كلمة المرور وانتهت الجلسات. سجّل الدخول بالكلمة الجديدة.');
    });
    document.querySelectorAll('[data-switch-ws]').forEach(b => b.addEventListener('click', () => {
      sync.wsOverride = b.dataset.switchWs;
      closeModal('accountModal');
      initSync();
      toast('تم التبديل إلى المتجر');
    }));
    $('#accCreateWs')?.addEventListener('submit', async e => {
      e.preventDefault();
      const r = await apiFetch('/api/workspaces', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name: $('#accWsName').value.trim() }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر إنشاء المتجر');
      sync.wsOverride = r.data.workspace.id;
      closeModal('accountModal');
      await initSync();
      toast('تم إنشاء المتجر');
    });
    $('#accAddMember')?.addEventListener('submit', async e => {
      e.preventDefault();
      const role = $('#accMemberRole').value;
      const r = await apiFetch(`/api/workspaces/${sync.workspaceId}/members`, { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ identifier: $('#accMemberId').value.trim(), role,
          permissions: role === 'staff' ? readPermBoxes($('#accMemberPerms')) : {} }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر إضافة العضو');
      toast('تمت إضافة العضو'); openAccount();
    });
    document.querySelectorAll('[data-save-member]').forEach(b => b.addEventListener('click', async () => {
      const uid = b.dataset.saveMember;
      const role = document.querySelector(`[data-member-role="${uid}"]`)?.value;
      const perms = readPermBoxes(document.querySelector(`[data-member-perms="${uid}"]`));
      const r = await apiFetch(`/api/workspaces/${sync.workspaceId}/members`, { method:'PATCH', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ userId: uid, role, permissions: perms }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر حفظ الصلاحيات');
      toast('تم حفظ صلاحيات العضو'); openAccount();
    }));
    document.querySelectorAll('[data-revoke-session]').forEach(b => b.addEventListener('click', async () => {
      const r = await apiFetch('/api/auth/sessions/revoke', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ sessionId: b.dataset.revokeSession }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر إنهاء الجلسة');
      toast('تم إنهاء الجلسة'); openAccount();
    }));
    $('#btnRevokeAll')?.addEventListener('click', async () => {
      if(!confirm('سيُنهى كل الجلسات النشطة لحسابك، بما فيها هذا الجهاز. متابعة؟')) return;
      const r = await apiFetch('/api/auth/sessions/revoke', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ all: true }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر إنهاء الجلسات');
      try{ localStorage.removeItem(KEY); }catch(_){}
      sync.wsOverride = '';
      showAuthGate('تم إنهاء كل الجلسات؛ سجّل الدخول مجدداً');
    });
    document.querySelectorAll('[data-remove-member]').forEach(b => b.addEventListener('click', async () => {
      if(!confirm('إزالة هذا العضو من المتجر؟')) return;
      const r = await apiFetch(`/api/workspaces/${sync.workspaceId}/members`, { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ userId: b.dataset.removeMember }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّرت الإزالة');
      toast('تمت الإزالة'); openAccount();
    }));
    $('#btnAccExport')?.addEventListener('click', async () => {
      const r = await apiFetch('/api/account/export');
      if(!r.ok) return toast('تعذّر التصدير');
      download(`حارس-الطلبات-حسابي-${isoDay(new Date())}.json`, JSON.stringify(r.data, null, 2), 'application/json');
      toast('تم تنزيل نسخة حسابك');
    });
    $('#btnAccLogout')?.addEventListener('click', async () => {
      await apiFetch('/api/auth/logout', { method:'POST', headers:{'Content-Type':'application/json'}, body:'{}' }).catch(()=>{});
      try{ localStorage.removeItem(KEY); }catch(_){}
      sync.wsOverride = '';
      showAuthGate();
    });
    $('#accDeleteForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if(!confirm('سيُحذف حسابك وكل متاجرك وطلباتك نهائياً. متابعة؟')) return;
      const r = await apiFetch('/api/account/delete', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: $('#accDelPass').value }) });
      if(!r.ok) return toast(r.data?.error || 'تعذّر الحذف');
      try{ localStorage.removeItem(KEY); }catch(_){}
      showAuthGate('تم حذف الحساب وكل بياناته نهائياً');
    });
  }

  /* ---------- التهيئة العامة ---------- */
  document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => {
    ui.view = b.dataset.view; render(); document.body.classList.remove('nav-open');
  }));
  document.getElementById('btnNewOrderSide').addEventListener('click', () => { openOrderModal(); document.body.classList.remove('nav-open'); });
  document.getElementById('btnNewOrderTop').addEventListener('click', () => openOrderModal());
  document.getElementById('btnLang').addEventListener('click', () => { state.lang = state.lang === 'fr' ? 'ar' : 'fr'; save(); render(); });
  try { document.body.dataset.theme = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch (_) { document.body.dataset.theme = 'light'; }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', document.body.dataset.theme === 'dark' ? '#101A18' : '#F3F7F6');
  document.getElementById('btnTheme').addEventListener('click', () => {
    document.body.dataset.theme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, document.body.dataset.theme); } catch (_) {}
    const isDark = document.body.dataset.theme === 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#101A18' : '#F3F7F6');
    const label = isDark ? (state.lang === 'fr' ? 'Activer le thème clair' : 'تفعيل الوضع الفاتح') : (state.lang === 'fr' ? 'Activer le thème sombre' : 'تفعيل الوضع الداكن');
    const button = document.getElementById('btnTheme');
    button.setAttribute('aria-label', label); button.title = label;
    button.innerHTML = `<svg class="ic"><use href="#i-${isDark ? 'sun' : 'moon'}"/></svg>`;
  });
  document.getElementById('btnMenu').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  document.getElementById('backdrop').addEventListener('click', () => document.body.classList.remove('nav-open'));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));
  document.querySelectorAll('.modal-wrap').forEach(m => m.addEventListener('click', e => { if(e.target === m) closeModal(m.id); }));
  document.getElementById('orderForm').addEventListener('submit', submitOrderForm);
  document.getElementById('btnSaveOrder').addEventListener('click', e => {
    const f = document.getElementById('orderForm');
    if(!f.reportValidity()) return;
    submitOrderForm(e);
  });
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ document.querySelectorAll('.modal-wrap.open').forEach(m=>closeModal(m.id)); document.body.classList.remove('nav-open'); }
    if((e.key==='n'||e.key==='N') && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName) && !document.querySelector('.modal-wrap.open')){
      e.preventDefault(); openOrderModal();
    }
  });

  document.getElementById('authForm').addEventListener('submit', submitAuth);
  document.querySelectorAll('[data-authmode]').forEach(b => b.addEventListener('click', () => setAuthMode(b.dataset.authmode)));
  document.getElementById('btnAccount').addEventListener('click', openAccount);

  document.getElementById('btnPasteSample').addEventListener('click', () => {
    document.getElementById('pasteInput').value = PASTE_SAMPLE;
    renderPastePreview();
  });
  document.getElementById('btnParsePaste').addEventListener('click', renderPastePreview);
  document.getElementById('trackInput').addEventListener('input', renderTrackPreview);
  document.getElementById('btnSaveTrack').addEventListener('click', saveTracking);
  document.getElementById('btnCopyTrack').addEventListener('click', async () => {
    const txt = document.getElementById('trackPreview').textContent;
    try{ await navigator.clipboard.writeText(txt); toast('تم نسخ الرسالة'); }
    catch(_){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('تم نسخ الرسالة'); }
  });
  document.getElementById('btnPrintBatch').addEventListener('click', () => window.print());
  document.getElementById('btnStartGo').addEventListener('click', commitStart);
  document.getElementById('tourClose')?.addEventListener('click', finishTour);
  document.getElementById('tourSkip')?.addEventListener('click', finishTour);
  document.getElementById('tourBack')?.addEventListener('click', () => { if(tourIdx > 0){ tourIdx--; renderTourStep(); } });
  document.getElementById('tourNext')?.addEventListener('click', () => {
    if(tourIdx >= TOUR_STEPS.length - 1) finishTour();
    else { tourIdx++; renderTourStep(); }
  });
  document.getElementById('botFab')?.addEventListener('click', openBot);
  document.getElementById('botReplay')?.addEventListener('click', () => { closeModal('botModal'); startTour(); });

  // مزامنة حقل أجرة التوصيل عند تغيير الناقل/الولاية/النوع في نموذج الطلب
  document.getElementById('orderForm').addEventListener('change', e => {
    if(['carrierSelect','wilayaSelect'].includes(e.target.id) || e.target.name==='shipType'){
      const f = document.getElementById('orderForm');
      f.elements.shipFee.value = suggestedFee(f.elements.carrier.value, f.elements.wilaya.value, f.elements.shipType.value, state.settings);
    }
  });

  if(!state.lang) state.lang = 'ar';
  initSync();
})();
