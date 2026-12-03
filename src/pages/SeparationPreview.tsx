import { FounderStory } from '../components/FounderStory';
import PlatformAppHome from '../components/PlatformAppHome';
import { isPlatformAppMode } from '../lib/platformAppMode';
import { EssentialPresence } from '../components/EssentialPresence';
import { siteStructureCopy } from '../lib/siteStructureCopy';
import { SEOHead } from '../components/SEOHead';
import StructuredData from '../components/StructuredData';
import { getHomeSeoMeta } from '../lib/seoMetaTemplates';
import { generateOrganizationSchema, generateWebSiteSchema } from '../lib/structuredDataSchemas';
import { ArrowRight, Users, Compass, Building2, Briefcase, MapPin, Search, Sparkles, Play, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import CvBusinessJourney from '../components/CvBusinessJourney';
import CvCapabilitiesSection from '../components/CvCapabilitiesSection';
import SearchBar from '../components/SearchBar';
import { useLanguage } from '../context/LanguageContext';
import { useHomeData } from '../hooks/useHomeData';

function CvSectionFold({ enabled, title, summary, children, initiallyOpen = false, models = false }: { enabled: boolean; title: string; summary?: string; children: ReactNode; initiallyOpen?: boolean; models?: boolean }) {
  const { language } = useLanguage();
  const labels = ({fr:['Lire la suite','Réduire'],ar:['اقرأ المزيد','طيّ'],en:['Read more','Show less'],it:['Leggi di più','Riduci'],ru:['Подробнее','Свернуть']} as Record<string,string[]>)[language] ?? ['Lire la suite','Réduire'];
  const [expanded, setExpanded] = useState(initiallyOpen);
  useEffect(() => {
    if (!models) return;
    const openModels = () => setExpanded(true);
    const check = () => { if (['#modeles','#personnalisation'].includes(window.location.hash) || new URLSearchParams(window.location.search).get('section') === 'models' || new URLSearchParams(window.location.search).get('app-models') === '1') openModels(); };
    check();
    window.addEventListener('hashchange', check);
    window.addEventListener('dalil:choose-model', openModels);
    return () => { window.removeEventListener('hashchange', check); window.removeEventListener('dalil:choose-model', openModels); };
  }, [models]);
  if (!enabled) return <>{children}</>;
  return <section className="mx-1 my-2 rounded-xl border border-[#D4AF37]/45 bg-white">
    <div className="px-3 pt-3 pb-2">
      <h2 className="text-base font-semibold text-[#292725]">{title}</h2>
      {summary && <p className="mt-1 text-xs leading-5 text-slate-600">{summary}</p>}
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} className="mt-2 flex min-h-10 w-full items-center justify-between rounded-lg border border-[#D4AF37]/45 bg-[#FFFDF8] px-3 text-sm font-medium text-[#815E28]">{labels[expanded ? 1 : 0]}<span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span></button>
    </div>
    <div hidden={!expanded} className="border-t border-[#D4AF37]/30">{children}</div>
  </section>;
}

type Lang = 'fr' | 'ar' | 'en' | 'it' | 'ru';

const COPY: Record<Lang, {
  previewNotice: string; platformTab: string; cvTab: string; platformLabel: string;
  platformTitle: string; platformDescription: string; categories: Array<[string, string]>;
  professionalEyebrow: string; platformPromoTitle: string; platformPromoText: string;
  networkProof: (count: string) => string; certifiedProof: (count: string) => string; loadingCount: string;
  miniAppTitle: string; miniAppText: string; miniAppHighlights: string;
  certifiedTitle: string; certifiedSubtitle: string; certifiedLoading: string;
  discoverCv: string; cvLabel: string; cvTitle: string; cvSubtitle: string;
  cvDescription: string; offers: string; information: string; example: string;
  cardEyebrow: string; cardTitle: string; cardIntro: string; qrBenefit: string;
  informationBenefit: string; sharingBenefit: string; physicalCard: string;
  visibilityTitle: string; visibilityText: string; searchEyebrow: string;
  searchTitle: string; explorePlatform: string;
}> = {
  fr: {
    previewNotice: 'Maquette de séparation — aucun changement publié', platformTab: 'Accueil plateforme', cvTab: 'Votre mini-appli',
    platformLabel: 'Plateforme et annuaire tunisien', platformTitle: 'Trouvez les entreprises et les services dont vous avez besoin en Tunisie.',
    platformDescription: 'Recherchez une activité, découvrez les professionnels référencés et contactez-les directement.',
    categories: [['Santé', '/citizens/sante'], ['Éducation', '/education'], ['Commerces', '/citizens/shops'], ['Services', '/citizens/services']],
    networkProof: (count) => `Déjà ${count} fiches enregistrées. Découvrez les activités publiées sur Dalil Tounes.`,
    certifiedProof: (count) => `dont ${count} établissements certifiés Dalil Tounes.`, loadingCount: "Chargement du nombre d'activités",
    professionalEyebrow: 'Vous êtes professionnel ?',
    platformPromoTitle: 'Donnez à votre activité sa mini-appli professionnelle : claire, personnalisée et facile à partager.',
    platformPromoText: 'Présentez toutes vos informations, partagez-les par lien ou QR Code et renforcez votre présence sur Dalil Tounes ainsi que votre visibilité sur Google.',
    miniAppTitle: 'Votre entreprise vous accompagne partout',
    miniAppText: "Votre mini-appli s’installe sur l’écran d’accueil de votre téléphone comme une mini-application web personnalisée à votre entreprise. Ouvrez-la en un geste pour présenter votre activité, afficher votre QR Business et partager vos informations avec vos clients.",
    miniAppHighlights: 'Mini-application installable • QR Business toujours disponible • partage immédiat',
    certifiedTitle: 'Des CV Business certifiés, déjà visibles sur Dalil Tounes',
    certifiedSubtitle: 'Découvrez de vrais professionnels référencés sur la plateforme et ouvrez leur présentation.',
    certifiedLoading: 'Chargement des CV Business certifiés…',
    discoverCv: 'Découvrir votre mini-appli', cvLabel: 'Espace professionnel Dalil Tounes', cvTitle: 'Votre entreprise mérite mieux qu’une simple fiche.',
    cvSubtitle: 'Créez votre mini-appli professionnelle et choisissez le modèle adapté à votre métier.',
    cvDescription: 'Réunissez votre activité, vos services, vos réalisations, vos contacts et votre QR Code dans une présentation professionnelle facile à partager.',
    offers: 'Découvrir les offres', information: 'Demander des informations', example: 'Exemple réel : Aux saveurs d’Anis',
    cardEyebrow: 'Votre carte professionnelle, toujours avec vous', cardTitle: 'Présentez, partagez et faites connaître votre entreprise.',
    cardIntro: 'Lors d’un rendez-vous, d’une rencontre ou d’un événement, votre QR Business donne immédiatement accès à votre mini-appli.',
    qrBenefit: 'Un QR Code à présenter, imprimer ou faire scanner.',
    informationBenefit: 'Présentation, services, réalisations, photos, adresse, téléphone, WhatsApp, GPS et liens utiles réunis au même endroit.',
    sharingBenefit: 'Un lien facile à envoyer et à partager avec vos clients et vos contacts.',
    physicalCard: 'Vous n’avez plus besoin de distribuer systématiquement une carte de visite physique. Vous pouvez aussi y imprimer votre QR Business pour relier le papier à votre présentation numérique.',
    visibilityTitle: 'Une présence plus facile à retrouver',
    visibilityText: 'Votre mini-appli enrichit votre présence sur Dalil Tounes. Sa présentation structurée et accessible en ligne donne également à Google davantage d’informations pour comprendre et référencer votre activité. Le positionnement dans les résultats dépend ensuite des critères propres à Google.',
    searchEyebrow: 'Vous cherchez une entreprise ou un service en Tunisie ?', searchTitle: 'Retrouvez les activités référencées sur la plateforme Dalil Tounes.',
    explorePlatform: 'Explorer la plateforme',
  },
  ar: {
    previewNotice: 'نموذج الفصل — لم يتم نشر أي تغيير', platformTab: 'واجهة المنصة', cvTab: 'تطبيقك المصغّر',
    platformLabel: 'منصة ودليل مهني تونسي', platformTitle: 'اعثر على الشركات والخدمات التي تحتاجها في تونس.',
    platformDescription: 'ابحث عن نشاط، واكتشف المهنيين المدرجين وتواصل معهم مباشرة.',
    categories: [['الصحة', '/citizens/sante'], ['التعليم', '/education'], ['المتاجر', '/citizens/shops'], ['الخدمات', '/citizens/services']],
    networkProof: (count) => `تم تسجيل ${count} بطاقة، من بينها ملفات لا تزال قيد الاستكمال. اكتشف الأنشطة المنشورة على دليل تونس.`,
    certifiedProof: (count) => `من بينها ${count} مؤسسة موثّقة من دليل تونس.`, loadingCount: 'جارٍ تحميل عدد الأنشطة',
    professionalEyebrow: 'هل أنت مهني؟', platformPromoTitle: 'أنشئ تطبيقاً مصغّراً خاصاً بمؤسستك، واضحاً وسهل المشاركة.',
    platformPromoText: 'اعرض كل معلوماتك وشاركها عبر رابط أو رمز QR، وعزّز حضورك على دليل تونس وظهور نشاطك على Google.',
    miniAppTitle: 'مؤسستك ترافقك أينما ذهبت',
    miniAppText: 'يمكن تثبيت تطبيقك المصغّر على الشاشة الرئيسية لهاتفك كتطبيق ويب مصغر ومخصص لمؤسستك. افتحه بلمسة واحدة لعرض نشاطك وإظهار QR Business ومشاركة معلوماتك مع عملائك.',
    miniAppHighlights: 'تطبيق مصغر قابل للتثبيت • QR Business متاح دائماً • مشاركة فورية',
    certifiedTitle: 'نماذج CV Business موثّقة ومتاحة بالفعل على دليل تونس',
    certifiedSubtitle: 'اكتشف مهنيين حقيقيين مدرجين على المنصة وافتح عرضهم المهني.',
    certifiedLoading: 'جارٍ تحميل نماذج CV Business الموثّقة…',
    discoverCv: 'اكتشف تطبيقك المصغّر', cvLabel: 'الفضاء المهني لدليل تونس', cvTitle: 'شركتك تستحق أكثر من مجرد بطاقة بسيطة.',
    cvSubtitle: 'أنشئ تطبيقك المصغّر واختر النموذج الأنسب لمهنتك.',
    cvDescription: 'اجمع نشاطك وخدماتك وإنجازاتك ووسائل الاتصال ورمز QR في عرض مهني سهل المشاركة.',
    offers: 'اكتشف العروض', information: 'اطلب معلومات', example: 'مثال حقيقي: Aux saveurs d’Anis',
    cardEyebrow: 'بطاقتك المهنية معك دائماً', cardTitle: 'قدّم شركتك وشاركها واجعلها معروفة.',
    cardIntro: 'أثناء موعد أو لقاء أو فعالية، يتيح QR Business الوصول فوراً إلى تطبيقك المصغّر.',
    qrBenefit: 'رمز QR يمكنك عرضه أو طباعته أو جعله قابلاً للمسح.',
    informationBenefit: 'العرض والخدمات والإنجازات والصور والعنوان والهاتف وWhatsApp والموقع عبر GPS والروابط المفيدة في مكان واحد.',
    sharingBenefit: 'رابط سهل الإرسال والمشاركة مع عملائك ومعارفك.',
    physicalCard: 'لم تعد مضطراً إلى توزيع بطاقة ورقية في كل مرة. ويمكنك أيضاً طباعة QR Business عليها لربط البطاقة بعرضك الرقمي.',
    visibilityTitle: 'حضور يسهل العثور عليه',
    visibilityText: 'يعزّز تطبيقك المصغّر حضورك على دليل تونس. كما يمنح عرضه المنظم والمتاح على الإنترنت Google معلومات أكثر لفهم نشاطك وفهرسته. ويبقى ترتيب النتائج خاضعاً لمعايير Google الخاصة.',
    searchEyebrow: 'هل تبحث عن شركة أو خدمة في تونس؟', searchTitle: 'اكتشف الأنشطة المدرجة على منصة دليل تونس.', explorePlatform: 'استكشف المنصة',
  },
  en: {
    previewNotice: 'Separation preview — no changes published', platformTab: 'Platform home', cvTab: 'Your business mini-app',
    platformLabel: 'Tunisian platform and directory', platformTitle: 'Find the businesses and services you need in Tunisia.',
    platformDescription: 'Search for an activity, discover listed professionals and contact them directly.',
    categories: [['Health', '/citizens/sante'], ['Education', '/education'], ['Shops', '/citizens/shops'], ['Services', '/citizens/services']],
    networkProof: (count) => `${count} records registered, including files still being completed. Explore the published businesses on Dalil Tounes.`,
    certifiedProof: (count) => `including ${count} Dalil Tounes certified businesses.`, loadingCount: 'Loading the number of activities',
    professionalEyebrow: 'Are you a professional?', platformPromoTitle: 'Give your business a personalised mini-app that is clear and easy to share.',
    platformPromoText: 'Present all your information, share it by link or QR code and strengthen your presence on Dalil Tounes and your visibility on Google.',
    miniAppTitle: 'Take your business everywhere',
    miniAppText: 'Your business mini-app installs on your phone’s home screen as a mini web app personalized for your business. Open it in one tap to present your activity, display your Business QR and share your information with clients.',
    miniAppHighlights: 'Installable mini app • Business QR always available • instant sharing',
    certifiedTitle: 'Certified Business CVs already visible on Dalil Tounes',
    certifiedSubtitle: 'Discover real professionals listed on the platform and open their presentation.',
    certifiedLoading: 'Loading certified Business CVs…',
    discoverCv: 'Discover your business mini-app', cvLabel: 'Dalil Tounes professional space', cvTitle: 'Your business deserves more than a simple listing.',
    cvSubtitle: 'Create your business mini-app and choose the model that suits your profession.',
    cvDescription: 'Bring together your activity, services, work, contact details and QR code in a professional presentation that is easy to share.',
    offers: 'Discover the offers', information: 'Request information', example: 'Real example: Aux saveurs d’Anis',
    cardEyebrow: 'Your professional card, always with you', cardTitle: 'Present, share and promote your business.',
    cardIntro: 'At a meeting, appointment or event, your Business QR gives immediate access to your mini-app.',
    qrBenefit: 'A QR code to show, print or scan.',
    informationBenefit: 'Presentation, services, work, photos, address, phone, WhatsApp, GPS and useful links brought together in one place.',
    sharingBenefit: 'A link that is easy to send and share with clients and contacts.',
    physicalCard: 'You no longer need to hand out a physical business card every time. You can also print your Business QR on it to connect paper with your digital presentation.',
    visibilityTitle: 'A presence that is easier to find',
    visibilityText: 'Your business mini-app enriches your presence on Dalil Tounes. Its structured, accessible online presentation also gives Google more information to understand and index your activity. Ranking in results then depends on Google’s own criteria.',
    searchEyebrow: 'Looking for a business or service in Tunisia?', searchTitle: 'Find listed activities on the Dalil Tounes platform.', explorePlatform: 'Explore the platform',
  },
  it: {
    previewNotice: 'Anteprima della separazione — nessuna modifica pubblicata', platformTab: 'Home piattaforma', cvTab: 'La tua mini-app',
    platformLabel: 'Piattaforma e directory tunisina', platformTitle: 'Trova le imprese e i servizi di cui hai bisogno in Tunisia.',
    platformDescription: 'Cerca un’attività, scopri i professionisti presenti e contattali direttamente.',
    categories: [['Salute', '/citizens/sante'], ['Istruzione', '/education'], ['Negozi', '/citizens/shops'], ['Servizi', '/citizens/services']],
    networkProof: (count) => `${count} schede registrate, incluse quelle ancora da completare. Scopri le attività pubblicate su Dalil Tounes.`,
    certifiedProof: (count) => `di cui ${count} attività certificate da Dalil Tounes.`, loadingCount: 'Caricamento del numero di attività',
    professionalEyebrow: 'Sei un professionista?', platformPromoTitle: 'Dai alla tua attività una mini-app personalizzata, chiara e facile da condividere.',
    platformPromoText: 'Presenta tutte le tue informazioni, condividile tramite link o QR Code e rafforza la tua presenza su Dalil Tounes e la tua visibilità su Google.',
    miniAppTitle: 'La tua impresa ti accompagna ovunque',
    miniAppText: 'La tua mini-app si installa sulla schermata Home del telefono come una mini web app personalizzata per la tua impresa. Aprila con un gesto per presentare l’attività, mostrare il QR Business e condividere le informazioni con i clienti.',
    miniAppHighlights: 'Mini app installabile • QR Business sempre disponibile • condivisione immediata',
    certifiedTitle: 'CV Business certificati già visibili su Dalil Tounes',
    certifiedSubtitle: 'Scopri veri professionisti presenti sulla piattaforma e apri la loro presentazione.',
    certifiedLoading: 'Caricamento dei CV Business certificati…',
    discoverCv: 'Scopri la tua mini-app', cvLabel: 'Spazio professionale Dalil Tounes', cvTitle: 'La tua impresa merita più di una semplice scheda.',
    cvSubtitle: 'Crea la tua mini-app e scegli il modello adatto alla tua professione.',
    cvDescription: 'Riunisci attività, servizi, lavori, contatti e QR Code in una presentazione professionale facile da condividere.',
    offers: 'Scopri le offerte', information: 'Richiedi informazioni', example: 'Esempio reale: Aux saveurs d’Anis',
    cardEyebrow: 'La tua carta professionale, sempre con te', cardTitle: 'Presenta, condividi e fai conoscere la tua impresa.',
    cardIntro: 'Durante un appuntamento, un incontro o un evento, il tuo QR Business apre subito la tua mini-app.',
    qrBenefit: 'Un QR Code da mostrare, stampare o far scansionare.',
    informationBenefit: 'Presentazione, servizi, lavori, foto, indirizzo, telefono, WhatsApp, GPS e link utili riuniti in un solo posto.',
    sharingBenefit: 'Un link facile da inviare e condividere con clienti e contatti.',
    physicalCard: 'Non devi più distribuire ogni volta un biglietto da visita fisico. Puoi anche stamparvi il QR Business per collegare la carta alla tua presentazione digitale.',
    visibilityTitle: 'Una presenza più facile da trovare',
    visibilityText: 'La tua mini-app arricchisce la tua presenza su Dalil Tounes. La sua presentazione strutturata e accessibile online offre anche a Google più informazioni per comprendere e indicizzare la tua attività. Il posizionamento dipende poi dai criteri propri di Google.',
    searchEyebrow: 'Cerchi un’impresa o un servizio in Tunisia?', searchTitle: 'Trova le attività presenti sulla piattaforma Dalil Tounes.', explorePlatform: 'Esplora la piattaforma',
  },
  ru: {
    previewNotice: 'Макет разделения — изменения не опубликованы', platformTab: 'Главная платформы', cvTab: 'Ваше мини-приложение',
    platformLabel: 'Тунисская платформа и каталог', platformTitle: 'Найдите нужные компании и услуги в Тунисе.',
    platformDescription: 'Ищите виды деятельности, находите представленных специалистов и связывайтесь с ними напрямую.',
    categories: [['Здоровье', '/citizens/sante'], ['Образование', '/education'], ['Магазины', '/citizens/shops'], ['Услуги', '/citizens/services']],
    networkProof: (count) => `Зарегистрировано ${count} карточек, включая незаполненные. Изучите опубликованные организации на Dalil Tounes.`,
    certifiedProof: (count) => `из них ${count} компаний сертифицированы Dalil Tounes.`, loadingCount: 'Загрузка количества видов деятельности',
    professionalEyebrow: 'Вы профессионал?', platformPromoTitle: 'Представьте свой бизнес с помощью понятного и удобного мини-приложения.',
    platformPromoText: 'Покажите всю информацию, делитесь ею по ссылке или QR-коду и укрепляйте присутствие на Dalil Tounes и видимость в Google.',
    miniAppTitle: 'Ваша компания всегда с вами',
    miniAppText: 'Ваше мини-приложение устанавливается на главный экран телефона как персонализированное мини-веб-приложение вашей компании. Откройте его одним касанием, чтобы представить деятельность, показать Business QR и поделиться информацией с клиентами.',
    miniAppHighlights: 'Устанавливаемое мини-приложение • Business QR всегда под рукой • мгновенная отправка',
    certifiedTitle: 'Сертифицированные Business CV уже представлены на Dalil Tounes',
    certifiedSubtitle: 'Познакомьтесь с реальными специалистами на платформе и откройте их презентации.',
    certifiedLoading: 'Загрузка сертифицированных Business CV…',
    discoverCv: 'Узнать о мини-приложении', cvLabel: 'Профессиональное пространство Dalil Tounes', cvTitle: 'Ваш бизнес заслуживает большего, чем простая карточка.',
    cvSubtitle: 'Создайте мини-приложение и выберите модель для своей профессии.',
    cvDescription: 'Объедините деятельность, услуги, работы, контакты и QR-код в профессиональной презентации, которой легко поделиться.',
    offers: 'Посмотреть предложения', information: 'Запросить информацию', example: 'Реальный пример: Aux saveurs d’Anis',
    cardEyebrow: 'Ваша профессиональная карточка всегда с вами', cardTitle: 'Представляйте, делитесь и продвигайте свою компанию.',
    cardIntro: 'На встрече, переговорах или мероприятии ваш Business QR мгновенно открывает мини-приложение.',
    qrBenefit: 'QR-код, который можно показать, распечатать или отсканировать.',
    informationBenefit: 'Презентация, услуги, работы, фотографии, адрес, телефон, WhatsApp, GPS и полезные ссылки в одном месте.',
    sharingBenefit: 'Ссылка, которую легко отправить клиентам и контактам.',
    physicalCard: 'Больше не нужно каждый раз раздавать бумажную визитку. На ней также можно напечатать Business QR и связать её с цифровой презентацией.',
    visibilityTitle: 'Присутствие, которое легче найти',
    visibilityText: 'Мини-приложение делает ваше присутствие на Dalil Tounes более полным. Структурированная онлайн-презентация также даёт Google больше информации для понимания и индексирования вашей деятельности. Позиция в результатах зависит от собственных критериев Google.',
    searchEyebrow: 'Ищете компанию или услугу в Тунисе?', searchTitle: 'Найдите представленные виды деятельности на платформе Dalil Tounes.', explorePlatform: 'Перейти на платформу',
  },
};

const HOME_ECOSYSTEM_COPY: Record<Lang, {
  title: string; hint: string; items: Array<{ icon: string; title: string; text: string; href: string }>;
  cvBusiness: string; cvPortfolio: string; cvAdvantageTitle: string; cvAdvantageText: string;
}> = {
  fr: {
    title: 'Tout Dalil Tounes, en un coup d’œil', hint: 'Choisissez la rubrique qui vous intéresse',
    items: [
      { icon: '🇹🇳', title: 'Services citoyens', text: 'Santé, éducation, démarches et quotidien', href: '/citizens/services' },
      { icon: '📅', title: 'Agenda', text: 'Les prochains événements près de chez vous', href: '/citizens/leisure' },
      { icon: '💼', title: 'Emploi', text: 'Offres actives et entreprises qui recrutent', href: '/emplois' },
      { icon: '📖', title: 'Guides pratiques', text: 'Des réponses utiles par thématique', href: '/blog' },
      { icon: '🤝', title: 'Besoins professionnels', text: 'Demandes, stocks et partenariats B2B', href: '/besoins-professionnels' },
    ],
    cvBusiness: 'CV Business', cvPortfolio: 'CV Portfolio',
    cvAdvantageTitle: 'Votre avantage dans l’écosystème Dalil Tounes',
    cvAdvantageText: 'Votre entreprise reste visible dans les recherches et les pages qui correspondent à son activité. Avec votre mini-appli, les visiteurs découvrent immédiatement vos services, vos photos, vos horaires et tous les moyens de vous contacter.',
  },
  ar: {
    title: 'كل دليل تونس بنظرة واحدة', hint: 'اختر القسم الذي يهمّك',
    items: [
      { icon: '🇹🇳', title: 'خدمات المواطن', text: 'الصحة والتعليم والإجراءات والحياة اليومية', href: '/citizens/services' },
      { icon: '📅', title: 'الأجندة', text: 'الفعاليات القادمة بالقرب منك', href: '/citizens/leisure' },
      { icon: '💼', title: 'التشغيل', text: 'عروض عمل ومؤسسات تنتدب', href: '/emplois' },
      { icon: '📖', title: 'أدلة عملية', text: 'إجابات مفيدة حسب الموضوع', href: '/blog' },
      { icon: '🤝', title: 'احتياجات مهنية', text: 'طلبات ومخزون وشراكات بين المؤسسات', href: '/besoins-professionnels' },
    ],
    cvBusiness: 'CV Business', cvPortfolio: 'CV Portfolio',
    cvAdvantageTitle: 'ميزتك داخل منظومة دليل تونس',
    cvAdvantageText: 'تبقى مؤسستك ظاهرة في البحث والصفحات المناسبة لنشاطها. ومع تطبيقك المصغّر يكتشف الزائر فوراً خدماتك وصورك وأوقات العمل وكل وسائل الاتصال بك.',
  },
  en: {
    title: 'All of Dalil Tounes at a glance', hint: 'Choose the section you need',
    items: [
      { icon: '🇹🇳', title: 'Citizen services', text: 'Health, education, procedures and daily life', href: '/citizens/services' },
      { icon: '📅', title: 'Events', text: 'Upcoming events near you', href: '/citizens/leisure' },
      { icon: '💼', title: 'Jobs', text: 'Active opportunities and hiring businesses', href: '/emplois' },
      { icon: '📖', title: 'Practical guides', text: 'Useful answers by topic', href: '/blog' },
      { icon: '🤝', title: 'Business needs', text: 'Requests, stock and B2B partnerships', href: '/besoins-professionnels' },
    ],
    cvBusiness: 'Business CV', cvPortfolio: 'Portfolio CV',
    cvAdvantageTitle: 'Your advantage in the Dalil Tounes ecosystem',
    cvAdvantageText: 'Your business remains visible in searches and the pages relevant to its activity. With your mini-app, visitors immediately see your services, photos, opening hours and every way to contact you.',
  },
  it: {
    title: 'Tutto Dalil Tounes a colpo d’occhio', hint: 'Scegli la sezione che ti interessa',
    items: [
      { icon: '🇹🇳', title: 'Servizi ai cittadini', text: 'Salute, istruzione, pratiche e vita quotidiana', href: '/citizens/services' },
      { icon: '📅', title: 'Agenda', text: 'I prossimi eventi vicino a te', href: '/citizens/leisure' },
      { icon: '💼', title: 'Lavoro', text: 'Offerte attive e imprese che assumono', href: '/emplois' },
      { icon: '📖', title: 'Guide pratiche', text: 'Risposte utili per argomento', href: '/blog' },
      { icon: '🤝', title: 'Esigenze professionali', text: 'Richieste, stock e partnership B2B', href: '/besoins-professionnels' },
    ],
    cvBusiness: 'CV Business', cvPortfolio: 'CV Portfolio',
    cvAdvantageTitle: 'Il tuo vantaggio nell’ecosistema Dalil Tounes',
    cvAdvantageText: 'La tua impresa rimane visibile nelle ricerche e nelle pagine pertinenti alla sua attività. Con la tua mini-app, i visitatori scoprono subito servizi, foto, orari e tutti i modi per contattarti.',
  },
  ru: {
    title: 'Весь Dalil Tounes с первого взгляда', hint: 'Выберите нужный раздел',
    items: [
      { icon: '🇹🇳', title: 'Услуги для граждан', text: 'Здоровье, образование, процедуры и повседневная жизнь', href: '/citizens/services' },
      { icon: '📅', title: 'Афиша', text: 'Ближайшие события рядом с вами', href: '/citizens/leisure' },
      { icon: '💼', title: 'Работа', text: 'Актуальные вакансии и компании-работодатели', href: '/emplois' },
      { icon: '📖', title: 'Практические гиды', text: 'Полезные ответы по темам', href: '/blog' },
      { icon: '🤝', title: 'Потребности бизнеса', text: 'Запросы, запасы и B2B-партнёрства', href: '/besoins-professionnels' },
    ],
    cvBusiness: 'Business CV', cvPortfolio: 'Portfolio CV',
    cvAdvantageTitle: 'Ваше преимущество в экосистеме Dalil Tounes',
    cvAdvantageText: 'Компания остаётся видимой в поиске и подходящих разделах. Мини-приложение сразу показывает посетителям услуги, фотографии, часы работы и все способы связи.',
  },
};

type ModelChoiceProps = { selectedModel?: 'business' | 'portfolio' | null; onModelSelect?: (model: 'business' | 'portfolio') => void };
function SeparationExperience({ fixedView, embedded = false, selectedModel, onModelSelect }: { fixedView?: 'platform' | 'cv'; embedded?: boolean } & ModelChoiceProps) {
  const [previewView, setPreviewView] = useState<'platform' | 'cv'>('platform');
  const navigate = useNavigate();
  const view = fixedView ?? previewView;
  const { language } = useLanguage();
  const lang = (['fr', 'ar', 'en', 'it', 'ru'].includes(language) ? language : 'fr') as Lang;
  const t = COPY[lang];
  const ecosystem = HOME_ECOSYSTEM_COPY[lang];
  const { legacyCertifiedCount, recommendedCount } = useHomeData();
  const structure = siteStructureCopy[lang];
  const CvHeading = embedded ? 'h3' : 'h1';
  const compactCvApp = view === 'cv' && fixedView === 'cv' && isPlatformAppMode() && !embedded;
  const foldCvSections = view === 'cv' && fixedView === 'cv' && isPlatformAppMode();
  const foldCopy = ({fr:{features:'Vos contacts, services, photos, boutique et commandes réunis dans votre mini-appli.', tools:'Application mobile, QR Business et votre CV : découvrez et choisissez votre modèle.', toolsTitle:'3 outils complémentaires'},ar:{features:'جهات الاتصال والخدمات والصور والمتجر والطلبات في تطبيقك.',tools:'التطبيق ورمز QR والسيرة المهنية: اكتشف واختر النموذج.',toolsTitle:'3 أدوات متكاملة'},en:{features:'Contacts, services, photos, shop and orders in one mini-app.',tools:'Mobile app, Business QR and your CV: explore and choose your model.',toolsTitle:'3 complementary tools'},it:{features:'Contatti, servizi, foto, negozio e ordini in una mini-app.',tools:'App, QR Business e CV: scopri e scegli il modello.',toolsTitle:'3 strumenti complementari'},ru:{features:'Контакты, услуги, фото, магазин и заказы в одном приложении.',tools:'Приложение, QR Business и CV: выберите модель.',toolsTitle:'3 взаимодополняющих инструмента'}})[lang];
  const [videoOpen, setVideoOpen] = useState(false);
  useEffect(() => {
    if (!videoOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setVideoOpen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoOpen]);
  // The actual public landing page is PlatformHome (not the legacy Home.tsx).
  // Read the authoritative aggregate directly; never display the old 2 351 total
  // from a stale client cache while the current RPC is still loading.
  const [activeJobs, setActiveJobs] = useState<number | null>(null);
  const [activeTalents, setActiveTalents] = useState<number | null>(null);
  useEffect(() => {
    if (view !== 'platform') return;
    let cancelled = false;
    let busy = false;
    const refreshJobs = async () => {
      if (busy || cancelled) return;
      busy = true;
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
        const today = ['year', 'month', 'day'].map(key => parts.find(p => p.type === key)?.value).join('-');
        const { count, error } = await supabase.from('verified_job_offers').select('id', { count: 'exact', head: true }).eq('status', 'published').lte('verified_at', today).gte('review_until', today);
        if (!cancelled) setActiveJobs(error ? null : count);
        const talents = await supabase.from('emploi_public_talents').select('id', { count: 'exact', head: true });
        if (!cancelled) setActiveTalents(talents.error ? null : talents.count);
      } catch {
        if (!cancelled) { setActiveJobs(null); setActiveTalents(null); }
      } finally { busy = false; }
    };
    void refreshJobs();
    const timer = window.setInterval(refreshJobs, 300000);
    window.addEventListener('focus', refreshJobs);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener('focus', refreshJobs); };
  }, [view]);
  const jobsCountLabel = activeJobs === null ? null : {
    fr: activeJobs === 1 ? '1 offre active' : activeJobs.toLocaleString('fr-FR') + ' offres actives',
    ar: activeJobs.toLocaleString('ar-TN') + ' عروض عمل نشطة',
    en: activeJobs.toLocaleString('en-GB') + (activeJobs === 1 ? ' active job' : ' active jobs'),
    it: activeJobs.toLocaleString('it-IT') + (activeJobs === 1 ? ' offerta attiva' : ' offerte attive'),
    ru: 'Активных вакансий: ' + activeJobs.toLocaleString('ru-RU'),
  }[lang];
  const talentsCountLabel = activeTalents === null ? null : {
    fr: activeTalents.toLocaleString('fr-FR') + (activeTalents === 1 ? ' talent disponible' : ' talents disponibles'),
    ar: activeTalents.toLocaleString('ar-TN') + ' كفاءات متاحة',
    en: activeTalents.toLocaleString('en-GB') + (activeTalents === 1 ? ' available talent' : ' available talents'),
    it: activeTalents.toLocaleString('it-IT') + (activeTalents === 1 ? ' talento disponibile' : ' talenti disponibili'),
    ru: 'Доступных специалистов: ' + activeTalents.toLocaleString('ru-RU'),
  }[lang];
  const talentLinkLabel = {fr:'Rechercher un talent',ar:'البحث عن كفاءات',en:'Find talent',it:'Cerca talenti',ru:'Найти специалистов'}[lang];
  const [verifiedTotal, setVerifiedTotal] = useState<number | null>(null);
  useEffect(() => {
    if (view !== 'platform') return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const [{ createClient }, cfg] = await Promise.all([
          import('@supabase/supabase-js'),
          import('../lib/supabaseClient'),
        ]);
        const client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { data, error } = await client.rpc('get_enterprise_record_count');
        const count = Number(data);
        if (!error && Number.isSafeInteger(count) && count > 0 && !cancelled) {
          setVerifiedTotal(count);
        }
      } catch {
        // Keep the count hidden on an unavailable network, not an obsolete total.
      }
    };
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => { cancelled = true; window.removeEventListener('focus', onFocus); };
  }, [view]);
  const countsAvailable = verifiedTotal !== null;
  const localizedCount = countsAvailable ? new Intl.NumberFormat(lang === 'ar' ? 'ar-TN' : lang).format(verifiedTotal) : '—';
  const localizedRecommendedCount = countsAvailable && recommendedCount !== null ? new Intl.NumberFormat(lang === 'ar' ? 'ar-TN' : lang).format(recommendedCount) : null;
  const localizedLegacyCertifiedCount = countsAvailable ? new Intl.NumberFormat(lang === 'ar' ? 'ar-TN' : lang).format(legacyCertifiedCount) : '—';
  const heroVideoSrc = lang === 'fr'
    ? 'https://static.metricool.com/video/4610595/202609/eaaff4e56ccf4aba.mp4'
    : lang === 'ar'
      ? 'https://static.metricool.com/video/4610595/202609/0a154ec0c4a44fb7.mp4'
      : null;

  if (view === 'platform' && fixedView === 'platform' && isPlatformAppMode() && !embedded) {
    return <>
      <SEOHead {...getHomeSeoMeta()} currentPath="/" />
      <StructuredData data={[generateOrganizationSchema(), generateWebSiteSchema()]} />
      <PlatformAppHome jobsCountLabel={jobsCountLabel} talentsCountLabel={talentsCountLabel} totalCount={countsAvailable ? localizedCount : null}
        recommendedCount={localizedRecommendedCount}
        legacyCertifiedCount={countsAvailable ? localizedLegacyCertifiedCount : null} />
    </>;
  }

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className={view === 'platform' ? "premium-page premium-home" : compactCvApp ? "cv-business-app-type bg-white text-slate-900" : "bg-white text-slate-900"}>
      {compactCvApp && <style>{`
        /* App-only typography and surfaces, regardless of the preview viewport width. */
        .cv-business-app-type { background: #FFFCF7; color: #443941; }
        .cv-business-app-type section {
          background: #FFFFFF !important;
          background-image: none !important;
          border-color: rgba(185,153,79,0.28) !important;
          box-shadow: none !important;
          border-radius: 12px !important;
          padding: 12px !important;
        }
        .cv-business-app-type section > div,
        .cv-business-app-type section > div > div { gap: 12px !important; }
        .cv-business-app-type h1,
        .cv-business-app-type .public-title {
          font-size: 1.18rem !important;
          line-height: 1.38 !important;
          font-weight: 500 !important;
          letter-spacing: 0 !important;
          color: #443941 !important;
          margin-top: 8px !important;
        }
        .cv-business-app-type h2,
        .cv-business-app-type .public-heading {
          font-size: 1.04rem !important;
          line-height: 1.42 !important;
          font-weight: 500 !important;
          color: #443941 !important;
        }
        .cv-business-app-type h3 {
          font-size: 0.92rem !important;
          line-height: 1.45 !important;
          font-weight: 500 !important;
          color: #4E434B !important;
        }
        .cv-business-app-type p,
        .cv-business-app-type li {
          font-size: 0.79rem !important;
          line-height: 1.58 !important;
          font-weight: 400 !important;
          letter-spacing: normal !important;
          color: #635960 !important;
        }
        .cv-business-app-type a,
        .cv-business-app-type button,
        .cv-business-app-type summary {
          font-size: 0.78rem !important;
          font-weight: 500 !important;
          letter-spacing: normal !important;
        }
        .cv-business-app-type a,
        .cv-business-app-type button {
          background: #FFFDF8 !important;
          color: #443941 !important;
          border: 1px solid rgba(185,153,79,0.4) !important;
          box-shadow: none !important;
        }
        .cv-business-app-type [class*="shadow-"] { box-shadow: none !important; }
        .cv-business-app-type div[class*="bg-"] { background-color: #FFFDF8 !important; background-image: none !important; }
        .cv-business-app-type section [class*="text-white"],
        .cv-business-app-type section [class*="text-[#F1D783]"] { color: #554B52 !important; }
        .cv-business-app-type video,
        .cv-business-app-type img { max-height: 260px; object-fit: contain; }
        .cv-business-app-type section [class*="h-[390px]"] { height: 260px !important; }
        .cv-business-app-type [class*="rounded-[30px]"] { border-radius: 12px !important; }
        .cv-business-app-type details > summary { color: #443941 !important; }
        .cv-business-app-type [class*="font-black"],
        .cv-business-app-type [class*="font-bold"] { font-weight: 500 !important; }
      `}</style>}
      {view === 'platform' && <><SEOHead {...getHomeSeoMeta()} currentPath="/" /><StructuredData data={[generateOrganizationSchema(), generateWebSiteSchema()]} /></>}
      {!embedded && view === 'cv' && <SEOHead title={`${structure.products} | Dalil Tounes`} description={t.cvDescription} canonical="https://dalil-tounes.com/cv-business" currentPath="/cv-business" />}
      {!fixedView && <div className="sticky top-0 z-40 border-b border-[#D4AF37]/35 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <p className="hidden text-sm font-bold text-[#4A1D43] sm:block">{t.previewNotice}</p>
          <div className="grid w-full grid-cols-2 gap-2 rounded-2xl bg-[#F7F2E8] p-1.5 sm:w-auto">
            <button type="button" onClick={() => setPreviewView('platform')} className={`rounded-xl px-4 py-2.5 text-sm font-black transition ${view === 'platform' ? 'bg-[#4A1D43] text-white shadow-sm' : 'bg-white text-[#4A1D43]'}`}>{t.platformTab}</button>
            <button type="button" onClick={() => setPreviewView('cv')} className={`rounded-xl px-4 py-2.5 text-sm font-black transition ${view === 'cv' ? 'bg-[#4A1D43] text-white shadow-sm' : 'bg-white text-[#4A1D43]'}`}>{t.cvTab}</button>
          </div>
        </div>
      </div>}

      {view === 'platform' ? (
        <>
          <section className="premium-home-hero px-4 py-6 md:py-8">
            <div className="mx-auto max-w-5xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-white px-3 py-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#4A1D43] shadow-sm"><Building2 className="h-4 w-4 text-[#D4AF37]" /> {t.platformLabel}</div>
              <h1 className="mx-auto mt-4 max-w-3xl font-serif text-2xl font-normal leading-tight text-[#2E102A] md:text-3xl">{t.platformTitle}</h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-gray-600 md:text-base">{t.platformDescription}</p>
              <div className="mx-auto mt-4 max-w-3xl rounded-2xl border border-[#D4AF37]/40 bg-white p-3 shadow-sm"><SearchBar scope="global" autoSearch resultMode="redirectToResults" /></div>
              <div className="mx-auto mt-4 max-w-3xl rounded-2xl border border-[#D4AF37]/55 bg-[#FFF8E6] px-4 py-3 text-[#4A1D43] shadow-sm">
                <p className="text-base font-medium leading-relaxed md:text-base">{countsAvailable ? t.networkProof(localizedCount) : <span className="text-sm font-semibold opacity-70" role="status">{t.loadingCount}</span>}</p>
                <p className="mt-1 text-sm font-medium text-[#9A7416] md:text-base">{countsAvailable ? t.certifiedProof(localizedCertifiedCount) : <span className="text-sm font-medium opacity-70" role="status">{t.certifiedLoading}</span>}</p>
              </div>
              <nav className="premium-universes !grid !grid-cols-2 lg:!grid-cols-4" aria-label={structure.platform}>
                {structure.universes.map((universe, index) => {
                  const Icon = [Users, Compass, Building2, Briefcase][index];
                  const href = ['/citizens', '/citizens/tourism', '/subscription', '/jobs'][index];
                  if (index === 3) return <div key={href} className="min-w-0 flex flex-col gap-1"><a href={href} className="premium-universe flex-1"><Icon className="premium-universe-icon" strokeWidth={1.4} aria-hidden="true" /><span><span className="premium-universe-title">{universe.title}</span><span className="premium-universe-copy">{jobsCountLabel ?? universe.text}</span></span><ArrowRight className="premium-universe-arrow" aria-hidden="true" /></a><a href="/candidats" className="rounded-lg border border-[#D4AF37]/60 bg-white px-3 py-2 text-center text-xs font-medium text-[#292725]">{talentsCountLabel ?? talentLinkLabel}{talentsCountLabel !== null && <span className="block underline">{talentLinkLabel}</span>}</a></div>;
                  return <a key={href} href={href} className="premium-universe">
                    <Icon className="premium-universe-icon" strokeWidth={1.4} aria-hidden="true" />
                    <span><span className="premium-universe-title">{universe.title}</span><span className="premium-universe-copy">{index === 3 && jobsCountLabel !== null ? jobsCountLabel : universe.text}</span></span>
                    <ArrowRight className="premium-universe-arrow" aria-hidden="true" />
                  </a>;
                })}
              </nav>
              <details className="mx-auto mt-4 max-w-5xl rounded-2xl border border-[#D4AF37]/40 bg-white/90 p-3 text-left shadow-sm rtl:text-right sm:p-4">
                <summary className="cursor-pointer py-2 font-medium text-[#4A1D43]">{structure.services}</summary>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
                  {ecosystem.items.map(item => <button key={item.href} type="button" onClick={() => navigate(item.href)} className="group min-h-[92px] rounded-xl border border-[#E5D4B0] bg-[#FFFCF7] p-3 text-left transition hover:-translate-y-0.5 hover:border-[#B48A36] hover:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#B48A36] rtl:text-right">
                    <span className="text-lg" aria-hidden="true">{item.icon}</span>
                    <span className="mt-1 block text-sm font-medium leading-5 text-[#4A1D43]">{item.title}</span>
                    <span className="mt-1 hidden text-xs leading-4 text-gray-600 sm:block">{item.text}</span>
                  </button>)}
                </div>
              </details>
            </div>
          </section>

          <FounderStory />

          <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
            <EssentialPresence />
            <section className="rounded-2xl bg-[#2E102A] p-5 text-white" aria-label={structure.products}>
              <p className="text-xs font-medium uppercase tracking-wide text-[#F1D783]">CV Business · CV Portfolio</p>
              <h2 className="mt-2 max-w-3xl font-serif text-xl font-medium sm:text-2xl">{structure.homeCvTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-white/85">{structure.homeCvText}</p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a href="/subscription#presence-essentielle" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FFF9ED] px-4 py-3 text-center text-sm font-medium text-[#35172F]">{structure.freeAction}</a>
              <a href="/subscription#modeles" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D4AF37] px-4 py-3 text-center text-sm font-medium text-[#F1D783]">{structure.homeCvAction} <ArrowRight className="ms-2 h-4 w-4 shrink-0" aria-hidden="true" /></a>
              </div>
            </section>
          </div>
        </>
      ) : (
        <>
          {compactCvApp && <section className="mx-3 mt-3 rounded-xl border border-[#D4AF37]/40 bg-[#FFFDF8] px-3 py-3">
            <h1 className="font-serif text-base font-medium text-[#443941]">{({ fr: "Créez votre mini-application professionnelle", ar: "أنشئ تطبيقك المصغّر المهني", en: "Create your own business mini-app", it: "Crea la tua mini-app professionale", ru: "Создайте собственное мини-приложение для бизнеса" } as Record<Lang, string>)[lang]}</h1>
            <p className="mt-1 text-xs leading-5 text-[#655C62]">{({
              fr: 'Présentez votre entreprise et vendez plus facilement grâce à votre catalogue et votre boutique. Recevez des commandes et devis, laissez vos clients suivre leurs demandes et proposez fidélité, cartes cadeaux et nouveautés selon les fonctions activées. Partagez tout par lien ou QR Business.',
              ar: 'تطبيق مصغّر خاص بنشاطك وبهوية مؤسستك، يساعدك على إبراز خدماتك وتوسيع انتشارك والوصول إلى حرفاء جدد. تشاركه بسهولة عبر رابط ورمز QR Business.',
              en: 'A personalised mini-app reflecting your business, designed to showcase your services, expand your reach and connect with new customers. Easy to share with a link and Business QR code.',
              it: 'Una mini-app personalizzata per la tua impresa, per valorizzare i servizi, ampliare la visibilità e raggiungere nuovi clienti. Facile da condividere con un link e un QR Business.',
              ru: 'Персональное мини-приложение в стиле вашей компании поможет представить услуги, расширить охват и привлечь новых клиентов. Им легко поделиться по ссылке и QR-коду Business.'
            } as Record<Lang, string>)[lang]}</p>
          </section>}
          <CvSectionFold enabled={foldCvSections} summary={t.cvDescription} title={foldCvSections ? ({fr:'Votre mini-appli',ar:'تطبيقك المصغّر',en:'Your mini-app',it:'La tua mini-app',ru:'Ваше мини-приложение'} as Record<Lang,string>)[lang] : t.cvLabel}>
          <section className="border-b border-[#D4AF37]/25 bg-[radial-gradient(circle_at_top_left,rgba(212,175,55,0.18),transparent_28%),linear-gradient(135deg,#fffdf8_0%,#ffffff_52%,#fff9ed_100%)] px-3 py-4 md:py-6">
            <div className="mx-auto grid max-w-[1180px] items-center gap-4 lg:grid-cols-[1fr_0.72fr]">
              <div><div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-white px-3 py-1.5 text-xs font-black uppercase tracking-[0.14em] text-[#292725] shadow-sm"><Sparkles className="h-4 w-4 text-[#D4AF37]" /> {t.cvLabel}</div><CvHeading className="public-title mt-2 font-serif text-2xl font-medium leading-tight text-[#292725] md:text-3xl">{t.cvTitle}</CvHeading><p className="mt-2 font-serif text-lg font-medium leading-tight text-[#B58A18] md:text-xl">{t.cvSubtitle}</p><p className="mt-2 max-w-xl text-sm leading-5 text-gray-600">{t.cvDescription}</p></div>
              <div className="rounded-2xl border border-[#D4AF37]/45 bg-white/90 p-4 shadow-[0_28px_70px_rgba(74,29,67,0.16)]"><p className="mb-3 text-center text-xs font-bold text-[#292725]">{t.example}</p><div className="flex h-[280px] items-center justify-center overflow-hidden rounded-[18px] bg-[#032D21]">{compactCvApp ? <a href="/cv/aux-saveurs-anis?preview-model=business&boutique-demo=1&skip-opening=1" aria-label={lang === 'fr' ? 'Tester la vraie mini-appli avec sa boutique' : 'Open the real business mini-app demo'} className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl bg-[#FFFDF8]"><img src="/images/cv-business-portfolio-aux-saveurs-anis.png" alt={t.example} className="h-full w-full object-contain" /><span className="absolute inset-x-3 bottom-3 rounded-xl bg-[#07543F] px-3 py-3 text-center text-sm font-semibold text-white shadow-lg">{lang === 'fr' ? 'Tester la vraie mini-appli et sa boutique' : lang === 'ar' ? 'جرّب التطبيق والمتجر الحقيقيين' : 'Explore the real mini-app and shop'}</span></a> : heroVideoSrc ? <video key={heroVideoSrc} src={heroVideoSrc} controls playsInline preload="metadata" poster="/images/cv-business-portfolio-aux-saveurs-anis.png" className="h-[280px] w-auto max-w-full object-contain" aria-label={t.example} /> : <img src="/images/cv-business-portfolio-aux-saveurs-anis.png" alt="CV Business Aux saveurs d’Anis" className="h-[280px] w-auto object-contain object-top" />}</div></div>
            </div>
          </section>
          </CvSectionFold>


          <CvSectionFold enabled={foldCvSections} title={t.miniAppTitle} summary={t.miniAppText}>
          <section className="mx-auto max-w-5xl space-y-2 px-3 py-3">
            <h2 className="font-serif text-xl font-bold text-[#292725]">{t.miniAppTitle}</h2>
            <p className="text-sm leading-5 text-slate-600">{t.miniAppText}</p>
            <p className="text-sm font-bold text-[#9A7416]">{t.miniAppHighlights}</p>
            <h3 className="font-bold text-[#292725]">{ecosystem.cvAdvantageTitle}</h3>
            <p className="text-sm leading-5 text-slate-600">{ecosystem.cvAdvantageText}</p>
          </section>
          </CvSectionFold>

          <CvSectionFold enabled={foldCvSections} summary={foldCopy.features} title={lang === 'fr' ? 'Fonctionnalités de votre mini-appli' : lang === 'ar' ? 'مميزات تطبيقك المصغّر' : lang === 'en' ? 'Your mini-app features' : lang === 'it' ? 'Funzioni della tua mini-app' : 'Возможности мини-приложения'}>
          <CvCapabilitiesSection language={lang} showActions={false} />
          </CvSectionFold>

          <CvSectionFold enabled={foldCvSections} title={foldCopy.toolsTitle} summary={foldCopy.tools} models>
          <CvBusinessJourney language={lang} showVideo={!heroVideoSrc} selectedModel={selectedModel} onModelSelect={onModelSelect} />
          </CvSectionFold>

          {!embedded && (<section className="bg-[#2E102A] px-4 py-7 text-white"><div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left rtl:sm:text-right"><div><p className="text-xs font-black uppercase tracking-[0.16em] text-[#F1D783]">{t.searchEyebrow}</p><h2 className="mt-2 max-w-3xl font-serif text-2xl font-bold">{t.searchTitle}</h2></div><button type="button" onClick={() => fixedView ? navigate('/') : setPreviewView('platform')} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#D4AF37] px-5 py-3 text-sm font-black text-[#F1D783]"><Search className="h-4 w-4" /> {t.explorePlatform}</button></div></section>)}
        </>
      )}
      {compactCvApp && videoOpen && <div role="presentation" className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) setVideoOpen(false); }}>
        <div role="dialog" aria-modal="true" aria-label={t.example} className="relative w-full max-w-3xl rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF8] p-3 shadow-xl">
          <button type="button" onClick={() => setVideoOpen(false)} aria-label={lang === 'fr' ? 'Fermer la vidéo' : lang === 'ar' ? 'إغلاق الفيديو' : lang === 'en' ? 'Close video' : lang === 'it' ? 'Chiudi il video' : 'Закрыть видео'}
            className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-white text-[#4A1D43]"><X className="h-5 w-5" /></button>
          <p className="mb-3 pr-12 text-sm font-medium text-[#4A1D43]">{t.example}</p>
          {heroVideoSrc ? <video key={heroVideoSrc} src={heroVideoSrc} poster="/images/cv-business-portfolio-aux-saveurs-anis.png" controls autoPlay playsInline preload="metadata" className="max-h-[78dvh] w-full rounded-xl bg-black object-contain" /> : <img src="/images/cv-business-portfolio-aux-saveurs-anis.png" alt={t.example} className="max-h-[78dvh] w-full rounded-xl object-contain" />}
        </div>
      </div>}
    </div>
  );
}

export function PlatformHome() {
  return <SeparationExperience fixedView="platform" />;
}

export function CvBusinessHome({ embedded = false, selectedModel, onModelSelect }: { embedded?: boolean } & ModelChoiceProps) {
  return <SeparationExperience fixedView="cv" embedded={embedded} selectedModel={selectedModel} onModelSelect={onModelSelect} />;
}

export default function SeparationPreview() {
  return <SeparationExperience />;
}
