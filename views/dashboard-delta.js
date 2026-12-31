/* HARES M3 — دلتا لوحة التاجر: تُحمَّل بعد حزمة التطبيق دون تعديل app.js أو HTML */
(() => {
  const VIEW = 'hares-store';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n || 0).toLocaleString(document.documentElement.lang === 'fr' ? 'fr-DZ' : 'ar-DZ') + (document.documentElement.lang === 'fr' ? ' DA' : ' دج');
  const PRESETS = [
    { name: 'ملابس', theme: { '--color-primary': '#1F5D50', '--color-accent': '#D7B98E', '--color-background': '#FAF8F3' } },
    { name: 'إلكترونيات', theme: { '--color-primary': '#243B53', '--color-accent': '#31A6A0', '--color-background': '#F5F7FA' } },
    { name: 'تجميل', theme: { '--color-primary': '#704C66', '--color-accent': '#DDA7B7', '--color-background': '#FCF8FA' } }
  ];
  const TEMPLATES = [
    ['editorial-quiet', 'تحريري هادئ', 'أساسي مجاني · واجهة متوازنة وهوية كلاسيكية هادئة'],
    ['catalog-clear', 'كتالوج واضح', 'أساسي مجاني · عرض عملي لمتاجر المنتجات المتنوعة'],
    ['modern-pro', 'متجر احترافي', 'أساسي مجاني · تصميم نظيف مناسب لبداية النشاط'],
    ['boutique-atelier', 'بوتيك أتيليه', 'أزياء فاخرة وبوتيك بصورة تحريرية راقية'],
    ['fashion-runway', 'مدرج الموضة', 'ملابس عصرية وشبابية ومجموعات موسمية'],
    ['beauty-studio', 'استوديو الجمال', 'عطور ومستحضرات عناية وتجميل'],
    ['tech-slate', 'تقنية داكنة', 'إلكترونيات وإكسسوارات تقنية'],
    ['artisan-pantry', 'دار الحرف', 'حرف يدوية وأطعمة ومنتجات محلية'],
    ['heritage-luxe', 'دار الإرث', 'ساعات وعطور وملابس بطابع Old Money'],
    ['electro-circuit', 'دائرة كهربائية', 'أجهزة كهربائية وإلكترونية بتفاصيل صناعية'],
    ['digital-workspace', 'مساحة رقمية', 'حواسيب وبرمجيات ومنتجات رقمية'],
    ['playroom-kids', 'عالم الصغار', 'ألعاب أطفال وهدايا وملابس للصغار']
  ];
  const TEMPLATE_PALETTES = {
    'editorial-quiet': { primary: '#354b41', accent: '#c5aa82', background: '#f6f2e9', surface: '#fffdf8', text: '#242b27', muted: '#58635b', border: '#ded7c8' },
    'boutique-atelier': { primary: '#713d32', accent: '#d8aa83', background: '#f4ece3', surface: '#fffaf4', text: '#30231f', muted: '#705c52', border: '#e3d3c4' },
    'catalog-clear': { primary: '#224b70', accent: '#b6d3e3', background: '#f1f5f8', surface: '#ffffff', text: '#192b3c', muted: '#526477', border: '#d5dfe7' },
    'fashion-runway': { primary: '#242220', accent: '#bfa58e', background: '#f5f1ec', surface: '#fffdf9', text: '#242220', muted: '#625b55', border: '#ded6ce' },
    'beauty-studio': { primary: '#784659', accent: '#e5b9c7', background: '#fbf0f3', surface: '#fff9fa', text: '#38252e', muted: '#705764', border: '#e9d3dc' },
    'tech-slate': { primary: '#76e4d0', accent: '#8aaaff', background: '#111923', surface: '#1d2936', text: '#f0f5fa', muted: '#b4c5d5', border: '#344556' },
    'artisan-pantry': { primary: '#8a4b2d', accent: '#d9b771', background: '#f5edda', surface: '#fff9eb', text: '#352b20', muted: '#6c5a47', border: '#dfd0b5' },
    'heritage-luxe': { primary: '#d9b77b', accent: '#a87b49', background: '#241820', surface: '#35242e', text: '#f7eddd', muted: '#d1bcb0', border: '#664b53' },
    'modern-pro': { primary: '#146b62', accent: '#c1dfd4', background: '#f1f5f3', surface: '#ffffff', text: '#182c29', muted: '#4f635e', border: '#d2ded9' },
    'electro-circuit': { primary: '#ffb629', accent: '#f7d578', background: '#191c20', surface: '#262b31', text: '#f4f3ec', muted: '#b9bec4', border: '#434951' },
    'digital-workspace': { primary: '#635bdb', accent: '#b9b5ff', background: '#f1f0ff', surface: '#ffffff', text: '#242247', muted: '#555575', border: '#d8d6f1' },
    'playroom-kids': { primary: '#e4775c', accent: '#ffd398', background: '#fff7ed', surface: '#fffdf8', text: '#382e43', muted: '#6f6476', border: '#eadccd' }
  };
  const TEMPLATE_GROUPS = {
    'editorial-quiet':'general', 'boutique-atelier':'luxury', 'catalog-clear':'general',
    'fashion-runway':'fashion', 'beauty-studio':'beauty', 'tech-slate':'tech', 'artisan-pantry':'artisan',
    'heritage-luxe':'luxury', 'modern-pro':'business', 'electro-circuit':'electrical', 'digital-workspace':'digital', 'playroom-kids':'kids'
  };
  const GROUP_LABELS = {
    general:'عام', fashion:'أزياء', beauty:'جمال', tech:'تقنية', artisan:'حرف وأطعمة',
    luxury:'فخامة كلاسيكية', business:'أعمال', electrical:'كهربائيات', digital:'حواسيب وبرمجيات', kids:'أطفال'
  };
  const DESIGN_FIELDS = [
    ['density', 'المسافات', [['auto','افتراضي'],['comfortable','مريحة'],['compact','مضغوطة'],['spacious','واسعة']]],
    ['imageRatio', 'نسبة الصور', [['auto','افتراضي'],['portrait','طولية'],['square','مربعة'],['landscape','عرضية']]],
    ['corners', 'زوايا البطاقات', [['auto','افتراضي'],['soft','ناعمة'],['round','دائرية'],['square','مستقيمة']]],
    ['width', 'عرض الصفحة', [['auto','افتراضي'],['standard','قياسي'],['wide','واسع'],['narrow','ضيق']]],
    ['hero', 'تخطيط الغلاف', [['auto','افتراضي'],['split','جانبي'],['center','وسطي']]],
    ['typography', 'نمط الخط', [['auto','افتراضي'],['modern','حديث'],['classic','تقليدي']]],
    ['scale', 'حجم العناوين', [['auto','افتراضي'],['small','صغير'],['large','كبير']]],
    ['columns', 'أعمدة الكمبيوتر', [['auto','افتراضي'],['3','3'],['4','4'],['5','5'],['6','6']]],
    ['mobileColumns', 'أعمدة الهاتف', [['auto','افتراضي'],['1','1'],['2','2']]],
    ['coverPosition', 'موضع صورة الغلاف', [['auto','افتراضي'],['top','أعلى'],['bottom','أسفل'],['left','يسار'],['right','يمين'],['center','وسط']]],
    ['cardStyle', 'مظهر البطاقات', [['auto','افتراضي'],['flat','مسطح'],['bordered','بحدود'],['elevated','بارز']]],
    ['motion', 'الحركة', [['auto','افتراضي'],['subtle','هادئة'],['expressive','حيوية'],['off','إيقاف']]],
    ['glass', 'التأثير الزجاجي', [['auto','افتراضي'],['on','تشغيل'],['off','إيقاف']]],
    ['heroSize', 'حجم الغلاف', [['auto','افتراضي'],['compact','مضغوط'],['standard','قياسي'],['immersive','واسع']]],
    ['buttonStyle', 'شكل الأزرار', [['auto','افتراضي'],['square','مربع'],['rounded','ناعم'],['pill','دائري']]],
    ['imageFit', 'ملاءمة الصور', [['auto','افتراضي'],['cover','ملء الإطار'],['contain','إظهار الصورة كاملة']]]
  ];
  const DIMENSION_FIELDS = [
    ['radiusPx','نصف قطر البطاقات',0,32], ['gapPx','فاصل المنتجات',6,40],
    ['sectionPx','مسافة الأقسام',16,96], ['titlePx','أقصى حجم للعنوان',28,112],
    ['heroPx','ارتفاع الغلاف',180,820]
  ];
  const SECTION_LABELS = { announcement: 'شريط الإعلان', hero: 'الغلاف', categories: 'التصنيفات', featured: 'المختارات', products: 'المنتجات' };
  const ST = { active: false, tab: 'identity', store: null, templateAccess: null, categories: [], products: [], moves: [], orders: [], agents: [], queue: null, connections: null, designVersions: [], storeReports: [], attribution: [], analytics: null, expenses: [], campaigns: [], discounts: [], subscription: null, campaign: '', msg: '', tone: '', loading: false };
  const TABS = [
    ['identity', 'الهوية والقالب'], ['categories', 'التصنيفات'], ['products', 'المنتجات'],
    ['inventory', 'المخزون'], ['orders', 'الطلبات'], ['connections', 'ربط الخدمات'], ['growth', 'الروابط والمصادر'], ['reports', 'التقارير والمصاريف'], ['subscription', 'الاشتراك والباقات']
  ];
  const FR = {
    'ربط الخدمات': 'Connexions', 'عنوان المنصة': 'Adresse de la plateforme', 'الدومين الخاص': 'Domaine personnalisé',
    'شركة التوصيل': 'Transporteur', 'طلب الربط': 'Demander la connexion', 'طلب معلق للتهيئة': 'Demande en attente de configuration',
    'إلغاء الطلب': 'Annuler la demande', 'لم يطلب الربط': 'Aucune demande',
    'طلبات الربط محفوظة لهذا المتجر. التفعيل الخارجي غير متاح بعد.': 'Les demandes sont propres à cette boutique. L’activation externe n’est pas encore disponible.',
    'معرف API': 'Identifiant API', 'رمز API': 'Jeton API', 'حفظ بيانات الحساب': 'Enregistrer les identifiants',
    'البيانات محفوظة ومشفرة، ولم يتم التحقق من الحساب بعد.': 'Identifiants enregistrés et chiffrés. Le compte n’a pas encore été vérifié.',
    'نسخ التصميم السابقة': 'Versions précédentes du design', 'استعادة هذه النسخة': 'Restaurer cette version',
    'عنوان صفحة الحملة': 'Titre de la page de campagne', 'نص تعريفي قصير': 'Texte de présentation',
    'منتج لإبرازه': 'Produit à mettre en avant', 'فتح صفحة الحملة': 'Ouvrir la page de campagne',
    'حملة مرتبطة': 'Campagne associée', 'تكلفة الحملة المسجلة': 'Coût de campagne enregistré',
    'تكلفة الطلب المسلّم': 'Coût par commande livrée', 'الصافي التقديري للحملة': 'Net estimé de la campagne',
    'ملخص متابعة الطلبات': 'Résumé du suivi', 'جاهزة للتجهيز': 'Prêtes à préparer',
    'قيد التوصيل': 'En livraison', 'تم التسليم': 'Livrées', 'مرتجعة': 'Retournées',
    'متابعات متأخرة': 'Suivis en retard', 'توزيع الطلبات': 'Répartition des commandes',
    'مسؤول المتابعة': 'Responsable du suivi', 'غير معيّن': 'Non attribué',
    'طلبات هذا الهاتف خلال 24 ساعة': 'Commandes de ce numéro sur 24 h',
    'سجل الهاتف': 'Historique du numéro', 'العنوان غير مكتمل': 'Adresse incomplète',
    'مطابقة تحصيل الشحنة': 'Rapprochement du colis', 'المبلغ المحصل': 'Montant encaissé',
    'رسوم التوصيل الفعلية': 'Frais réels de livraison', 'صافي التحصيل': 'Net encaissé',
    'الفرق عن المتوقع': 'Écart prévu', 'حفظ المطابقة': 'Enregistrer le rapprochement',
    'إدخال واستيراد الطلبات': 'Saisie et import des commandes', 'معاينة الطلبات': 'Prévisualiser',
    'تأكيد الاستيراد': 'Confirmer l’import', 'صيغة كل سطر': 'Format de chaque ligne',
    'الاسم | الهاتف | الولاية | البلدية | الكمية': 'Nom | Téléphone | Wilaya | Commune | Quantité',
    'المنتج': 'Produit', 'خيار المنتج': 'Variante', 'المخزون الأساسي': 'Stock de base',
    'متابعة التأكيد': 'Suivi de confirmation', 'فتح واتساب': 'Ouvrir WhatsApp', 'رسالة العميل': 'Message au client',
    'نتيجة التواصل': 'Résultat du contact', 'تم التواصل': 'Contacté', 'لم يرد': 'Sans réponse', 'أكد العميل': 'Confirmé',
    'تراجع العميل': 'Annulé par le client', 'جدولة متابعة': 'Planifier un suivi', 'الموظف المسؤول': 'Responsable',
    'غير مسند': 'Non attribué', 'موعد المتابعة': 'Date du suivi', 'ملاحظة التواصل': 'Note de contact',
    'تسجيل المتابعة': 'Enregistrer le suivi', 'عرض المزيد': 'Afficher plus',
    'كل الطلبات': 'Toutes les commandes', 'بانتظار التأكيد': 'En attente de confirmation',
    'متابعة مستحقة': 'Suivi à effectuer',
    'عنوان محركات البحث': 'Titre pour les moteurs de recherche', 'وصف محركات البحث': 'Description pour les moteurs de recherche',
    'اترك الرابط فارغاً لتوليده تلقائياً': 'Laissez vide pour générer le lien automatiquement',
    'الاشتراك والباقات': 'Abonnement et forfaits', 'الباقة الحالية': 'Forfait actuel', 'الباقات': 'Forfaits',
    'طلب تغيير الباقة': 'Demander un changement', 'طلب معلق': 'Demande en attente', 'سجل الدفعات': 'Historique des paiements',
    'طلب التجديد': 'Demander le renouvellement',
    'الطلبات الشهرية': 'Commandes mensuelles', 'حد المنتجات': 'Limite de produits', 'المنتجات المستخدمة': 'Produits utilisés',
    'نهاية الفترة': 'Fin de période', 'الميزة غير متاحة في الباقة الحالية': 'Fonction indisponible avec ce forfait',
    'تم إرسال طلب تغيير الباقة': 'Demande envoyée', 'بلا حد': 'Sans limite',
    'حفظ حملة': 'Enregistrer une campagne', 'حفظ': 'Enregistrer', 'أكواد الخصم': 'Codes de réduction',
    'رمز الخصم': 'Code de réduction', 'نوع الخصم': 'Type de réduction', 'نسبة مئوية': 'Pourcentage',
    'مبلغ ثابت': 'Montant fixe', 'قيمة الخصم': 'Valeur', 'الحد الأدنى للسلة': 'Panier minimum',
    'الحد الأقصى للاستخدام': 'Utilisations maximales', 'بداية الخصم': 'Début', 'نهاية الخصم': 'Fin',
    'إنشاء رمز': 'Créer le code', 'تعطيل': 'Désactiver', 'تفعيل': 'Activer',
    'أداء الحملات': 'Performance des campagnes', 'المبيعات حسب اليوم': 'Ventes par jour',
    'الكمية المسلّمة': 'Quantité livrée', 'القيمة المسلّمة': 'Valeur livrée',
    'أداء أكواد الخصم': 'Performance des codes', 'الزيارات المسجلة': 'Visites enregistrées',
    'الاستخدامات': 'Utilisations', 'قيمة الخصم الإجمالية': 'Réductions totales',
    'متجري': 'Ma boutique', 'متجري · HARES': 'Ma boutique · HARES',
    'إدارة هوية المتجر والمنتجات والمخزون': 'Gérer l’identité, les produits et le stock',
    'الهوية والقالب': 'Identité et modèle', 'التصنيفات': 'Catégories', 'المنتجات': 'Produits',
    'المخزون': 'Stock', 'الطلبات': 'Commandes', 'الروابط والمصادر': 'Liens et sources',
    'التقارير والمصاريف': 'Rapports et dépenses', 'الهوية والمنتجات والمخزون محكومة من الخادم، ولا تُكتب عبر /api/state': 'Identité, produits et stock gérés par le serveur.',
    'معاينة المتجر ↗': 'Aperçu de la boutique ↗', 'هوية المتجر': 'Identité de la boutique',
    'اسم المتجر *': 'Nom de la boutique *', 'الرابط المختصر (slug) *': 'Lien court (slug) *',
    'وصف قصير': 'Description courte', 'رابط الشعار': 'URL du logo', 'رابط الغلاف': 'URL de couverture',
    'هاتف التواصل': 'Téléphone de contact', 'نشر المتجر للزبائن': 'Publier la boutique', 'حفظ الهوية': 'Enregistrer l’identité',
    'ألوان القالب «تحريري هادئ»': 'Couleurs du modèle « Éditorial calme »', 'ملابس': 'Vêtements',
    'إلكترونيات': 'Électronique', 'تجميل': 'Beauté', 'اللون الأساسي': 'Couleur principale',
    'اللون المميّز': 'Couleur d’accent', 'الخلفية': 'Arrière-plan', 'معاينة الزر:': 'Aperçu du bouton :',
    'أضف إلى السلة': 'Ajouter au panier', 'يُصحَّح لون نص الزر تلقائياً لضمان القراءة؛ ألوان الحالة ثابتة.': 'La couleur du texte du bouton est ajustée pour rester lisible. Les couleurs des statuts restent fixes.',
    'تباين الزر': 'Contraste du bouton', 'النص': 'Texte', 'الثانوي': 'Secondaire', 'حفظ الألوان': 'Enregistrer les couleurs',
    'أقسام الصفحة': 'Sections de la page', 'حفظ الأقسام': 'Enregistrer les sections',
    'إخفاء announcement': 'Masquer l’annonce', 'إخفاء hero': 'Masquer la bannière',
    'إخفاء categories': 'Masquer les catégories', 'إخفاء featured': 'Masquer la sélection',
    'إخفاء products': 'Masquer les produits',
    'تصميم المتجر': 'Design de la boutique', 'تحريري هادئ': 'Éditorial calme',
    'ألوان المتجر': 'Couleurs de la boutique',
    'بوتيك أنيق': 'Boutique élégante', 'كتالوج عملي': 'Catalogue pratique',
    'مدرج الموضة': 'Défilé mode', 'استوديو الجمال': 'Studio beauté', 'تقنية داكنة': 'Tech ardoise', 'دار الحرف': 'Maison artisanale',
    'صور طولية وعناوين جريئة للمجموعات': 'Images verticales et titres affirmés',
    'مساحات ناعمة وصور بإطار مقوس': 'Espaces doux et cadres arqués',
    'شبكة دقيقة وبطاقات منتجات مضغوطة': 'Grille précise et cartes compactes',
    'ألوان ترابية وتوزيع عضوي للمنتجات': 'Tons naturels et composition organique',
    'عرض متوازن للمنتجات والهوية': 'Équilibre entre produits et identité',
    'غلاف واسع وصور بارزة': 'Couverture ample et images mises en avant',
    'شبكة كثيفة لتصفح منتجات كثيرة': 'Grille dense pour parcourir de nombreux produits',
    'المسافات': 'Espacement', 'نسبة الصور': 'Format des images', 'زوايا البطاقات': 'Coins des cartes',
    'عرض الصفحة': 'Largeur de page', 'تخطيط الغلاف': 'Disposition de couverture',
    'افتراضي': 'Par défaut', 'مريحة': 'Confortable', 'مضغوطة': 'Compact', 'واسعة': 'Aéré',
    'طولية': 'Portrait', 'مربعة': 'Carré', 'عرضية': 'Paysage', 'ناعمة': 'Doux',
    'دائرية': 'Arrondi', 'مستقيمة': 'Carré', 'قياسي': 'Standard', 'واسع': 'Large', 'ضيق': 'Étroit',
    'جانبي': 'Latéral', 'وسطي': 'Centré', 'معاينة التخطيط': 'Aperçu de la disposition',
    'حفظ التصميم': 'Enregistrer le design', 'تم حفظ التصميم': 'Design enregistré',
    'استخدام ألوان القالب المقترحة': 'Utiliser les couleurs proposées',
    'احفظ هوية المتجر أولاً.': 'Enregistrez d’abord l’identité de la boutique.',
    'لون البطاقات': 'Couleur des cartes', 'لون النص': 'Couleur du texte',
    'لون النص الثانوي': 'Texte secondaire', 'لون الحدود': 'Couleur des bordures',
    'نمط الخط': 'Style typographique', 'حديث': 'Moderne', 'تقليدي': 'Classique',
    'حجم العناوين': 'Taille des titres', 'صغير': 'Petit', 'كبير': 'Grand',
    'أعمدة الكمبيوتر': 'Colonnes ordinateur', 'أعمدة الهاتف': 'Colonnes mobile',
    'موضع صورة الغلاف': 'Position de la couverture', 'أعلى': 'Haut', 'أسفل': 'Bas', 'يسار': 'Gauche', 'يمين': 'Droite', 'وسط': 'Centre',
    'نص الغلاف': 'Texte de couverture', 'العنوان الرئيسي': 'Titre principal', 'وصف الغلاف': 'Description de couverture',
    'النص فوق العنوان': 'Surtitre', 'اتركه فارغاً لاستخدام النص الافتراضي': 'Laisser vide pour le texte par défaut',
    'تراث فاخر': 'Héritage luxe', 'أعمال عصرية': 'Professionnel moderne', 'دائرة كهربائية': 'Circuit électrique', 'مساحة رقمية': 'Espace numérique',
    'إطارات كلاسيكية وعرض فاخر للمنتجات': 'Cadres classiques et présentation luxueuse',
    'شبكة منظمة وهوية مهنية معاصرة': 'Grille structurée et identité professionnelle',
    'تخطيط صناعي واضح للأجهزة الكهربائية': 'Disposition industrielle pour appareils électriques',
    'واجهة رقمية لمتاجر الحواسيب والبرمجيات': 'Interface pour boutiques informatiques et logiciels',
    'مظهر البطاقات': 'Style des cartes', 'مسطح': 'Plat', 'بحدود': 'Avec bordure', 'بارز': 'Surélevé',
    'الحركة': 'Animation', 'هادئة': 'Discrète', 'حيوية': 'Dynamique', 'إيقاف': 'Désactiver', 'تشغيل': 'Activer',
    'التأثير الزجاجي': 'Effet verre', 'حجم الغلاف': 'Taille de couverture', 'مضغوط': 'Compact', 'واسع': 'Ample',
    'شكل الأزرار': 'Forme des boutons', 'مربع': 'Carré', 'ناعم': 'Doux', 'دائري': 'Arrondi',
    'ملاءمة الصور': 'Ajustement des images', 'ملء الإطار': 'Remplir le cadre', 'إظهار الصورة كاملة': 'Image entière',
    'كل الفئات': 'Toutes les catégories', 'الفئة': 'Catégorie', 'ابحث عن قالب': 'Rechercher un modèle',
    'عام': 'Général', 'أزياء': 'Mode', 'جمال': 'Beauté', 'تقنية': 'Technologie', 'حرف وأطعمة': 'Artisanat et alimentation',
    'فخامة كلاسيكية': 'Luxe classique', 'أعمال': 'Entreprise', 'كهربائيات': 'Électroménager', 'حواسيب وبرمجيات': 'Informatique et logiciels',
    'لا توجد قوالب مطابقة': 'Aucun modèle correspondant',
    'الأحجام الدقيقة': 'Dimensions précises', 'نصف قطر البطاقات': 'Rayon des cartes', 'فاصل المنتجات': 'Espacement des produits',
    'مسافة الأقسام': 'Espacement des sections', 'أقصى حجم للعنوان': 'Taille maximale du titre', 'ارتفاع الغلاف': 'Hauteur de couverture',
    'القيم بالبكسل اختيارية': 'Valeurs facultatives en pixels',
    'شريط الإعلان': 'Bandeau', 'الغلاف': 'Couverture', 'المختارات': 'Sélection',
    'ترتيب الأقسام': 'Ordre des sections', 'تقديم': 'Monter', 'تأخير': 'Descendre',
    'إخفاء': 'Masquer',
    'فتح المتجر': 'Ouvrir la boutique', 'احفظ الهوية أولاً للحصول على رابط المتجر.': 'Enregistrez d’abord l’identité pour obtenir le lien.',
    'إضافة تصنيف': 'Ajouter une catégorie', 'الاسم *': 'Nom *', 'الرابط (اختياري)': 'Lien (facultatif)', 'الترتيب': 'Ordre', 'إضافة': 'Ajouter',
    'حذف': 'Supprimer', 'لا توجد تصنيفات بعد.': 'Aucune catégorie pour le moment.', 'إضافة منتج': 'Ajouter un produit',
    'السعر (دج) *': 'Prix (DA) *', 'المخزون *': 'Stock *', 'رمز المنتج (SKU)': 'Référence (SKU)',
    'رابط مختصر للمنتج': 'Lien court du produit', 'الوصف': 'Description', 'رابط الصورة': 'URL de l’image',
    'إضافة المنتج': 'Ajouter le produit', 'إضافة خيار': 'Ajouter une variante', 'سعر الخيار': 'Prix de la variante',
    'تعديل المنتج': 'Modifier le produit', 'صور المنتج': 'Images du produit', 'وصف الصورة': 'Description de l’image',
    'صورة رئيسية': 'Image principale', 'إضافة صورة': 'Ajouter une image', 'خيارات المنتج': 'Variantes du produit',
    'رفع صورة من الجهاز': 'Importer une image', 'رفع الصورة': 'Importer l’image',
    'السعر قبل التخفيض': 'Prix avant réduction', 'بحث المنتجات': 'Rechercher les produits',
    'تعديل التصنيف': 'Modifier la catégorie', 'حفظ': 'Enregistrer', 'خيار المنتج': 'Variante du produit',
    'المخزون الأساسي': 'Stock principal', 'المخزون المنخفض': 'Stock faible', 'لا يوجد مخزون منخفض.': 'Aucun stock faible.',
    'تم حفظ التعديلات': 'Modifications enregistrées',
    'بحث الطلبات': 'Rechercher les commandes', 'إنشاء شحنة': 'Créer une expédition',
    'شركة التوصيل': 'Transporteur', 'رقم التتبع': 'Numéro de suivi',
    'تسجيل الشحنة اليدوية': 'Enregistrer l’expédition manuelle', 'محاكاة شحنة محلية': 'Simuler une expédition locale',
    'الحالة التالية': 'Prochain statut', 'سبب الإلغاء أو الإرجاع': 'Motif d’annulation ou de retour',
    'تحديث الحالة': 'Mettre à jour le statut', 'سجل الطلب': 'Historique', 'لا توجد أحداث بعد.': 'Aucun événement.',
    'بانتظار التأكيد': 'À confirmer', 'قيد التأكيد': 'En confirmation', 'مؤكد': 'Confirmée', 'جاهز للإرسال': 'Prête',
    'أُنشئت الشحنة': 'Expédition créée', 'تم الشحن': 'Expédiée', 'في الطريق': 'En transit',
    'تم التسليم': 'Livrée', 'ملغي': 'Annulée', 'مرتجع': 'Retournée',
    'اللون': 'Couleur', 'المقاس': 'Taille',
    'اختياري': 'Facultatif', 'مخزون الخيار': 'Stock de la variante', 'حذف المنتج': 'Supprimer le produit',
    'لا توجد منتجات بعد.': 'Aucun produit pour le moment.', 'نشط': 'Actif', 'مخفي': 'Masqué', 'خيار': 'variante', 'صورة': 'image', 'دج': 'DA',
    'تعديل المخزون': 'Modifier le stock', 'المنتج *': 'Produit *', 'أضف منتجاً أولاً': 'Ajoutez d’abord un produit',
    'الكمية (+/-) *': 'Quantité (+/-) *', 'السبب *': 'Motif *', 'إعادة تزويد': 'Réapprovisionnement', 'تلف': 'Dommage',
    'جرد': 'Inventaire', 'إعادة من إلغاء/مرتجع': 'Retour ou annulation', 'تسجيل الحركة': 'Enregistrer le mouvement',
    'سجل الحركات للإلحاق فقط؛ لا يمكن تعديله أو حذفه.': 'Le journal des mouvements ne peut être modifié ni supprimé.',
    'آخر حركات المخزون': 'Derniers mouvements de stock', 'المنتج': 'Produit', 'التغيير': 'Variation', 'السبب': 'Motif', 'الجهة': 'Acteur', 'لا توجد حركات بعد.': 'Aucun mouvement pour le moment.',
    'طلبات المتجر': 'Commandes de la boutique', 'الرقم': 'Numéro', 'الزبون': 'Client', 'الولاية': 'Wilaya',
    'المنتجات': 'Produits', 'الإجمالي': 'Total', 'الحالة': 'Statut', 'لا توجد طلبات بعد؛ شارك رابط متجرك لتبدأ.': 'Aucune commande. Partagez le lien de votre boutique pour commencer.',
    'مولّد رابط حملة (UTM)': 'Générateur de lien de campagne (UTM)', 'المصدر': 'Source', 'الوسيط': 'Support', 'الحملة': 'Campagne',
    'توليد الرابط': 'Générer le lien', 'مصادر الزيارات والطلبات': 'Sources des visites et commandes', 'الطلب': 'Commande', 'زيارة': 'Visite',
    'مباشر': 'Direct', 'مرتبط': 'Associé', 'لا توجد زيارات مسجلة بعد.': 'Aucune visite enregistrée.',
    'تصفية التقرير': 'Filtrer le rapport', 'من تاريخ': 'Date de début', 'إلى تاريخ': 'Date de fin', 'الكل': 'Tous', 'المنتج (UUID)': 'Produit (UUID)',
    'تطبيق': 'Appliquer', 'ملخص منفصل بوضوح': 'Résumé des résultats', 'إيرادات الطلبات المؤكدة فأعلى': 'Valeur des commandes confirmées ou ultérieures',
    'المبيعات المسلَّمة فقط': 'Ventes livrées uniquement', 'الإلغاءات / المرتجعات': 'Annulations / retours',
    'نسبة التأكيد / التسليم / الإرجاع': 'Taux de confirmation / livraison / retour', 'المصاريف المسجّلة': 'Dépenses enregistrées',
    'رسوم الشحن المحصّلة (ضمن المبيعات المسلَّمة)': 'Frais de livraison inclus dans les ventes livrées',
    'صافي الربح التقديري': 'Bénéfice net estimé', 'تقديري': 'Estimation', 'تسجيل مصروف': 'Enregistrer une dépense',
    'النوع': 'Type', 'شحن': 'Livraison', 'تغليف': 'Emballage', 'إعلانات': 'Publicité', 'تكلفة إرجاع': 'Coût de retour', 'آخر': 'Autre',
    'المبلغ (دج) *': 'Montant (DA) *', 'ملاحظة': 'Note', 'إضافة المصروف': 'Ajouter la dépense', 'لا توجد مصاريف مسجّلة بعد.': 'Aucune dépense enregistrée.',
    'أداء المنتجات والمصادر': 'Performance des produits et sources', 'الكمية': 'Quantité', 'القيمة': 'Valeur', 'المسلَّم': 'Livré',
    'لا توجد بيانات منتجات.': 'Aucune donnée produit.', 'لا توجد بيانات مصادر.': 'Aucune donnée de source.', 'لا توجد بيانات تقارير بعد.': 'Aucun rapport pour le moment.',
    'جارٍ التحميل…': 'Chargement…', 'تم حفظ هوية المتجر': 'Identité enregistrée', 'تم حفظ الألوان مع فحص التباين': 'Couleurs enregistrées',
    'تم حفظ الأقسام': 'Sections enregistrées', 'تمت إضافة التصنيف': 'Catégorie ajoutée', 'تمت إضافة المنتج': 'Produit ajouté',
    'تمت إضافة الخيار': 'Variante ajoutée', 'تم تسجيل حركة المخزون': 'Mouvement enregistré', 'تم توليد الرابط': 'Lien généré',
    'تم تحديث التقرير': 'Rapport actualisé', 'تم تسجيل المصروف': 'Dépense enregistrée', 'تم الحذف': 'Suppression effectuée'
  };
  const french = () => document.documentElement.lang === 'fr';
  const tr = s => french() && FR[s] ? FR[s] : s;
  function miniLayout() {
    return '<i class="mini-head"></i><i class="mini-hero"><i class="mini-copy"><b></b><b></b><b></b></i><i class="mini-art"></i></i><i class="mini-grid"><b></b><b></b><b></b><b></b></i>';
  }
  function updateThemePreview(form) {
    const preview = form.querySelector('.hp-preview');
    if (!preview) return;
    const color = key => form.elements[key]?.value;
    const luminance = hex => {
      const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
      return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
    };
    const primary = color('primary');
    if (!primary) return;
    const l = luminance(primary), dark = luminance('#111827');
    preview.style.setProperty('--hp-prev-primary', primary);
    preview.style.setProperty('--hp-prev-text', (1.05 / (l + .05)) >= ((Math.max(l, dark) + .05) / (Math.min(l, dark) + .05)) ? '#FFFFFF' : '#111827');
    preview.style.setProperty('--hp-prev-bg', color('surface') || '#FFFFFF');
    preview.style.setProperty('--hp-prev-ink', color('text') || '#1F2937');
    preview.style.setProperty('--hp-prev-border', color('border') || '#E5E7EB');
  }
  function localizePanel(root) {
    if (!french()) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest('.hp-row-title, td, .hp-mono, input, textarea')) continue;
      const value = node.nodeValue, trimmed = value.trim();
      if (FR[trimmed]) node.nodeValue = value.replace(trimmed, FR[trimmed]);
      else {
        const key = Object.keys(FR).find(k => trimmed.startsWith(k + ' (') || trimmed.startsWith(k + ' /s/'));
        if (key) node.nodeValue = value.replace(key, FR[key]);
      }
    }
  }

  async function api(path, method = 'GET', body) {
    const r = await fetch(path, {
      method, credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw Object.assign(new Error(j.error || 'تعذّر تنفيذ الطلب'), { status: r.status });
    return j;
  }
  const setMsg = (text, tone = 'ok') => { ST.msg = text; ST.tone = tone; paint(); };
  async function load(preserveMessage = false) {
    if (!preserveMessage) ST.msg = '';
    ST.loading = true; paint();
    try {
      const optional = path => api(path).catch(e => { if (e.message === 'plan feature unavailable') return null; throw e; });
      const [s, c, p, m, o, a, an, ex, mk, sub, ag, queue, connections, designVersions, storeReports, templateAccess] = await Promise.all([
        api('/api/merchant/store'), api('/api/merchant/categories'), api('/api/merchant/products'),
        api('/api/merchant/inventory/moves?limit=30'), api('/api/merchant/orders?limit=30'), api('/api/merchant/attribution?limit=30'),
        optional('/api/merchant/analytics'), optional('/api/merchant/expenses'), optional('/api/merchant/marketing'), api('/api/merchant/subscription'),
        api('/api/merchant/confirmation/agents'), api('/api/merchant/confirmation/queue'), api('/api/merchant/connections'),
        api('/api/merchant/store/design-versions'), api('/api/merchant/store-reports').catch(() => ({ reports: [] })),
        api('/api/merchant/templates')
      ]);
      ST.store = s.store; ST.categories = c.categories; ST.products = p.products;
      ST.templateAccess = templateAccess;
      ST.moves = m.moves; ST.orders = o.orders; ST.attribution = a.attribution;
      ST.moreOrders = o.orders.length === 30;
      ST.analytics = an; ST.expenses = ex?.expenses || [];
      ST.campaigns = mk?.campaigns || []; ST.discounts = mk?.discounts || []; ST.subscription = sub;
      ST.agents = ag.agents || [];
      ST.queue = queue.queue;
      ST.connections = connections;
      ST.designVersions = designVersions.versions || [];
      ST.storeReports = storeReports.reports || [];
    } catch (e) { ST.msg = e.message; ST.tone = 'err'; }
    ST.loading = false; paint();
  }
  function statusHtml() {
    return ST.msg ? `<p class="hp-status ${ST.tone}" role="status" aria-live="polite">${esc(ST.msg)}</p>`
      : (ST.loading ? '<p class="hp-status" role="status">جارٍ التحميل…</p>' : '');
  }
  function tabHtml() {
    return `<div class="hp-tabs" role="tablist">${TABS.map(([k, label]) =>
      `<button type="button" class="hp-tab" role="tab" data-hp-tab="${k}" aria-selected="${ST.tab === k}">${label}</button>`).join('')}</div>`;
  }
  function identityTab() {
    const s = ST.store || {};
    const th = s.theme || {};
    const ct = s.contrast || {};
    const ratio = v => Number(v) >= 4.5 ? 'ok' : 'bad';
    return `<div class="hp-grid">
      <form class="hp-card hp-design" data-hp-form="design">
        <h2>تصميم المتجر</h2>
        <div class="hp-template-filters">
          <label class="hp-field"><span>ابحث عن قالب</span><input type="search" data-template-search></label>
          <label class="hp-field"><span>الفئة</span><select data-template-filter><option value="all">كل الفئات</option>
            ${Object.entries(GROUP_LABELS).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}
          </select></label>
        </div>
        <div class="hp-template-list">
          ${TEMPLATES.map(([id, name, desc]) => {
            const item = ST.templateAccess?.templates?.find(template => template.code === id);
            const current = (s.template || 'editorial-quiet') === id;
            const included = !!item?.included;
            const owned = !!item?.owned;
            const pending = !!item?.pending;
            const active = item?.tier === 'basic' || !item?.lifecycleStatus || item.lifecycleStatus === 'active';
            const available = item?.tier === 'basic' || (active && (included || owned));
            const badge = item?.lifecycleStatus === 'maintenance' ? 'تحت الصيانة' : item?.lifecycleStatus === 'retired' ? 'متقاعد' : item?.tier === 'basic' ? 'أساسي · مشمول' : included ? 'Pro · كل القوالب' : owned ? 'مشتَرى' : pending ? 'طلب قيد المراجعة' : 'قالب مميز';
            const action = item?.tier !== 'basic' && !available
              ? !active ? '<small class="hp-template-note">القالب غير متاح للاختيار أو الشراء حالياً.</small>' : pending ? '<small class="hp-template-note">وصل طلبك، ينتظر مراجعة الدفع.</small>'
                : item.purchasable ? `<button type="button" class="hp-template-buy" data-template-purchase="${id}">شراء هذا القالب · ${money(item.priceDzd)}</button>`
                  : '<small class="hp-template-note">سعر القالب لم يحدده مسؤول المنصة بعد.</small>' : '';
            return `<div class="hp-template-wrap" data-template-wrap>
              <label class="hp-template" data-template-group="${TEMPLATE_GROUPS[id]}" data-template-search-text="${esc(id + ' ' + name + ' ' + desc)}">
                <input type="radio" name="template" value="${id}" ${current ? 'checked' : ''} ${!available && !current ? 'disabled' : ''}>
                <span class="hp-template-badge ${item?.tier === 'basic' ? 'basic' : available ? 'unlocked' : 'premium'}">${badge}</span>
                <span class="hp-mini" data-template="${id}" style="--mini-primary:${TEMPLATE_PALETTES[id].primary};--mini-accent:${TEMPLATE_PALETTES[id].accent}" aria-hidden="true">${miniLayout()}</span>
                <strong>${name}</strong><small>${desc}</small>
              </label>${action}
            </div>`;
          }).join('')}
        </div>
        <p class="hp-muted" data-template-empty hidden>لا توجد قوالب مطابقة</p>
        <div class="hp-design-options">
          ${DESIGN_FIELDS.map(([key, label, options]) => `<label class="hp-field"><span>${label}</span>
            <select name="${key}">${options.map(([v, text]) => `<option value="${v}" ${(s.sections?.design?.[key] || 'auto') === v ? 'selected' : ''}>${text}</option>`).join('')}</select>
          </label>`).join('')}
        </div>
        <details class="hp-dimensions">
          <summary>الأحجام الدقيقة</summary><p class="hp-muted">القيم بالبكسل اختيارية</p>
          <div class="hp-design-options">${DIMENSION_FIELDS.map(([key,label,min,max]) => `<label class="hp-field">
            <span>${label}</span><input type="number" name="${key}" min="${min}" max="${max}" step="1" placeholder="${min}–${max}" value="${esc(s.sections?.design?.[key] ?? '')}">
          </label>`).join('')}</div>
        </details>
        <div class="hp-cover-copy">
          <h3>نص الغلاف</h3><p class="hp-muted">اتركه فارغاً لاستخدام النص الافتراضي</p>
          <label class="hp-field"><span>النص فوق العنوان</span><input name="eyebrow" maxlength="60" value="${esc(s.sections?.design?.eyebrow || '')}"></label>
          <label class="hp-field"><span>العنوان الرئيسي</span><input name="headline" maxlength="90" value="${esc(s.sections?.design?.headline || '')}"></label>
          <label class="hp-field"><span>وصف الغلاف</span><textarea name="tagline" maxlength="240">${esc(s.sections?.design?.tagline || '')}</textarea></label>
        </div>
        <label class="hp-check hp-field"><input type="checkbox" name="applyPalette"><span>استخدام ألوان القالب المقترحة</span></label>
        <div class="hp-design-preview"><p>معاينة التخطيط</p><div class="hp-mini" id="hp-design-preview" data-template="${esc(s.template || 'editorial-quiet')}" data-primary="${esc(th['--color-primary'] || '#1F5D50')}" data-accent="${esc(th['--color-accent'] || '#D7B98E')}" ${DESIGN_FIELDS.map(([key]) => `data-${key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${esc(s.sections?.design?.[key] || 'auto')}"`).join(' ')} style="--mini-primary:${esc(th['--color-primary'] || '#1F5D50')};--mini-accent:${esc(th['--color-accent'] || '#D7B98E')}" aria-hidden="true">${miniLayout()}</div></div>
        ${s.exists ? '' : '<p class="hp-muted">احفظ هوية المتجر أولاً.</p>'}
        <button type="submit" class="hp-btn" ${s.exists ? '' : 'disabled'}>حفظ التصميم</button>
      </form>
      <form class="hp-card" data-hp-form="store">
        <h2>هوية المتجر</h2>
        ${statusHtml()}
        <label class="hp-field"><span>اسم المتجر *</span><input name="name" required maxlength="120" value="${esc(s.name)}"></label>
        <label class="hp-field"><span>الرابط المختصر (slug)</span><input name="slug" ${s.exists ? 'required' : ''} maxlength="60" dir="ltr" value="${esc(s.slug || '')}" placeholder="my-store"></label>
        ${s.exists ? '' : '<p class="hp-muted">اترك الرابط فارغاً لتوليده تلقائياً</p>'}
        <label class="hp-field"><span>وصف قصير</span><textarea name="description" maxlength="400">${esc(s.description)}</textarea></label>
        <label class="hp-field"><span>عنوان محركات البحث</span><input name="seoTitle" maxlength="70" value="${esc(s.seoTitle || '')}"></label>
        <label class="hp-field"><span>وصف محركات البحث</span><textarea name="seoDescription" maxlength="160">${esc(s.seoDescription || '')}</textarea></label>
        <div class="hp-inline">
          <label class="hp-field"><span>رابط الشعار</span><input name="logoUrl" dir="ltr" value="${esc(s.logoUrl || '')}" placeholder="/assets/logo.png"></label>
          <label class="hp-field"><span>رابط الغلاف</span><input name="coverUrl" dir="ltr" value="${esc(s.coverUrl || '')}" placeholder="https://…"></label>
        </div>
        <label class="hp-field"><span>هاتف التواصل</span><input name="phone" value="${esc(s.contact?.phone || '')}"></label>
        <label class="hp-check hp-field"><input type="checkbox" name="published" ${s.published ? 'checked' : ''}><span>نشر المتجر للزبائن</span></label>
        <button type="submit" class="hp-btn">حفظ الهوية</button>
      </form>
      <form class="hp-card" data-hp-form="theme">
        <h2>ألوان المتجر</h2>
        <div class="hp-swatches">${PRESETS.map((p, i) => `<button type="button" class="hp-swatch" data-hp-preset="${i}">${esc(p.name)}</button>`).join('')}</div>
        <div class="hp-inline">
          <label class="hp-field"><span>اللون الأساسي</span><input type="color" name="primary" value="${esc(th['--color-primary'] || '#1F5D50')}"></label>
          <label class="hp-field"><span>اللون المميّز</span><input type="color" name="accent" value="${esc(th['--color-accent'] || '#D7B98E')}"></label>
          <label class="hp-field"><span>الخلفية</span><input type="color" name="background" value="${esc(th['--color-background'] || '#FAF8F3')}"></label>
        </div>
        <div class="hp-inline">
          ${[['surface','لون البطاقات','--color-surface','#FFFFFF'], ['text','لون النص','--color-text','#1F2937'],
            ['muted','لون النص الثانوي','--color-text-muted','#6B7280'], ['border','لون الحدود','--color-border','#E7E1D6']].map(([key,label,token,fallback]) =>
              `<label class="hp-field"><span>${label}</span><input type="color" name="${key}" value="${esc(th[token] || fallback)}"></label>`).join('')}
        </div>
        <div class="hp-preview" style="--hp-prev-primary:${esc(th['--color-primary'] || '#1F5D50')};--hp-prev-text:${esc(th['--color-primary-text'] || '#FFFFFF')}">
          <div>معاينة الزر: <span class="hp-btn sm">أضف إلى السلة</span></div>
          <div class="hp-muted" style="margin-top:8px">يُصحَّح لون نص الزر تلقائياً لضمان القراءة؛ ألوان الحالة ثابتة.</div>
        </div>
        <div style="margin-block:12px">
          <span class="hp-badge ${ratio(ct.primaryOnPrimary)}">تباين الزر ${esc(ct.primaryOnPrimary ?? '—')}:1</span>
          <span class="hp-badge ${ratio(ct.textOnSurface)}">النص ${esc(ct.textOnSurface ?? '—')}:1</span>
          <span class="hp-badge ${ratio(ct.mutedOnSurface)}">الثانوي ${esc(ct.mutedOnSurface ?? '—')}:1</span>
        </div>
        <button type="submit" class="hp-btn">حفظ الألوان</button>
      </form>
      <div class="hp-card">
        <h2>أقسام الصفحة</h2>
        <form data-hp-form="sections">
          ${Object.entries(SECTION_LABELS).map(([k, label]) =>
            `<label class="hp-check hp-field"><input type="checkbox" name="hidden" value="${k}" ${(s.sections?.hidden || []).includes(k) ? 'checked' : ''}><span>${tr('إخفاء')} ${tr(label)}</span></label>`).join('')}
          <h3>ترتيب الأقسام</h3>
          <div class="hp-section-order">
            ${(s.sections?.order || Object.keys(SECTION_LABELS)).filter(k => k !== 'announcement' && SECTION_LABELS[k]).map(k =>
              `<div class="hp-order-item" data-section="${k}"><span>${SECTION_LABELS[k]}</span>
                <button type="button" class="hp-btn secondary sm" data-order-move="-1">تقديم</button>
                <button type="button" class="hp-btn secondary sm" data-order-move="1">تأخير</button></div>`).join('')}
          </div>
          <button type="submit" class="hp-btn secondary">حفظ الأقسام</button>
        </form>
        ${s.url ? `<p style="margin-top:14px"><a class="hp-link" href="${esc(s.url)}" target="_blank" rel="noopener">فتح المتجر /s/${esc(s.slug)}</a></p>` : '<p class="hp-muted">احفظ الهوية أولاً للحصول على رابط المتجر.</p>'}
      </div>
      <div class="hp-card"><h2>${tr('نسخ التصميم السابقة')}</h2>
        ${ST.designVersions.length ? ST.designVersions.map(v => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(v.template)}</strong><p class="hp-muted">${esc(new Date(v.created_at).toLocaleString())}</p></div>
          <button type="button" class="hp-btn secondary sm" data-design-restore="${esc(v.id)}">${tr('استعادة هذه النسخة')}</button></div>`).join('') : '<p class="hp-empty">لا توجد نسخ تصميم محفوظة.</p>'}
      </div>
      ${ST.storeReports.length ? `<div class="hp-card"><h2>بلاغات بخصوص متجرك</h2>${ST.storeReports.map(r => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(r.category)} · ${esc(r.status)}</strong><p>${esc(r.details)}</p></div></div><form data-hp-form="store-report-response" data-id="${esc(r.id)}"><label class="hp-field"><span>توضيحك لفريق المنصة</span><textarea name="response" minlength="20" maxlength="2000" required>${esc(r.merchant_response || '')}</textarea></label><button type="submit" class="hp-btn secondary">إرسال التوضيح</button></form>`).join('')}</div>` : ''}
    </div>`;
  }
  function categoriesTab() {
    return `<div class="hp-grid">
      <form class="hp-card" data-hp-form="category"><h2>إضافة تصنيف</h2>${statusHtml()}
        <label class="hp-field"><span>الاسم *</span><input name="name" required maxlength="80"></label>
        <label class="hp-field"><span>الرابط (اختياري)</span><input name="slug" dir="ltr" maxlength="60"></label>
        <label class="hp-field"><span>الترتيب</span><input name="sort" type="number" value="0"></label>
        <button type="submit" class="hp-btn">إضافة</button>
      </form>
      <div class="hp-card"><h2>التصنيفات (${ST.categories.length})</h2>
        ${ST.categories.length ? ST.categories.map(c => `<div class="hp-row"><div class="hp-row-main"><div class="hp-row-title">${esc(c.name)}</div><div class="hp-muted hp-mono">${esc(c.slug)} · ${esc(c.sort)}</div></div>
          <details><summary>تعديل التصنيف</summary><form data-hp-form="category-edit" data-id="${esc(c.id)}">
            <label class="hp-field"><span>الاسم *</span><input name="name" required value="${esc(c.name)}"></label>
            <label class="hp-field"><span>الترتيب</span><input name="sort" type="number" value="${esc(c.sort)}"></label>
            <label class="hp-check hp-field"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}><span>نشط</span></label>
            <button class="hp-btn secondary sm" type="submit">حفظ</button></form></details>
          <button type="button" class="hp-btn danger sm" data-hp-del="category" data-id="${esc(c.id)}">حذف</button></div>`).join('') : '<p class="hp-empty">لا توجد تصنيفات بعد.</p>'}
      </div>
    </div>`;
  }
  function productFields(p = {}) {
    const raw = p.raw_json || {};
    const layoutEnabled = !!ST.templateAccess?.productLayoutsEnabled;
    const pageStyle = raw.pageStyle || 'standard';
    return `<label class="hp-field"><span>الاسم *</span><input name="name" required maxlength="200" value="${esc(p.name || '')}"></label>
      <div class="hp-inline"><label class="hp-field"><span>السعر (دج) *</span><input name="price" type="number" min="0" step="0.01" required value="${esc(p.price ?? '')}"></label>
      <label class="hp-field"><span>المخزون *</span><input name="stock" type="number" min="0" step="1" required value="${esc(p.stock ?? 0)}" ${p.id ? 'readonly' : ''}></label></div>
      <label class="hp-field"><span>رمز المنتج (SKU)</span><input name="sku" dir="ltr" maxlength="80" value="${esc(p.sku || '')}"></label>
      <label class="hp-field"><span>رابط مختصر للمنتج</span><input name="slug" dir="ltr" maxlength="120" value="${esc(raw.slug || '')}"></label>
      <label class="hp-field"><span>الوصف</span><textarea name="description" maxlength="1000">${esc(raw.description || '')}</textarea></label>
      <label class="hp-field"><span>طريقة عرض صفحة المنتج</span><select name="pageStyle" ${layoutEnabled ? '' : 'disabled'}>
        <option value="standard" ${pageStyle === 'standard' ? 'selected' : ''}>كلاسيكية · متاحة مع القوالب الأساسية</option>
        ${[['gallery','معرض بصري'],['editorial','قصة تحريرية'],['technical','مواصفات تقنية']].map(([value,label]) => `<option value="${value}" ${pageStyle === value ? 'selected' : ''} ${layoutEnabled ? '' : 'disabled'}>${label}${layoutEnabled ? '' : ' · مميزة'}</option>`).join('')}
      </select>${layoutEnabled ? '<small class="hp-muted">اختر تنسيقاً مختلفاً لهذا المنتج فقط.</small>' : '<small class="hp-muted">تنسيقات المنتج المميزة تُفتح مع باقة Pro أو بعد شراء قالب مميز وتفعيله.</small>'}</label>
      <label class="hp-field"><span>السعر قبل التخفيض</span><input name="compareAtPrice" type="number" min="0" step="0.01" value="${esc(raw.compareAtPrice ?? '')}"></label>
      <label class="hp-field"><span>التصنيفات</span><select name="categoryIds" multiple size="3">
        ${ST.categories.map(c => `<option value="${esc(c.id)}" ${(p.categoryIds || []).includes(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="hp-check hp-field"><input name="active" type="checkbox" ${p.active !== false ? 'checked' : ''}><span>نشط</span></label>`;
  }
  function productsTab() {
    return `<div class="hp-grid">
      <form class="hp-card" data-hp-form="product"><h2>إضافة منتج</h2>${statusHtml()}${productFields()}
        <label class="hp-field"><span>رابط الصورة</span><input name="imageUrl" dir="ltr" placeholder="/assets/item.png"></label>
      <label class="hp-field"><span>رفع صورة من الجهاز</span><input name="imageFile" type="file" accept="image/png,image/jpeg,image/webp"></label>
        <button type="submit" class="hp-btn">إضافة المنتج</button></form>
      <div class="hp-card"><h2>المنتجات (${ST.products.length})</h2>
        <label class="hp-field"><span>بحث المنتجات</span><input type="search" data-product-filter></label>
        ${ST.products.length ? ST.products.map(p => `<article class="hp-product-item" data-product-name="${esc(p.name.toLowerCase())}">
          <div class="hp-row-main"><div class="hp-row-title">${esc(p.name)}</div>
            <div class="hp-muted">${money(p.price)} · مخزون ${esc(p.stock)} · ${p.active ? 'نشط' : 'مخفي'} · ${(p.variants || []).length} خيار · ${(p.images || []).length} صورة</div></div>
          <details><summary>تعديل المنتج</summary>
            <form data-hp-form="product-edit" data-id="${esc(p.id)}">${productFields(p)}<button class="hp-btn" type="submit">حفظ</button></form>
          </details>
          <details><summary>صور المنتج</summary>
            ${(p.images || []).map((im, i) => `<form class="hp-image-edit" data-hp-form="image-edit" data-id="${esc(p.id)}" data-sub="${esc(im.id)}">
              <img src="${esc(im.url)}" alt="" loading="lazy">
              <label class="hp-field"><span>رابط الصورة</span><input name="url" dir="ltr" value="${esc(im.url)}" required></label>
              <label class="hp-field"><span>وصف الصورة</span><input name="alt" value="${esc(im.alt || '')}" maxlength="160"></label>
              <label class="hp-field"><span>الترتيب</span><input name="sort" type="number" min="0" value="${esc(im.sort)}"></label>
              <button class="hp-btn secondary sm" type="submit">حفظ</button>
              ${i ? `<button class="hp-btn secondary sm" type="button" data-hp-main-image="${esc(im.id)}" data-id="${esc(p.id)}">صورة رئيسية</button>` : ''}
              <button type="button" class="hp-btn danger sm" data-hp-del="image" data-id="${esc(p.id)}" data-sub="${esc(im.id)}">حذف</button>
            </form>`).join('')}
            <form data-hp-form="image" data-id="${esc(p.id)}">
              <label class="hp-field"><span>رابط الصورة</span><input name="url" dir="ltr" required></label>
              <label class="hp-field"><span>وصف الصورة</span><input name="alt" maxlength="160"></label>
              <button class="hp-btn secondary sm" type="submit">إضافة صورة</button></form>
          <form data-hp-form="image-upload" data-id="${esc(p.id)}">
            <label class="hp-field"><span>رفع صورة من الجهاز</span><input name="imageFile" type="file" accept="image/png,image/jpeg,image/webp" required></label>
            <label class="hp-field"><span>وصف الصورة</span><input name="alt" maxlength="160"></label>
            <button class="hp-btn secondary sm" type="submit">رفع الصورة</button></form>
          </details>
          <details><summary>خيارات المنتج</summary>
            ${(p.variants || []).map(v => `<form class="hp-variant-edit" data-hp-form="variant-edit" data-id="${esc(p.id)}" data-sub="${esc(v.id)}">
              <label class="hp-field"><span>إضافة خيار</span><input name="name" required value="${esc(v.name)}"></label>
              <label class="hp-field"><span>سعر الخيار</span><input name="priceOverride" type="number" min="0" step="0.01" value="${esc(v.price_override ?? '')}"></label>
              <label class="hp-field"><span>مخزون الخيار</span><input name="stock" type="number" min="0" readonly value="${esc(v.stock)}"></label>
              <label class="hp-field"><span>رمز المنتج (SKU)</span><input name="sku" value="${esc(v.sku || '')}"></label>
              <input type="hidden" name="options" value="${esc(JSON.stringify(v.options || {}))}">
              <label class="hp-field"><span>اللون</span><input name="color" value="${esc(v.options?.color || '')}"></label>
              <label class="hp-field"><span>المقاس</span><input name="size" value="${esc(v.options?.size || '')}"></label>
              <label class="hp-check hp-field"><input name="active" type="checkbox" ${v.active ? 'checked' : ''}><span>نشط</span></label>
              <button class="hp-btn secondary sm" type="submit">حفظ</button>
              <button type="button" class="hp-btn danger sm" data-hp-del="variant" data-id="${esc(p.id)}" data-sub="${esc(v.id)}">حذف</button>
            </form>`).join('')}
            <form data-hp-form="variant" data-id="${esc(p.id)}" class="hp-inline">
              <label class="hp-field"><span>إضافة خيار</span><input name="name" required maxlength="80" placeholder="اللون / المقاس"></label>
              <label class="hp-field"><span>سعر الخيار</span><input name="priceOverride" type="number" min="0" step="0.01"></label>
              <label class="hp-field"><span>مخزون الخيار</span><input name="stock" type="number" min="0" value="0"></label>
              <label class="hp-field"><span>رمز المنتج (SKU)</span><input name="sku"></label>
              <label class="hp-field"><span>اللون</span><input name="color"></label>
              <label class="hp-field"><span>المقاس</span><input name="size"></label>
              <button type="submit" class="hp-btn secondary sm">إضافة خيار</button></form>
          </details>
          <button type="button" class="hp-btn danger sm" data-hp-del="product" data-id="${esc(p.id)}">حذف المنتج</button>
        </article>`).join('') : '<p class="hp-empty">لا توجد منتجات بعد.</p>'}
      </div></div>`;
  }
  function inventoryVariants(productId) {
    const p = ST.products.find(p => p.id === productId);
    const variants = (p?.variants || []).filter(v => v.active);
    return variants.length ? variants.map(v => `<option value="${esc(v.id)}">${esc(v.name)} · ${esc(v.stock)}</option>`).join('')
      : '<option value="">المخزون الأساسي</option>';
  }
  function inventoryTab() {
    const opts = ST.products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    const low = ST.products.flatMap(p => {
      const variants = (p.variants || []).filter(v => v.active);
      return variants.length ? variants.filter(v => v.stock <= 3).map(v => p.name + ' · ' + v.name + ' (' + v.stock + ')')
        : p.stock <= 3 ? [p.name + ' (' + p.stock + ')'] : [];
    });
    return `<div class="hp-grid">
      <form class="hp-card" data-hp-form="inventory"><h2>تعديل المخزون</h2>${statusHtml()}
        <label class="hp-field"><span>المنتج *</span><select name="productId" required>${opts || '<option value="">أضف منتجاً أولاً</option>'}</select></label>
        <label class="hp-field"><span>خيار المنتج</span><select name="variantId" data-inventory-variant>${inventoryVariants(ST.products[0]?.id)}</select></label>
        <div class="hp-inline">
          <label class="hp-field"><span>الكمية (+/-) *</span><input name="delta" type="number" required value="1"></label>
          <label class="hp-field"><span>السبب *</span><select name="reason">
            <option value="manual_restock">إعادة تزويد</option>
            <option value="manual_damage">تلف</option>
            <option value="manual_audit">جرد</option>
            <option value="cancel_return">إعادة من إلغاء/مرتجع</option>
          </select></label>
        </div>
        <button type="submit" class="hp-btn" ${opts ? '' : 'disabled'}>تسجيل الحركة</button>
        <p class="hp-muted" style="margin-top:10px">سجل الحركات للإلحاق فقط؛ لا يمكن تعديله أو حذفه.</p>
      </form>
      <div class="hp-card"><h2>آخر حركات المخزون (${ST.moves.length})</h2>
        <details ${low.length ? 'open' : ''}><summary>المخزون المنخفض (${low.length})</summary>
          ${low.map(n => `<p class="hp-muted">${esc(n)}</p>`).join('') || '<p class="hp-empty">لا يوجد مخزون منخفض.</p>'}</details>
        ${ST.moves.length ? `<div class="hp-scroll"><table><thead><tr><th>المنتج</th><th>التغيير</th><th>السبب</th><th>الجهة</th></tr></thead><tbody>
          ${ST.moves.map(m => `<tr><td>${esc(m.product_name || '—')}</td><td class="hp-mono">${m.delta > 0 ? '+' : ''}${esc(m.delta)}</td><td>${esc(m.reason)}</td><td>${esc(m.actor)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="hp-empty">لا توجد حركات بعد.</p>'}
      </div>
    </div>`;
  }
  function orderLabel(status) {
    return ({ wait:'بانتظار التأكيد', new:'بانتظار التأكيد', await_confirm:'قيد التأكيد', confirmed:'مؤكد', ready:'جاهز للإرسال',
      shipment_created:'أُنشئت الشحنة', shipped:'تم الشحن', in_transit:'في الطريق', delivered:'تم التسليم',
      cancelled:'ملغي', returned:'مرتجع' })[status] || status;
  }
  function contactPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (/^0[567]\d{8}$/.test(digits)) return '213' + digits.slice(1);
    return /^213[567]\d{8}$/.test(digits) ? digits : '';
  }
  function contactMessage(o) {
    const link = location.origin + '/c/' + o.confirmToken + (french() ? '?lang=fr' : '');
    const shop = ST.store?.name || 'HARES';
    return french() ? 'Bonjour ' + o.customer + ', votre commande ' + o.code + ' chez ' + shop + '. Confirmez ici : ' + link
      : 'مرحباً ' + o.customer + '، طلبك ' + o.code + ' لدى ' + shop + '. يمكنك تأكيد طلبك من هنا: ' + link;
  }
  function contactForm(o) {
    const phone = contactPhone(o.phone), msg = contactMessage(o);
    return `<details><summary>${tr('متابعة التأكيد')}</summary>
      <form data-hp-form="contact" data-id="${esc(o.id)}" data-phone="${esc(phone)}">
        <label class="hp-field"><span>${tr('رسالة العميل')}</span><textarea name="message" data-contact-message>${esc(msg)}</textarea></label>
        ${phone ? `<a class="hp-btn secondary" data-contact-wa href="https://wa.me/${phone}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${tr('فتح واتساب')}</a>` : ''}
        <label class="hp-field"><span>${tr('نتيجة التواصل')}</span><select name="outcome">
          ${[['contacted','تم التواصل'],['no_answer','لم يرد'],['confirmed','أكد العميل'],['declined','تراجع العميل'],['followup','جدولة متابعة']].map(([v,l]) => `<option value="${v}">${tr(l)}</option>`).join('')}
        </select></label>
        <label class="hp-field"><span>${tr('الموظف المسؤول')}</span><select name="assignee"><option value="">${tr('غير مسند')}</option>
          ${ST.agents.map(a => `<option value="${esc(a.id)}" ${o.contact?.assignee === a.id ? 'selected' : ''}>${esc(a.email || a.phone_norm)}</option>`).join('')}
        </select></label>
        <label class="hp-field"><span>${tr('موعد المتابعة')}</span><input type="datetime-local" name="nextAt"></label>
        <label class="hp-field"><span>${tr('ملاحظة التواصل')}</span><textarea name="note" maxlength="500"></textarea></label>
        <button type="submit" class="hp-btn">${tr('تسجيل المتابعة')}</button>
      </form>
      ${o.contact ? `<p class="hp-muted">${esc(o.contact.outcome)} · ${esc(o.contact.note)} ${o.contact.nextAt ? '· ' + esc(new Date(o.contact.nextAt).toLocaleString()) : ''}</p>` : ''}
    </details>`;
  }
  let importSnapshot = null;
  function importForm() {
    const products = ST.products.filter(p => p.active);
    return `<details class="hp-card"><summary>${tr('إدخال واستيراد الطلبات')}</summary>
      <p>${tr('صيغة كل سطر')} · <bdi>${tr('الاسم | الهاتف | الولاية | البلدية | الكمية')}</bdi></p>
      <form data-hp-form="order-import">
        <label class="hp-field"><span>${tr('المنتج')}</span><select name="productId" required data-import-product>
          ${products.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
        <label class="hp-field"><span>${tr('خيار المنتج')}</span><select name="variantId" data-import-variant>
          ${inventoryVariants(products[0]?.id)}</select></label>
        <label class="hp-field"><span>${tr('صيغة كل سطر')}</span><textarea name="text" required maxlength="30000" rows="5" dir="auto" placeholder="${tr('الاسم | الهاتف | الولاية | البلدية | الكمية')}"></textarea></label>
        <button class="hp-btn secondary" type="submit" ${products.length ? '' : 'disabled'}>${tr('معاينة الطلبات')}</button>
        <div data-import-results role="status" aria-live="polite"></div>
        <button class="hp-btn" type="button" data-import-commit hidden>${tr('تأكيد الاستيراد')}</button>
      </form></details>`;
  }
  function connectionsTab() {
    const requests = ST.connections?.requests || [];
    const domain = requests.find(r => r.kind === 'domain'), shipping = requests.find(r => r.kind === 'shipping');
    const credentials = ST.connections?.credentials?.find(c => c.provider === 'yalidine');
    const status = (r, kind) => r ? `<p class="hp-muted">${esc(r.value)} · ${tr('طلب معلق للتهيئة')}</p>
      <button type="button" class="hp-btn secondary" data-cancel-connection="${kind}">${tr('إلغاء الطلب')}</button>` : `<p class="hp-muted">${tr('لم يطلب الربط')}</p>`;
    return `<section class="hp-card"><h2>${tr('ربط الخدمات')}</h2>
      <p>${tr('طلبات الربط محفوظة لهذا المتجر. التفعيل الخارجي غير متاح بعد.')}</p>
      <h3>${tr('عنوان المنصة')}</h3>${ST.store?.url ? `<p><a class="hp-link" href="${esc(ST.store.url)}" target="_blank" rel="noopener">${esc(ST.store.url)}</a></p>` : '—'}
      <h3>${tr('الدومين الخاص')}</h3>${status(domain, 'domain')}
      <form data-hp-form="connection" data-kind="domain"><label class="hp-field"><span>${tr('الدومين الخاص')}</span>
        <input name="value" required maxlength="253" dir="ltr" placeholder="boutique.example" value="${esc(domain?.value || '')}"></label>
        <button class="hp-btn" type="submit">${tr('طلب الربط')}</button></form>
      <h3>${tr('شركة التوصيل')}</h3>${status(shipping, 'shipping')}
      <form data-hp-form="connection" data-kind="shipping"><label class="hp-field"><span>${tr('شركة التوصيل')}</span>
        <select name="value">${(ST.connections?.providers || []).map(p => `<option value="${esc(p)}" ${shipping?.value === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <button class="hp-btn" type="submit" ${ST.connections?.providers?.length ? '' : 'disabled'}>${tr('طلب الربط')}</button></form>
      ${credentials ? `<p class="hp-muted">${tr('البيانات محفوظة ومشفرة، ولم يتم التحقق من الحساب بعد.')}</p>` : ''}
      <form data-hp-form="carrier-credentials"><input type="hidden" name="provider" value="yalidine">
        <label class="hp-field"><span>${tr('معرف API')}</span><input name="apiId" required maxlength="200" autocomplete="off" dir="ltr"></label>
        <label class="hp-field"><span>${tr('رمز API')}</span><input name="apiToken" type="password" required maxlength="500" autocomplete="new-password" dir="ltr"></label>
        <button class="hp-btn" type="submit">${tr('حفظ بيانات الحساب')}</button></form>
    </section>`;
  }
  function ordersTab() {
    const agentName = id => {
      const user = ST.agents.find(a => a.id === id);
      return user?.email || user?.phone_norm || tr('غير معيّن');
    };
    return `<div class="hp-card"><h2>طلبات المتجر (${ST.orders.length})</h2>${statusHtml()}
      ${ST.queue ? `<section class="hp-card"><h3>${tr('ملخص متابعة الطلبات')}</h3><div class="hp-inline">
        ${[['بانتظار التأكيد','pending'],['جاهزة للتجهيز','ready'],['قيد التوصيل','shipping'],['تم التسليم','delivered'],['مرتجعة','returned']].map(([label,key]) => `<p>${tr(label)} · <strong>${esc(ST.queue[key] ?? 0)}</strong></p>`).join('')}
      </div></section>` : ''}
      ${ST.queue?.followups?.length ? `<section class="hp-card"><h3>${tr('متابعات متأخرة')} · ${esc(ST.queue.due)}</h3>
        ${ST.queue.followups.map(f => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(f.code)} · ${esc(f.customer)}</strong>
          <p>${esc(f.phone)} · ${tr('مسؤول المتابعة')} · ${esc(agentName(f.assignee))}</p>
          <p class="hp-muted">${esc(new Date(f.next_at).toLocaleString())}</p></div></div>`).join('')}
      </section>` : ''}
      ${ST.agents.length ? `<section class="hp-card"><h3>${tr('توزيع الطلبات')}</h3>
        ${ST.agents.map(a => `<p>${esc(agentName(a.id))} · <strong>${esc(ST.queue?.assigned?.[a.id] || 0)}</strong></p>`).join('')}
      </section>` : ''}
      ${importForm()}
      <div class="hp-inline"><label class="hp-field"><span>بحث الطلبات</span><input type="search" data-order-filter></label>
      <label class="hp-field"><span>الحالة</span><select data-order-stage>
        <option value="all">${tr('كل الطلبات')}</option><option value="pending">${tr('بانتظار التأكيد')}</option>
        <option value="due">${tr('متابعة مستحقة')}</option></select></label></div>
      ${ST.orders.length ? ST.orders.map(o => `<article class="hp-order-card" data-order-text="${esc([o.code,o.customer,o.wilaya,o.status].join(' ').toLowerCase())}"
        data-pending="${['wait','new','await_confirm'].includes(o.status)}" data-followup="${esc(o.contact?.nextAt || '')}">
        <div class="hp-row"><strong class="hp-mono">${esc(o.code)}</strong><span class="hp-badge">${esc(orderLabel(o.status))}</span></div>
        <p>${esc(o.customer)} · ${esc(o.phone)} · ${esc(o.wilaya)} / ${esc(o.commune)}</p>
        ${o.address ? `<p>${esc(o.address)}</p>` : ''}
        ${!o.commune ? `<p class="hp-muted">${tr('العنوان غير مكتمل')}</p>` : ''}
        ${o.customerHistory && o.customerHistory.total > 1 ? `<p class="hp-muted">${tr('سجل الهاتف')} · ${esc(o.customerHistory.total)} · ${tr('تم التسليم')} ${esc(o.customerHistory.delivered)} · ${tr('مرتجعة')} ${esc(o.customerHistory.returned)}</p>` : ''}
        ${o.customerHistory?.recent > 1 ? `<p class="hp-status">${tr('طلبات هذا الهاتف خلال 24 ساعة')} · ${esc(o.customerHistory.recent)}</p>` : ''}
        <p>${esc((o.items || []).map(i => i.name_snapshot + ' ×' + i.qty).join('، '))}</p>
        <p>${o.total != null ? money(o.total) : '—'}</p>
        ${['wait','new','await_confirm'].includes(o.status) ? contactForm(o) : ''}
        ${o.tracking ? `<p>رقم التتبع · <bdi>${esc(o.tracking)}</bdi> · ${esc(o.carrier)}</p>` : ''}
        ${o.shipment && ['delivered','returned'].includes(o.status) ? `<details><summary>${tr('مطابقة تحصيل الشحنة')}</summary>
          ${o.reconciliation ? `<p>${tr('صافي التحصيل')} · ${money(o.reconciliation.net)} · ${tr('الفرق عن المتوقع')} · ${money(o.reconciliation.difference)}</p>` : ''}
          <form data-hp-form="reconciliation" data-id="${esc(o.id)}">
            <label class="hp-field"><span>${tr('المبلغ المحصل')}</span><input name="collected" type="number" min="0" step="0.01" required value="${esc(o.reconciliation?.collected ?? (o.status === 'returned' ? 0 : (o.total ?? 0)))}"></label>
            <label class="hp-field"><span>${tr('رسوم التوصيل الفعلية')}</span><input name="fees" type="number" min="0" step="0.01" required value="${esc(o.reconciliation?.fees ?? 0)}"></label>
            <label class="hp-field"><span>${tr('ملاحظة التواصل')}</span><input name="note" maxlength="500" value="${esc(o.reconciliation?.note || '')}"></label>
            <button class="hp-btn secondary" type="submit">${tr('حفظ المطابقة')}</button>
          </form></details>` : ''}
        ${o.canCreateShipment ? `<details><summary>إنشاء شحنة</summary>
          <form data-hp-form="shipment" data-id="${esc(o.id)}">
            <label class="hp-field"><span>شركة التوصيل</span><input name="carrier" required maxlength="60" placeholder="Yalidine"></label>
            <label class="hp-field"><span>رقم التتبع</span><input name="tracking" required maxlength="120" dir="ltr"></label>
            <button type="submit" class="hp-btn">تسجيل الشحنة اليدوية</button></form>
          <button type="button" class="hp-btn secondary" data-hp-simulate="${esc(o.id)}">محاكاة شحنة محلية</button></details>` : ''}
        ${o.next?.length ? `<form data-hp-form="order-status" data-id="${esc(o.id)}" class="hp-inline">
          <label class="hp-field"><span>الحالة التالية</span><select name="status">
            ${o.next.map(s => `<option value="${esc(s)}">${esc(orderLabel(s))}</option>`).join('')}</select></label>
          <label class="hp-field"><span>سبب الإلغاء أو الإرجاع</span><input name="reason" maxlength="300"></label>
          <button type="submit" class="hp-btn secondary">تحديث الحالة</button></form>` : ''}
        <details><summary>سجل الطلب</summary>
          ${(o.events || []).map(e => `<p class="hp-muted">${esc(e.event_type === 'status.transition'
            ? orderLabel(e.payload?.from_status) + ' → ' + orderLabel(e.payload?.to_status) : e.event_type)} · ${esc(new Date(e.created_at).toLocaleString())}</p>`).join('') || '<p class="hp-muted">لا توجد أحداث بعد.</p>'}
        </details>
      </article>`).join('') : '<p class="hp-empty">لا توجد طلبات بعد؛ شارك رابط متجرك لتبدأ.</p>'}
      ${ST.moreOrders ? `<button type="button" class="hp-btn secondary" data-more-orders>${tr('عرض المزيد')}</button>` : ''}
    </div>`;
  }
  function filterOrderCards() {
    const q = document.querySelector('[data-order-filter]')?.value.trim().toLowerCase() || '';
    const stage = document.querySelector('[data-order-stage]')?.value || 'all';
    document.querySelectorAll('.hp-order-card').forEach(card => {
      const pending = card.dataset.pending === 'true';
      const due = pending && card.dataset.followup && new Date(card.dataset.followup).getTime() <= Date.now();
      card.hidden = !card.dataset.orderText.includes(q) || (stage === 'pending' && !pending) || (stage === 'due' && !due);
    });
  }
  function growthTab() {
    if (ST.subscription?.current?.features?.marketing === false) return `<p class="hp-empty">${tr('الميزة غير متاحة في الباقة الحالية')}</p>`;
    return `<div class="hp-grid">
      <form class="hp-card" data-hp-form="save-campaign"><h2>حفظ حملة</h2>
        <label class="hp-field"><span>الحملة</span><input name="name" required maxlength="60"></label>
        <label class="hp-field"><span>المصدر</span><input name="source" required maxlength="60" value="tiktok"></label>
        <label class="hp-field"><span>الوسيط</span><input name="medium" required maxlength="60" value="social"></label>
        <label class="hp-field"><span>${tr('عنوان صفحة الحملة')}</span><input name="landingTitle" maxlength="100"></label>
        <label class="hp-field"><span>${tr('نص تعريفي قصير')}</span><textarea name="landingCopy" maxlength="600"></textarea></label>
        <label class="hp-field"><span>${tr('منتج لإبرازه')}</span><select name="productId"><option value="">${tr('تصفح منتجات المتجر')}</option>${ST.products.filter(p => p.active).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
        <button class="hp-btn" type="submit">حفظ</button>
        ${ST.campaigns.map(c => { const q = new URLSearchParams({ lang: french() ? 'fr' : 'ar' }); const href = '/s/' + ST.store.slug + '/campaigns/' + c.id + '?' + q.toString(); return `<div class="hp-row"><div class="hp-row-main"><strong>${esc(c.name)}</strong><p><a class="hp-link hp-mono" href="${esc(href)}" target="_blank" rel="noopener">${tr('فتح صفحة الحملة')} ↗</a></p></div><button type="button" class="hp-btn sm" data-marketing-toggle="campaigns" data-id="${esc(c.id)}" data-active="${!c.active}">${c.active ? 'تعطيل' : 'تفعيل'}</button></div>`; }).join('')}
      </form>
      <form class="hp-card" data-hp-form="discount"><h2>أكواد الخصم</h2>
        <label class="hp-field"><span>رمز الخصم</span><input name="code" required minlength="3" maxlength="40" dir="ltr"></label>
        <label class="hp-field"><span>نوع الخصم</span><select name="kind"><option value="percent">نسبة مئوية</option><option value="fixed">مبلغ ثابت</option></select></label>
        <label class="hp-field"><span>قيمة الخصم</span><input name="value" type="number" min="0.01" step="0.01" required></label>
        <label class="hp-field"><span>الحد الأدنى للسلة</span><input name="minSubtotal" type="number" min="0" step="0.01" value="0"></label>
        <label class="hp-field"><span>الحد الأقصى للاستخدام</span><input name="maxUses" type="number" min="1" step="1"></label>
        <label class="hp-field"><span>بداية الخصم</span><input name="startsAt" type="date"></label>
        <label class="hp-field"><span>نهاية الخصم</span><input name="endsAt" type="date"></label>
        <button type="submit" class="hp-btn">إنشاء رمز</button>
        ${ST.discounts.map(d => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(d.code)}</strong><p>${esc(d.value)} ${d.kind === 'percent' ? '%' : 'DA'} · ${esc(d.uses)} / ${esc(d.max_uses ?? '∞')}</p></div><button type="button" class="hp-btn sm" data-marketing-toggle="discounts" data-id="${esc(d.id)}" data-active="${!d.active}">${d.active ? 'تعطيل' : 'تفعيل'}</button></div>`).join('')}
      </form>
      <form class="hp-card" data-hp-form="campaign"><h2>مولّد رابط حملة (UTM)</h2>${statusHtml()}
        <div class="hp-inline">
          <label class="hp-field"><span>المصدر</span><input name="source" value="tiktok" maxlength="60"></label>
          <label class="hp-field"><span>الوسيط</span><input name="medium" value="social" maxlength="60"></label>
          <label class="hp-field"><span>الحملة</span><input name="campaign" value="launch" maxlength="60"></label>
        </div>
        <button type="submit" class="hp-btn">توليد الرابط</button>
        ${ST.campaign ? `<p class="hp-preview hp-mono" style="margin-top:12px">${esc(ST.campaign)}</p>` : ''}
      </form>
      <div class="hp-card"><h2>مصادر الزيارات والطلبات (${ST.attribution.length})</h2>
        ${ST.attribution.length ? `<div class="hp-scroll"><table><thead><tr><th>المصدر</th><th>الحملة</th><th>الطلب</th><th>الحالة</th></tr></thead><tbody>
          ${ST.attribution.map(a => `<tr><td>${esc(a.utm_source || 'مباشر')}</td><td>${esc(a.utm_campaign || '—')}</td><td class="hp-mono">${esc(a.code || (a.order_id ? 'مرتبط' : '—'))}</td><td>${esc(a.status || 'زيارة')}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="hp-empty">لا توجد زيارات مسجلة بعد.</p>'}
      </div>
    </div>`;
  }
  function reportsTab() {
    if (ST.subscription?.current?.features?.reports === false) return `<p class="hp-empty">${tr('الميزة غير متاحة في الباقة الحالية')}</p>`;
    const a = ST.analytics;
    if (!a) return '<p class="hp-empty">لا توجد بيانات تقارير بعد.</p>';
    const t = a.totals || {}, r = a.rates || {};
    const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
    return `<div class="hp-grid">
      <form class="hp-card" data-hp-form="analytics-filter"><h2>تصفية التقرير</h2>
        <div class="hp-inline">
          <label class="hp-field"><span>من تاريخ</span><input type="date" name="from" value="${esc(a.filters?.from || '')}"></label>
          <label class="hp-field"><span>إلى تاريخ</span><input type="date" name="to" value="${esc(a.filters?.to || '')}"></label>
          <label class="hp-field"><span>الحالة</span><select name="status"><option value="">الكل</option>
            ${['new','await_confirm','confirmed','ready','shipment_created','shipped','in_transit','delivered','cancelled','returned'].map(s => `<option value="${s}" ${a.filters?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        </div>
        <div class="hp-inline" style="margin-top:10px">
          <label class="hp-field"><span>المصدر</span><input name="source" value="${esc(a.filters?.source || '')}" placeholder="tiktok"></label>
          <label class="hp-field"><span>المنتج (UUID)</span><input name="productId" dir="ltr" value="${esc(a.filters?.productId || '')}"></label>
        </div>
        <button type="submit" class="hp-btn">تطبيق</button>
      </form>
      <div class="hp-card"><h2>ملخص منفصل بوضوح</h2>
        <div class="hp-row"><div class="hp-row-main">الطلبات</div><strong>${esc(t.ordersCount ?? 0)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">إيرادات الطلبات المؤكدة فأعلى</div><strong>${money(t.confirmedRevenue)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">المبيعات المسلَّمة فقط</div><strong>${money(t.deliveredSales)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">الإلغاءات / المرتجعات</div><strong>${esc(t.cancellations ?? 0)} / ${esc(t.returns ?? 0)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">نسبة التأكيد / التسليم / الإرجاع</div><strong>${pct(r.confirmation)} / ${pct(r.delivery)} / ${pct(r.return)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">المصاريف المسجّلة</div><strong>${money(a.expensesTotal)}</strong></div>
        <div class="hp-row"><div class="hp-row-main">رسوم الشحن المحصّلة (ضمن المبيعات المسلَّمة)</div><strong>${money(t.shippingFeeEstimated)}</strong></div>
        <div class="hp-row"><div class="hp-row-main"><strong>صافي الربح التقديري</strong> <span class="hp-badge warn">تقديري</span></div><strong>${money(a.netProfitEstimate)}</strong></div>
        <p class="hp-muted" style="margin-top:10px">${esc(a.netProfitNote)}</p>
      </div>
      <form class="hp-card" data-hp-form="expense"><h2>تسجيل مصروف</h2>${statusHtml()}
        <label class="hp-field"><span>النوع</span><select name="kind"><option value="shipping">شحن</option><option value="packaging">تغليف</option><option value="ads">إعلانات</option><option value="return_cost">تكلفة إرجاع</option><option value="other">آخر</option></select></label>
        <label class="hp-field"><span>${tr('حملة مرتبطة')}</span><select name="campaignId"><option value="">—</option>${ST.campaigns.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
        <label class="hp-field"><span>المبلغ (دج) *</span><input name="amount" type="number" min="0" step="0.01" required></label>
        <label class="hp-field"><span>ملاحظة</span><input name="note" maxlength="300"></label>
        <button type="submit" class="hp-btn">إضافة المصروف</button>
        ${ST.expenses.length ? `<div style="margin-top:14px">${ST.expenses.map(e => `<div class="hp-row"><div class="hp-row-main">${esc(e.kind)} · ${esc(e.campaign_name || e.note || '—')}</div><span>${money(e.amount)}</span><button type="button" class="hp-btn danger sm" data-hp-del="expense" data-id="${esc(e.id)}">حذف</button></div>`).join('')}</div>` : '<p class="hp-muted" style="margin-top:10px">لا توجد مصاريف مسجّلة بعد.</p>'}
      </form>
      <div class="hp-card"><h2>أداء المنتجات والمصادر</h2>
        <div class="hp-muted" style="margin-bottom:8px">المنتجات</div>
        ${(a.byProduct || []).length ? `<div class="hp-scroll"><table><thead><tr><th>المنتج</th><th>الكمية المسلّمة</th><th>القيمة المسلّمة</th></tr></thead><tbody>${a.byProduct.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.delivered_qty)}</td><td>${money(x.delivered_gross)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hp-empty">لا توجد بيانات منتجات.</p>'}
        <div class="hp-muted" style="margin:14px 0 8px">المصادر</div>
        ${(a.bySource || []).length ? `<div class="hp-scroll"><table><thead><tr><th>المصدر</th><th>الطلبات</th><th>المسلَّم</th></tr></thead><tbody>${a.bySource.map(x => `<tr><td>${esc(x.source)}</td><td>${esc(x.orders_count)}</td><td>${money(x.delivered_sales)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hp-empty">لا توجد بيانات مصادر.</p>'}
      </div>
      <div class="hp-card"><h2>أداء الحملات</h2>
        ${[...new Set([...(a.byCampaign || []).map(x => x.campaign), ...(a.campaignVisitors || []).map(x => x.campaign)])].map(name => {
          const row = (a.byCampaign || []).find(x => x.campaign === name) || {};
          const visits = (a.campaignVisitors || []).find(x => x.campaign === name);
          return `<div class="hp-row"><div class="hp-row-main"><strong>${esc(name)}</strong><p>${visits ? tr('الزيارات المسجلة') + ' ' + esc(visits.visitors) + ' · ' : ''}${tr('الطلبات')} ${esc(row.orders_count || 0)} · ${tr('تم التسليم')} ${esc(row.delivered_count || 0)}</p><p class="hp-muted">${tr('تكلفة الحملة المسجلة')} · ${money(row.campaign_cost || 0)} · ${tr('تكلفة الطلب المسلّم')} · ${row.cost_per_delivery == null ? '—' : money(row.cost_per_delivery)}</p><p class="hp-muted">${tr('الصافي التقديري للحملة')} · ${money(row.campaign_net_estimate || 0)}</p></div><strong>${money(row.delivered_sales || 0)}</strong></div>`;
        }).join('') || '<p class="hp-empty">لا توجد بيانات مصادر.</p>'}
      </div>
      <div class="hp-card"><h2>أداء أكواد الخصم</h2>
        ${(a.byDiscount || []).map(x => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(x.code)}</strong><p>${tr('الاستخدامات')} ${esc(x.uses)} · ${tr('المسلَّم')} ${esc(x.delivered_count)}</p></div><strong>${money(x.discount_total)}</strong></div>`).join('') || '<p class="hp-empty">لا توجد بيانات مصادر.</p>'}
      </div>
      <div class="hp-card"><h2>المبيعات حسب اليوم</h2>
        ${(a.byDay || []).map(x => `<div class="hp-row"><span>${esc(x.day)}</span><strong>${esc(x.delivered_count)} · ${money(x.delivered_sales)}</strong></div>`).join('') || '<p class="hp-empty">لا توجد بيانات مصادر.</p>'}
      </div>
    </div>`;
  }
  function subscriptionTab() {
    const s = ST.subscription;
    if (!s) return '';
    const c = s.current, limit = n => n ? esc(n) : tr('بلا حد');
    return `<div class="hp-grid"><div class="hp-card"><h2>${tr('الباقة الحالية')}</h2>
      <strong>${esc(c.name)}</strong><div class="hp-row"><span>${tr('الطلبات الشهرية')}</span><strong>${esc(c.usage_count)} / ${limit(c.order_limit)}</strong></div>
      <div class="hp-row"><span>${tr('المنتجات المستخدمة')}</span><strong>${esc(s.productCount)} / ${limit(c.product_limit)}</strong></div>
      ${c.period_end ? `<p>${tr('نهاية الفترة')} · ${esc(new Date(c.period_end).toLocaleDateString(french() ? 'fr-DZ' : 'ar-DZ'))}</p>` : ''}
      ${s.requests.filter(r => r.status === 'pending').map(r => `<p>${tr('طلب معلق')} · ${esc(r.code)}</p>`).join('')}
      </div><div class="hp-card"><h2>${tr('الباقات')}</h2>${s.plans.map(p => `<div class="hp-row"><div class="hp-row-main"><strong>${esc(p.name)}</strong><p>${money(p.price_dzd)} · ${tr('الطلبات الشهرية')} ${limit(p.order_limit)} · ${tr('حد المنتجات')} ${limit(p.product_limit)}</p></div>
      ${p.code !== c.code || p.price_dzd > 0 ? `<button type="button" class="hp-btn sm" data-request-plan="${esc(p.code)}">${tr(p.code === c.code ? 'طلب التجديد' : 'طلب تغيير الباقة')}</button>` : ''}</div>`).join('')}</div>
      <div class="hp-card"><h2>${tr('سجل الدفعات')}</h2>${s.payments.map(p => `<div class="hp-row"><span>${esc(p.code)} · ${esc(p.reference)}</span><strong>${money(p.amount_dzd)}</strong></div>`).join('') || '—'}</div></div>`;
  }
  function paint() {
    if (!ST.active) return;
    const content = document.getElementById('content');
    if (!content) return;
    if (ST.loading) {
      content.innerHTML = `<section id="hares-store-panel" class="hp-root"><p role="status">${tr('جارٍ التحميل…')}</p></section>`;
      return;
    }
    const tabRender = { identity: identityTab, categories: categoriesTab, products: productsTab, inventory: inventoryTab, orders: ordersTab, connections: connectionsTab, growth: growthTab, reports: reportsTab, subscription: subscriptionTab }[ST.tab] || identityTab;
    ST.rendering = true;
    content.innerHTML = `<section id="hares-store-panel" class="hp-root">
      <div class="hp-head"><div><h2>متجري · HARES</h2><div class="hp-muted">الهوية والمنتجات والمخزون محكومة من الخادم، ولا تُكتب عبر /api/state</div></div>
        ${ST.store?.exists ? `<a class="hp-link" href="/api/merchant/store/preview${french() ? '?lang=fr' : ''}" target="_blank" rel="noopener">${tr('معاينة المتجر')} ↗</a>` : ''}</div>
      ${tabHtml()}${tabRender()}
    </section>`;
    localizePanel(content.querySelector('#hares-store-panel'));
    ST.rendering = false;
  }
  function activate() {
    ST.active = true;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === VIEW));
    const title = document.getElementById('viewTitle'), sub = document.getElementById('viewSubtitle');
    if (title) title.textContent = tr('متجري');
    if (sub) sub.textContent = tr('إدارة هوية المتجر والمنتجات والمخزون');
    paint();
    load();
  }
  function deactivate() { ST.active = false; }

  const nav = document.getElementById('nav');
  if (nav && !nav.querySelector(`[data-view="${VIEW}"]`)) {
    const btn = document.createElement('button');
    btn.className = 'nav-item';
    btn.dataset.view = VIEW;
    btn.innerHTML = '<svg class="ic"><use href="#i-shield"/></svg><span>متجري · HARES</span>';
    nav.appendChild(btn);
  }
  function updateLanguage() {
    const label = nav?.querySelector(`[data-view="${VIEW}"] span`);
    if (label) label.textContent = tr('متجري') + ' · HARES';
    if (ST.active) {
      const title = document.getElementById('viewTitle'), sub = document.getElementById('viewSubtitle');
      if (title) title.textContent = tr('متجري');
      if (sub) sub.textContent = tr('إدارة هوية المتجر والمنتجات والمخزون');
      paint();
    }
  }
  new MutationObserver(updateLanguage).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateLanguage();
  nav?.addEventListener('click', e => {
    const b = e.target.closest(`.nav-item[data-view="${VIEW}"]`);
    if (!b) { if (ST.active) deactivate(); return; }
    e.stopImmediatePropagation(); e.preventDefault();
    document.body.classList.remove('nav-open');
    activate();
  }, true);

  // حماية من إعادة رسم الحزمة القديمة لـ #content أثناء بقاء لوحة المتجر نشطة
  const content = document.getElementById('content');
  if (content) new MutationObserver(() => {
    if (ST.active && !ST.rendering && !content.querySelector('#hares-store-panel')) paint();
  }).observe(content, { childList: true });

  document.addEventListener('click', async e => {
    const root = e.target.closest('#hares-store-panel');
    if (!root) return;
    const templatePurchase = e.target.closest('[data-template-purchase]');
    if (templatePurchase) {
      const template = ST.templateAccess?.templates?.find(item => item.code === templatePurchase.dataset.templatePurchase);
      if (!template?.purchasable || !confirm(`طلب شراء ${template.name} بسعر ${money(template.priceDzd)}؟`)) return;
      templatePurchase.disabled = true;
      try {
        await api(`/api/merchant/templates/${encodeURIComponent(template.code)}/purchase`, 'POST', {});
        ST.msg = 'أرسلنا طلب القالب إلى مراجعة المنصة. التفعيل بعد مطابقة الدفع يدوياً.'; ST.tone = 'ok';
        await load(true);
      } catch (err) { setMsg(err.message, 'err'); templatePurchase.disabled = false; }
      return;
    }
    const cancelConnection = e.target.closest('[data-cancel-connection]');
    if (cancelConnection) {
      try {
        await api('/api/merchant/connections/' + cancelConnection.dataset.cancelConnection, 'DELETE');
        await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const restoreDesign = e.target.closest('[data-design-restore]');
    if (restoreDesign) {
      restoreDesign.disabled = true;
      try {
        await api('/api/merchant/store/design-versions/' + restoreDesign.dataset.designRestore + '/restore', 'POST', {});
        ST.msg = 'تمت استعادة التصميم'; ST.tone = 'ok';
        await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const commitImport = e.target.closest('[data-import-commit]');
    if (commitImport && importSnapshot) {
      commitImport.disabled = true;
      const output = commitImport.form.querySelector('[data-import-results]');
      try {
        const result = await api('/api/merchant/order-import/commit', 'POST', importSnapshot);
        output.innerHTML = result.results.map(r => `<p>${esc(r.line)} · ${esc(r.code || r.error)}</p>`).join('');
        importSnapshot = null;
        commitImport.hidden = true;
        const page = await api('/api/merchant/orders?limit=30');
        ST.orders = page.orders; ST.moreOrders = page.orders.length === 30;
        output.insertAdjacentHTML('beforeend', `<button type="button" class="hp-btn secondary" data-import-refresh>${tr('عرض الطلبات المحدثة')}</button>`);
      } catch (err) { output.textContent = err.message; commitImport.disabled = false; }
      return;
    }
    if (e.target.closest('[data-import-refresh]')) { paint(); return; }
    const more = e.target.closest('[data-more-orders]');
    if (more) {
      more.disabled = true;
      try {
        const page = await api('/api/merchant/orders?limit=30&offset=' + ST.orders.length);
        ST.orders.push(...page.orders); ST.moreOrders = page.orders.length === 30; paint();
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const planRequest = e.target.closest('[data-request-plan]');
    if (planRequest) {
      try {
        await api('/api/merchant/subscription/request', 'POST', { plan: planRequest.dataset.requestPlan });
        ST.msg = 'تم إرسال طلب تغيير الباقة'; ST.tone = 'ok'; await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const marketingToggle = e.target.closest('[data-marketing-toggle]');
    if (marketingToggle) {
      try {
        await api('/api/merchant/' + marketingToggle.dataset.marketingToggle + '/' + marketingToggle.dataset.id, 'PATCH', { active: marketingToggle.dataset.active === 'true' });
        await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const simulation = e.target.closest('[data-hp-simulate]');
    if (simulation) {
      simulation.disabled = true;
      try {
        await api('/api/merchant/orders/' + simulation.dataset.hpSimulate + '/shipment', 'POST', { adapter: 'simulated' });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok'; await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const mainImage = e.target.closest('[data-hp-main-image]');
    if (mainImage) {
      try {
        await api(`/api/merchant/products/${mainImage.dataset.id}/images/${mainImage.dataset.hpMainImage}`, 'PATCH', { primary: true });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok'; await load(true);
      } catch (err) { setMsg(err.message, 'err'); }
      return;
    }
    const tab = e.target.closest('[data-hp-tab]');
    if (tab) { ST.tab = tab.dataset.hpTab; ST.msg = ''; paint(); return; }
    const preset = e.target.closest('[data-hp-preset]');
    if (preset) {
      const p = PRESETS[Number(preset.dataset.hpPreset)];
      const form = root.querySelector('[data-hp-form="theme"]');
      if (p && form) { form.primary.value = p.theme['--color-primary']; form.accent.value = p.theme['--color-accent']; form.background.value = p.theme['--color-background']; updateThemePreview(form); }
      return;
    }
    const move = e.target.closest('[data-order-move]');
    if (move) {
      const item = move.closest('.hp-order-item');
      if (move.dataset.orderMove === '-1' && item.previousElementSibling) item.parentElement.insertBefore(item, item.previousElementSibling);
      if (move.dataset.orderMove === '1' && item.nextElementSibling) item.parentElement.insertBefore(item.nextElementSibling, item);
      return;
    }
    const del = e.target.closest('[data-hp-del]');
    if (del) {
      const kind = del.dataset.hpDel, id = del.dataset.id, sub = del.dataset.sub;
      const url = { category: `/api/merchant/categories/${id}`, product: `/api/merchant/products/${id}`,
        variant: `/api/merchant/products/${id}/variants/${sub}`, image: `/api/merchant/products/${id}/images/${sub}`,
        expense: `/api/merchant/expenses/${id}` }[kind];
      if (!url || !confirm('تأكيد الحذف؟')) return;
      try { await api(url, 'DELETE'); ST.msg = 'تم الحذف'; ST.tone = 'ok'; await load(true); }
      catch (err) { setMsg(err.message, 'err'); }
    }
  });

  document.addEventListener('change', e => {
    if (e.target.matches('[data-import-product]')) {
      e.target.form.querySelector('[data-import-variant]').innerHTML = inventoryVariants(e.target.value);
    }
    if (e.target.matches('[data-order-stage]')) filterOrderCards();
    if (e.target.matches('[data-hp-form="inventory"] [name="productId"]')) {
      const select = e.target.form.querySelector('[data-inventory-variant]');
      select.innerHTML = inventoryVariants(e.target.value);
    }
    const form = e.target.closest('[data-hp-form="design"]');
    if (!form) return;
    if (e.target.matches('[data-template-filter]')) filterTemplates(form);
    const preview = form.querySelector('#hp-design-preview');
    if (!preview) return;
    const fd = new FormData(form);
    preview.dataset.template = fd.get('template');
    DESIGN_FIELDS.forEach(([key]) => { preview.dataset[key] = fd.get(key); });
    const palette = TEMPLATE_PALETTES[fd.get('template')];
    if (palette && fd.has('applyPalette')) {
      preview.style.setProperty('--mini-primary', palette.primary);
      preview.style.setProperty('--mini-accent', palette.accent);
    } else {
      preview.style.setProperty('--mini-primary', preview.dataset.primary);
      preview.style.setProperty('--mini-accent', preview.dataset.accent);
    }
  });
  document.addEventListener('input', e => {
    if (e.target.closest('[data-hp-form="order-import"]')) {
      importSnapshot = null;
      const form = e.target.closest('form');
      form.querySelector('[data-import-commit]').hidden = true;
      form.querySelector('[data-import-results]').textContent = '';
    }
    if (e.target.matches('[data-contact-message]')) {
      const form = e.target.closest('form'), link = form.querySelector('[data-contact-wa]');
      if (link) link.href = 'https://wa.me/' + form.dataset.phone + '?text=' + encodeURIComponent(e.target.value);
    }
    if (e.target.matches('[data-order-filter]')) {
      filterOrderCards();
    }
    if (e.target.matches('[data-product-filter]')) {
      const q = e.target.value.trim().toLocaleLowerCase();
      document.querySelectorAll('.hp-product-item').forEach(item => { item.hidden = !item.dataset.productName.includes(q); });
    }
    if (e.target.matches('[data-template-search]')) filterTemplates(e.target.closest('form'));
    const form = e.target.closest('[data-hp-form="theme"]');
    if (form) updateThemePreview(form);
  });
  function filterTemplates(form) {
    if (!form) return;
    const query = form.querySelector('[data-template-search]').value.trim().toLowerCase();
    const group = form.querySelector('[data-template-filter]').value;
    let visible = 0;
    form.querySelectorAll('.hp-template').forEach(card => {
      const matches = (group === 'all' || card.dataset.templateGroup === group) &&
        (!query || (card.dataset.templateSearchText + ' ' + card.textContent).toLowerCase().includes(query));
      card.closest('[data-template-wrap]').hidden = !matches;
      if (matches) visible++;
    });
    form.querySelector('[data-template-empty]').hidden = visible > 0;
  }

  document.addEventListener('submit', async e => {
    const form = e.target.closest('#hares-store-panel [data-hp-form]');
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.hpForm, fd = new FormData(form);
    const val = k => String(fd.get(k) ?? '').trim();
    const variantOptions = () => {
      let options = {};
      try { options = JSON.parse(val('options') || '{}'); } catch (_) {}
      for (const key of ['color', 'size']) {
        if (val(key)) options[key] = val(key);
        else delete options[key];
      }
      return options;
    };
    const readImage = async () => {
      const file = form.elements.imageFile?.files?.[0];
      if (!file) return null;
      if (file.size > 2 * 1024 * 1024 || !['image/png','image/jpeg','image/webp'].includes(file.type))
        throw new Error(french() ? 'Image PNG, JPEG ou WebP de 2 Mo maximum' : 'الصورة يجب أن تكون PNG أو JPEG أو WebP حتى 2 ميغابايت');
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('تعذّر قراءة الصورة'));
        reader.readAsDataURL(file);
      });
    };
    try {
      if (kind === 'connection') {
        await api('/api/merchant/connections/' + form.dataset.kind, 'POST', { value: val('value') });
        ST.msg = 'طلب معلق للتهيئة'; ST.tone = 'ok';
        await load(true); return;
      }
      if (kind === 'carrier-credentials') {
        await api('/api/merchant/connections/shipping/credentials', 'PUT', {
          provider: val('provider'), apiId: val('apiId'), apiToken: val('apiToken')
        });
        form.reset();
        ST.msg = 'البيانات محفوظة ومشفرة، ولم يتم التحقق من الحساب بعد.'; ST.tone = 'ok';
        await load(true); return;
      }
      if (kind === 'store-report-response') {
        await api('/api/merchant/store-reports/' + form.dataset.id + '/response', 'POST', { response: val('response') });
        ST.msg = 'تم إرسال التوضيح للمراجعة'; ST.tone = 'ok';
        await load(true); return;
      }
      if (kind === 'order-import') {
        importSnapshot = null;
        const output = form.querySelector('[data-import-results]');
        const button = form.querySelector('[data-import-commit]');
        button.hidden = true;
        const body = { productId: val('productId'), variantId: val('variantId') || null, text: val('text') };
        const result = await api('/api/merchant/order-import/preview', 'POST', body);
        output.innerHTML = result.rows.map(r => `<p>${esc(r.line)} · ${esc(r.customer || '')} · ${esc(r.phone || '')} · ${esc(r.wilaya || '')} · ${esc(r.commune || '')} ×${esc(r.qty || '')} ${r.error ? ' · ' + esc(r.error) : ' ✓'}</p>`).join('');
        if (result.rows.some(r => !r.error)) {
          importSnapshot = { ...body, batchId: Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) };
          button.hidden = false; button.disabled = false;
        }
        return;
      }
      if (kind === 'store') {
        const body = {
          name: val('name'), slug: val('slug'), description: val('description'),
          seoTitle: val('seoTitle'), seoDescription: val('seoDescription'),
          published: form.published.checked,
          contact: val('phone') ? { phone: val('phone') } : {}
        };
        body.logoUrl = val('logoUrl');
        body.coverUrl = val('coverUrl');
        await api('/api/merchant/store', ST.store?.exists ? 'PATCH' : 'POST', body);
        ST.msg = 'تم حفظ هوية المتجر'; ST.tone = 'ok';
      } else if (kind === 'design') {
        const design = { ...Object.fromEntries(DESIGN_FIELDS.map(([key]) => [key, val(key)])),
          ...Object.fromEntries(DIMENSION_FIELDS.map(([key]) => [key, val(key) === '' ? null : Number(val(key))])),
          headline: val('headline'), tagline: val('tagline'), eyebrow: val('eyebrow') };
        const palette = fd.has('applyPalette') ? TEMPLATE_PALETTES[val('template')] : null;
        const theme = palette ? Object.fromEntries(Object.entries(palette).map(([key, value]) =>
          ['--color-' + (key === 'muted' ? 'text-muted' : key), value])) : null;
        await api('/api/merchant/store', 'PATCH', { template: val('template'), sections: { design }, ...(theme ? { theme } : {}) });
        ST.msg = 'تم حفظ التصميم'; ST.tone = 'ok';
      } else if (kind === 'theme') {
        await api('/api/merchant/store', 'PATCH', {
          theme: { '--color-primary': val('primary'), '--color-accent': val('accent'), '--color-background': val('background'),
            '--color-surface': val('surface'), '--color-text': val('text'), '--color-text-muted': val('muted'), '--color-border': val('border') }
        });
        ST.msg = 'تم حفظ الألوان مع فحص التباين'; ST.tone = 'ok';
      } else if (kind === 'sections') {
        const order = ['announcement', ...Array.from(form.querySelectorAll('[data-section]'), el => el.dataset.section)];
        await api('/api/merchant/store', 'PATCH', { sections: { hidden: fd.getAll('hidden'), order } });
        ST.msg = 'تم حفظ الأقسام'; ST.tone = 'ok';
      } else if (kind === 'category') {
        await api('/api/merchant/categories', 'POST', { name: val('name'), slug: val('slug') || undefined, sort: Number(val('sort')) || 0 });
        ST.msg = 'تمت إضافة التصنيف'; ST.tone = 'ok';
      } else if (kind === 'category-edit') {
        await api(`/api/merchant/categories/${form.dataset.id}`, 'PATCH', { name: val('name'), sort: Number(val('sort')) || 0, active: fd.has('active') });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'product' || kind === 'product-edit') {
        const imageData = kind === 'product' ? await readImage() : null;
        const body = { name: val('name'), price: Number(val('price')), stock: Number(val('stock')), sku: val('sku') || undefined,
          slug: val('slug'), description: val('description'), compareAtPrice: val('compareAtPrice') || null,
          categoryIds: fd.getAll('categoryIds'), active: fd.has('active') };
        if (fd.has('pageStyle')) body.pageStyle = val('pageStyle');
        if (kind === 'product-edit') { body.sku = val('sku'); delete body.stock; }
        const prod = await api(kind === 'product' ? '/api/merchant/products' : `/api/merchant/products/${form.dataset.id}`, kind === 'product' ? 'POST' : 'PATCH', body);
        if (kind === 'product' && val('imageUrl')) await api(`/api/merchant/products/${prod.product.id}/images`, 'POST', { url: val('imageUrl') });
        if (imageData) await api(`/api/merchant/products/${prod.product.id}/media`, 'POST', { base64: imageData });
        ST.msg = kind === 'product' ? 'تمت إضافة المنتج' : 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'image-upload') {
        const base64 = await readImage();
        if (!base64) return;
        await api(`/api/merchant/products/${form.dataset.id}/media`, 'POST', { base64, alt: val('alt') });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'image' || kind === 'image-edit') {
        const path = `/api/merchant/products/${form.dataset.id}/images`;
        await api(kind === 'image' ? path : path + '/' + form.dataset.sub, kind === 'image' ? 'POST' : 'PATCH',
          { url: val('url'), alt: val('alt'), sort: Number(val('sort')) || 0 });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'variant-edit') {
        await api(`/api/merchant/products/${form.dataset.id}/variants/${form.dataset.sub}`, 'PATCH', {
          name: val('name'), priceOverride: val('priceOverride') ? Number(val('priceOverride')) : null,
          sku: val('sku'), options: variantOptions(), active: fd.has('active')
        });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'variant') {
        await api(`/api/merchant/products/${form.dataset.id}/variants`, 'POST', {
          name: val('name'), priceOverride: val('priceOverride') ? Number(val('priceOverride')) : null, stock: Number(val('stock')) || 0,
          sku: val('sku') || null, options: variantOptions()
        });
        ST.msg = 'تمت إضافة الخيار'; ST.tone = 'ok';
      } else if (kind === 'contact') {
        const nextAt = val('nextAt') ? new Date(val('nextAt')).toISOString() : null;
        await api('/api/merchant/orders/' + form.dataset.id + '/contact', 'POST',
          { outcome: val('outcome'), assignee: val('assignee') || null, nextAt, note: val('note') });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'reconciliation') {
        await api('/api/merchant/orders/' + form.dataset.id + '/reconciliation', 'POST',
          { collected: Number(val('collected')), fees: Number(val('fees')), note: val('note') });
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'shipment' || kind === 'order-status') {
        const action = kind === 'shipment' ? 'shipment' : 'status';
        const body = kind === 'shipment' ? { adapter: 'manual', carrier: val('carrier'), tracking: val('tracking') }
          : { status: val('status'), reason: val('reason') };
        await api('/api/merchant/orders/' + form.dataset.id + '/' + action, 'POST', body);
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'inventory') {
        await api('/api/merchant/inventory/moves', 'POST', { productId: val('productId'), variantId: val('variantId') || null, delta: Number(val('delta')), reason: val('reason') });
        ST.msg = 'تم تسجيل حركة المخزون'; ST.tone = 'ok';
      } else if (kind === 'save-campaign' || kind === 'discount') {
        const body = Object.fromEntries(new FormData(form));
        await api('/api/merchant/' + (kind === 'discount' ? 'discounts' : 'campaigns'), 'POST', body);
        ST.msg = 'تم حفظ التعديلات'; ST.tone = 'ok';
      } else if (kind === 'campaign') {
        const q = new URLSearchParams({ source: val('source'), medium: val('medium'), campaign: val('campaign') });
        const j = await api('/api/merchant/campaigns/link?' + q.toString());
        ST.campaign = (location.origin || '') + (j.links?.[0]?.url || '');
        ST.msg = 'تم توليد الرابط'; ST.tone = 'ok'; paint(); return;
      } else if (kind === 'analytics-filter') {
        const q = new URLSearchParams();
        if (val('from')) q.set('from', val('from'));
        if (val('to')) q.set('to', val('to'));
        if (val('status')) q.set('status', val('status'));
        if (val('source')) q.set('source', val('source'));
        if (val('productId')) q.set('productId', val('productId'));
        ST.analytics = await api('/api/merchant/analytics?' + q.toString());
        ST.msg = 'تم تحديث التقرير'; ST.tone = 'ok'; paint(); return;
      } else if (kind === 'expense') {
        await api('/api/merchant/expenses', 'POST', { kind: val('kind'), amount: Number(val('amount')), note: val('note') || undefined, campaignId: val('campaignId') || null });
        ST.msg = 'تم تسجيل المصروف'; ST.tone = 'ok';
      }
      await load(true);
    } catch (err) { setMsg(err.message, 'err'); }
  });
})();
