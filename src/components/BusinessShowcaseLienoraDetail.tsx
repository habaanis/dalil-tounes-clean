import { isCertifiedBusiness, CERTIFIED_LABEL } from '../lib/businessCertification';
import { cachedShowcaseRecord, rememberShowcaseRecord } from '../lib/showcaseRecordCache';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  Fragment,
  cloneElement,
  isValidElement,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { flushSync } from 'react-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Contact,
  Copy,
  Facebook,
  FileText,
  Globe2,
  Images,
  Info,
  Instagram,
  Link2,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  Navigation,
  Phone,
  QrCode,
  Share2,
  Smartphone,
  Star,
  X,
  Youtube,
  type LucideIcon,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../lib/supabaseClient';
import { useLanguage } from '../context/LanguageContext';
import { VisitorSuggestions } from './VisitorSuggestions';
import { mapSubscriptionToTier } from '../lib/subscriptionTiers';
import { getBusinessShowcaseCapabilities } from '../lib/businessShowcaseConfig';
import {
  buildEntrepriseUrl,
  buildShortShareUrl,
  extractShortIdFromSlug,
  generateSlug,
} from '../lib/slugify';
import { getCoverImageUrl, getShowcaseGalleryItems } from '../lib/imagekitUtils';
import { getLogoUrl } from '../lib/logoUtils';
import {
  buildClientAppUrl,
  buildClientCvUrl,
  getClientAppIdentifier,
  isDedicatedClientHostname,
} from '../lib/clientAppUrl';
import { adaptDalilBusiness } from '../lib/cvBusinessDalilAdapter';
import {
  dalilCapabilitiesToPresentationEntitlements,
  getDalilContentAvailability,
} from '../lib/cvPresentationDalilBridge';
import {
  resolveCvPresentation,
  type CvPresentationAction,
  type CvPresentationSection,
} from '../lib/cvPresentationEngine';
import { getBusinessSeoMeta } from '../lib/seoMetaTemplates';
import { isVerifiedOfficialWebsite } from '../lib/officialWebsiteSeo';
import {
  findGouvernoratBySlug,
  findMetierByValue,
  findVilleByLabel,
  SEO_SECTEURS,
} from '../lib/seoLandingData';
import {
  generateBreadcrumbSchema,
  generateLocalBusinessSchema,
} from '../lib/structuredDataSchemas';
import {
  getDayName,
  getParsedSchedule,
  translateClosedStatus,
  translateOpenStatus,
} from '../lib/horaireUtils';
import { useViewTracking } from '../hooks/useViewTracking';
import { useCategoryTranslation } from '../hooks/useCategoryTranslation';
import { SEOHead } from './SEOHead';
import StructuredData from './StructuredData';
import BusinessReviews from './BusinessReviews';
import EntrepriseAvisForm from './EntrepriseAvisForm';
import ReservationForm from './ReservationForm';
import SimilarBusinesses from './seo/SimilarBusinesses';
import VideoPlayer from './VideoPlayer';
import { CvPortfolioPresentation } from './CvPortfolioPresentation';
import { ClientOpeningAuto } from './ClientOpeningSplash';
import './businessShowcaseLienora.css';

// Les fiches historiques peuvent réunir plusieurs numéros dans un seul champ.
// Un lien tel: ne doit jamais contenir toute la liste.
const individualPhones = (raw?: string | null): string[] =>
  String(raw || '')
    .split(/\s*[;,/]\s*/)
    .map(part => part.replace(/[^+0-9]/g, '').replace(/(?!^)\+/g, ''))
    .filter(part => {
      const digits = part.replace(/\D/g, '');
      return digits.length >= 8 && digits.length <= 14;
    });

const validEmail = (raw?: string | null): string =>
  /^\S+@\S+\.\S+$/.test(String(raw || '').trim())
    ? String(raw).trim()
    : '';

interface BusinessRecord {
  id: string;
  nom: string;
  slug?: string | null;
  slug_court?: string | null;
  ville?: string | null;
  gouvernorat?: string | null;
  adresse?: string | null;
  telephone?: string | null;
  telephone2?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  email2?: string | null;
  site_web?: string | null;
  categorie?: string | string[] | null;
  sous_categories_texte?: string | null;
  sous_categories_clean?: string | null;
  description?: string | null;
  services?: string | null;
  a_propos?: string | null;
  image_url?: string | null;
  logo_url?: string | null;
  video_url?: string | null;
  horaires_ok?: string | null;
  statut_abonnement?: string | null;
  formule_commerciale?: string | null;
  statut_validation?: string | null;
  statut_carte?: string | null;
  cv_business_status?: string | null;
  qr_code_url?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  BTN_Maps?: string | null;
  google_url?: string | null;
  'Note Google Globale'?: number | string | null;
  'Compteur Avis Google'?: number | string | null;
  'Lien Instagram'?: string | null;
  'Lien TikTok'?: string | null;
  'Lien LinkedIn'?: string | null;
  'Lien YouTube'?: string | null;
  'lien facebook'?: string | null;
  [key: string]: unknown;
}

interface ShowcaseCopy {
  presentation: string;
  introProfessional: string;
  introArtisan: string;
  readMore: string;
  readLess: string;
  services: string;
  gallery: string;
  video: string;
  hours: string;
  practical: string;
  booking: string;
  reviews: string;
  viewReviews: string;
  leaveReview: string;
  platform: string;
  sharing: string;
  call: string;
  whatsapp: string;
  email: string;
  directions: string;
  website: string;
  social: string;
  share: string;
  copy: string;
  copied: string;
  addContact: string;
  requestQuote: string;
  requestInfo: string;
  myQr: string;
  socialNetworks: string;
  book: string;
  professional: string;
  contactNotice: string;
  address: string;
  phone: string;
  secondPhone: string;
  emailLabel: string;
  noServices: string;
  noPlatformLinks: string;
  qrEyebrow: string;
  qrHeading: string;
  qrDescription: string;
  installTitle: string;
  installDescription: string;
  installIphone: string;
  installAndroid: string;
  back: string;
  loading: string;
  similar: string;
  reservationTitle: string;
  reservationName: string;
  reservationPhone: string;
  reservationEmail: string;
  reservationDate: string;
  reservationTime: string;
  reservationMessage: string;
  reservationSubmit: string;
  reservationSuccess: string;
  reservationNotice: string;
  reservationClose: string;
  reservationSending: string;
  reservationError: string;
}

const FR: ShowcaseCopy = {
  presentation: 'Présentation',
  introProfessional: 'Un professionnel proche de vos projets',
  introArtisan: 'Un artisan proche de vos projets',
  readMore: 'Lire la présentation',
  readLess: 'Réduire la présentation',
  services: 'Services proposés',
  gallery: 'Photos et réalisations',
  video: 'Vidéo',
  hours: 'Horaires',
  practical: 'Informations pratiques',
  booking: 'Réservation',
  reviews: 'Avis clients',
  viewReviews: 'Voir les avis',
  leaveReview: 'Donner un avis',
  platform: 'Dans Dalil Tounes',
  sharing: 'QR Code et partage',
  call: 'Appeler',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  directions: 'Itinéraire',
  website: 'Site web',
  social: 'Retrouvez-nous',
  share: 'Partager',
  copy: 'Copier le lien',
  copied: 'Lien copié',
  addContact: 'Ajouter aux contacts',
  requestQuote: 'Demander un devis',
  requestInfo: 'Demander une information',
  myQr: 'Mon QR Business',
  socialNetworks: 'Réseaux',
  book: 'Réserver',
  professional: 'Professionnel de proximité',
  contactNotice: 'Coordonnées fournies par le professionnel.',
  address: 'Adresse',
  phone: 'Téléphone',
  secondPhone: 'Second téléphone',
  emailLabel: 'E-mail',
  noServices: 'Les services détaillés seront ajoutés prochainement.',
  noPlatformLinks: 'Les liens vers la plateforme seront ajoutés dès que le métier et la localisation seront normalisés.',
  qrEyebrow: 'Toujours à portée de main',
  qrHeading: 'Scannez ce CV Business',
  qrDescription: 'Le QR Code ouvre directement cette page, sans application à installer.',
  installTitle: "Ajouter à l'écran d'accueil",
  installDescription: 'Ajoutez ce CV Business à votre écran d’accueil pour y accéder comme une application.',
  installIphone: 'iPhone : Safari → Partager → Ajouter à l’écran d’accueil',
  installAndroid: 'Android : Chrome → Menu → Installer l’application',
  back: 'Retour',
  loading: 'Chargement du CV Business...',
  similar: 'Entreprises similaires',
  reservationTitle: 'Réserver',
  reservationName: 'Nom complet',
  reservationPhone: 'Téléphone',
  reservationEmail: 'E-mail',
  reservationDate: 'Date souhaitée',
  reservationTime: 'Heure souhaitée',
  reservationMessage: 'Message',
  reservationSubmit: 'Envoyer la demande',
  reservationSuccess: "Votre demande a bien été envoyée à l'entreprise.",
  reservationNotice: "L'entreprise vous contactera directement pour confirmer. Pensez à téléphoner 24 h avant votre venue.",
  reservationClose: 'Fermer',
  reservationSending: 'Envoi en cours...',
  reservationError: 'Une erreur est survenue. Veuillez réessayer.',
};

const COPY: Record<string, ShowcaseCopy> = {
  fr: FR,
  en: {
    ...FR,
    presentation: 'About',
    introProfessional: 'A local professional for your projects',
    introArtisan: 'A local artisan for your projects',
    readMore: 'Read the presentation',
    readLess: 'Show less',
    services: 'Services',
    gallery: 'Photos and work',
    hours: 'Opening hours',
    practical: 'Practical information',
    booking: 'Booking',
    reviews: 'Customer reviews',
    viewReviews: 'View reviews',
    leaveReview: 'Leave a review',
    platform: 'On Dalil Tounes',
    sharing: 'QR Code and sharing',
    call: 'Call',
    email: 'Email',
    directions: 'Directions',
    website: 'Website',
    social: 'Find us online',
    share: 'Share',
    copy: 'Copy link',
    copied: 'Link copied',
    addContact: 'Add to contacts',
    requestQuote: 'Request a quote',
    requestInfo: 'Request information',
    myQr: 'My Business QR',
    socialNetworks: 'Social networks',
    book: 'Book',
    professional: 'Local professional',
    contactNotice: 'Contact details provided by the professional.',
    address: 'Address',
    phone: 'Phone',
    secondPhone: 'Second phone',
    emailLabel: 'Email',
    qrEyebrow: 'Always within reach',
    qrHeading: 'Scan this Business CV',
    qrDescription: 'The QR Code opens this page directly, with no app to install.',
    installTitle: 'Add to home screen',
    installDescription: 'Add this Business CV to your home screen for app-like access.',
    installIphone: 'iPhone: Safari → Share → Add to Home Screen',
    installAndroid: 'Android: Chrome → Menu → Install app',
    back: 'Back',
    loading: 'Loading the Business CV...',
  },
  ar: {
    ...FR,
    presentation: 'نبذة عن المؤسسة',
    introProfessional: 'مهني قريب من مشاريعكم',
    introArtisan: 'حرفي قريب من مشاريعكم',
    readMore: 'قراءة التعريف',
    readLess: 'عرض أقل',
    services: 'الخدمات المقترحة',
    gallery: 'الصور والإنجازات',
    hours: 'أوقات العمل',
    practical: 'معلومات عملية',
    booking: 'الحجز',
    reviews: 'آراء العملاء',
    viewReviews: 'عرض الآراء',
    leaveReview: 'أضف رأيك',
    platform: 'على دليل تونس',
    sharing: 'رمز QR والمشاركة',
    call: 'اتصال',
    email: 'البريد الإلكتروني',
    directions: 'الاتجاهات',
    website: 'الموقع الإلكتروني',
    social: 'تابعونا',
    share: 'مشاركة',
    copy: 'نسخ الرابط',
    copied: 'تم نسخ الرابط',
    addContact: 'إضافة إلى جهات الاتصال',
    requestQuote: 'طلب عرض سعر',
    requestInfo: 'طلب معلومات',
    myQr: 'رمز QR الخاص بي',
    socialNetworks: 'شبكات التواصل',
    book: 'حجز',
    professional: 'مهني قريب منكم',
    contactNotice: 'بيانات الاتصال مقدمة من المهني.',
    address: 'العنوان',
    phone: 'الهاتف',
    secondPhone: 'الهاتف الثاني',
    emailLabel: 'البريد الإلكتروني',
    qrEyebrow: 'دائماً في متناول اليد',
    qrHeading: 'امسح رمز السيرة المهنية',
    qrDescription: 'يفتح رمز QR هذه الصفحة مباشرة دون تثبيت تطبيق.',
    installTitle: 'إضافة إلى الشاشة الرئيسية',
    installDescription: 'أضف السيرة المهنية إلى شاشتك الرئيسية للوصول السريع.',
    installIphone: 'iPhone: Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية',
    installAndroid: 'Android: Chrome ← القائمة ← تثبيت التطبيق',
    back: 'رجوع',
    loading: 'جارٍ تحميل السيرة المهنية...',
  },
  it: {
    ...FR,
    presentation: 'Presentazione',
    introProfessional: 'Un professionista vicino ai tuoi progetti',
    introArtisan: 'Un artigiano vicino ai tuoi progetti',
    readMore: 'Leggi la presentazione',
    readLess: 'Riduci',
    services: 'Servizi proposti',
    gallery: 'Foto e realizzazioni',
    hours: 'Orari',
    practical: 'Informazioni pratiche',
    booking: 'Prenotazione',
    reviews: 'Recensioni',
    viewReviews: 'Vedi le recensioni',
    leaveReview: 'Lascia una recensione',
    platform: 'Su Dalil Tounes',
    sharing: 'QR Code e condivisione',
    call: 'Chiama',
    directions: 'Indicazioni',
    website: 'Sito web',
    social: 'Seguici',
    share: 'Condividi',
    copy: 'Copia il link',
    copied: 'Link copiato',
    addContact: 'Aggiungi ai contatti',
    requestQuote: 'Richiedi un preventivo',
    requestInfo: 'Richiedi informazioni',
    myQr: 'Il mio QR Business',
    socialNetworks: 'Social network',
    book: 'Prenota',
    professional: 'Professionista locale',
    contactNotice: 'Contatti forniti dal professionista.',
    address: 'Indirizzo',
    phone: 'Telefono',
    secondPhone: 'Secondo telefono',
    emailLabel: 'Email',
    qrEyebrow: 'Sempre a portata di mano',
    qrHeading: 'Scansiona questo CV Business',
    qrDescription: 'Il QR Code apre direttamente questa pagina, senza app.',
    installTitle: 'Aggiungi alla schermata Home',
    back: 'Indietro',
    loading: 'Caricamento del CV Business...',
  },
  ru: {
    ...FR,
    presentation: 'О компании',
    introProfessional: 'Профессионал рядом с вашими проектами',
    introArtisan: 'Мастер рядом с вашими проектами',
    readMore: 'Читать описание',
    readLess: 'Свернуть',
    services: 'Услуги',
    gallery: 'Фотографии и работы',
    hours: 'Часы работы',
    practical: 'Практическая информация',
    booking: 'Бронирование',
    reviews: 'Отзывы клиентов',
    viewReviews: 'Посмотреть отзывы',
    leaveReview: 'Оставить отзыв',
    platform: 'На Dalil Tounes',
    sharing: 'QR-код и публикация',
    call: 'Позвонить',
    directions: 'Маршрут',
    website: 'Сайт',
    social: 'Мы в сети',
    share: 'Поделиться',
    copy: 'Копировать ссылку',
    copied: 'Ссылка скопирована',
    addContact: 'Добавить в контакты',
    requestQuote: 'Запросить цену',
    requestInfo: 'Запросить информацию',
    myQr: 'Мой Business QR',
    socialNetworks: 'Соцсети',
    book: 'Забронировать',
    professional: 'Местный профессионал',
    contactNotice: 'Контакты предоставлены профессионалом.',
    address: 'Адрес',
    phone: 'Телефон',
    secondPhone: 'Второй телефон',
    emailLabel: 'Email',
    qrEyebrow: 'Всегда под рукой',
    qrHeading: 'Сканируйте Business CV',
    qrDescription: 'QR-код открывает эту страницу напрямую, без приложения.',
    installTitle: 'Добавить на главный экран',
    back: 'Назад',
    loading: 'Загрузка Business CV...',
  },
};

type SectionId =
  | 'services'
  | 'gallery'
  | 'video'
  | 'hours'
  | 'practical'
  | 'booking'
  | 'reviews'
  | 'platform'
  | 'sharing';

type AccordionConfig = {
  id: SectionId;
  title: string;
  icon: LucideIcon;
  badge?: string;
  content: ReactNode;
};

type ActionConfig = {
  label: string;
  href: string;
  icon: LucideIcon;
  external?: boolean;
};

const normalizeForComparison = (value: unknown): string =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const buildWhatsAppUrl = (value: unknown): string => {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  const localDigits = digits.startsWith('0') ? digits.slice(1) : digits;
  const normalized = digits.startsWith('216')
    ? digits
    : localDigits.length === 8
      ? `216${localDigits}`
      : '';
  if (normalized.length !== 11) return '';
  return `https://wa.me/${normalized}`;
};

const isPublished = (value: unknown): boolean => {
  const normalized = normalizeForComparison(value);
  return normalized === 'publie' || normalized === 'published';
};

type PaletteId = 'prestige' | 'ivory' | 'night';

const PALETTE_THEMES: Record<PaletteId, CSSProperties> = {
  prestige: {
    '--dt-copy': '#ffffff',
    '--dt-page': '#eef1ef',
    '--dt-ink': '#0f2d23',
    '--dt-accent': '#E7B943',
    '--dt-border': '#D6AA43',
    '--dt-muted': '#B8D2C9',
    '--dt-glow': 'rgba(20, 111, 77, 0.34)',
    '--dt-glow-soft': 'rgba(17, 92, 67, 0.25)',
    '--dt-shell-start': '#073226',
    '--dt-shell-mid': '#031d18',
    '--dt-shell-end': '#021e18',
    '--dt-identity-start': '#032a22fa',
    '--dt-identity-end': '#011915fc',
    '--dt-panel-start': '#05352aeb',
    '--dt-panel-end': '#011915f0',
    '--dt-panel-dark': '#031d18',
    '--dt-badge-start': '#076044',
    '--dt-badge-end': '#087a50',
    '--dt-action-start': '#06382d',
    '--dt-action-end': '#011f1a',
    '--boutique-surface': '#031d18', '--boutique-ink': '#f7f4ec', '--boutique-card': '#073226', '--boutique-field': '#ffffff', '--boutique-field-ink': '#12372e', '--boutique-accent': '#d6aa43',
    '--boutique-button': '#031d18', '--boutique-button-ink': '#f7f4ec', '--boutique-muted': '#50695b',
  } as CSSProperties,
  ivory: {
    '--dt-page': '#FFFFF0',
    '--dt-copy': '#3d3326',
    '--dt-ink': '#3d3326',
    '--dt-accent': '#D4AF37',
    '--dt-border': '#D4AF37',
    '--dt-muted': '#7a674b',
    '--dt-glow': 'rgba(212, 175, 55, 0.20)',
    '--dt-glow-soft': 'rgba(212, 175, 55, 0.14)',
    '--dt-shell-start': '#FFFFF8',
    '--dt-shell-mid': '#FFFFF0',
    '--dt-shell-end': '#F4E4B7',
    '--dt-identity-start': '#FFFFF8fa',
    '--dt-identity-end': '#F4E4B7fc',
    '--dt-panel-start': '#FFFFF0eb',
    '--dt-panel-end': '#F0D999f0',
    '--dt-panel-dark': '#F4E4B7',
    '--dt-badge-start': '#E2C45F',
    '--dt-badge-end': '#D4AF37',
    '--dt-action-start': '#FFFFF8',
    '--dt-action-end': '#F0D999',
    '--boutique-surface': '#FFFFF0', '--boutique-ink': '#3B3126', '--boutique-card': '#f6edd3', '--boutique-field': '#ffffff', '--boutique-field-ink': '#3B3126', '--boutique-accent': '#D4AF37',
    '--boutique-button': '#F0D999', '--boutique-button-ink': '#3B3126', '--boutique-muted': '#64513d',
  } as CSSProperties,
  night: {
    '--dt-copy': '#ffffff',
    '--dt-page': '#06101d',
    '--dt-ink': '#f8f1e4',
    '--dt-accent': '#e5c486',
    '--dt-border': '#e5c486',
    '--dt-muted': '#1d3a5a',
    '--dt-glow': 'rgba(29, 58, 90, 0.34)',
    '--dt-glow-soft': 'rgba(229, 196, 134, 0.18)',
    '--dt-shell-start': '#071321',
    '--dt-shell-mid': '#10243a',
    '--dt-shell-end': '#06101d',
    '--dt-identity-start': '#1d3a5afa',
    '--dt-identity-end': '#172f4bfc',
    '--dt-panel-start': '#1d3a5aeb',
    '--dt-panel-end': '#172f4bf0',
    '--dt-panel-dark': '#172f4b',
    '--dt-badge-start': '#1d3a5a',
    '--dt-badge-end': '#172f4b',
    '--dt-action-start': '#1d3a5a',
    '--dt-action-end': '#06101d',
    '--boutique-surface': '#10243a', '--boutique-ink': '#f8f1e4', '--boutique-card': '#172f4b', '--boutique-field': '#ffffff', '--boutique-field-ink': '#14283d', '--boutique-accent': '#e5c486',
    '--boutique-button': '#172f4b', '--boutique-button-ink': '#f8f1e4', '--boutique-muted': '#52657c',
  } as CSSProperties,
};

const ARTISAN_THEME: CSSProperties = {
  '--dt-page': '#f3eeee',
  '--dt-ink': '#5f1111',
  '--dt-accent': '#FCA5A5',
  '--dt-border': '#DC2626',
  '--dt-muted': '#FECACA',
  '--dt-glow': 'rgba(185, 28, 28, 0.28)',
  '--dt-glow-soft': 'rgba(239, 68, 68, 0.18)',
  '--dt-shell-start': '#290707',
  '--dt-shell-mid': '#4f1515',
  '--dt-shell-end': '#190303',
  '--dt-identity-start': '#5f1717fa',
  '--dt-identity-end': '#250707fc',
  '--dt-panel-start': '#641b1beb',
  '--dt-panel-end': '#270707f0',
  '--dt-panel-dark': '#2d0808',
  '--dt-badge-start': '#9f1239',
  '--dt-badge-end': '#be123c',
  '--dt-action-start': '#681c1c',
  '--dt-action-end': '#2e0808',
} as CSSProperties;

function resolvePaletteId(value: unknown): PaletteId | null {
  const normalized = normalizeForComparison(value);
  if (normalized === 'prestige' || normalized === 'ivory' || normalized === 'night') return normalized;
  if (normalized.includes('ivoire')) return 'ivory';
  if (normalized.includes('nuit') || normalized.includes('champagne')) return 'night';
  if (normalized.includes('vert')) return 'prestige';
  return null;
}

const themeVariables = (variant: 'artisan' | 'premium', palette?: PaletteId | null): CSSProperties => {
  if (variant === 'artisan' && !palette) return ARTISAN_THEME;
  if (palette) return PALETTE_THEMES[palette];
  if (variant === 'artisan') return ARTISAN_THEME;
  return PALETTE_THEMES.prestige;
};

function AccordionSection({
  config,
  open,
  onToggle,
}: {
  config: AccordionConfig;
  open: boolean;
  onToggle: () => void;
}) {
  const Icon = config.icon;
  return (
    <section className={`dt-accordion ${open ? 'open' : ''}`} id={`dt-section-${config.id}`}>
      <button
        type="button"
        className="dt-accordion-trigger"
        aria-expanded={open}
        aria-controls={`dt-panel-${config.id}`}
        onClick={onToggle}
      >
        <Icon aria-hidden="true" />
        <span>{config.title}</span>
        {config.badge && <small className="dt-section-badge">{config.badge}</small>}
        <ChevronRight className="dt-accordion-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="dt-accordion-panel" id={`dt-panel-${config.id}`}>
          {config.content}
        </div>
      )}
    </section>
  );
}

function GalleryLightbox({
  images,
  selectedImage,
  onSelectImage,
  onClose,
  title,
  closeLabel,
  language,
}: {
  images: Array<{ full: string }>;
  selectedImage: string;
  onSelectImage: (url: string) => void;
  onClose: () => void;
  title: string;
  closeLabel: string;
  language: string;
}) {
  const touchStartX = useRef<number | null>(null);
  const imageLoads = useRef(new Map<string, Promise<void>>());
  const [displayedImage, setDisplayedImage] = useState('');
  const [imageError, setImageError] = useState(false);
  const currentIndex = Math.max(0, images.findIndex(image => image.full === selectedImage));
  const displayedIndex = Math.max(0, images.findIndex(image => image.full === displayedImage));
  const canNavigate = images.length > 1;
  const previousLabel = language === 'ar' ? 'الصورة السابقة' : 'Photo précédente';
  const nextLabel = language === 'ar' ? 'الصورة التالية' : 'Photo suivante';

  useEffect(() => {
    let cancelled = false;
    const loadImage = (url: string) => {
      const existing = imageLoads.current.get(url);
      if (existing) return existing;
      const pending = new Promise<void>((resolve, reject) => {
        const image = new Image();
        const timeout = window.setTimeout(() => {
          image.onload = null;
          image.onerror = null;
          reject(new Error('Image loading timed out'));
        }, 15000);
        image.onload = () => {
          window.clearTimeout(timeout);
          image.decode().then(resolve, reject);
        };
        image.onerror = () => {
          window.clearTimeout(timeout);
          reject(new Error('Image could not be loaded'));
        };
        image.src = url;
      });
      imageLoads.current.set(url, pending);
      // Allow retry after a failed request, including a later navigation back.
      void pending.catch(() => imageLoads.current.delete(url));
      return pending;
    };
    setImageError(false);
    void loadImage(selectedImage).then(() => {
      if (!cancelled) setDisplayedImage(selectedImage);
    }).catch(() => {
      if (!cancelled) setImageError(true);
    });
    // Prepare both directions without downloading the whole gallery at once.
    if (images.length > 1) {
      for (const offset of [-1, 1]) {
        const index = (currentIndex + offset + images.length) % images.length;
        void loadImage(images[index].full).catch(() => {});
      }
    }
    return () => { cancelled = true; };
  }, [selectedImage, images, currentIndex]);

  const showAtOffset = (offset: number) => {
    if (!canNavigate) return;
    const nextIndex = (currentIndex + offset + images.length) % images.length;
    onSelectImage(images[nextIndex].full);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') showAtOffset(-1);
      if (event.key === 'ArrowRight') showAtOffset(1);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null || !canNavigate) return;
    const distance = event.changedTouches[0].clientX - startX;
    if (Math.abs(distance) < 45) return;
    showAtOffset(distance > 0 ? -1 : 1);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex touch-pan-y items-center justify-center bg-black/95 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      onTouchStart={event => { touchStartX.current = event.touches[0].clientX; }}
      onTouchEnd={handleTouchEnd}
    >
      <button
        type="button"
        className="absolute right-5 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF37] bg-[#0f2d23] text-[#F4CE55]"
        onClick={event => { event.stopPropagation(); onClose(); }}
        aria-label={closeLabel}
      >
        <X aria-hidden="true" />
      </button>
      {canNavigate && (
        <button
          type="button"
          className="absolute left-3 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37] bg-[#0f2d23]/95 text-[#F4CE55] shadow-lg sm:left-6"
          onClick={event => { event.stopPropagation(); showAtOffset(-1); }}
          aria-label={previousLabel}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      {displayedImage && <img
        src={displayedImage}
        alt={`${title} ${displayedIndex + 1}`}
        className="max-h-[86vh] max-w-full select-none rounded-xl object-contain"
        draggable={false}
        onClick={event => event.stopPropagation()}
      />}
      {(displayedImage !== selectedImage || imageError) && (
        <span role="status" className="absolute bottom-16 rounded-full bg-black/80 px-4 py-2 text-sm text-white">
          {imageError
            ? (language === 'ar' ? 'تعذّر تحميل الصورة. اختاروا صورة أخرى.' : 'Photo indisponible. Choisissez une autre photo.')
            : (language === 'ar' ? 'جارٍ تحميل الصورة…' : 'Chargement de la photo…')}
        </span>
      )}
      {canNavigate && (
        <>
          <button
            type="button"
            className="absolute right-3 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37] bg-[#0f2d23]/95 text-[#F4CE55] shadow-lg sm:right-6"
            onClick={event => { event.stopPropagation(); showAtOffset(1); }}
            aria-label={nextLabel}
          >
            <ChevronRight aria-hidden="true" />
          </button>
          <span className="absolute bottom-5 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white">
            {displayedImage ? displayedIndex + 1 : '—'} / {images.length}
          </span>
        </>
      )}
    </div>
  );
}

export default function BusinessShowcaseLienoraDetail({
  embeddedPreview = false,
  previewSlug,
  previewVilleSlug,
  previewPalette,
  previewPresentationModel,
  boutiqueContent,
}: {
  embeddedPreview?: boolean;
  previewSlug?: string;
  previewVilleSlug?: string;
  previewPalette?: PaletteId;
  previewPresentationModel?: 'business' | 'portfolio';
  boutiqueContent?: ReactNode;
} = {}) {
  const routeParams = useParams<{
    id?: string;
    slug?: string;
    villeSlug?: string;
  }>();
  const urlId = embeddedPreview ? undefined : routeParams.id;
  const urlSlug = embeddedPreview ? previewSlug : routeParams.slug;
  const urlVilleSlug = embeddedPreview ? previewVilleSlug : routeParams.villeSlug;
  const navigate = useNavigate();
  const location = useLocation();
  const { language } = useLanguage();
  const { getCategory } = useCategoryTranslation();
  const text = COPY[language] || FR;
  const isRTL = language === 'ar';
  const isDedicatedClientRoute = location.pathname.startsWith('/qr-business/')
    || isDedicatedClientHostname(window.location.hostname);
  const isClientAppMode = isDedicatedClientRoute
    || new URLSearchParams(location.search).get('source') === 'pwa'
    || window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const [business, setBusiness] = useState<BusinessRecord | null>(
    () => cachedShowcaseRecord(routeParams.id || routeParams.slug) as BusinessRecord | null,
  );
  const [loading, setLoading] = useState(
    () => !cachedShowcaseRecord(routeParams.id || routeParams.slug),
  );
  const [failed, setFailed] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [expandedIntro, setExpandedIntro] = useState(false);
  const [openSection, setOpenSection] = useState<SectionId | null>(null);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');
  const [socialOpen, setSocialOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const presentationRef = useRef<HTMLElement>(null);

  const togglePresentation = () => {
    const nextOpen = !presentationOpen;
    setPresentationOpen(nextOpen);

    if (nextOpen) {
      window.requestAnimationFrame(() => {
        presentationRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  const tier = useMemo(
    () => mapSubscriptionToTier({ statut_abonnement: business?.statut_abonnement, formule_commerciale: business?.formule_commerciale }),
    [business?.statut_abonnement, business?.formule_commerciale],
  );
  const capabilities = useMemo(() => getBusinessShowcaseCapabilities(tier), [tier]);

  useViewTracking(embeddedPreview || capabilities.variant === 'directory' ? undefined : business?.id);

  useEffect(() => {
    let cancelled = false;

    const chooseByCity = (rows: BusinessRecord[]): BusinessRecord | null => {
      if (rows.length === 0) return null;
      if (!urlVilleSlug) return rows[0];
      return rows.find(row => generateSlug(String(row.ville || '')) === urlVilleSlug) || rows[0];
    };

    const loadBusiness = async () => {
      const previous = cachedShowcaseRecord(urlId || urlSlug) as BusinessRecord | null;
      if (previous) {
        setBusiness(previous);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setFailed(false);

      try {
        let record: BusinessRecord | null = previous;
        const fullUuid = urlId || urlSlug?.match(
          /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
        )?.[0];

        if (!record && fullUuid) {
          const { data } = await supabase
            .from('entreprise')
            .select('*')
            .eq('id', fullUuid)
            .maybeSingle();
          record = data as BusinessRecord | null;
        }

        const isShortCvPath = location.pathname.startsWith('/cv/');

        if (!record && urlSlug && (isShortCvPath || isDedicatedClientRoute)) {
          const normalizedSlug = urlSlug.trim().toLowerCase();
          const { data } = await supabase
            .from('entreprise')
            .select('*')
            .eq('slug_court', normalizedSlug)
            .maybeSingle();
          record = data as BusinessRecord | null;
        }

        if (!record && urlSlug) {
          const airtableId = urlSlug.match(/(rec[a-z0-9]+)$/i)?.[1];
          if (airtableId) {
            const { data } = await supabase
              .from('entreprise')
              .select('*')
              .eq('id_airtable', airtableId)
              .maybeSingle();
            record = data as BusinessRecord | null;
          }
        }

        if (!record && urlSlug) {
          const normalizedSlug = urlSlug.trim().toLowerCase();
          const { data } = await supabase
            .from('entreprise')
            .select('*')
            .eq('slug', normalizedSlug)
            .limit(20);
          record = chooseByCity((data || []) as BusinessRecord[]);
        }

        if (!record && urlSlug) {
          const shortId = extractShortIdFromSlug(urlSlug);
          if (shortId) {
            const { data } = await supabase.rpc('find_entreprise_by_id_prefix', {
              prefix: shortId,
            });
            record = Array.isArray(data) && data.length > 0
              ? data[0] as BusinessRecord
              : null;
          }
        }

        if (cancelled) return;
        if (!record) {
          setFailed(true);
          return;
        }

        rememberShowcaseRecord(record as Record<string, unknown>);
        setBusiness(record);
        const canonicalPath = buildEntrepriseUrl(record);
        const keepPublicShortPath = location.pathname.startsWith('/cv/') && Boolean(record.slug_court);
        if (!embeddedPreview && !isDedicatedClientRoute && !keepPublicShortPath && canonicalPath !== '/' && location.pathname !== canonicalPath) {
          navigate({ pathname: canonicalPath, search: location.search }, { replace: true });
        }
      } catch (error) {
        console.error('[BusinessShowcaseLienoraDetail] Unable to load business:', error);
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadBusiness();
    return () => {
      cancelled = true;
    };
  }, [embeddedPreview, isDedicatedClientRoute, location.pathname, location.search, navigate, urlId, urlSlug, urlVilleSlug]);

  if (loading) {
    return (
      <div className="dt-showcase-page flex items-center justify-center text-center text-gray-600">
        <div>
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
          <p>{text.loading}</p>
        </div>
      </div>
    );
  }

  if (failed || !business || capabilities.variant === 'directory') {
    return (
      <div className="dt-showcase-page flex items-center justify-center px-4 text-center">
        <div className="max-w-md">
          <p className="text-sm text-gray-600">{language === 'ar' ? 'تعذر عرض هذا السجل المهني.' : language === 'en' ? 'This Business CV cannot be displayed.' : language === 'it' ? 'Questo CV Business non può essere visualizzato.' : language === 'ru' ? 'Этот Business CV не может быть отображён.' : 'Ce CV Business ne peut pas être affiché.'}</p>
          <button type="button" onClick={() => navigate('/entreprises')} className="mt-4 rounded-full bg-[#D4AF37] px-5 py-2 text-sm font-semibold text-white">
            {language === 'ar' ? 'العودة إلى البحث' : language === 'en' ? 'Back to search' : language === 'it' ? 'Torna alla ricerca' : language === 'ru' ? 'Вернуться к поиску' : 'Retour à la recherche'}
          </button>
        </div>
      </div>
    );
  }

  const visualVariant = capabilities.variant === 'artisan' ? 'artisan' : 'premium';
  const localizedBusinessProductLabel = language === 'ar'
    ? (visualVariant === 'artisan' ? 'الملف المهني للحرفي' : 'الملف المهني المميّز')
    : capabilities.productLabel;
  const storedPalette = resolvePaletteId((business as Record<string, unknown>)?.palette_cv);
  const previewPaletteParam = embeddedPreview
    ? previewPalette
    : new URLSearchParams(location.search).get('palette');
  const resolvedPreviewPalette = resolvePaletteId(previewPaletteParam);
  // Keep legacy premium cards consistent with their ivory directory presentation.
  // Select the EXISTING Ivoire & Or theme in the CV; never write any Airtable/Supabase field.
  // An explicit ?palette=... continues to take precedence for direct CV previews.
  const isHistoricalIvoryCard = business.statut_carte === '⭐ CERTIFIÉ DALIL TOUNES';
  const userSelectedPalette = business.palette_cv_user_selected === true;
  const activePalette = resolvedPreviewPalette ||
    (userSelectedPalette ? storedPalette : (isHistoricalIvoryCard ? 'ivory' : storedPalette));
  const storedPresentationModel = [
    business.modele_presentation,
    business.presentation_model,
    business.modele_cv,
    business.cv_model,
  ].map(value => String(value || '').trim()).find(Boolean)?.toLowerCase() || '';
  const previewModel = embeddedPreview
    ? previewPresentationModel
    : new URLSearchParams(location.search).get('preview-model');
  const presentationStyle = previewModel === 'portfolio'
    ? 'portfolio'
    : previewModel === 'business'
      ? 'business'
      : storedPresentationModel.includes('portfolio')
        ? 'portfolio'
        : 'business';
  const adaptedProfile = adaptDalilBusiness(business, {
    language,
    style: presentationStyle,
  });
  const knownCity = findVilleByLabel(String(business.ville || ''));
  const knownGovernorate = findGouvernoratBySlug(generateSlug(String(business.gouvernorat || '')));
  const cvProfile = {
    ...adaptedProfile,
    identity: {
      ...adaptedProfile.identity,
      activity: adaptedProfile.identity.activity
        .split(',')
        .map(value => value.trim())
        .filter(Boolean)
        .map(getCategory)
        .join(language === 'ar' ? '، ' : ', '),
    },
    location: {
      ...adaptedProfile.location,
      city: knownCity?.labels?.[language] || adaptedProfile.location.city,
      governorate: knownGovernorate?.labels?.[language] || adaptedProfile.location.governorate,
    },
  };
  const resolvedPresentation = resolveCvPresentation({
    brand: 'dalil_tounes',
    style: cvProfile.display.style,
    entitlements: dalilCapabilitiesToPresentationEntitlements(capabilities),
    content: getDalilContentAvailability(cvProfile),
  });
  // Booking stays opt-in, not an automatic Premium feature.
  const bookingRequested = business.reservation_enabled === true || business.reservation_enabled === 'oui';
  const hasAction = (action: CvPresentationAction) =>
    resolvedPresentation.visibleActions.includes(action) && (action !== 'reservation' || bookingRequested);
  const hasSection = (section: CvPresentationSection) =>
    resolvedPresentation.visibleSections.includes(section);
  const displayName = cvProfile.identity.name;
  const categoryLabel = cvProfile.identity.activity;
  const translatedDescription = cvProfile.presentation.description;
  const serviceItems = cvProfile.services;
  const aboutText = cvProfile.presentation.about;
  const presentationSummary = aboutText || translatedDescription;
  const presentationDetails = aboutText && translatedDescription && aboutText !== translatedDescription
    ? translatedDescription
    : '';
  const slogan = cvProfile.identity.slogan;
  const canonicalPath = buildEntrepriseUrl(business);
  const canonicalUrl = isDedicatedClientRoute
    ? `https://app.dalil-tounes.com/${encodeURIComponent(getClientAppIdentifier(business))}/cv`
    : `https://dalil-tounes.com${canonicalPath}`;
  const seoPath = isDedicatedClientRoute ? location.pathname : canonicalPath;
  const officialLinkRel = isVerifiedOfficialWebsite(business.id, cvProfile.contact.website)
    ? 'noopener noreferrer'
    : 'noopener noreferrer sponsored';
  const shortShareUrl = isDedicatedClientRoute
    ? buildClientCvUrl(business, language, activePalette)
    : buildShortShareUrl(business) || canonicalUrl;
  const richShareUrl = isDedicatedClientRoute
    ? shortShareUrl
    : `https://dalil-tounes.com/partage/${generateSlug(displayName)}`;
  const coverImage = getCoverImageUrl(business.image_url);
  const logoImage = getLogoUrl(business.logo_url);
  const openingStyle: 'photo' | 'framed' =
    String(business.opening_style || '').toLowerCase() === 'framed' ? 'framed' : 'photo';
  const clientOpening = isClientAppMode && !embeddedPreview && new URLSearchParams(location.search).get('skip-opening') !== '1' && Boolean(String(business.logo_url || '').trim()) && Boolean(String(business.image_url || '').trim()) ? (
    <ClientOpeningAuto
      clientId={business.id}
      name={business.nom}
      product={presentationStyle === 'portfolio' ? 'CV Portfolio' : 'CV Business'}
      logo={logoImage}
      cover={coverImage}
      style={openingStyle}
      palette={{
        page: activePalette === 'ivory' ? '#fff9e9' : activePalette === 'night' ? '#10243a' : '#063b30',
        surface: '#fffaf0',
        border: '#d3aa48',
        text: '#103b30',
        accent: '#d3aa48',
      }}
    />
  ) : null;
  const mapsUrl = cvProfile.location.directionsUrl;
  const explicitWhatsappUrl = buildWhatsAppUrl(business.whatsapp);
  const phoneNumbers = Array.from(new Set([
    ...individualPhones(business.telephone),
    ...individualPhones(business.telephone2),
  ]));
  const publicEmail = validEmail(business.email);
  const whatsappUrl = explicitWhatsappUrl || buildWhatsAppUrl(phoneNumbers[0] || '');
  const websiteUrl = hasAction('website') ? cvProfile.contact.website : '';
  const rating = cvProfile.reviews.rating || 0;
  const googleReviewCount = cvProfile.reviews.count;
  const schedule = business.horaires_ok ? getParsedSchedule(business.horaires_ok) : null;
  const galleryItems = capabilities.showGallery
    ? getShowcaseGalleryItems(business.image_url)
    : [];
  const certification = isCertifiedBusiness(business) ? CERTIFIED_LABEL : '';
  const activityPill = serviceItems[0] || categoryLabel || displayName;
  const contactNotice = isClientAppMode ? (notice || '') : (notice || text.contactNotice);

  const seo = getBusinessSeoMeta(
    {
      nom: displayName,
      ville: business.ville,
      telephone: business.telephone,
      categorie: categoryLabel,
      description: translatedDescription,
    },
    canonicalUrl,
  );
  const pageTitle = isDedicatedClientRoute
    ? `${displayName} — ${resolvedPresentation.productName}`
    : seo.title;

  const localBusinessSchema = {
    ...generateLocalBusinessSchema({
      nom: displayName,
      ville: business.ville || undefined,
      gouvernorat: business.gouvernorat || undefined,
      adresse: business.adresse || undefined,
      telephone: business.telephone || undefined,
      site_web: canonicalUrl,
      photo_url: business.image_url || undefined,
      image_url: business.image_url || undefined,
      latitude: Number.isFinite(Number(business.latitude)) ? Number(business.latitude) : undefined,
      longitude: Number.isFinite(Number(business.longitude)) ? Number(business.longitude) : undefined,
      note_moyenne: rating || undefined,
      nombre_avis: googleReviewCount || undefined,
      horaires: business.horaires_ok || undefined,
      categorie: categoryLabel,
      statut_abonnement: business.statut_abonnement || undefined,
      description: translatedDescription,
    }),
    url: canonicalUrl,
  };

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Accueil', url: '/' },
    ...(business.ville
      ? [{ name: business.ville, url: `/ville/${generateSlug(business.ville)}` }]
      : []),
    { name: displayName, url: canonicalPath },
  ]);

  const seoMetier = [categoryLabel, ...serviceItems]
    .map(value => findMetierByValue(value))
    .find(Boolean);
  const seoVille = findVilleByLabel(String(business.ville || ''));
  const seoGovernorate = findGouvernoratBySlug(generateSlug(String(business.gouvernorat || '')));
  const sectorLabel = seoMetier?.secteur || categoryLabel;
  const normalizedSector = normalizeForComparison(sectorLabel);
  const seoSector = SEO_SECTEURS.find(sector => {
    const normalizedLabel = normalizeForComparison(sector.label);
    return normalizedSector.includes(normalizedLabel) || normalizedLabel.includes(normalizedSector);
  });

  const socialIcons = { instagram: Instagram, facebook: Facebook, linkedin: Linkedin, youtube: Youtube, tiktok: Music2, x: X, other: Link2 };
  const socialOrder = ['instagram', 'facebook', 'linkedin', 'youtube', 'tiktok', 'x', 'other'];
  const socialLinks: ActionConfig[] = hasSection('social_links')
    ? [...cvProfile.socialLinks]
        .sort((a, b) => socialOrder.indexOf(a.network) - socialOrder.indexOf(b.network))
        .map(link => ({ label: link.label, href: link.url, icon: socialIcons[link.network], external: true }))
    : [];

  const installLabel = language === 'ar'
    ? 'تثبيت التطبيق'
    : language === 'en'
      ? 'Install the app'
      : language === 'it'
        ? "Installa l'app"
        : language === 'ru'
          ? 'Установить приложение'
          : "Installer l’application";
  const primaryActions = [
    {
      label: installLabel,
      href: buildClientAppUrl(business, language),
      icon: Smartphone,
    },
    hasAction('call') && phoneNumbers.length > 0 && {
      label: text.call,
      href: `tel:${phoneNumbers[0]}`,
      icon: Phone,
    },
    hasAction('whatsapp') && whatsappUrl && {
      label: text.whatsapp,
      href: whatsappUrl,
      icon: MessageCircle,
      external: true,
    },
    hasAction('email') && publicEmail && {
      label: text.email,
      href: `mailto:${publicEmail}`,
      icon: Mail,
    },
    hasAction('directions') && mapsUrl && {
      label: text.directions,
      href: mapsUrl,
      icon: Navigation,
      external: true,
    },
    websiteUrl && {
      label: text.website,
      href: websiteUrl,
      icon: Globe2,
      external: true,
    },
  ].filter((action): action is ActionConfig => Boolean(action));

  const portfolioActions: ActionConfig[] = [...primaryActions];

  // Prioritize Lienora's four visible actions: install, call, email, directions.
  // WhatsApp, website, and any extra action remain available inside the drawer.
  const priorityActions = [installLabel, text.call, text.email, text.directions];
  const sortedPrimaryActions = primaryActions.filter(action => action.label !== text.website).sort((first, second) => {
    const firstPriority = priorityActions.indexOf(first.label);
    const secondPriority = priorityActions.indexOf(second.label);
    return (firstPriority < 0 ? priorityActions.length : firstPriority)
      - (secondPriority < 0 ? priorityActions.length : secondPriority);
  });
  const displayedPrimaryActions = embeddedPreview
    ? primaryActions.filter(action => [installLabel, text.call, text.whatsapp, text.email, text.directions].includes(action.label))
    : sortedPrimaryActions.slice(0, 4);
  const extraPrimaryActions = embeddedPreview ? [] : sortedPrimaryActions.slice(4);
  const moreActionsLabel = language === 'ar' ? 'المزيد من الخيارات'
    : language === 'en' ? 'More actions'
    : language === 'it' ? 'Altre azioni'
    : language === 'ru' ? 'Другие действия'
    : "Plus d’actions";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(richShareUrl);
      setCopied(true);
      setNotice(text.copied);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice(text.copy);
    }
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: displayName,
          text: slogan || translatedDescription,
          url: richShareUrl,
        });
      } else {
        await copyLink();
      }
    } catch {
      setNotice(text.share);
    }
  };

  const downloadContact = () => {
    const escape = (value: string) => value.replace(/([,;])/g, '\\$1');
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${escape(displayName)}`,
      `ORG:${escape(displayName)}`,
      ...phoneNumbers.map(phone => `TEL;TYPE=WORK:${phone}`),
      publicEmail ? `EMAIL:${publicEmail}` : '',
      business.adresse
        ? `ADR;TYPE=WORK:;;${escape(business.adresse)};${escape(String(business.ville || ''))};;;Tunisie`
        : '',
      websiteUrl ? `URL:${websiteUrl}` : '',
      `NOTE:CV Business Dalil Tounes - ${shortShareUrl}`,
      'END:VCARD',
    ].filter(Boolean).join('\r\n');
    const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${business.slug || generateSlug(displayName)}.vcf`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(text.addContact);
  };

  const openSharing = () => {
    setOpenSection('sharing');
    window.setTimeout(() => {
      document.getElementById('dt-section-sharing')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 50);
  };

  const openBooking = () => {
    setOpenSection('booking');
    window.setTimeout(() => {
      document.getElementById('dt-section-booking')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 50);
  };

  const openReviews = () => {
    setOpenSection('reviews');
    window.setTimeout(() => {
      document.getElementById('dt-section-reviews')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 50);
  };

  const handleBack = () => {
    if (isDedicatedClientRoute) {
      const clientAppUrl = new URL(buildClientAppUrl(business, language));
      const destination = `${clientAppUrl.pathname}${clientAppUrl.search}`;
      // On Android Chromium, preserve the last painted Portfolio frame until
      // the QR route has committed. This avoids revealing the green app shell
      // during the route switch (the QR itself remains Vert Prestige).
      const transitionDocument = document as Document & {
        startViewTransition?: (update: () => void) => { finished: Promise<unknown> };
      };
      if (typeof transitionDocument.startViewTransition === 'function') {
        // The default browser crossfade makes the underlying Vert Prestige
        // page visible for a split second. Hold the old screenshot until the
        // new QR frame is ready, then swap instantly instead of blending.
        document.documentElement.classList.add('dt-client-qr-return');
        try {
          const transition = transitionDocument.startViewTransition(() => {
            flushSync(() => navigate(destination));
          });
          void transition.finished.then(
            () => document.documentElement.classList.remove('dt-client-qr-return'),
            () => document.documentElement.classList.remove('dt-client-qr-return'),
          );
        } catch {
          document.documentElement.classList.remove('dt-client-qr-return');
          navigate(destination);
        }
      } else {
        navigate(destination);
      }
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate('/entreprises');
  };

  const platformLinks = [
    seoMetier && {
      label: seoMetier.label,
      href: `/metier/${seoMetier.slug}`,
      icon: Briefcase,
    },
    seoVille && {
      label: seoVille.label,
      href: `/ville/${seoVille.slug}`,
      icon: MapPin,
    },
    seoGovernorate && {
      label: seoGovernorate.label,
      href: `/gouvernorat/${seoGovernorate.slug}`,
      icon: Navigation,
    },
    seoSector && {
      label: seoSector.label,
      href: `/secteur/${seoSector.slug}`,
      icon: Globe2,
    },
  ].filter(Boolean) as Array<{ label: string; href: string; icon: LucideIcon }>;

  const galleryContent = galleryItems.length > 0 ? (
    <>
      <div className="dt-gallery-main">
        {galleryItems.slice(0, 3).map((item, index) => (
          <button
            type="button"
            className="dt-gallery-item"
            onClick={() => setSelectedImage(item.full)}
            key={`${item.thumbnail}-${index}`}
          >
            <img
              src={item.thumbnail}
              alt={`Réalisation ${index + 1} de ${displayName}`}
              loading="lazy"
              decoding="async"
            />
            <span>Réalisation {index + 1}</span>
          </button>
        ))}
      </div>
      {galleryItems.length > 3 && (
        <div className="dt-gallery-extra">
          {galleryItems.slice(3).map((item, index) => (
            <button
              type="button"
              className="dt-gallery-item"
              onClick={() => setSelectedImage(item.full)}
              key={`${item.thumbnail}-${index + 3}`}
            >
              <img
                src={item.thumbnail}
                alt={`Réalisation ${index + 4} de ${displayName}`}
                loading="lazy"
                decoding="async"
              />
              <span>Réalisation {index + 4}</span>
            </button>
          ))}
        </div>
      )}
    </>
  ) : null;

  const practicalContent = (
    <div className="dt-practical-compact">
      {schedule && schedule.schedule.length > 0 && (
        <div className="dt-practical-hours">
          <p className="dt-practical-heading"><Clock3 aria-hidden="true" />{text.hours}</p>
          <dl className="dt-hours">
            {schedule.schedule.map((day, index) => (
              <div className={`dt-hour-row ${day.isOpen ? '' : 'closed'}`} key={`${day.day}-${index}`}>
                <dt>{getDayName(index, language)}</dt>
                <dd>{day.hours}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {business.adresse && (
        <div className="dt-info-list">
          <div className="dt-info-row">
            <MapPin aria-hidden="true" />
            <span><b>{text.address}</b>{business.adresse}</span>
          </div>
        </div>
      )}
    </div>
  );

  const boutiqueAccordion = boutiqueContent && (
    <section className="dt-accordion dt-boutique-accordion" key="boutique">
      {isValidElement(boutiqueContent)
        ? cloneElement(boutiqueContent as ReactElement<{ triggerClassName?: string; triggerIcon?: ReactNode; triggerLabel?: string }>, {
            triggerClassName: 'dt-accordion-trigger dt-boutique-trigger',
            triggerIcon: <Images aria-hidden="true" />,
            triggerLabel: language === 'ar' ? 'المتجر' : language === 'en' ? 'Shop' : 'Boutique',
          })
        : boutiqueContent}
    </section>
  );

  const sharingContent = (
    <div className="dt-qr-card">
      <div className="dt-qr-copy">
        <p className="dt-eyebrow">{text.qrEyebrow}</p>
        <h2>{text.qrHeading}</h2>
        <p>{text.qrDescription}</p>
      </div>
      <div className="dt-qr-wrap">
        <QRCodeSVG value={shortShareUrl} size={100} level="M" title={`QR Code de ${displayName}`} />
      </div>
      <div className="dt-qr-actions">
        {capabilities.variant === 'premium' && (
          <a className="dt-qr-action" href={buildClientAppUrl(business, language)}>
            <QrCode aria-hidden="true" />
            {language === 'ar' ? 'تثبيت أو عرض CV Business' : language === 'en' ? 'Install / present my Business CV' : language === 'it' ? 'Installa / mostra il mio CV Business' : language === 'ru' ? 'Установить / показать Business CV' : 'Installer / présenter mon CV Business'}
          </a>
        )}
        <button type="button" className="dt-qr-action" onClick={() => void share()}>
          <Share2 aria-hidden="true" />{text.share}
        </button>
        <button type="button" className="dt-qr-action" onClick={() => void copyLink()}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? text.copied : text.copy}
        </button>
        <button type="button" className="dt-qr-action" onClick={downloadContact}>
          <Contact aria-hidden="true" />{text.addContact}
        </button>
      </div>
      <details className="dt-install-help">
        <summary>{text.installTitle}</summary>
        <p>{text.installDescription}</p>
        <ul>
          <li>{text.installIphone}</li>
          <li>{text.installAndroid}</li>
        </ul>
      </details>
    </div>
  );

  const sections = [
    hasSection('services') && {
      id: 'services' as const,
      title: text.services,
      icon: Briefcase,
      badge: String(serviceItems.length),
      content: serviceItems.length > 0 ? (
        <div className="dt-service-grid">
          {serviceItems.map((service, index) => (
            <div className="dt-service-item" key={`${service}-${index}`}>
              <span className="dt-service-icon"><Check aria-hidden="true" /></span>
              <span>{service}</span>
            </div>
          ))}
        </div>
      ) : <p className="dt-empty-copy">{text.noServices}</p>,
    },
    galleryContent && {
      id: 'gallery' as const,
      title: text.gallery,
      icon: Images,
      badge: String(galleryItems.length),
      content: galleryContent,
    },
    hasSection('video') && business.video_url && {
      id: 'video' as const,
      title: text.video,
      icon: Images,
      badge: '1',
      content: (
        <VideoPlayer
          videoUrls={business.video_url}
          maxVideos={capabilities.maxVideos}
          className="overflow-hidden rounded-xl"
        />
      ),
    },
    {
      id: 'practical' as const,
      title: text.practical,
      icon: Info,
      content: practicalContent,
    },
    !embeddedPreview && hasAction('reservation') && {
      id: 'booking' as const,
      title: text.booking,
      icon: CalendarDays,
      content: (
        <ReservationForm
          businessId={business.id}
          businessName={displayName}
          businessEmail={business.email || business.email2 || undefined}
          businessPhone={business.telephone || business.whatsapp || business.telephone2 || undefined}
          accentColor={visualVariant === 'artisan' ? '#FCA5A5' : '#F4CE55'}
          isRTL={isRTL}
          translations={{
            title: text.reservationTitle,
            formName: text.reservationName,
            formPhone: text.reservationPhone,
            formEmail: text.reservationEmail,
            formDate: text.reservationDate,
            formTime: text.reservationTime,
            formMessage: text.reservationMessage,
            formSubmit: text.reservationSubmit,
            success: text.reservationSuccess,
            notice: text.reservationNotice,
            close: text.reservationClose,
            sending: text.reservationSending,
            error: text.reservationError,
          }}
        />
      ),
    },
    !embeddedPreview && hasSection('reviews') && {
      id: 'reviews' as const,
      title: text.reviews,
      icon: Star,
      content: (
        <div>
          <BusinessReviews entrepriseId={business.id} />
          <div className="mt-3 rounded-xl border border-[#D4AF37]/20 bg-black/10 p-3">
            <p className="mb-3 text-xs font-bold text-[#F4CE55]">{text.leaveReview}</p>
            <EntrepriseAvisForm entrepriseId={business.id} />
          </div>
        </div>
      ),
    },
    !embeddedPreview && !isClientAppMode && capabilities.showPlatformLinks && {
      id: 'platform' as const,
      title: text.platform,
      icon: Building2,
      badge: platformLinks.length ? String(platformLinks.length) : undefined,
      content: platformLinks.length > 0 ? (
        <div className="dt-platform-grid">
          {platformLinks.map(link => {
            const Icon = link.icon;
            return (
              <Link className="dt-platform-link" to={link.href} key={link.href}>
                <Icon aria-hidden="true" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      ) : <p className="dt-empty-copy">{text.noPlatformLinks}</p>,
    },
    !embeddedPreview && (capabilities.showQrCode || capabilities.showShareTools) && {
      id: 'sharing' as const,
      title: text.sharing,
      icon: QrCode,
      content: sharingContent,
    },
  ].filter(Boolean) as AccordionConfig[];

  if (resolvedPresentation.style === 'portfolio') {
    return (
      <main dir={isRTL ? 'rtl' : 'ltr'}>
        {clientOpening}
        {!embeddedPreview && <>
          <SEOHead
            title={pageTitle}
            description={seo.description}
            keywords={seo.keywords}
            image={coverImage}
            canonical={canonicalUrl}
            currentPath={seoPath}
            type="website"
            author={displayName}
            noindex={!isPublished(business.statut_validation)}
          />
          <StructuredData data={[localBusinessSchema, breadcrumbSchema]} />
        </>}
        <CvPortfolioPresentation
          language={language}
          profile={cvProfile}
          presentation={resolvedPresentation}
          coverImage={coverImage}
          logoImage={logoImage}
          productLabel={resolvedPresentation.productName}
          certification={certification}
          actions={portfolioActions}
          boutiqueContent={boutiqueContent}
          gallery={galleryItems}
          onBack={handleBack}
          bookingContent={sections.find(section => section.id === 'booking')?.content}
          reviewsContent={sections.find(section => section.id === 'reviews')?.content}
          hoursContent={sections.find(section => section.id === 'hours')?.content}
          hoursBadge={schedule?.isCurrentlyOpen
            ? translateOpenStatus(language)
            : schedule ? translateClosedStatus(language) : undefined}
          practicalContent={sections.find(section => section.id === 'practical')?.content}
          onShare={() => void share()}
          socialActions={socialLinks}
          onDownloadContact={downloadContact}
          onSelectImage={setSelectedImage}
          notice={contactNotice}
          hideBack={embeddedPreview || isClientAppMode}
          showClientQrBack={isDedicatedClientRoute && !embeddedPreview}
          embeddedPreview={embeddedPreview}
          palette={activePalette}
        />
        {!embeddedPreview && isClientAppMode && (
          <div className="mx-auto max-w-xl px-4 pb-5">
            <p className="mb-2 text-center text-xs text-[#a78a50]">{language==='ar'?'هل لديك فكرة لتحسين دليل تونس؟ (ليس تقييماً لهذا التاجر)':'Une idée pour améliorer Dalil Tounes ? (Ce n’est pas un avis sur ce commerçant.)'}</p>
            <VisitorSuggestions source="app"/>
          </div>
        )}
        {selectedImage && (
          <GalleryLightbox
            images={galleryItems}
            selectedImage={selectedImage}
            onSelectImage={setSelectedImage}
            onClose={() => setSelectedImage('')}
            title={`${text.gallery}: ${displayName}`}
            closeLabel={text.reservationClose}
            language={language}
          />
        )}
      </main>
    );
  }

  return (
    <main className={`dt-showcase-page${embeddedPreview ? ' dt-showcase-page--embedded' : ''}`} data-cv-palette={activePalette || 'prestige'} style={themeVariables(visualVariant, activePalette)} dir={isRTL ? 'rtl' : 'ltr'}>
      {clientOpening}
      {!embeddedPreview && <>
        <SEOHead
          title={pageTitle}
          description={seo.description}
          keywords={seo.keywords}
          image={coverImage}
          canonical={canonicalUrl}
          currentPath={seoPath}
          type="website"
          author={displayName}
          noindex={!isPublished(business.statut_validation)}
        />
        <StructuredData data={[localBusinessSchema, breadcrumbSchema]} />
      </>}

      <div className="dt-showcase-wrap">
        {!embeddedPreview && <button type="button" className="dt-back-button" onClick={handleBack}>
          <ArrowLeft aria-hidden="true" />{text.back}
        </button>}

        <article className="dt-showcase">
          <header>
            <div className="dt-cover">
              <img
                src={coverImage}
                alt={`${displayName}${business.ville ? ` à ${business.ville}` : ''}`}
                width={1200}
                height={630}
                loading="eager"
                decoding="async"
                {...{ fetchpriority: 'high' }}
              />
            </div>
            <div className="dt-identity">
              <div className="dt-logo">
                <img
                  src={logoImage}
                  alt={`Logo ${displayName}`}
                  width={82}
                  height={82}
                  loading="eager"
                  decoding="async"
                />
              </div>
              <span className="dt-activity-pill">⚒ {activityPill}</span>
              <div className="dt-identity-panel">
                <small className="dt-product-label">{localizedBusinessProductLabel}</small>
                <h1>{displayName}</h1>
                {certification && <strong className="dt-professional-badge">{certification}</strong>}
                {slogan && <p className="dt-slogan">{slogan}</p>}
                {(cvProfile.location.city || cvProfile.location.governorate) && (
                  <p className="dt-location">
                    <MapPin aria-hidden="true" />
                    {[cvProfile.location.city, cvProfile.location.governorate]
                      .filter((value, index, values) => value && values.indexOf(value) === index)
                      .join(language === 'ar' ? '، ' : ', ')}
                  </p>
                )}
                {rating > 0 && (
                  <p className="dt-rating">
                    <Star aria-hidden="true" fill="currentColor" />
                    {rating.toFixed(1)} / 5 {googleReviewCount > 0 ? `(${googleReviewCount})` : ''}
                  </p>
                )}
              </div>
            </div>
          </header>

          <section className="dt-actions" aria-label="Actions">
            {displayedPrimaryActions.length > 0 && (
              <div
                className="dt-primary-actions"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(displayedPrimaryActions.length + (embeddedPreview ? 1 : 0), 4)}, minmax(0, 1fr))`,
                }}
              >
                {displayedPrimaryActions.map(action => {
                  const Icon = action.icon;
                  return (
                    <a
                      className="dt-primary-action"
                      href={action.href}
                      target={action.external ? '_blank' : undefined}
                      rel={action.external ? (action.label === text.website ? officialLinkRel : 'noopener noreferrer') : undefined}
                      key={action.label}
                    >
                      <Icon aria-hidden="true" />
                      <span>{action.label}</span>
                    </a>
                  );
                })}
                {embeddedPreview && (
                  <button type="button" className="dt-primary-action" onClick={downloadContact}>
                    <Contact aria-hidden="true" />
                    <span>{text.addContact}</span>
                  </button>
                )}
              </div>
            )}
            {!embeddedPreview && (
              <>
                <button
                  type="button"
                  className="dt-more-actions-trigger dt-secondary-action"
                  aria-controls="dt-more-actions-panel"
                  aria-expanded={moreActionsOpen}
                  onClick={() => setMoreActionsOpen(value => !value)}
                >
                  <span className="dt-more-actions-label"><span aria-hidden="true">•••</span> {moreActionsLabel}</span>
                  <ChevronRight className={moreActionsOpen ? "dt-more-actions-chevron is-open" : "dt-more-actions-chevron"} aria-hidden="true" />
                </button>
                {moreActionsOpen && <div className="dt-secondary-actions dt-more-actions-panel" id="dt-more-actions-panel">
                  {extraPrimaryActions.map(action => {
                    const Icon = action.icon;
                    return (
                      <a key={action.label} className="dt-secondary-action"
                        href={action.href} target={action.external ? '_blank' : undefined}
                        rel={action.external ? (action.label === text.website ? officialLinkRel : 'noopener noreferrer') : undefined}>
                        <Icon aria-hidden="true" />{action.label}
                      </a>
                    );
                  })}

              {hasAction('reservation') && (
                <button type="button" className="dt-secondary-action" onClick={openBooking}>
                  <CalendarDays aria-hidden="true" />{text.book}
                </button>
              )}
              {(capabilities.showQrCode || capabilities.showShareTools) && (
                <button type="button" className="dt-secondary-action" onClick={openSharing}>
                  <QrCode aria-hidden="true" />{text.myQr}
                </button>
              )}
              <button type="button" className="dt-secondary-action" onClick={() => void share()}>
                <Share2 aria-hidden="true" />{text.share}
              </button>
              {websiteUrl && (
                <a className="dt-secondary-action" href={websiteUrl} target="_blank" rel={officialLinkRel}>
                  <Globe2 aria-hidden="true" />{text.website}
                </a>
              )}
              {socialLinks.length > 0 && (
                <button type="button" className="dt-secondary-action" onClick={() => setSocialOpen(open => !open)} aria-expanded={socialOpen}>
                  <Share2 aria-hidden="true" />{text.socialNetworks}
                </button>
              )}
              {socialOpen && socialLinks.map(link => {
                const Icon = link.icon;
                return (
                  <a className="dt-secondary-action" href={link.href} target="_blank" rel="noopener noreferrer" key={link.label}>
                    <Icon aria-hidden="true" />{link.label}
                  </a>
                );
              })}
              <button type="button" className="dt-secondary-action" onClick={downloadContact}>
                <Contact aria-hidden="true" />{text.addContact}
              </button>
              {hasSection('reviews') && cvProfile.reviews.url && (
                <a
                  className="dt-secondary-action dt-review-summary-action"
                  href={cvProfile.reviews.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${text.reviews}${rating > 0 ? ` ${rating.toFixed(1)} étoiles` : ''}${googleReviewCount > 0 ? ` · ${googleReviewCount} avis` : ''}`}
                >
                  <Star aria-hidden="true" />
                  <span className="dt-review-summary-copy">
                    <b>{text.reviews}</b>
                    {(rating > 0 || googleReviewCount > 0) && (
                      <small>{rating > 0 && `${rating.toFixed(1)} ★`}{rating > 0 && googleReviewCount > 0 && ' · '}{googleReviewCount > 0 && `${googleReviewCount} ${text.reviews.toLowerCase()}`}</small>
                    )}
                  </span>
                </a>
              )}
              {hasSection('reviews') && (
                <button type="button" className="dt-secondary-action" onClick={openReviews}>
                  <FileText aria-hidden="true" />{text.leaveReview}
                </button>
              )}
                </div>}
              </>
            )}
            {contactNotice && <p className="dt-action-notice" role="status" aria-live="polite">{contactNotice}</p>}
          </section>

          {sections.filter(section => section.id === 'booking').map(section => (
            <AccordionSection config={section} open={openSection === section.id}
              onToggle={() => setOpenSection(current => current === section.id ? null : section.id)}
              key={section.id} />
          ))}

          <div className="dt-showcase-body">
            {(translatedDescription || aboutText) && (
              <section
                ref={presentationRef}
                className={`dt-intro dt-presentation-accordion ${presentationOpen ? 'open' : ''} ${expandedIntro ? 'expanded' : ''}`}
              >
                <button
                  type="button"
                  className="dt-accordion-trigger dt-presentation-trigger"
                  aria-expanded={presentationOpen}
                  aria-controls="dt-presentation-panel"
                  onClick={togglePresentation}
                >
                  <Info aria-hidden="true" />
                  <span>{text.presentation}</span>
                  <ChevronRight className="dt-accordion-chevron dt-presentation-chevron" aria-hidden="true" />
                </button>
                <div className="dt-presentation-content" id="dt-presentation-panel">
                  <p className="dt-eyebrow">{text.presentation}</p>
                  <h2>{visualVariant === 'artisan' ? text.introArtisan : text.introProfessional}</h2>
                  {presentationSummary && (
                    <p className="dt-intro-description">{presentationSummary}</p>
                  )}
                  {expandedIntro && presentationDetails && (
                    <div className="dt-about-quote">{presentationDetails}</div>
                  )}
                  {(presentationSummary.length > 220 || presentationDetails) && (
                    <button
                      type="button"
                      className="dt-read-intro"
                      aria-expanded={expandedIntro}
                      onClick={() => setExpandedIntro(value => !value)}
                    >
                      {expandedIntro ? text.readLess : text.readMore}
                    </button>
                  )}
                </div>
              </section>
            )}

            <div className="dt-accordion-list">
              {sections.filter(section => section.id !== 'booking' && section.id !== 'reviews').map(section => (
                <Fragment key={section.id}>
                  <AccordionSection
                    config={section}
                    open={openSection === section.id}
                    onToggle={() => setOpenSection(current => current === section.id ? null : section.id)}
                  />
                  {section.id === 'gallery' && boutiqueAccordion}
                </Fragment>
              ))}
              {boutiqueContent && !sections.some(section => section.id === 'gallery') && boutiqueAccordion}
              {openSection === 'reviews' && sections.filter(section => section.id === 'reviews').map(section => (
                <section className="dt-accordion open" id="dt-section-reviews" key={section.id}>
                  <button type="button" className="dt-accordion-trigger" onClick={() => setOpenSection(null)} aria-label={language === 'ar' ? 'إغلاق الآراء' : 'Fermer les avis'}>
                    <Star aria-hidden="true" /><span>{text.leaveReview}</span><X aria-hidden="true" />
                  </button>
                  <div className="dt-accordion-panel" id="dt-panel-reviews">{section.content}</div>
                </section>
              ))}
            </div>
          </div>

          {!embeddedPreview && isClientAppMode && (
            <div className="mx-auto max-w-xl px-3 pb-4">
              <p className="mb-2 text-center text-xs text-[#bb9d61]">{language==='ar'?'هل لديك فكرة لتحسين دليل تونس؟ (ليس تقييماً لهذا التاجر)':'Une idée pour améliorer Dalil Tounes ? (Ce n’est pas un avis sur ce commerçant.)'}</p>
              <VisitorSuggestions source="app"/>
            </div>
          )}
          <p className="dt-powered-by">
            {language === 'ar' ? 'مدعوم من' : language === 'en' ? 'Powered by' : language === 'it' ? 'Offerto da' : language === 'ru' ? 'При поддержке' : 'Propulsé par'}
            <img src="/images/logo_dalil_tounes_crop.png" alt="" />
            Dalil Tounes
          </p>
        </article>

        {!embeddedPreview && !isClientAppMode && capabilities.showSimilarBusinesses && (
          <section className="dt-similar-wrap rounded-2xl bg-[#0f0f0f] p-4">
            <h2 className="sr-only">{text.similar}</h2>
            <SimilarBusinesses
              businessId={business.id}
              categorie={categoryLabel}
              ville={business.ville || undefined}
              gouvernorat={business.gouvernorat || undefined}
            />
          </section>
        )}
      </div>

      {selectedImage && (
        <GalleryLightbox
          images={galleryItems}
          selectedImage={selectedImage}
          onSelectImage={setSelectedImage}
          onClose={() => setSelectedImage('')}
          title={`${text.gallery}: ${displayName}`}
          closeLabel={text.reservationClose}
          language={language}
        />
      )}
    </main>
  );
}
