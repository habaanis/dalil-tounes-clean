import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Phone, Building2, X, Plus, ExternalLink, ChevronDown, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTranslation } from '../lib/i18n';
import LocationSelectTunisie from '../components/LocationSelectTunisie';
import VehicleTypeAutocomplete from '../components/VehicleTypeAutocomplete';
import MeilleursSection from '../components/MeilleursSection';
import SearchBar from '../components/SearchBar';
import { Link } from 'react-router-dom';
import MedicalTransportCard from '../components/MedicalTransportCard';
import MedicalTransportRegistrationForm from '../components/MedicalTransportRegistrationForm';
import { supabase } from '../lib/supabaseClient';
import { getSupabaseImageUrl } from '../lib/imageUtils';

type PublicLanguage = 'fr' | 'ar' | 'en' | 'it' | 'ru';

interface TransportFilters {
  gouvernorat: string;
  vehicleType: string;
  urgenceOnly: boolean;
}

const COPY: Record<PublicLanguage, {
  back: string;
  pageTitle: string;
  heroAlt: string;
  sector: string;
  bestTitle: string;
  guideTitle: string;
  guideExcerpt: string;
  improving: string;
  transportAlt: string;
  transportTitle: string;
  transportSubtitle: string;
  governorate: string;
  search: string;
  searching: string;
  providerSing: string;
  providerPlur: string;
  availableSing: string;
  availablePlur: string;
  noProvider: string;
  modifyCriteria: string;
  ctaTitle: string;
  ctaText: string;
  ctaButton: string;
  close: string;
  preferredTitle: string;
  preferredSubtitle: string;
  transportPrompt: string;
  officialTitle: string;
  officialLinks: [string, string, string];
}> = {
  fr: {
    back: 'Retour',
    pageTitle: 'Santé',
    heroAlt: 'Soins médicaux et urgences en Tunisie',
    sector: 'professionnels de santé',
    bestTitle: 'Entreprises les plus recommandées par les clients',
    guideTitle: 'Comment choisir son médecin en Tunisie ?',
    guideExcerpt: "Trouver le bon médecin n'est pas toujours simple. Voici les questions à se poser avant de prendre rendez-vous.",
    improving: "Section en cours d'amélioration",
    transportAlt: 'Ambulance et transport médical en Tunisie',
    transportTitle: 'Trouver un transport médical adapté',
    transportSubtitle: 'Recherchez un service de transport médical selon votre région et vos besoins.',
    governorate: 'Choisir un gouvernorat',
    search: 'Rechercher un transport',
    searching: 'Recherche des prestataires...',
    providerSing: 'prestataire',
    providerPlur: 'prestataires',
    availableSing: 'disponible',
    availablePlur: 'disponibles',
    noProvider: 'Aucun prestataire trouvé',
    modifyCriteria: 'Essayez de modifier vos critères de recherche',
    ctaTitle: 'Vous avez un véhicule adapté ?',
    ctaText: 'Rejoignez notre réseau de prestataires de transport médical et aidez les citoyens à accéder plus facilement aux soins. Inscription gratuite et simple.',
    ctaButton: "S'inscrire comme prestataire",
    close: 'Fermer',
    preferredTitle: 'Les professionnels de santé recommandés près de chez vous',
    preferredSubtitle: 'Médecins, spécialistes et services de santé évalués par leurs patients',
    transportPrompt: 'Sélectionnez vos critères puis lancez la recherche.',
    officialTitle: 'Services de santé officiels utiles',
    officialLinks: ['Mon espace et mes démarches CNAM', 'Trouver un bureau CNAM', 'Ministère de la Santé'],
  },
  ar: {
    back: 'رجوع',
    pageTitle: 'الصحة',
    heroAlt: 'الرعاية الطبية وخدمات الطوارئ في تونس',
    sector: 'المهنيين الصحيين',
    bestTitle: 'المؤسسات الأكثر توصية من قبل العملاء',
    guideTitle: 'كيف تختار طبيبك في تونس؟',
    guideExcerpt: 'اختيار الطبيب المناسب ليس دائماً سهلاً. إليك أهم الأسئلة التي يمكن طرحها قبل حجز موعد.',
    improving: 'نعمل حالياً على تطوير هذا القسم',
    transportAlt: 'سيارة إسعاف ونقل طبي في تونس',
    transportTitle: 'ابحث عن نقل طبي ملائم',
    transportSubtitle: 'ابحث عن خدمة نقل طبي حسب ولايتك واحتياجاتك.',
    governorate: 'اختر الولاية',
    search: 'بحث',
    searching: 'جارٍ البحث عن مقدمي الخدمة...',
    providerSing: 'مقدم خدمة',
    providerPlur: 'مقدمي خدمة',
    availableSing: 'متاح',
    availablePlur: 'متاحون',
    noProvider: 'لم يتم العثور على مقدم خدمة',
    modifyCriteria: 'حاول تعديل معايير البحث',
    ctaTitle: 'هل لديك مركبة مهيأة؟',
    ctaText: 'انضم إلى شبكة مقدمي خدمات النقل الطبي وساعد المواطنين على الوصول إلى الرعاية بسهولة أكبر. التسجيل مجاني وبسيط.',
    ctaButton: 'التسجيل كمقدم خدمة',
    close: 'إغلاق',
    preferredTitle: 'المهنيون الصحيون الموصى بهم بالقرب منك',
    preferredSubtitle: 'أطباء وأخصائيون وخدمات صحية قيّمها مرضاهم',
    transportPrompt: 'اختر معاييرك ثم ابدأ البحث.',
    officialTitle: 'خدمات صحية رسمية مفيدة',
    officialLinks: ['فضاء المضمون الاجتماعي وخدمات CNAM', 'العثور على مكتب CNAM', 'وزارة الصحة'],
  },
  en: {
    back: 'Back',
    pageTitle: 'Health',
    heroAlt: 'Medical care and emergency services in Tunisia',
    sector: 'healthcare professionals',
    bestTitle: 'Most recommended businesses by customers',
    guideTitle: 'How to choose your doctor in Tunisia?',
    guideExcerpt: 'Finding the right doctor is not always easy. Here are the key questions to consider before booking an appointment.',
    improving: 'This section is being improved',
    transportAlt: 'Ambulance and medical transport in Tunisia',
    transportTitle: 'Find suitable medical transport',
    transportSubtitle: 'Find a medical transport service based on your region and needs.',
    governorate: 'Choose a governorate',
    search: 'Search',
    searching: 'Searching for providers...',
    providerSing: 'provider',
    providerPlur: 'providers',
    availableSing: 'available',
    availablePlur: 'available',
    noProvider: 'No provider found',
    modifyCriteria: 'Try changing your search criteria',
    ctaTitle: 'Do you have an adapted vehicle?',
    ctaText: 'Join our medical transport provider network and help citizens access care more easily. Registration is free and simple.',
    ctaButton: 'Register as a provider',
    close: 'Close',
    preferredTitle: 'Recommended healthcare professionals near you',
    preferredSubtitle: 'Doctors, specialists and health services rated by their patients',
    transportPrompt: 'Select your criteria, then start the search.',
    officialTitle: 'Useful official health services',
    officialLinks: ['CNAM account and procedures', 'Find a CNAM office', 'Ministry of Health'],
  },
  it: {
    back: 'Indietro',
    pageTitle: 'Salute',
    heroAlt: 'Cure mediche e servizi di emergenza in Tunisia',
    sector: 'professionisti sanitari',
    bestTitle: 'Aziende più raccomandate dai clienti',
    guideTitle: 'Come scegliere il proprio medico in Tunisia?',
    guideExcerpt: 'Trovare il medico giusto non è sempre semplice. Ecco le domande principali da porsi prima di prenotare una visita.',
    improving: 'Questa sezione è in fase di miglioramento',
    transportAlt: 'Ambulanza e trasporto medico in Tunisia',
    transportTitle: 'Trova un trasporto medico adatto',
    transportSubtitle: 'Trova un servizio di trasporto medico in base alla tua regione e alle tue esigenze.',
    governorate: 'Governatorato',
    search: 'Cerca',
    searching: 'Ricerca dei fornitori...',
    providerSing: 'fornitore',
    providerPlur: 'fornitori',
    availableSing: 'disponibile',
    availablePlur: 'disponibili',
    noProvider: 'Nessun fornitore trovato',
    modifyCriteria: 'Prova a modificare i criteri di ricerca',
    ctaTitle: 'Hai un veicolo adattato?',
    ctaText: "Unisciti alla nostra rete di trasporto medico e aiuta i cittadini ad accedere più facilmente alle cure. L'iscrizione è gratuita e semplice.",
    ctaButton: 'Registrati come fornitore',
    close: 'Chiudi',
    preferredTitle: 'Professionisti sanitari consigliati vicino a te',
    preferredSubtitle: 'Medici, specialisti e servizi sanitari valutati dai loro pazienti',
    transportPrompt: 'Seleziona i criteri, quindi avvia la ricerca.',
    officialTitle: 'Servizi sanitari ufficiali utili',
    officialLinks: ['Area personale e pratiche CNAM', 'Trova un ufficio CNAM', 'Ministero della Salute'],
  },
  ru: {
    back: 'Назад',
    pageTitle: 'Здоровье',
    heroAlt: 'Медицинская помощь и экстренные службы в Тунисе',
    sector: 'медицинские специалисты',
    bestTitle: 'Компании, которые чаще всего рекомендуют клиенты',
    guideTitle: 'Как выбрать врача в Тунисе?',
    guideExcerpt: 'Найти подходящего врача не всегда просто. Вот основные вопросы, которые стоит учесть перед записью на приём.',
    improving: 'Этот раздел сейчас улучшается',
    transportAlt: 'Скорая помощь и медицинский транспорт в Тунисе',
    transportTitle: 'Найти подходящий медицинский транспорт',
    transportSubtitle: 'Найдите услугу медицинского транспорта с учетом региона и ваших потребностей.',
    governorate: 'Губернаторство',
    search: 'Искать',
    searching: 'Поиск поставщиков услуг...',
    providerSing: 'поставщик',
    providerPlur: 'поставщики',
    availableSing: 'доступен',
    availablePlur: 'доступны',
    noProvider: 'Поставщики не найдены',
    modifyCriteria: 'Попробуйте изменить параметры поиска',
    ctaTitle: 'У вас есть адаптированный транспорт?',
    ctaText: 'Присоединяйтесь к сети медицинского транспорта и помогайте людям легче получать необходимую помощь. Регистрация бесплатная и простая.',
    ctaButton: 'Зарегистрироваться как поставщик',
    close: 'Закрыть',
    preferredTitle: 'Рекомендуемые медицинские специалисты рядом с вами',
    preferredSubtitle: 'Врачи, специалисты и медицинские службы по оценкам пациентов',
    transportPrompt: 'Выберите критерии и запустите поиск.',
    officialTitle: 'Полезные официальные медицинские сервисы',
    officialLinks: ['Личный кабинет и услуги CNAM', 'Найти отделение CNAM', 'Министерство здравоохранения'],
  },
};

interface CitizensHealthProps {
  onNavigate?: (page: never) => void;
}

export default function CitizensHealth(_props: CitizensHealthProps) {
  void _props;
  const { language } = useLanguage();
  const t = useTranslation(language);
  const lang = (['fr', 'ar', 'en', 'it', 'ru'].includes(language) ? language : 'fr') as PublicLanguage;
  const c = COPY[lang];
  const isRTL = lang === 'ar';

  const [transportCity, setTransportCity] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [transportProviders, setTransportProviders] = useState<React.ComponentProps<typeof MedicalTransportCard>['provider'][]>([]);
  const [loadingTransport, setLoadingTransport] = useState(false);
  const [hasSearchedTransport, setHasSearchedTransport] = useState(false);
  const [showTransportModal, setShowTransportModal] = useState(false);

  const emergencyNumbers = useMemo(() => ([
    { num: '190', label: t.health.emergency.samu },
    { num: '198', label: t.health.emergency.civil },
    { num: '197', label: t.health.emergency.police },
  ]), [t]);

  const searchTransport = async (filters: TransportFilters) => {
    setHasSearchedTransport(true);
    setLoadingTransport(true);
    try {
      let query = supabase
        .from('medical_transport_providers')
        .select('*')
        .order('est_premium', { ascending: false })
        .order('created_at', { ascending: false });

      if (filters.gouvernorat) query = query.eq('governorate', filters.gouvernorat);
      if (filters.vehicleType) query = query.eq('vehicle_type', filters.vehicleType);
      if (filters.urgenceOnly) query = query.eq('vehicle_type', 'Ambulance').eq('est_disponible_nuit', true);

      const { data, error } = await query.limit(50);
      if (error) {
        console.error('Error fetching transport providers:', error);
        setTransportProviders([]);
      } else {
        setTransportProviders(data ?? []);
      }
    } finally {
      setLoadingTransport(false);
    }
  };

  return (
    <div className="public-surface min-h-screen bg-gradient-to-b from-white to-gray-50" dir={isRTL ? 'rtl' : 'ltr'}>
      <section className="relative w-full overflow-hidden rounded-b-3xl shadow-lg">
        <img src={getSupabaseImageUrl('sante.jpg')} alt={c.heroAlt} className="absolute inset-0 w-full h-full object-cover" decoding="async" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 to-[#3B3426]/60" />
        <div className="relative min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-7">
          <motion.h1 initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6 }} className="public-title text-4xl md:text-5xl font-light text-[#D4AF37] mb-3 drop-shadow-lg" style={{ fontFamily: "'Playfair Display', serif" }}>
            {c.pageTitle}
          </motion.h1>
          <motion.p initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, delay: 0.1 }} className="text-base md:text-lg font-light text-white/95 max-w-3xl leading-relaxed drop-shadow-lg">
            {t.health.hero.description}
          </motion.p>
        </div>
      </section>

      <section className="py-2 px-4 relative z-[9999]" style={{ overflow: 'visible' }}>
        <div className="max-w-5xl mx-auto" style={{ overflow: 'visible' }}>
          <div className="bg-white rounded-xl shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-[#D4AF37] p-2.5 md:p-3" style={{ overflow: 'visible' }}>
            <SearchBar
              scope="sante"
              intentEnabled={false}
              enabled
              resultMode="redirectToResults"
              preferredTitle={c.preferredTitle}
              preferredSubtitle={c.preferredSubtitle}
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-3">
        <Link to="/citizens/health/thermalisme" className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-[#C9A65D] bg-[#FFF9ED] px-4 py-3 text-sm font-semibold text-[#292725] transition hover:bg-[#FFF1D7]">
          <span>♨️ {language === 'ar' ? 'الحمامات المعدنية والعيون الطبيعية والرفاه' : language === 'en' ? 'Thermal baths, natural springs and wellness' : language === 'it' ? 'Terme, sorgenti naturali e benessere' : language === 'ru' ? 'Термальные купальни, источники и отдых' : 'Thermalisme, sources naturelles et bien-être'}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#9B772D]" aria-hidden="true" />
        </Link>
      </div>

      <section className="mx-auto max-w-5xl px-4 pb-3">
        <details className="group rounded-xl border border-[#C9A65D] bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-[#292725] [&::-webkit-details-marker]:hidden">
            <span>⭐ {c.bestTitle}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#B28A44] transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#C9A65D]/40 pt-3">
            <MeilleursSection
          secteurLabel={c.sector}
          listePage="santé"
          accentColor="#B28A44"
          sectionTitle={c.bestTitle}
          useGoogleRecommendationCriteria
          showSearchCta={false}
              blogArticle={{ title: c.guideTitle, excerpt: c.guideExcerpt, slug: 'comment-choisir-son-medecin' }}
            />
          </div>
        </details>
      </section>

      <section className="px-4 pb-3">
        <details className="group mx-auto max-w-5xl overflow-visible rounded-xl border border-[#C9A65D] bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#292725] [&::-webkit-details-marker]:hidden">
            <span>🚑 {c.transportTitle}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#B28A44] transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#C9A65D]/40 px-3 pb-3 pt-3">
          <div className="relative mb-3 min-h-[150px] overflow-hidden rounded-xl border border-[#C9A65D] bg-[#FFF8EA] shadow-sm sm:min-h-[170px]">
            <img src={getSupabaseImageUrl('sante_banner.webp')} alt={c.transportAlt} className="absolute inset-0 h-full w-full object-cover object-center opacity-85" decoding="async" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#FFF8EA]/95 via-[#FFF8EA]/90 to-[#FFF8EA]/55" />
            <div className="relative flex min-h-[150px] flex-col justify-center px-4 py-5 text-start sm:min-h-[170px] sm:px-6">
              <h2 className="public-heading max-w-lg font-serif text-xl font-semibold leading-tight text-[#292725] md:text-2xl">{c.transportTitle}</h2>
              <p className="mt-2 max-w-lg text-sm leading-5 text-[#514D47]">{c.transportSubtitle}</p>
            </div>
          </div>

          <div className="mb-4 grid gap-3 rounded-xl border border-[#C9A65D] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end sm:p-4">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-semibold text-[#292725]">{c.governorate}</label>
              <LocationSelectTunisie value={transportCity} onChange={setTransportCity} placeholder={c.governorate} className="rounded-lg text-sm" />
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-semibold text-[#292725]">{lang === 'ar' ? 'نوع النقل الطبي' : lang === 'en' ? 'Medical transport type' : lang === 'it' ? 'Tipo di trasporto medico' : lang === 'ru' ? 'Тип медицинского транспорта' : 'Type de transport médical'}</label>
              <VehicleTypeAutocomplete value={vehicleType} onChange={setVehicleType} placeholder={lang === 'ar' ? 'اختر وسيلة النقل' : lang === 'en' ? 'Choose a transport type' : lang === 'it' ? 'Scegli un tipo di trasporto' : lang === 'ru' ? 'Выберите тип транспорта' : 'Choisir un transport adapté'} />
            </div>
            <button type="button" onClick={() => searchTransport({ gouvernorat: transportCity, vehicleType, urgenceOnly: false })} className="min-h-11 rounded-lg border border-[#C9A65D] bg-[#B62226] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#931D23]">{c.search}</button>
          </div>

          {loadingTransport ? (
            <div className="text-center py-16">
              <div className="inline-block w-12 h-12 border-4 border-[#C9A65D] border-t-transparent rounded-full animate-spin" />
              <p className="mt-4 text-[#292725]">{c.searching}</p>
            </div>
          ) : !hasSearchedTransport ? null : transportProviders.length > 0 ? (
            <div className="mt-8">
              <h3 className="text-2xl font-light text-[#292725] mb-6" style={{ fontFamily: "'Playfair Display', serif" }}>
                {transportProviders.length} {transportProviders.length > 1 ? c.providerPlur : c.providerSing} {transportProviders.length > 1 ? c.availablePlur : c.availableSing}
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {transportProviders.map((provider) => <MedicalTransportCard key={provider.id} provider={provider} />)}
              </div>
            </div>
          ) : (
            <div className="mt-8 text-center py-12 bg-white rounded-xl border border-[#D4AF37]">
              <Building2 className="w-16 h-16 text-[#D4AF37]/50 mx-auto mb-4" />
              <p className="text-[#292725] mb-2 font-medium">{c.noProvider}</p>
              <p className="text-sm text-gray-500">{c.modifyCriteria}</p>
            </div>
          )}

          <details className="group mt-5 rounded-xl border border-[#C9A65D] bg-[#FFF9ED]">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#292725] [&::-webkit-details-marker]:hidden">
              <span>🚑 {c.ctaTitle}</span><ChevronDown className="h-4 w-4 shrink-0 text-[#B28A44] transition group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-[#C9A65D]/40 p-3">
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }} className="rounded-xl border border-[#C9A65D] bg-[#FFF9ED] px-4 py-3 text-center">
            <div className="max-w-2xl mx-auto">
              <h3 className="text-lg font-semibold text-[#292725] mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>{c.ctaTitle}</h3>
              <p className="text-gray-700 text-sm mb-3 leading-relaxed">{c.ctaText}</p>
              <button onClick={() => setShowTransportModal(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#C9A65D] bg-[#B62226] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#931D23]">
                <Plus className="w-4 h-4" />{c.ctaButton}
              </button>
            </div>
          </motion.div>
            </div>
          </details>
          </div>
        </details>
      </section>

      {showTransportModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative bg-white rounded-xl shadow-sm max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <button aria-label={c.close} title={c.close} onClick={() => setShowTransportModal(false)} className={`sticky top-4 z-10 p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition ${isRTL ? 'left-4 float-left' : 'right-4 float-right'}`}>
              <X className="w-5 h-5 text-gray-600" />
            </button>
            <MedicalTransportRegistrationForm onSuccess={() => setTimeout(() => setShowTransportModal(false), 2500)} onCancel={() => setShowTransportModal(false)} />
          </motion.div>
        </div>
      )}

      <section className="mx-auto max-w-5xl space-y-3 px-4 pb-8">
        <details className="group rounded-xl border border-[#C9A65D] bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#292725] [&::-webkit-details-marker]:hidden">
            <span>ℹ️ {lang === 'ar' ? 'معلومات ونصائح صحية' : lang === 'en' ? 'Practical health information' : 'Informations et conseils pratiques'}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#B28A44] transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#C9A65D]/40 pt-3">
      <section className="px-3 pb-3">
        <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-[#D4AF37] p-4 hover:shadow-lg transition-all duration-300"><h4 className="text-sm font-medium text-[#292725] mb-1.5" style={{ fontFamily: "'Playfair Display', serif" }}>{t.health.info.cnamTitle}</h4><p className="text-xs text-gray-700">{t.health.info.cnamBody}</p></div>
          <div className="bg-white rounded-xl border border-[#D4AF37] p-4 hover:shadow-lg transition-all duration-300"><h4 className="text-sm font-medium text-[#292725] mb-1.5" style={{ fontFamily: "'Playfair Display', serif" }}>{t.health.info.csbTitle}</h4><p className="text-xs text-gray-700">{t.health.info.csbBody}</p></div>
          <div className="bg-white rounded-xl border border-[#D4AF37] p-4 hover:shadow-lg transition-all duration-300"><h4 className="text-sm font-medium text-[#292725] mb-1.5" style={{ fontFamily: "'Playfair Display', serif" }}>{t.health.info.tipsTitle}</h4><p className="text-xs text-gray-700">{t.health.info.tipsBody}</p></div>
        </div>
      </section>


          </div>
        </details>
        <details className="group rounded-xl border border-[#C9A65D] bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#292725] [&::-webkit-details-marker]:hidden">
            <span>🔗 {c.officialTitle}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[#B28A44] transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#C9A65D]/40 pt-3">
      <section className="px-3 pb-3" aria-labelledby="official-health-links">
        <div className="max-w-5xl mx-auto">
          <h2 id="official-health-links" className="public-heading text-xl font-semibold text-[#292725] text-center mb-4" style={{ fontFamily: "'Playfair Display', serif" }}>{c.officialTitle}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              { label: c.officialLinks[0], href: 'https://www.cnam.nat.tn/services-en-ligne.jsp' },
              { label: c.officialLinks[1], href: 'https://www.cnam.nat.tn/ar_bureauxMap.jsp' },
              { label: c.officialLinks[2], href: 'https://www.sante.gov.tn/' },
            ].map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37] bg-white p-4 text-sm font-semibold text-[#292725] hover:bg-[#D4AF37]/10 transition-colors">
                <span>{link.label}</span>
                <ExternalLink className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </section>
          </div>
        </details>
      </section>

      <section className="px-4 pt-1 pb-7">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border border-[#C9A65D] bg-[#FFF9ED] px-3 py-4 shadow-sm">
            <div className="text-center mb-2">
              <h2 className="public-heading text-xl font-semibold text-[#292725]" style={{ fontFamily: "'Playfair Display', serif" }}>{t.health.emergency.title}</h2>
              <p className="text-[10px] text-gray-600 mt-0.5">{t.health.emergency.subtitle}</p>
            </div>
            <div className="flex flex-col md:flex-row justify-center gap-2">
              {emergencyNumbers.map((n) => (
                <a key={n.num} href={`tel:${n.num}`} className="flex w-full flex-col items-center rounded-lg border border-[#C9A65D] bg-white px-3 py-2 shadow-sm transition hover:bg-[#FFF0DC] md:w-[140px]">
                  <Phone className="mb-1 h-4 w-4 text-[#B62226]" />
                  <div className="text-lg font-semibold leading-none text-[#B62226]">{n.num}</div>
                  <div className="mt-1 text-[10px] text-[#292725]">{n.label}</div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
