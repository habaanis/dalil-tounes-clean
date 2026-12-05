import { applyCertificationFilter } from '../lib/businessCertification';
import { isPlatformAppMode } from '../lib/platformAppMode';
import { hasGreenBusinessCard } from '../lib/businessCardPresentation';
import { getShopFilterId, getShopFilterLabel, matchesShopFilter, SHOP_PAGE } from '../lib/shopFilters';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { dedupeByAirtableId } from '../lib/dedupeByAirtableId';
import { useTranslation } from '../lib/i18n';
import { getBusinessesPageTranslations } from '../lib/businessesPageTranslations';
import { getBusinessBadgeLegendTranslations } from '../lib/businessBadgeLegendTranslations';
import { supabase } from '../lib/supabaseClient';
import { submitLegacySuggestion } from '../lib/businessRegistration';
import { getHashQueryParams } from '../lib/url';
import { readParams } from '../lib/urlParams';
import { buildEntrepriseUrl } from '../lib/slugify';
import { Tables } from '../lib/dbTables';
import { FINANCE_SUBCATEGORIES } from '../lib/entrepriseCategories';
import { Search, MapPin, Phone, Mail, Building2, X, Award, ArrowRight, ShieldCheck, Clock, QrCode, Calendar, Network, PackageSearch } from 'lucide-react';
import { Toast } from '../components/Toast';
import BusinessNeedForm from '../components/BusinessNeedForm';
import { normalizeText, extractFrenchName, cleanSearchTerm, cleanArabicField } from '../lib/textNormalization';
import { getSearchVariants } from '../lib/searchVariants';
import { rankBusinessSearchRows } from '../lib/businessSearchRelevance';
import { findSearchCorrection, isArabicSearch, isNewSearchSuggestion, type SearchCorrection } from '../lib/searchCorrection';
import { BusinessCardWithActivity, type BusinessActivity } from '../components/BusinessCardWithActivity';
import { BusinessCardPreview, type BusinessCardPreviewLanguage } from '../components/BusinessCardPreview';
import { CvBusinessSharingInfo } from '../components/CvBusinessSharingInfo';
import SearchBar from '../components/SearchBar';
import '../lib/subscriptionHelper';
import { readBusinessesCache, prefetchBusinessesData, subscribeBusinessesData } from '../lib/businessesCache';
import { extractMainCategory, getAllKeywords } from '../lib/categoryDisplay';
import StructuredData from '../components/StructuredData';
import { generateCollectionPageSchema } from '../lib/structuredDataSchemas';
import { SEOHead } from '../components/SEOHead';

interface Business {
  id: string;
  name: string;
  category: string;
  /** Shop filter that fetched this row; keeps stale general results out of the UI. */
  shopFilterId?: string;
  subCategories?: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  description: string;
  a_propos?: string | null;
  services?: string;
  imageUrl?: string | null;
  logoUrl?: string | null;
  gouvernorat?: string;
  secteur?: string;
  statut_abonnement?: string | null;
  cv_business_status?: string | null;
  cv_business_published_at?: string | null;
  niveau_priorite_abonnement?: number | null;
  badges?: string[];
  mots_cles_recherche?: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  linkedin?: string;
  youtube?: string;
  lien_x?: string;
  horaires_ok?: string | null;
  statut_carte?: string | null;
  slug?: string | null;
  ville?: string | null;
  note_google?: string | number | null;
  nombre_avis?: string | number | null;
  'Note Google Globale'?: string | number | null;
  'Compteur Avis Google'?: string | number | null;
  name_ar?: string | null;
  description_ar?: string | null;
  description_en?: string | null;
  description_it?: string | null;
  description_ru?: string | null;
  name_en?: string | null;
  name_it?: string | null;
  name_ru?: string | null;
}

interface BusinessesProps {
  showSuggestionForm?: boolean;
  onCloseSuggestionForm?: () => void;
  onNavigate?: (page: any) => void;
  initialSearchKeyword?: string;
  initialSearchCity?: string;
  onClearSearch?: () => void;
}

interface BusinessNeedActivityRow {
  id: string;
  type: string;
  title: string | null;
  company_id?: string | null;
  description: string | null;
  company_name: string | null;
  budget_min: number | null;
  budget_max: number | null;
  currency: string | null;
  urgency: string | null;
  city: string | null;
  governorate: string | null;
  company_slug: string | null;
  company_city: string | null;
  published_at: string | null;
  created_at: string | null;
}

const ENTREPRISE_SELECT_FIELDS = 'id, id_airtable, nom, sous_categories_texte, sous_categories_clean, categorie, gouvernorat, ville, adresse, telephone, email, site_web, description, a_propos, services, image_url, logo_url, statut_abonnement, cv_business_status, cv_business_published_at, "mots cles recherche", "Lien Instagram", "lien facebook", "Lien TikTok", "Lien LinkedIn", "Lien YouTube", lien_x, horaires_ok, statut_carte, "Note Google Globale", "Compteur Avis Google", name_ar, name_en, name_it, name_ru, description_ar, description_en, description_it, description_ru, slug';

const PUBLIC_BUSINESS_NEED_ACTIVITY_TYPES = new Set([
  'supplier_search',
  'service_provider_search',
  'equipment_purchase',
  'equipment_sale',
  'liquidation',
  'partnership',
  'business_opportunity',
  'other',
]);

const DIRECTORY_NAV_COPY: Record<BusinessCardPreviewLanguage, {
  search: string;
  businessCenter: string;
  professionals: string;
  showDetails: string;
  hideDetails: string;
}> = {
  fr: { search: 'Rechercher', businessCenter: "Centre d’affaires", professionals: 'Pour les professionnels', showDetails: 'Découvrir la mini-appli professionnelle', hideDetails: 'Masquer les explications' },
  ar: { search: 'البحث', businessCenter: 'مركز الأعمال', professionals: 'للمهنيين', showDetails: 'اكتشف التطبيق المصغّر المهني', hideDetails: 'إخفاء الشروحات' },
  en: { search: 'Search', businessCenter: 'Business centre', professionals: 'For professionals', showDetails: 'Explore the business mini-app', hideDetails: 'Hide explanations' },
  it: { search: 'Cerca', businessCenter: 'Centro d’affari', professionals: 'Per i professionisti', showDetails: 'Scopri la mini-app professionale', hideDetails: 'Nascondi le spiegazioni' },
  ru: { search: 'Поиск', businessCenter: 'Деловой центр', professionals: 'Для профессионалов', showDetails: 'Узнать о мини-приложении', hideDetails: 'Скрыть пояснения' },
};

const PROFESSIONAL_FAQ = [
  {
    question: 'Est-ce que Dalil remplace Google Business ?',
    answer: "Non. Dalil Tounes ne remplace pas Google Business, Facebook, Instagram, LinkedIn ou votre site web. La plateforme les complète en réunissant les informations utiles dans une fiche claire pensée pour la Tunisie.",
  },
  {
    question: 'Puis-je conserver mon site web ?',
    answer: "Oui. Votre site web reste important. La fiche Dalil Tounes peut au contraire aider vos visiteurs à retrouver votre site officiel, vos réseaux sociaux, vos coordonnées et vos informations pratiques.",
  },
  {
    question: 'Comment mettre ma fiche à jour ?',
    answer: "L'objectif est de permettre aux entreprises de vérifier, compléter et mettre à jour leurs informations afin que la fiche reste fiable pour les futurs clients.",
  },
  {
    question: 'Pourquoi créer une fiche professionnelle ?',
    answer: "Parce qu'une fiche complète rassure les visiteurs. Elle montre votre activité, vos informations utiles, vos horaires, vos moyens de contact et facilite le premier échange.",
  },
  {
    question: 'Les artisans peuvent-ils rejoindre Dalil Tounes ?',
    answer: "Oui. La page s'adresse aussi aux artisans, indépendants, commerçants, professions libérales, PME et entreprises qui souhaitent être trouvés plus facilement.",
  },
  {
    question: 'Les commerçants sont-ils concernés ?',
    answer: "Oui. Un commerce peut utiliser sa fiche pour présenter ses horaires, sa localisation, ses photos, ses réseaux sociaux, son site web et ses moyens de contact.",
  },
];

function SectionIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="max-w-3xl">
      {eyebrow && (
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-[#D4AF37]">{eyebrow}</p>
      )}
      <h2 className="public-heading text-2xl font-medium leading-tight text-[#4A1D43] md:text-3xl">{title}</h2>
      {children && <div className="mt-4 space-y-3 text-sm leading-relaxed text-gray-600 md:text-base">{children}</div>}
    </div>
  );
}

function DemoCVBusinessPreview({ language }: { language: BusinessCardPreviewLanguage }) {
  return <BusinessCardPreview variant="premium" size="compact" interactive language={language} headingLevel="h3" />;
}

function DemoCVBusinessLargePreview({ language }: { language: BusinessCardPreviewLanguage }) {
  return <BusinessCardPreview variant="premium" size="full" interactive language={language} headingLevel="h3" />;
}

function FeaturePill({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-white px-3 py-1.5 text-xs font-semibold text-[#4A1D43] shadow-sm">
      <Icon className="h-3.5 w-3.5 text-[#D4AF37]" />
      {label}
    </span>
  );
}

function BusinessCenterCard({
  icon: Icon,
  title,
  description,
  cta,
  to,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  cta: string;
  to?: string;
}) {
  const content = (
    <>
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D4AF37]/12 text-[#800020]">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-4 text-lg font-medium text-[#4A1D43]">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-gray-600">{description}</p>
      <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-[#800020]">
        {cta}
        {to && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />}
      </span>
    </>
  );

  if (!to) {
    return (
      <div className="flex h-full flex-col rounded-xl border border-[#D4AF37]/30 bg-white p-5 shadow-sm" aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <Link
      to={to}
      className="group flex h-full flex-col rounded-xl border border-[#D4AF37]/30 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#D4AF37] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60"
    >
      {content}
    </Link>
  );
}

function normalizeActivityCompanyName(value: string | null | undefined): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function getActivityCompanyIdKey(value: string | null | undefined): string {
  const normalized = String(value || '').trim();
  return normalized ? `id:${normalized}` : '';
}

function getActivityCompanySlugKey(slug: string | null | undefined, city: string | null | undefined): string {
  const normalizedSlug = normalizeActivityCompanyName(slug);
  const normalizedCity = normalizeActivityCompanyName(city);
  return normalizedSlug && normalizedCity ? `slug:${normalizedSlug}|city:${normalizedCity}` : '';
}

function getActivityCompanyNameKey(value: string | null | undefined): string {
  const normalized = normalizeActivityCompanyName(value);
  return normalized ? `name:${normalized}` : '';
}

function getBusinessActivityKeys(business: Business): string[] {
  return [
    getActivityCompanyIdKey(business.id),
    getActivityCompanySlugKey(business.slug, business.ville || business.city),
    getActivityCompanyNameKey(business.name),
  ].filter(Boolean);
}

function getActivitiesForBusiness(activitiesByKey: Record<string, BusinessActivity[]>, business: Business): BusinessActivity[] {
  for (const key of getBusinessActivityKeys(business)) {
    const activities = activitiesByKey[key];
    if (activities?.length) return activities;
  }

  return [];
}

function toTextList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map(item => item.trim()).filter(Boolean);
  }
  return [];
}

function joinUnique(values: string[]): string {
  return Array.from(new Set(values)).join(', ');
}

function getSubCategoryLabel(item: Record<string, unknown>): string {
  return joinUnique([
    ...toTextList(item.sous_categories_texte),
    ...toTextList(item.sous_categories_clean),
  ]);
}

function getCategoryLabel(item: Record<string, unknown>): string {
  return getSubCategoryLabel(item) || joinUnique(toTextList(item.categorie));
}

function getSectorLabel(item: Record<string, unknown>): string {
  return joinUnique([
    ...toTextList(item.categorie),
    ...toTextList(item.sous_categories_texte),
    ...toTextList(item.sous_categories_clean),
  ]);
}

function isCertifiedDalilTounes(statut_carte: string | null | undefined): boolean {
  if (!statut_carte) return false;
  const upper = statut_carte.toUpperCase();
  return upper.includes('CERTIF') && !upper.includes('NON CERTIF');
}

function isPaidSubscription(statut_abonnement: string | null | undefined): boolean {
  if (!statut_abonnement) return false;
  const s = statut_abonnement.toLowerCase().trim();
  return s.includes('artisan') || s.includes('premium') || s.includes('elite') || s.includes('custom') || s.includes('personnalis');
}

function hasActivity(business: Record<string, any>): boolean {
  return !!(business.imageUrl || business.logoUrl || (business.description && business.description.trim()) || business.horaires_ok);
}

// A CV published on Dalil Tounes is the primary trust and visibility signal.
// A paid subscription without a published CV does not by itself outrank user reviews.
function hasPublishedCv(business: Record<string, any>): boolean {
  return String(business.cv_business_status || '').toLowerCase() === 'published'
    || Boolean(business.cv_business_published_at);
}
function ratingValue(business: Record<string, any>): number {
  const n = Number(String(business.note_google ?? business['Note Google Globale'] ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function reviewCount(business: Record<string, any>): number {
  const n = Number(business.nombre_avis ?? business['Compteur Avis Google'] ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function getBusinessSortScore(business: Record<string, any>): number {
  if (hasPublishedCv(business)) return 3;
  if (ratingValue(business) >= 4 && reviewCount(business) >= 5) return 2;
  return 1;
}
// Only the actual published status creates a green CV card in the platform app.
// Use the same field for visibility priority, then existing review ranking.
function compareAppBusinesses(a: Record<string, any>, b: Record<string, any>): number {
  const aCv = hasGreenBusinessCard(a);
  const bCv = hasGreenBusinessCard(b);
  if (aCv !== bCv) return bCv ? 1 : -1;
  const aTrusted = ratingValue(a) >= 4 && reviewCount(a) >= 5;
  const bTrusted = ratingValue(b) >= 4 && reviewCount(b) >= 5;
  if (aTrusted !== bTrusted) return bTrusted ? 1 : -1;
  const count = reviewCount(b) - reviewCount(a);
  if (count) return count;
  const rating = ratingValue(b) - ratingValue(a);
  if (rating) return rating;
  return String(a.name || '').localeCompare(String(b.name || ''), 'fr');
}

function compareBusinessesByTrust(a: Record<string, any>, b: Record<string, any>): number {
  const group = getBusinessSortScore(b) - getBusinessSortScore(a);
  if (group) return group;
  // A significant volume of good reviews gives more confidence than a handful.
  const count = reviewCount(b) - reviewCount(a);
  if (count) return count;
  const rating = ratingValue(b) - ratingValue(a);
  if (rating) return rating;
  return String(a.name || '').localeCompare(String(b.name || ''), 'fr');
}

// Read all matching public rows in stable batches for the application directory.
// This avoids presenting only the first 200/300 Supabase rows as all results.
async function fetchAllDirectoryRows(query: any): Promise<{ data: any[]; error: any }> {
  const chunkSize = 500;
  const rows: any[] = [];
  for (let offset = 0; ; offset += chunkSize) {
    const { data, error } = await query.range(offset, offset + chunkSize - 1);
    if (error) return { data: [], error };
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < chunkSize) break;
  }
  return { data: rows, error: null };
}

export const Businesses = ({
  showSuggestionForm = false,
  onCloseSuggestionForm,
  onNavigate,
  initialSearchKeyword = '',
  initialSearchCity = '',
  onClearSearch
}: BusinessesProps) => {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const inPlatformApp = isPlatformAppMode();
  const [searchParams] = useSearchParams();
  const appSearchScope = inPlatformApp && ['sante', 'services', 'magasin'].includes(searchParams.get('scope') || '') ? searchParams.get('scope') : null;
  const appScopePage = appSearchScope === 'sante' ? 'santé' : appSearchScope === 'services' ? 'services citoyens' : appSearchScope === 'magasin' ? 'commerces & magasins' : null;
  const t = useTranslation(language);
  const pageT = getBusinessesPageTranslations(language);
  const directoryCopy = DIRECTORY_NAV_COPY[language as BusinessCardPreviewLanguage] ?? DIRECTORY_NAV_COPY.fr;
  const badgeLegend = getBusinessBadgeLegendTranslations(language);
  const _initCache = inPlatformApp ? null : readBusinessesCache();
  const [businesses, setBusinesses] = useState<Business[]>((_initCache?.businesses as unknown as Business[]) ?? []);
  const [loading, setLoading] = useState(_initCache === null);
  const [searchTerm, setSearchTerm] = useState(initialSearchKeyword || '');
  const [searchSuggestion, setSearchSuggestion] = useState<SearchCorrection | null>(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  // Initialize category from the URL before the first data request.
  const [selectedCategory, setSelectedCategory] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('categorie') || '');
  const [selectedCity, setSelectedCity] = useState(initialSearchCity || '');
  const [pageCategorie, setPageCategorie] = useState<string | null>(null);
  const [showSuggestForm, setShowSuggestForm] = useState(showSuggestionForm);
  const suggestionStartedAtRef = useRef(Date.now());
  const [showNeedForm, setShowNeedForm] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [showProfessionalDetails, setShowProfessionalDetails] = useState(false);
  const [preselectedBusinessId, setPreselectedBusinessId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [pendingSearch, setPendingSearch] = useState(false);
  const pendingSearchRef = useRef(false);
  const [premiumJobs, setPremiumJobs] = useState<any[]>(_initCache?.premiumJobs ?? []);
  const [loadingPremiumJobs, setLoadingPremiumJobs] = useState(false);
  const [filterPremium, setFilterPremium] = useState(false);
  const [filterCommerceLocal, setFilterCommerceLocal] = useState(false);
  const [filterStatutCarte, setFilterStatutCarte] = useState<'' | 'certifie' | 'non_certifie'>('');
  const [availableCategories, setAvailableCategories] = useState<Array<{id: string, label: string, count: number}>>([]);
  const [selectedChipCategories, setSelectedChipCategories] = useState<string[]>([]);
  const [resultPage, setResultPage] = useState(0);
  const [businessActivitiesByCompany, setBusinessActivitiesByCompany] = useState<Record<string, BusinessActivity[]>>({});

  const resultsRef = useRef<HTMLDivElement>(null);
  // Ignore responses from an older directory request after filters change.
  const directoryRequestRef = useRef(0);
  // Reset pagination for every new search or category selection.
  useEffect(() => setResultPage(0), [searchTerm, selectedCity, selectedCategory, pageCategorie, selectedChipCategories, filterPremium, filterCommerceLocal, filterStatutCarte]);

  // Protection anti-blocage : forcer arrêt du loading après 5s
  useEffect(() => {
    if (!loading && !searching) return;

    const timeout = setTimeout(() => {
      if (loading || searching) {
        console.warn('⚠️ [TIMEOUT] Loading bloqué > 5s, déblocage forcé');
        setLoading(false);
        setSearching(false);
      }
    }, 5000);
    return () => clearTimeout(timeout);
  }, [loading, searching]);

  const hasActiveSearch = !!appScopePage || !!selectedBusinessId || !!searchTerm || !!selectedCity || !!selectedCategory || !!pageCategorie || filterPremium || filterCommerceLocal || !!filterStatutCarte;

  useEffect(() => {
    if (!showDemoModal) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDemoModal(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showDemoModal]);

  useEffect(() => {
    let active = true;

    async function fetchBusinessNeedActivities() {
      const activitySelectWithCompanyId = 'id, type, title, company_id, description, company_name, budget_min, budget_max, currency, urgency, city, governorate, company_slug, company_city, published_at, created_at';
      const activitySelectPublic = 'id, type, title, description, company_name, budget_min, budget_max, currency, urgency, city, governorate, company_slug, company_city, published_at, created_at';
      const buildQuery = (selectFields: string) => supabase
        .from('business_needs')
        .select(selectFields)
        .eq('status', 'published')
        .eq('moderation_status', 'approved')
        .eq('visibility', 'public')
        .is('deleted_at', null)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(500);

      let { data, error } = await buildQuery(activitySelectWithCompanyId);

      if (error) {
        const fallbackResponse = await buildQuery(activitySelectPublic);
        data = fallbackResponse.data;
        error = fallbackResponse.error;
      }

      if (!active) return;

      if (error) {
        console.warn('[Businesses] Impossible de charger les activites business_needs:', error);
        setBusinessActivitiesByCompany({});
        return;
      }

      const grouped = ((data || []) as unknown[]).filter((row): row is BusinessNeedActivityRow => Boolean(row && typeof row === 'object' && 'id' in row && typeof row.id === 'string' && 'type' in row && typeof row.type === 'string')).reduce<Record<string, BusinessActivity[]>>((acc, row) => {
        if (!row.id || !row.type || !PUBLIC_BUSINESS_NEED_ACTIVITY_TYPES.has(row.type)) return acc;

        const activity: BusinessActivity = {
          id: row.id,
          type: row.type,
          title: row.title,
          companyId: row.company_id,
          description: row.description,
          budgetMin: row.budget_min,
          budgetMax: row.budget_max,
          currency: row.currency,
          urgency: row.urgency,
          city: row.city,
          governorate: row.governorate,
          companySlug: row.company_slug,
          companyCity: row.company_city,
          publishedAt: row.published_at || row.created_at,
        };

        const keys = [
          getActivityCompanyIdKey(row.company_id),
          getActivityCompanySlugKey(row.company_slug, row.company_city),
          getActivityCompanyNameKey(row.company_name),
        ].filter(Boolean);

        keys.forEach((key) => {
          acc[key] = acc[key] || [];
          acc[key].push(activity);
        });

        return acc;
      }, {});

      setBusinessActivitiesByCompany(grouped);
    }

    // Let the visible business results start loading before this secondary activity feed.
    const activityDelay = window.setTimeout(() => {
      if (active) void fetchBusinessNeedActivities();
    }, 700);

    return () => {
      active = false;
      window.clearTimeout(activityDelay);
    };
  }, []);

  // Extraire les catégories disponibles depuis les résultats
  useEffect(() => {
    if (businesses.length === 0 || !searchTerm) {
      setAvailableCategories([]);
      return;
    }

    const categoryCount = new Map<string, number>();

    businesses.forEach((biz) => {
      const categories = [
        biz.category,
        biz.secteur,
        ...(biz.subCategories?.split(',').map(s => s.trim()) || [])
      ].filter(Boolean);

      categories.forEach((cat) => {
        if (cat && cat.trim()) {
          const normalized = cat.trim();
          categoryCount.set(normalized, (categoryCount.get(normalized) || 0) + 1);
        }
      });
    });

    const chips = Array.from(categoryCount.entries())
      .map(([label, count]) => ({ id: label, label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    setAvailableCategories(chips);
  }, [businesses, searchTerm]);

  // Handler pour les chips
  const handleToggleChipCategory = (categoryId: string) => {
    setSelectedChipCategories((prev) => {
      if (prev.includes(categoryId)) {
        return prev.filter((id) => id !== categoryId);
      } else {
        return [...prev, categoryId];
      }
    });
  };

  const handleClearAllChips = () => {
    setSelectedChipCategories([]);
  };

  // Filtrer les résultats selon les chips sélectionnés
  const chipFilteredBusinesses = selectedChipCategories.length > 0
    ? businesses.filter((biz) => {
        const bizCategories = [
          biz.category,
          biz.secteur,
          ...(biz.subCategories?.split(',').map(s => s.trim()) || [])
        ].filter((c): c is string => typeof c === 'string' && Boolean(c)).map(c => c.trim());

        return selectedChipCategories.some((chipCat) =>
          bizCategories.some((bizCat) => bizCat === chipCat)
        );
      })
    : businesses;

  const [suggestionForm, setSuggestionForm] = useState({
    title: '',
    phone: '',
    email: '',
    message: '',
  });

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({
    message: '',
    type: 'success',
    isVisible: false,
  });

  useEffect(() => {
    setShowSuggestForm(showSuggestionForm);
  }, [showSuggestionForm]);

  useEffect(() => {
    const loadUrlParams = () => {
      console.log('═══════════════════════════════════════');
      console.log('🌐 [DEBUG URL] Chargement des paramètres URL...');

      const params = inPlatformApp
        ? {
            q: new URLSearchParams(location.search).get('q') || '',
            ville: new URLSearchParams(location.search).get('ville') || '',
            categorie: new URLSearchParams(location.search).get('categorie') || '',
            selected_id: new URLSearchParams(location.search).get('selected_id') || '',
            statut_carte: new URLSearchParams(location.search).get('statut_carte') || '',
          }
        : readParams();
      console.log('[DEBUG URL] readParams() retourne:', params);

      const urlQ = params.q || initialSearchKeyword || '';
      const urlVille = params.ville || initialSearchCity || '';
      const urlCategorie = params.categorie || '';
      const urlSelectedId = params.selected_id || '';

      setSelectedBusinessId(null);

      const hashParams = getHashQueryParams();
      const pageCat = hashParams.get('page_categorie');
      const premiumParam = hashParams.get('premium');
      const commerceLocalParam = hashParams.get('commerce_local');

      // Détection de l'ancre #suggest-business pour ouvrir le formulaire de suggestion
      const currentPath = window.location.pathname + window.location.search + window.location.hash;
      if (currentPath.includes('suggest-business')) {
        setShowSuggestForm(true);
      }

      console.log('[DEBUG URL] Paramètres extraits:', {
        urlQ,
        urlVille,
        urlCategorie,
        urlSelectedId,
        pageCat,
        premiumParam,
        commerceLocalParam,
        suggestFormTrigger: currentPath.includes('suggest-business')
      });
      console.log('═══════════════════════════════════════\n');

      // Si les valeurs URL sont identiques à l'état courant (soumission répétée du même terme),
      // le useEffect[searchTerm] ne se déclenchera pas — on force performSearch directement.
      const urlMatchesCurrent =
        urlQ === searchTerm &&
        urlVille === selectedCity &&
        urlCategorie === selectedCategory;

      if (urlMatchesCurrent && (urlQ || urlVille || urlCategorie)) {
        performSearch();
        return;
      }

      if (urlQ !== searchTerm) {
        setSearchTerm(urlQ);
      }
      if (urlVille !== selectedCity) {
        setSelectedCity(urlVille);
      }
      if (urlCategorie !== selectedCategory) {
        setSelectedCategory(urlCategorie);
      }
      const newPreselected = urlSelectedId || null;
      if (newPreselected !== preselectedBusinessId) {
        console.log(`[DEBUG] Mise à jour preselectedBusinessId: "${preselectedBusinessId}" → "${newPreselected}"`);
        setPreselectedBusinessId(newPreselected);
        setSelectedBusinessId(newPreselected);
      }
      const newPremium = premiumParam === 'true';
      if (newPremium !== filterPremium) {
        console.log(`[DEBUG] Mise à jour filterPremium: ${filterPremium} → ${newPremium}`);
        setFilterPremium(newPremium);
      }
      const newCommerceLocal = commerceLocalParam === 'true';
      if (newCommerceLocal !== filterCommerceLocal) {
        console.log(`[DEBUG] Mise à jour filterCommerceLocal: ${filterCommerceLocal} → ${newCommerceLocal}`);
        setFilterCommerceLocal(newCommerceLocal);
      }

      const rawStatutCarte = params.statut_carte || '';
      const newStatutCarte = (rawStatutCarte === 'certifie' || rawStatutCarte === 'non_certifie') ? rawStatutCarte : '';
      if (newStatutCarte !== filterStatutCarte) {
        setFilterStatutCarte(newStatutCarte);
      }

      if (pageCat && pageCat !== pageCategorie) {
        console.log(`[DEBUG] Mise à jour pageCategorie: "${pageCategorie}" → "${pageCat}"`);
        setPageCategorie(pageCat);
      }
    };

    loadUrlParams();

    const handleHashChange = () => {
      console.log('[DEBUG] Hash changed, reloading params');
      loadUrlParams();
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [initialSearchKeyword, initialSearchCity, location]);

  // Abonnement au cache — reçoit les données dès qu'elles arrivent (premier chargement ou invalidation)
  useEffect(() => {
    if (inPlatformApp) return; // The small homepage prefetch is not a complete directory.
    const unsub = subscribeBusinessesData((result) => {
      setBusinesses(result.businesses as unknown as Business[]);
      setPremiumJobs(result.premiumJobs);
      setLoading(false);
      setLoadingPremiumJobs(false);
    });

    const cached = readBusinessesCache();
    if (!cached?.fresh) {
      prefetchBusinessesData().then((result) => {
        setBusinesses(result.businesses as unknown as Business[]);
        setPremiumJobs(result.premiumJobs);
        setLoading(false);
        setLoadingPremiumJobs(false);
      }).catch(() => {
        setLoading(false);
        setLoadingPremiumJobs(false);
      });
    }

    return unsub;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchPremiumJobs = async () => {
    try {
      setLoadingPremiumJobs(true);
      const { data, error } = await supabase
        .from(Tables.JOB_POSTINGS)
        .select('*')
        .eq('statut', 'active')
        .eq('est_premium', true)
        .order('created_at', { ascending: false })
        .limit(6);

      if (error) throw error;
      setPremiumJobs(data || []);
    } catch (error) {
      console.error('Error fetching premium jobs:', error);
    } finally {
      setLoadingPremiumJobs(false);
    }
  };

  // Garde anti-boucle : stocker les dernières valeurs
  const prevSearchRef = useRef({ selectedBusinessId: null as string | null, searchTerm: '', selectedCity: '', selectedCategory: '', pageCategorie: null as string | null, filterPremium: false, filterCommerceLocal: false, filterStatutCarte: '' as '' | 'certifie' | 'non_certifie' });
  const isInitialMount = useRef(true);

  useEffect(() => {
    // Au premier render, déclencher la recherche appropriée
    if (isInitialMount.current) {
      isInitialMount.current = false;
      console.log('[DEBUG INIT] Premier mount, déclenchement recherche initiale');
      // Si aucun filtre, on charge toutes les entreprises
      if (!selectedBusinessId && !searchTerm && !selectedCity && !selectedCategory && !pageCategorie && !filterPremium && !filterCommerceLocal) {
        // Cache frais → affichage immédiat, pas de requête réseau
        const cached = readBusinessesCache();
        if (cached?.fresh) {
          console.log('[DEBUG INIT] Cache frais → skip fetchBusinesses()');
          setLoading(false);
        } else {
          console.log('[DEBUG INIT] Aucun filtre → fetchBusinesses()');
          fetchBusinesses();
        }
      } else {
        // Si des filtres sont présents (depuis URL), on lance la recherche filtrée
        console.log('[DEBUG INIT] Filtres présents → performSearch()');
        performSearch();
      }
      return;
    }

    // Ne déclencher que si les valeurs ont VRAIMENT changé
    const hasRealChange =
      prevSearchRef.current.searchTerm !== searchTerm ||
      prevSearchRef.current.selectedBusinessId !== selectedBusinessId ||
      prevSearchRef.current.selectedCity !== selectedCity ||
      prevSearchRef.current.selectedCategory !== selectedCategory ||
      prevSearchRef.current.pageCategorie !== pageCategorie ||
      prevSearchRef.current.filterPremium !== filterPremium ||
      prevSearchRef.current.filterCommerceLocal !== filterCommerceLocal ||
      prevSearchRef.current.filterStatutCarte !== filterStatutCarte;

    if (!hasRealChange) {
      console.log('⏭️ [SKIP] Aucun changement réel détecté, skip');
      return;
    }

    console.log('🔄 [DEBUG useEffect] Changement détecté:', {
      searchTerm,
      selectedBusinessId,
      selectedCity,
      selectedCategory,
      pageCategorie,
      filterPremium,
      filterCommerceLocal
    });

    // Mettre à jour les références
    prevSearchRef.current = { selectedBusinessId, searchTerm, selectedCity, selectedCategory, pageCategorie, filterPremium, filterCommerceLocal, filterStatutCarte };

    pendingSearchRef.current = true;
    setPendingSearch(true);
    const delayDebounceFn = setTimeout(() => {
      pendingSearchRef.current = false;
      setPendingSearch(false);
      if (selectedBusinessId || searchTerm.length >= 1 || selectedCity || selectedCategory || filterPremium || filterCommerceLocal || filterStatutCarte) {
        console.log('➡️ [DEBUG] Déclenchement de performSearch()');
        performSearch();
      } else {
        console.log('➡️ [DEBUG] Déclenchement de fetchBusinesses()');
        fetchBusinesses();
      }
    }, 300);

    return () => {
      clearTimeout(delayDebounceFn);
      pendingSearchRef.current = false;
      setPendingSearch(false);
    };
  }, [selectedBusinessId, searchTerm, selectedCity, selectedCategory, pageCategorie, filterPremium, filterCommerceLocal, filterStatutCarte]);

  useEffect(() => {
    if (preselectedBusinessId && businesses.length > 0) {
      const found = businesses.find((b) => b.id === preselectedBusinessId);
      if (found) {
        setSelectedBusinessId(found.id);
        setSearchTerm(found.name || '');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedBusinessId, businesses]);

  const fetchBusinesses = async () => {
    const requestId = ++directoryRequestRef.current;
    console.log('═══════════════════════════════════════');
    console.log('🔍 [DEBUG fetchBusinesses] Démarrage...');
    console.log('═══════════════════════════════════════');

    setLoading(true);

    // Protection : forcer arrêt du loading après 10s max
    const timeoutId = setTimeout(() => {
      console.warn('⚠️ [PROTECTION] fetchBusinesses timeout atteint, déblocage forcé');
      setLoading(false);
    }, 10000);

    try {
      let query = supabase
        .from(Tables.ENTREPRISE)
        .select(ENTREPRISE_SELECT_FIELDS)
        .not('nom', 'is', null)
        .neq('nom', '')
        .or('statut_publication.is.null,statut_publication.eq.Publié')
        // Rank before limiting: otherwise the first alphabetical entries hide trusted CVs.
        .order('cv_business_status', { ascending: false, nullsFirst: false })
        .order('"Compteur Avis Google"', { ascending: false, nullsFirst: false })
        .order('nom', { ascending: true })
        .order('id', { ascending: true });

      if (appScopePage) query = query.contains('liste_pages', [appScopePage]);
      if (pageCategorie) {
        console.log(`[DEBUG] Filtre pageCategorie appliqué: "${pageCategorie}"`);
        query = query.or(`sous_categories_texte.ilike.%${pageCategorie}%,sous_categories_clean.ilike.%${pageCategorie}%`);
      }

      query = applyCertificationFilter(query, filterStatutCarte);

      console.log('[DEBUG] Exécution de la requête Supabase...');
      const { data, error } = inPlatformApp
        ? await fetchAllDirectoryRows(query)
        : await query.limit(200);

      if (requestId !== directoryRequestRef.current) return;
      if (error) {
        console.error('❌ [ERREUR CRITIQUE] Échec de la requête Supabase:');
        console.error('Code erreur:', error.code);
        console.error('Message:', error.message);
        console.error('Details:', error.details);
        console.error('Hint:', error.hint);
        setBusinesses([]);
        return;
      }

      console.log(`[DEBUG] ✅ Données reçues: ${data?.length || 0} entreprises`);

      if (data && data.length > 0) {
        console.log('[DEBUG] Colonnes disponibles dans data[0]:', Object.keys(data[0]));
        console.log('[DEBUG] Exemple première entreprise:', {
          id: data[0].id,
          nom: data[0].nom,
          sous_categories: data[0].sous_categories_texte,
          categorie: data[0].categorie,
          services: data[0].services?.substring(0, 50) + '...' || 'NULL',
          mots_cles_recherche: data[0]['mots cles recherche']?.substring(0, 100) + '...' || 'NULL',
          statut_abonnement: data[0].statut_abonnement,
          gouvernorat: data[0].gouvernorat,
          ville: data[0].ville
        });
      }

      const uniqueDirectoryRows = dedupeByAirtableId((data || []) as { id: string; id_airtable?: string | null }[]);
      const directoryRankedRows = inPlatformApp && searchTerm && !selectedBusinessId ? rankBusinessSearchRows(uniqueDirectoryRows, searchTerm) : [];
      const mappedData = uniqueDirectoryRows.map((item: any) => ({
        id: item.id,
        name: extractFrenchName(item.nom),
        category: getCategoryLabel(item),
        subCategories: getSubCategoryLabel(item),
        gouvernorat: item.gouvernorat || '',
        secteur: getSectorLabel(item),
        city: item.ville || '',
        ville: item.ville || '',
        slug: item.slug || null,
        address: item.adresse || '',
        phone: item.telephone || '',
        email: item.email || '',
        website: item.site_web || '',
        description: (language === 'ar' && item.description_ar || language === 'en' && item.description_en || language === 'it' && item.description_it || language === 'ru' && item.description_ru || item.description || ''),
        a_propos: item.a_propos || null,
        services: item.services || '',
        imageUrl: item.image_url || null,
        logoUrl: item.logo_url || null,
        statut_abonnement: item.statut_abonnement || null,
        cv_business_status: item.cv_business_status || null,
        cv_business_published_at: item.cv_business_published_at || null,
        niveau_priorite_abonnement: null,
        badges: [],
        mots_cles_recherche: item['mots cles recherche'] || '',
        instagram: item['Lien Instagram'] || '',
        facebook: item['lien facebook'] || '',
        tiktok: item['Lien TikTok'] || '',
        linkedin: item['Lien LinkedIn'] || '',
        youtube: item['Lien YouTube'] || '',
        lien_x: item.lien_x || '',
        horaires_ok: item.horaires_ok || null,
        statut_carte: item.statut_carte || null,
        note_google: item['Note Google Globale'] ?? null,
        nombre_avis: item['Compteur Avis Google'] ?? null,
        'Note Google Globale': item['Note Google Globale'] ?? null,
        'Compteur Avis Google': item['Compteur Avis Google'] ?? null,
        name_ar: item.name_ar ? cleanArabicField(item.name_ar) : null,
        description_ar: item.description_ar ? cleanArabicField(item.description_ar) : null,
        description_en: item.description_en || null,
        description_it: item.description_it || null,
        description_ru: item.description_ru || null,
        name_en: item.name_en || null,
        name_it: item.name_it || null,
        name_ru: item.name_ru || null,
      }));

      if (inPlatformApp && searchTerm && !selectedBusinessId) {
        const relevance = new Map<string, number>(directoryRankedRows.map(row => [row.id, Number(row._searchRelevance || 0)]));
        mappedData.sort((a, b) =>
          (relevance.get(b.id) || 0) - (relevance.get(a.id) || 0) || compareAppBusinesses(a, b)
        );
      } else {
        mappedData.sort(inPlatformApp ? compareAppBusinesses : compareBusinessesByTrust);
      }

      console.log(`[DEBUG] ✅ Mapping terminé: ${mappedData.length} entreprises`);
      console.log('═══════════════════════════════════════\n');

      if (requestId !== directoryRequestRef.current) return;
      setLoading(false);
      setBusinesses(mappedData);
    } catch (error) {
      if (requestId !== directoryRequestRef.current) return;
      console.error('❌ [ERROR] fetchBusinesses:', error);
      setLoading(false);
      setBusinesses([]);
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const performSearch = async () => {
    const requestId = ++directoryRequestRef.current;
    let relevanceSearchQuery = searchTerm;
    setSearchSuggestion(null);
    console.log('═══════════════════════════════════════');
    console.log('🔍 [DEBUG performSearch] Démarrage...');
    console.log('Entreprise sélectionnée:', selectedBusinessId);
    console.log('Terme recherché:', searchTerm);
    console.log('Ville sélectionnée:', selectedCity);
    console.log('Catégorie sélectionnée:', selectedCategory);
    console.log('Filter Premium:', filterPremium);
    console.log('Filter Commerce Local:', filterCommerceLocal);
    console.log('═══════════════════════════════════════');

    if (!selectedBusinessId && searchTerm.length === 0 && !selectedCity && !selectedCategory && !filterPremium && !filterCommerceLocal) {
      console.log('[DEBUG] Aucun filtre actif, appel de fetchBusinesses()');
      fetchBusinesses();
      return;
    }

    setSearching(true);

    // Protection : forcer arrêt du searching après 10s max
    const timeoutId = setTimeout(() => {
      console.warn('⚠️ [PROTECTION] performSearch timeout atteint, déblocage forcé');
      setSearching(false);
    }, 10000);
    try {
      const shopFilter = inPlatformApp ? getShopFilterId(selectedCategory) : null;
      let query = supabase
        .from(Tables.ENTREPRISE)
        .select(ENTREPRISE_SELECT_FIELDS)
        .not('nom', 'is', null)
        .neq('nom', '')
        .or('statut_publication.is.null,statut_publication.eq.Publié')
        // Rank before limiting: otherwise the first alphabetical entries hide trusted CVs.
        .order('cv_business_status', { ascending: false, nullsFirst: false })
        .order('"Compteur Avis Google"', { ascending: false, nullsFirst: false })
        .order('nom', { ascending: true })
        .order('id', { ascending: true });

      // The shop buttons use the existing page assignment + Airtable categories.
      // They must not search for a generic word among all businesses.
      if (shopFilter) query = query.contains('liste_pages', [SHOP_PAGE]);
      else if (appScopePage) query = query.contains('liste_pages', [appScopePage]);

      if (selectedBusinessId) {
        console.log(`[DEBUG] Filtre ID entreprise: "${selectedBusinessId}"`);
        query = query.eq('id', selectedBusinessId);
      } else if (searchTerm && cleanSearchTerm(searchTerm).length >= 2) {
        // One source of truth: the existing Supabase search built from Airtable
        // classifications, including text[] categories, services and keywords.
        // Preserve the original PostgREST query as a fallback for outages.
        let smartIds: string[] | null = null;
        if (inPlatformApp) {
          const smart = await supabase.rpc('search_entreprise_smart', {
            p_q: cleanSearchTerm(searchTerm),
            p_ville: null,
            p_categorie: null,
            p_scope: null,
            p_limit: 1200,
          });
          if (requestId !== directoryRequestRef.current) return;
          if (!smart.error) {
            const found = (smart.data || []).filter((row: any) => Number(row.score) >= 30);
            const ids = new Set<string>(found.map((row: any) => row.id as string));
            if (!ids.size || isArabicSearch(searchTerm)) {
              const correction = await findSearchCorrection(supabase, searchTerm);
              if (requestId !== directoryRequestRef.current) return;
              if (correction) {
                if (isNewSearchSuggestion(searchTerm, correction)) setSearchSuggestion(correction);
                if (correction.searchQuery) relevanceSearchQuery = correction.searchQuery;
                if (correction.searchQuery && correction.searchQuery.toLowerCase() !== searchTerm.trim().toLowerCase()) {
                  const alternate = await supabase.rpc('search_entreprise_smart', {
                    p_q: correction.searchQuery,
                    p_ville: null,
                    p_categorie: null,
                    p_scope: null,
                    p_limit: 1200,
                  });
                  if (requestId !== directoryRequestRef.current) return;
                  if (!alternate.error) {
                    for (const row of (alternate.data || [])) {
                      if (Number(row.score) >= 30) ids.add(row.id);
                    }
                  }
                }
              }
            }
            smartIds = Array.from(ids);
          } else {
            console.warn('[Directory] smart search unavailable; using legacy text search', smart.error);
          }
        }
        if (smartIds !== null) {
          query = smartIds.length
            ? query.in('id', smartIds)
            : query.eq('id', '00000000-0000-0000-0000-000000000000');
        } else {
          const cleaned = cleanSearchTerm(searchTerm);
          const variants = getSearchVariants(cleaned);
          query = query.or(
            variants.flatMap(term => {
              const pattern = `%${term.replace(/[%_]/g, '')}%`;
              return [
                `nom.ilike.${pattern}`,
                `name_ar.ilike.${pattern}`,
                `description.ilike.${pattern}`,
                `description_ar.ilike.${pattern}`,
                `ville.ilike.${pattern}`,
                `gouvernorat.ilike.${pattern}`,
                `sous_categories_texte.ilike.${pattern}`,
                `sous_categories_clean.ilike.${pattern}`,
              ];
            }).join(',')
          );
        }
      }

      if (!selectedBusinessId && selectedCity) {
        console.log(`[DEBUG] Filtre Gouvernorat: "${selectedCity}"`);
        query = query.eq('gouvernorat', selectedCity);
      }

      if (!selectedBusinessId && selectedCategory === 'finance') {
        console.log(`[DEBUG] Filtre Finance avec sous_categories:`, FINANCE_SUBCATEGORIES);
        query = query.or(FINANCE_SUBCATEGORIES.map(c => `sous_categories_texte.ilike.%${c}%`).join(','));
      } else if (!selectedBusinessId && selectedCategory === 'immobilier') {
        // La catégorie métier est un tableau; ne pas filtrer uniquement par la sous-catégorie texte.
        query = query.contains('categorie', ['Immobilier']);
      } else if (!selectedBusinessId && selectedCategory && !shopFilter) {
        console.log(`[DEBUG] Filtre Catégorie: "${selectedCategory}"`);
        query = query.ilike('sous_categories_texte', `%${selectedCategory}%`);
      }

      if (!selectedBusinessId && filterPremium) {
        console.log(`[DEBUG] Filtre Premium activé (Elite/Premium/Artisan)`);
        query = query.or('statut_abonnement.ilike.*elite*,statut_abonnement.ilike.*premium*,statut_abonnement.ilike.*artisan*');
      }

      if (!selectedBusinessId && filterCommerceLocal) {
        console.log(`[DEBUG] Filtre Commerce Local activé`);
        query = query.eq('"page commerce local"', true);
      }

      if (!selectedBusinessId) query = applyCertificationFilter(query, filterStatutCarte);

      console.log('[DEBUG] Exécution de la requête Supabase...');
      const { data, error } = inPlatformApp
        ? await fetchAllDirectoryRows(query)
        : await query.limit(300);

      if (requestId !== directoryRequestRef.current) return;
      if (error) {
        console.error('❌ [ERREUR CRITIQUE RECHERCHE] Échec de la requête Supabase:');
        console.error('Code erreur:', error.code);
        console.error('Message:', error.message);
        console.error('Details:', error.details);
        console.error('Hint:', error.hint);
        console.error('Filtres appliqués:', {
          searchTerm,
          selectedCity,
          selectedCategory,
          filterPremium,
          selectedBusinessId,
        });
        throw error;
      }

      console.log(`[DEBUG] ✅ Données reçues: ${data?.length || 0} entreprises`);

      if (data && data.length > 0) {
        console.log('[DEBUG] Colonnes disponibles dans data[0]:', Object.keys(data[0]));
        console.log('[DEBUG] Exemple première entreprise:', {
          id: data[0].id,
          nom: data[0].nom,
          services: data[0].services?.substring(0, 50) + '...' || 'NULL',
          mots_cles_recherche: data[0]['mots cles recherche']?.substring(0, 100) + '...' || 'NULL',
          sous_categories: data[0].sous_categories_texte,
          categorie: data[0].categorie,
          statut_abonnement: data[0].statut_abonnement,
          gouvernorat: data[0].gouvernorat
        });
        console.log('[DEBUG] item.nom brut (toutes entreprises):', (data as any[]).map((d: any) => d.nom));
      }

      const shopRows = shopFilter
        ? (data || []).filter((row: any) => matchesShopFilter(row, shopFilter))
        : (data || []);
      const uniqueRows = dedupeByAirtableId(shopRows as { id: string; id_airtable?: string | null }[]);
      const exactRows = inPlatformApp && searchTerm && !selectedBusinessId
        ? rankBusinessSearchRows(uniqueRows as Record<string, unknown>[], searchTerm)
        : [];
      const correctedRows = inPlatformApp && searchTerm && !selectedBusinessId && relevanceSearchQuery !== searchTerm
        ? rankBusinessSearchRows(uniqueRows as Record<string, unknown>[], relevanceSearchQuery)
        : [];
      const rankedRows = inPlatformApp && searchTerm && !selectedBusinessId
        ? (exactRows.length && !isArabicSearch(searchTerm) ? exactRows :
            [...exactRows, ...correctedRows].filter((row, index, rows) =>
              rows.findIndex(other => other.id === row.id) === index))
        : uniqueRows;
      let mappedData = rankedRows.map((item: any) => ({
        id: item.id,
        shopFilterId: shopFilter || undefined,
        name: extractFrenchName(item.nom),
        category: getCategoryLabel(item),
        subCategories: getSubCategoryLabel(item),
        gouvernorat: item.gouvernorat || '',
        secteur: getSectorLabel(item),
        city: item.ville || '',
        ville: item.ville || '',
        slug: item.slug || null,
        address: item.adresse || '',
        phone: item.telephone || '',
        email: item.email || '',
        website: item.site_web || '',
        description: (language === 'ar' && item.description_ar || language === 'en' && item.description_en || language === 'it' && item.description_it || language === 'ru' && item.description_ru || item.description || ''),
        a_propos: item.a_propos || null,
        services: item.services || '',
        imageUrl: item.image_url || null,
        logoUrl: item.logo_url || null,
        statut_abonnement: item.statut_abonnement || null,
        cv_business_status: item.cv_business_status || null,
        cv_business_published_at: item.cv_business_published_at || null,
        niveau_priorite_abonnement: null,
        badges: [],
        mots_cles_recherche: item['mots cles recherche'] || '',
        instagram: item['Lien Instagram'] || '',
        facebook: item['lien facebook'] || '',
        tiktok: item['Lien TikTok'] || '',
        linkedin: item['Lien LinkedIn'] || '',
        youtube: item['Lien YouTube'] || '',
        horaires_ok: item.horaires_ok || null,
        statut_carte: item.statut_carte || null,
        note_google: item['Note Google Globale'] ?? null,
        nombre_avis: item['Compteur Avis Google'] ?? null,
        'Note Google Globale': item['Note Google Globale'] ?? null,
        'Compteur Avis Google': item['Compteur Avis Google'] ?? null,
        name_ar: item.name_ar ? cleanArabicField(item.name_ar) : null,
        description_ar: item.description_ar ? cleanArabicField(item.description_ar) : null,
        description_en: item.description_en || null,
        description_it: item.description_it || null,
        description_ru: item.description_ru || null,
        name_en: item.name_en || null,
        name_it: item.name_it || null,
        name_ru: item.name_ru || null,
      }));

      console.log(`[DEBUG] Mapping terminé: ${mappedData.length} entreprises`);

      // The PWA already applies the Supabase multi-column search above. An additional
      // narrower JS pass can erase valid matches (e.g. profession suggestions).
      if (!inPlatformApp && !selectedBusinessId && searchTerm && searchTerm.length > 0) {
        const normalizedSearchTerm = normalizeText(searchTerm);
        console.log(`\n🔎 [Recherche Multi-colonnes] Terme recherché: "${searchTerm}"`);
        console.log(`🔎 [Recherche Multi-colonnes] Terme normalisé: "${normalizedSearchTerm}"`);
        console.log(`📊 [Debug] Nombre total avant filtre: ${mappedData.length}`);

        if (mappedData.length > 0) {
          console.log(`📋 [Debug] Exemple entreprise:`, {
            nom: mappedData[0].name,
            badges: mappedData[0].badges,
            mots_cles_recherche: mappedData[0].mots_cles_recherche?.substring(0, 100) || 'NULL',
            sous_categories: mappedData[0].category
          });
        }

        // Le filtre Supabase a déjà retourné les bons résultats via ILIKE.
        // Ce filtre JS est un garde-fou pour les colonnes non couvertes par le .or() Supabase.
        // IMPORTANT : pour l'arabe, on compare en lowercase sans normalisation agressive.
        const lowerTerm = normalizedSearchTerm.toLowerCase();
        mappedData = mappedData.filter((business) => {
          const matchNom = normalizeText(business.name || '').includes(lowerTerm);
          const matchNameAr = (business.name_ar || '').toLowerCase().includes(lowerTerm)
            || (business.name_ar || '').includes(searchTerm.trim());
          const matchDescAr = (business.description_ar || '').toLowerCase().includes(lowerTerm)
            || (business.description_ar || '').includes(searchTerm.trim());
          const matchSecteur = normalizeText(business.secteur || '').includes(lowerTerm);
          const matchMotsCles = normalizeText(business.mots_cles_recherche || '').includes(lowerTerm);
          const matchCategory = normalizeText(business.category || '').includes(lowerTerm);
          const matchServices = normalizeText(business.services || '').includes(lowerTerm);
          const matchVille = normalizeText(business.city || '').includes(lowerTerm);
          const matchGouvernorat = normalizeText(business.gouvernorat || '').includes(lowerTerm);

          return matchNom || matchNameAr || matchDescAr || matchSecteur
            || matchMotsCles || matchCategory || matchServices
            || matchVille || matchGouvernorat;
        });

        console.log(`\n[Recherche Multi-colonnes] ✅ Résultats filtrés: ${mappedData.length}`);
      }

      // Trier par priorité (CV publié > avis Google fiables > autres).
      mappedData.sort(inPlatformApp ? compareAppBusinesses : compareBusinessesByTrust);

      console.log('═══════════════════════════════════════\n');

      // Mettre à jour businesses et searching dans le même batch React pour éviter
      // le flash "aucun résultat" entre les deux updates
      if (requestId !== directoryRequestRef.current) return;
      setSearching(false);
      setBusinesses(mappedData);

      setTimeout(() => {
        const resultsElement = resultsRef.current;
        if (!resultsElement) return;

        const isDesktop = window.matchMedia('(min-width: 768px)').matches;
        if (!isDesktop) {
          resultsElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }

        const rect = resultsElement.getBoundingClientRect();
        const cardHeight = Math.min(rect.height, 400);
        const targetTop = rect.top + window.scrollY - (window.innerHeight / 2) + (cardHeight / 2);
        window.scrollTo({ top: Math.max(targetTop, 0), behavior: 'smooth' });
      }, 100);
    } catch (error) {
      if (requestId !== directoryRequestRef.current) return;
      console.error('❌ [ERROR] performSearch:', error);
      setSearching(false);
      setBusinesses([]);
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const handleSearchBarResultSelect = (item: { id?: string; nom?: string }) => {
    const selectedName = extractFrenchName(item.nom || '').trim();

    setSelectedBusinessId(item.id || null);
    setPreselectedBusinessId(null);
    setSearchTerm(selectedName);
    setSelectedCity('');
    setSelectedCategory('');
    setPageCategorie(null);
    setFilterPremium(false);
    setFilterCommerceLocal(false);
    setFilterStatutCarte('');
    setSelectedChipCategories([]);
  };

  const handleSuggestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitLegacySuggestion({
        language,
        sourcePage: 'businesses',
        legacyType: 'general',
        title: suggestionForm.title,
        phone: suggestionForm.phone,
        email: suggestionForm.email,
        message: suggestionForm.message,
        elapsedMs: Date.now() - suggestionStartedAtRef.current,
      });

      setToast({
        message: pageT.form.success,
        type: 'success',
        isVisible: true,
      });

      setSuggestionForm({
        title: '',
        phone: '',
        email: '',
        message: '',
      });
      suggestionStartedAtRef.current = Date.now();

      setTimeout(() => {
        setShowSuggestForm(false);
        if (onCloseSuggestionForm) onCloseSuggestionForm();
      }, 1500);
    } catch (error) {
      console.error('Error submitting suggestion:', error);
      setToast({
        message: pageT.form.error,
        type: 'error',
        isVisible: true,
      });
    }
  };

  const categories = Array.isArray(businesses) ? [...new Set(businesses.map((b) => b.category).filter(Boolean))].sort() : [];

  const activeShopFilter = inPlatformApp ? getShopFilterId(selectedCategory) : null;
  // Fail closed if general-directory data arrives while a shop shortcut is active.
  const filteredBusinesses = (Array.isArray(chipFilteredBusinesses) ? chipFilteredBusinesses : [])
    .filter(business => !activeShopFilter || business.shopFilterId === activeShopFilter);
  // The platform app uses 10 cards per page instead of an endless scroll.
  const APP_RESULTS_PER_PAGE = 6;
  const resultPageCount = Math.max(1, Math.ceil(filteredBusinesses.length / APP_RESULTS_PER_PAGE));
  const safeResultPage = Math.min(resultPage, resultPageCount - 1);
  const displayedBusinesses = inPlatformApp
    ? filteredBusinesses.slice(safeResultPage * APP_RESULTS_PER_PAGE, (safeResultPage + 1) * APP_RESULTS_PER_PAGE)
    : filteredBusinesses.slice(0, hasActiveSearch ? filteredBusinesses.length : 3);

  const businessListItems = Array.isArray(businesses) ? businesses.slice(0, 20).map(business => ({
    name: business.name || pageT.seo.unnamedBusiness,
    url: `${window.location.origin}/#/business/${business.id}`
  })) : [];

  return (
    <div className={`public-surface min-h-screen bg-[#fcfaf5] ${inPlatformApp ? "platform-app-directory" : ""}`}>
      <SEOHead
        title={pageT.seo.title}
        description={pageT.seo.description}
        currentPath="/recherche"
      />
      {Array.isArray(businesses) && businesses.length > 0 && (
        <StructuredData
          data={generateCollectionPageSchema(
            pageT.seo.title,
            pageT.seo.description,
            businessListItems
          )}
        />
      )}

      <div className="mx-auto flex max-w-7xl flex-col">
        <section className={`${inPlatformApp ? "hidden" : ""} px-4 pb-5 pt-6`}>
          <div className="relative overflow-hidden rounded-xl border border-[#d9c9a4] bg-gradient-to-br from-[#fffdf9] to-[#f3eddf] shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[#ce1126]"
            >
              <div
                className="absolute inset-y-0 left-1/2 h-full -translate-x-1/2 bg-cover bg-center"
                style={{ aspectRatio: '946 / 630', backgroundImage: "url('/images/drapeau-tunisie.webp')", maskImage: 'linear-gradient(to right, transparent, black 18%, black 82%, transparent)' }}
              />
              <div className="absolute inset-0 bg-[#2e102a]/40" />
            </div>
            <div className="relative px-5 py-8 text-center sm:px-8 lg:px-12 lg:py-10">
              <div className="mx-auto max-w-3xl text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.45)]">
                <h1 className="public-title text-3xl font-medium leading-tight !text-white md:text-4xl">
                  {pageT.hero.search}
                </h1>
                <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-white md:text-lg">
                  {pageT.explore.description}
                </p>
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => document.getElementById('business-search')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37] px-6 py-3 text-sm font-medium text-[#4A1D43] shadow-lg transition hover:bg-[#F0CD5A]"
                  >
                    {pageT.hero.search}
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <nav className={`${inPlatformApp ? "hidden" : ""} sticky top-16 z-30 order-1 border-y border-[#D4AF37]/25 bg-white/95 px-4 py-2 shadow-sm backdrop-blur`} aria-label={pageT.explore.title}>
          <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto">
            <button type="button" onClick={() => document.getElementById('business-search')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="whitespace-nowrap rounded-full bg-[#4A1D43] px-4 py-2 text-sm font-medium text-white">{directoryCopy.search}</button>
            <button type="button" onClick={() => document.getElementById('business-center')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="whitespace-nowrap rounded-full border border-[#D4AF37]/50 bg-white px-4 py-2 text-sm font-medium text-[#4A1D43]">{directoryCopy.businessCenter}</button>
            <button type="button" onClick={() => document.getElementById('professional-services')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="whitespace-nowrap rounded-full border border-[#D4AF37]/50 bg-white px-4 py-2 text-sm font-medium text-[#4A1D43]">{directoryCopy.professionals}</button>
          </div>
        </nav>

        <section id="business-center" className={`${inPlatformApp ? "hidden" : ""} order-2 scroll-mt-28 px-4 py-8`} aria-labelledby="business-center-title">
          <div className="mx-auto max-w-5xl rounded-xl border border-[#D4AF37]/25 bg-[#FFFDF6] p-5 sm:p-7">
            <div className="mx-auto max-w-3xl text-center">
              <h2 id="business-center-title" className="public-heading text-2xl font-medium text-[#4A1D43] md:text-3xl">
                {pageT.businessCenter.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-gray-600 md:text-base">
                {pageT.businessCenter.description}
              </p>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <BusinessCenterCard
                icon={Network}
                title={pageT.businessCenter.network.title}
                description={pageT.businessCenter.network.description}
                cta={pageT.businessCenter.network.cta}
                to="/partner-search"
              />
              <BusinessCenterCard
                icon={PackageSearch}
                title={pageT.businessCenter.needs.title}
                description={pageT.businessCenter.needs.description}
                cta={pageT.businessCenter.needs.cta}
                to="/besoins-professionnels"
              />
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 px-4 py-8`}>
          <div className="max-w-4xl mx-auto">
            <SectionIntro
              eyebrow={pageT.onlinePresence.eyebrow}
              title={pageT.onlinePresence.title}
            >
              <p>{pageT.onlinePresence.paragraphs[0]}</p>
              <p>{pageT.onlinePresence.paragraphs[1]}</p>
              <p>{pageT.onlinePresence.paragraphs[2]}</p>
              <p>{pageT.onlinePresence.paragraphs[3]}</p>
              <p>{pageT.onlinePresence.paragraphs[4]}</p>
            </SectionIntro>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 bg-white px-4 py-10`}>
          <div className="max-w-6xl mx-auto grid gap-8 lg:grid-cols-[1fr_0.9fr] items-start">
            <SectionIntro
              eyebrow={pageT.whyProfile.eyebrow}
              title={pageT.whyProfile.title}
            >
              <p>{pageT.whyProfile.paragraphs[0]}</p>
              <p>{pageT.whyProfile.paragraphs[1]}</p>
              <p>{pageT.whyProfile.paragraphs[2]}</p>
              <p>{pageT.whyProfile.paragraphs[3]}</p>
              <p>{pageT.whyProfile.paragraphs[4]}</p>
            </SectionIntro>

            <div className="rounded-xl border border-[#D4AF37]/30 bg-[#FFFDF6] p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D4AF37]/15 text-[#D4AF37]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-medium text-[#4A1D43]">{pageT.whyProfile.adviceTitle}</h3>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-gray-700">
                {pageT.whyProfile.adviceText}
              </p>
            </div>
          </div>
        </section>

        {/* SearchBar Entreprises */}
        <section id="business-search" className={`relative z-0 order-1 scroll-mt-28 px-4 ${inPlatformApp ? "py-4" : "py-6"}`}>
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-5">
              <h2 className={`public-heading text-xl md:text-2xl font-medium ${inPlatformApp ? "text-[#B62226]" : "text-[#4A1D43]"}`}>{inPlatformApp ? (language === 'ar' ? 'ابحث عن مهني أو خدمة' : language === 'en' ? 'Find a professional or service' : language === 'it' ? 'Trova un professionista o un servizio' : language === 'ru' ? 'Найти специалиста или услугу' : 'Trouver un professionnel ou un service') : pageT.explore.title}</h2>
              <p className="mt-3 text-sm md:text-base text-gray-600 max-w-3xl mx-auto leading-relaxed">
                {pageT.explore.description}
              </p>
            </div>
            <div className="bg-white rounded-xl shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-[#D4AF37] p-2.5 md:p-3">
              <SearchBar
                scope="global"
                intentEnabled={false}
                enabled
                resultMode="filterCards"
                onResultSelect={handleSearchBarResultSelect}
                appliedCertificationFilter={filterStatutCarte}
                preferredTitle={pageT.explore.preferredTitle}
                preferredSubtitle={pageT.explore.preferredSubtitle}
              />
            </div>
            <Link to="/candidats" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#FFFDF9] px-3 py-3 text-[#292725] hover:bg-[#FFF8EA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]">
              <span className="min-w-0 flex-1 text-sm leading-5">
                <strong className="font-semibold">{({fr:'Vous recrutez ?',ar:'هل تبحثون عن موظفين؟',en:'Hiring?',it:'State assumendo?',ru:'Ищете сотрудников?'})[language]} </strong>
                {({fr:'Découvrez gratuitement les talents disponibles près de chez vous sur Dalil Tounes.',ar:'اكتشفوا مجاناً الكفاءات المتاحة بالقرب منكم على دليل تونس.',en:'Discover available talent near you for free on Dalil Tounes.',it:'Scoprite gratuitamente i talenti disponibili vicino a voi su Dalil Tounes.',ru:'Бесплатно найдите доступных специалистов рядом с вами на Dalil Tounes.'})[language]}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2">{({fr:'Rechercher un talent',ar:'البحث عن كفاءات',en:'Find talent',it:'Cerca talenti',ru:'Найти специалистов'})[language]}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true"/></span>
            </Link>
          </div>
        </section>

        {inPlatformApp && <style>{`
          /* App search page only: retain existing design on the public website. */
          .platform-app-directory #business-search .public-search button[type="submit"] {
            background: #B62226;
            border-color: #C9A65D;
            color: #fff;
          }
          .platform-app-directory #business-search .public-search button[type="submit"]:hover {
            background: #92191F;
          }
          .platform-app-directory #business-search .public-search input[type="search"] {
            border-color: #C9A65D;
          }
          .platform-app-directory #business-search .public-search > div:last-child > p {
            color: #292929;
          }
        `}</style>}

        {/* Tags de filtres actifs - Design Premium */}
        {(searchTerm || selectedCity || selectedCategory) && (
          <div className="order-1 mb-8 flex flex-wrap items-center gap-2 px-4">
            {searchTerm && (
              <span className="inline-flex items-center gap-1 bg-[#4A1D43]/5 text-[#4A1D43] px-3 py-1.5 rounded-full text-sm font-medium" style={{ border: '1px solid #4A1D43' }}>
                <Search className="w-3.5 h-3.5" />
                <span>{language === 'ar' ? 'البحث' : language === 'en' ? 'Search' : language === 'it' ? 'Ricerca' : language === 'ru' ? 'Поиск' : 'Recherche'} :</span>
                <strong>{searchTerm}</strong>
              </span>
            )}
            {selectedCity && (
              <span className="inline-flex items-center gap-1 bg-[#D4AF37]/10 text-[#4A1D43] px-3 py-1.5 rounded-full text-sm font-medium" style={{ border: '1px solid #D4AF37' }}>
                <MapPin className="w-3.5 h-3.5" />
                {selectedCity}
              </span>
            )}
            {selectedCategory && (
              <span className="inline-flex items-center gap-1 bg-[#D4AF37]/10 text-[#4A1D43] px-3 py-1.5 rounded-full text-sm font-medium" style={{ border: '1px solid #D4AF37' }}>
                <Building2 className="w-3.5 h-3.5" />
                {inPlatformApp && getShopFilterId(selectedCategory) ? getShopFilterLabel(getShopFilterId(selectedCategory)!, language) : selectedCategory}
              </span>
            )}
          </div>
        )}

        {inPlatformApp && searchSuggestion && isNewSearchSuggestion(searchTerm, searchSuggestion) && (
          <div className="order-1 mx-3 mb-3 rounded-xl border border-[#D4AF37]/60 bg-[#FFF8EA] p-3 text-sm text-[#173B30]" role="status">
            <span>{isArabicSearch(searchTerm) || language === 'ar' ? 'هل تقصد:' : 'Vouliez-vous dire :'}</span>{' '}
            <button type="button" className="font-bold underline underline-offset-2"
              onClick={() => {
                const params = new URLSearchParams(location.search);
                params.set('q', searchSuggestion.searchQuery);
                navigate(`/recherche?${params.toString()}`);
              }}>
              {searchSuggestion.suggestion}
            </button>
            <p className="mt-1 text-xs text-[#655B4B]">
              {isArabicSearch(searchTerm) || language === 'ar'
                ? 'نبحث أيضًا عن نتائج قريبة، دون تغيير ما كتبته.'
                : 'Les résultats proches sont aussi recherchés, sans modifier votre texte.'}
            </p>
          </div>
        )}
        {pageCategorie && (
          <div className="order-1 mb-6 flex items-center gap-2 px-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white rounded-lg shadow-sm" style={{ border: '1px solid #D4AF37' }}>
              <span className="text-sm font-medium text-[#4A1D43]">
                {t.businesses.activeFilter}: {pageCategorie}
              </span>
              <button
                onClick={() => {
                  setPageCategorie(null);
                  navigate('/entreprises');
                }}
                className="text-[#4A1D43] hover:text-[#D4AF37] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className={`${inPlatformApp ? "hidden" : "flex"} order-1 mx-auto mb-4 max-w-5xl flex-col gap-2 px-4 text-xs text-gray-600 sm:flex-row sm:flex-wrap sm:justify-center`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-white px-3 py-2 shadow-sm">
            <span className="font-medium text-[#4A1D43]">Premium / Artisan</span>
            <span aria-hidden="true">—</span>
            <span>{badgeLegend.service.replace(/^Premium \/ Artisan\s*:\s*/i, '')}</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-700/20 bg-white px-3 py-2 shadow-sm">
            <span className="font-medium text-emerald-800">{language === 'ar' ? 'موثّق' : language === 'en' ? 'Certified' : language === 'it' ? 'Certificato' : language === 'ru' ? 'Проверено' : 'Certifié'}</span>
            <span aria-hidden="true">—</span>
            <span>{badgeLegend.certified.replace(/^[^:：]+[:：]\s*/, '')}</span>
          </span>
        </div>

        {/* Affichage des résultats : avec ou sans recherche active */}
        <div ref={resultsRef} className="relative z-10 order-1 mb-10 bg-[#fcfaf5]">
          {(loading || searching || pendingSearch) ? (
            <div className="text-center py-12">
              <div className="inline-block w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></div>
              <p className="mt-3 text-sm text-gray-600">{searching ? t.businesses.searching || t.common.loading : t.common.loading}</p>
            </div>
          ) : filteredBusinesses.length === 0 && hasActiveSearch ? (
            <div className="px-4 py-12 text-center">
              <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h3 className="text-lg font-medium text-[#4A1D43]">
                {language === 'ar'
                  ? 'لم يتم العثور على أي مؤسسة لهذا البحث'
                  : language === 'en'
                    ? 'No business found for this search'
                    : language === 'it'
                      ? 'Nessuna impresa trovata per questa ricerca'
                      : language === 'ru'
                        ? 'По этому запросу компании не найдены'
                        : 'Aucune entreprise trouvée pour cette recherche'}
              </h3>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-gray-600">
                {language === 'ar'
                  ? 'جرّب نشاطًا آخر أو مدينة أخرى أو وسّع نطاق البحث.'
                  : language === 'en'
                    ? 'Try another activity, another city, or broaden your search.'
                    : language === 'it'
                      ? 'Prova un’altra attività, un’altra città o amplia la ricerca.'
                      : language === 'ru'
                        ? 'Попробуйте другой вид деятельности, другой город или расширьте поиск.'
                        : 'Essayez une autre activité, une autre ville ou élargissez votre recherche.'}
              </p>
              <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBusinessId(null);
                    setSearchTerm('');
                    setSelectedCity('');
                    setSelectedCategory('');
                    setPageCategorie(null);
                    setFilterPremium(false);
                    setFilterCommerceLocal(false);
                    setFilterStatutCarte('');
                    setSelectedChipCategories([]);
                    navigate('/entreprises', { replace: true });
                    window.setTimeout(() => {
                      document.getElementById('business-search')?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }, 50);
                  }}
                  className="inline-flex items-center justify-center rounded-full bg-[#D4AF37] px-5 py-2.5 text-sm font-medium text-[#4A1D43] transition hover:bg-[#F0CD5A]"
                >
                  {language === 'ar'
                    ? 'إعادة ضبط البحث'
                    : language === 'en'
                      ? 'Reset search'
                      : language === 'it'
                        ? 'Reimposta la ricerca'
                        : language === 'ru'
                          ? 'Сбросить поиск'
                          : 'Réinitialiser la recherche'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSuggestForm(true)}
                  className="text-sm font-semibold text-[#4A1D43] underline decoration-[#D4AF37] underline-offset-4 transition hover:text-[#D4AF37]"
                >
                  {language === 'ar'
                    ? 'اقتراح مؤسسة'
                    : language === 'en'
                      ? 'Suggest a business'
                      : language === 'it'
                        ? 'Suggerisci un’impresa'
                        : language === 'ru'
                          ? 'Предложить компанию'
                          : 'Suggérer une entreprise'}
                </button>
              </div>
            </div>
          ) : filteredBusinesses.length > 0 ? (
            <div className="mx-auto max-w-7xl px-4">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-medium text-[#4A1D43]">
                  {inPlatformApp && getShopFilterId(selectedCategory)
                    ? getShopFilterLabel(getShopFilterId(selectedCategory)!, language)
                    : hasActiveSearch ? pageT.results.searchResults : pageT.results.featured}
                  <span className="ms-2 text-sm text-gray-500 font-normal">
                    ({hasActiveSearch ? filteredBusinesses.length : Math.min(3, filteredBusinesses.length)} {filteredBusinesses.length > 1 ? pageT.results.businessPlural : pageT.results.businessSingular})
                  </span>
                </h3>
                {hasActiveSearch && (
                  <button
                    onClick={() => {
                      setSelectedBusinessId(null);
                      setSearchTerm('');
                      setSelectedCity('');
                      setSelectedCategory('');
                      setPageCategorie(null);
                      setFilterPremium(false);
                      setFilterCommerceLocal(false);
                      setFilterStatutCarte('');
                      setSelectedChipCategories([]);
                      navigate('/entreprises', { replace: true });
                      window.setTimeout(() => {
                        document.getElementById('business-search')?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }, 50);
                    }}
                    className="text-xs text-[#4A1D43] hover:text-[#D4AF37] font-medium"
                  >
                    {pageT.results.reset}
                  </button>
                )}
              </div>
              <div className={inPlatformApp ? "grid grid-cols-1 items-start gap-3 sm:grid-cols-2" : "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4"}>
                {Array.isArray(displayedBusinesses) && displayedBusinesses.map((business) => {
                  if (!business || !business.id) return null;

                  return (
                    <BusinessCardWithActivity
                      key={business.id}
                      activities={getActivitiesForBusiness(businessActivitiesByCompany, business)}
                      business={{
                        id: business.id,
                        name: business.name,
                        category: business.category,
                        ville: business.city || null,
                        gouvernorat: business.gouvernorat,
                        statut_abonnement: business.statut_abonnement,
                        niveau_priorite_abonnement: business.niveau_priorite_abonnement,
                        badges: business.badges || [],
                        imageUrl: business.imageUrl,
                        logoUrl: business.logoUrl,
                        telephone: business.phone || null,
                        horaires_ok: business.horaires_ok,
                        statut_carte: business.statut_carte || null,
                        cv_business_status: business.cv_business_status,
                        note_google: business.note_google ?? business['Note Google Globale'] ?? null,
                        nombre_avis: business.nombre_avis ?? business['Compteur Avis Google'] ?? null,
                        'Note Google Globale': business['Note Google Globale'] ?? business.note_google ?? null,
                        'Compteur Avis Google': business['Compteur Avis Google'] ?? business.nombre_avis ?? null,
                        name_ar: business.name_ar || null,
                        description_ar: business.description_ar || null,
                      }}
                      onClick={() => {
                        if (inPlatformApp) {
                          // Unique ID avoids opening a different business when legacy slugs collide.
                          // Preview-only visual continuity: historical Airtable-certified cards
                          // open the CV with the EXISTING Ivoire & Or palette, no data mutation.
                          const isLegacyIvory = business.statut_carte === '⭐ CERTIFIÉ DALIL TOUNES';
                          const paletteSuffix = isLegacyIvory ? '?palette=ivory' : '';
                          navigate(`/entreprise/id/${business.id}${paletteSuffix}`, { state: { fromPlatformApp: true } });
                        } else {
                          navigate(buildEntrepriseUrl({ slug: business.slug, nom: business.name, ville: business.ville || business.city, id: business.id }));
                        }
                      }}
                      variant="premium"
                      compact={inPlatformApp}
                    />
                  );
                })}
              </div>
              {inPlatformApp && resultPageCount > 1 && (
                <nav aria-label="Pagination des entreprises" className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-[#E2D3B5] pt-4">
                  <button type="button" disabled={safeResultPage === 0}
                    onClick={() => { setResultPage(p => Math.max(0, p - 1)); resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                    className="min-h-11 rounded-lg border border-[#D4AF37]/60 bg-white px-3 text-xs font-semibold text-[#4A1D43] disabled:opacity-40">
                    {language === 'ar' ? 'السابق' : language === 'en' ? 'Previous' : language === 'it' ? 'Precedente' : language === 'ru' ? 'Назад' : 'Précédent'}
                  </button>
                  <span className="px-2 text-xs font-medium text-[#4A1D43]">{safeResultPage + 1} / {resultPageCount}</span>
                  <button type="button" disabled={safeResultPage >= resultPageCount - 1}
                    onClick={() => { setResultPage(p => Math.min(resultPageCount - 1, p + 1)); resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                    className="min-h-11 rounded-lg border border-[#D4AF37]/60 bg-white px-3 text-xs font-semibold text-[#4A1D43] disabled:opacity-40">
                    {language === 'ar' ? 'التالي' : language === 'en' ? 'Next' : language === 'it' ? 'Successivo' : language === 'ru' ? 'Далее' : 'Suivant'}
                  </button>
                </nav>
              )}

              {!hasActiveSearch && !inPlatformApp && filteredBusinesses.length > 3 && (
                <div className="mt-6 text-center">
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#D4AF37]/10 rounded-lg text-xs text-[#4A1D43]" style={{ border: '1px solid #D4AF37' }}>
                    <Search className="w-4 h-4" />
                    <span className="font-medium">{pageT.explore.hint}</span>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <section id="professional-services" className={`${inPlatformApp ? "hidden" : ""} order-3 scroll-mt-28 px-4 py-8`}>
          <div className="mx-auto max-w-5xl rounded-xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#FFF8DF] to-white p-6 text-center shadow-sm sm:p-8">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-[#B58A18]">{directoryCopy.professionals}</p>
            <h2 className="public-heading mt-2 text-2xl font-medium text-[#4A1D43] md:text-3xl">{pageT.cvBusiness.title}</h2>
            <p className="mx-auto mt-3 max-w-3xl text-base leading-7 text-gray-600">{pageT.cvBusiness.paragraphs[0]}</p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              <button type="button" onClick={() => navigate('/subscription')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#4A1D43] px-5 py-3 text-sm font-medium text-white">
                {pageT.hero.offers}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" aria-expanded={showProfessionalDetails} onClick={() => setShowProfessionalDetails((current) => !current)} className="min-h-11 rounded-xl border border-[#D4AF37] bg-white px-5 py-3 text-sm font-medium text-[#4A1D43]">
                {showProfessionalDetails ? directoryCopy.hideDetails : directoryCopy.showDetails}
              </button>
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 px-4 py-8`}>
          <div className="max-w-6xl mx-auto grid gap-8 lg:grid-cols-[0.95fr_1.05fr] items-center">
            <div>
              <SectionIntro eyebrow={pageT.cvBusiness.eyebrow} title={pageT.cvBusiness.title}>
                <p>{pageT.cvBusiness.paragraphs[0]}</p>
                <p>{pageT.cvBusiness.paragraphs[1]}</p>
              </SectionIntro>
              <div className="mt-6 flex flex-wrap gap-2">
                <FeaturePill icon={Phone} label={pageT.cvBusiness.features.phone} />
                <FeaturePill icon={Mail} label={pageT.cvBusiness.features.description} />
                <FeaturePill icon={Award} label={pageT.cvBusiness.features.certificate} />
                <FeaturePill icon={Clock} label={pageT.cvBusiness.features.hours} />
                <FeaturePill icon={Calendar} label={pageT.cvBusiness.features.booking} />
                <FeaturePill icon={QrCode} label={pageT.cvBusiness.features.qrCode} />
              </div>
              <CvBusinessSharingInfo language={language as BusinessCardPreviewLanguage} className="mt-5" />
            </div>
            <div className="flex flex-col items-center lg:items-start gap-3">
              <DemoCVBusinessPreview language={language as BusinessCardPreviewLanguage} />
              <button
                type="button"
                onClick={() => setShowDemoModal(true)}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#D4AF37] bg-white px-5 py-2.5 text-sm font-medium text-[#4A1D43] shadow-sm transition hover:bg-[#FFF8E1] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60"
              >
                {pageT.cvBusiness.viewLarge}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 bg-white px-4 py-8`}>
          <div className="max-w-5xl mx-auto">
            <SectionIntro
              eyebrow={pageT.consistency.eyebrow}
              title={pageT.consistency.title}
            >
              <p>{pageT.consistency.paragraphs[0]}</p>
              <p>{pageT.consistency.paragraphs[1]}</p>
              <p>{pageT.consistency.paragraphs[2]}</p>
            </SectionIntro>
            <div className="mt-6 grid gap-3 md:grid-cols-3">
              {pageT.consistency.benefits.map((item: string) => (
                <div key={item} className="rounded-xl border border-[#D4AF37]/20 bg-[#FFFDF6] px-4 py-3 text-sm font-semibold text-[#4A1D43]">
                  {item}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 px-4 py-8`}>
          <div className="max-w-5xl mx-auto">
            <div className="grid gap-7 lg:grid-cols-[0.95fr_1.05fr] items-start">
              <SectionIntro
                eyebrow={pageT.customerJourney.eyebrow}
                title={pageT.customerJourney.title}
              >
                <p>{pageT.customerJourney.description}</p>
                <div className="mt-5 rounded-xl border border-[#D4AF37]/25 bg-white p-4 text-sm text-gray-700 shadow-sm">
                  <span className="font-medium text-[#4A1D43]">{pageT.customerJourney.dalilLabel}</span>
                  {pageT.customerJourney.dalilMessage}
                </div>
              </SectionIntro>

              <div className="space-y-3">
                {pageT.customerJourney.steps.map((item: string, index: number) => (
                  <div key={item} className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/15 text-sm font-medium text-[#4A1D43]">
                      {index + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-gray-700">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 px-4 py-10`}>
          <div className="max-w-6xl mx-auto">
            <div className="text-center max-w-3xl mx-auto">
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#D4AF37] mb-3">{pageT.faq.eyebrow}</p>
              <h2 className="public-heading text-2xl md:text-3xl font-medium text-[#4A1D43]">{pageT.faq.title}</h2>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {pageT.faq.items.map((item: { question: string; answer: string }) => (
                <div key={item.question} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                  <h3 className="text-base font-medium text-[#4A1D43]">{item.question}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-gray-600">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`${inPlatformApp ? 'hidden' : showProfessionalDetails ? 'block' : 'hidden'} order-4 px-4 py-10`}>
          <div className="max-w-5xl mx-auto rounded-xl border border-[#D4AF37]/35 bg-gradient-to-br from-[#4A1D43] to-[#0B5A45] p-7 md:p-10 text-center text-white shadow-[0_22px_60px_rgba(74,29,67,0.2)]">
            <p className="text-sm font-medium uppercase tracking-[0.18em] text-[#F7D978]">{pageT.finalCta.eyebrow}</p>
            <h2 className="public-heading mt-3 text-2xl md:text-4xl font-medium">{pageT.finalCta.title}</h2>
            <p className="mt-4 max-w-2xl mx-auto text-sm md:text-base leading-relaxed text-white/85">
              {pageT.finalCta.description}
            </p>
            <p className="mt-4 text-sm text-white/75">
              {pageT.finalCta.reassurance}
            </p>
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-[#D4AF37] px-7 py-3 text-sm font-medium text-[#4A1D43] shadow-lg transition hover:bg-[#F0CD5A]"
            >
              {pageT.finalCta.button}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {showDemoModal && (
          <div
            className="fixed inset-0 z-[120000] flex items-center justify-center bg-black/75 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="business-demo-modal-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) setShowDemoModal(false);
            }}
          >
            <div className="relative max-h-[calc(100vh-32px)] w-fit max-w-[95vw] overflow-y-auto overflow-x-hidden">
              <div className="relative mb-3 rounded-xl border border-white/70 bg-white/95 px-12 py-4 text-center shadow-sm backdrop-blur">
                <div className="mx-auto max-w-sm">
                  <h2 id="business-demo-modal-title" className="public-heading text-lg font-medium text-[#4A1D43]">
                    {pageT.demo.title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600">
                    {pageT.demo.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDemoModal(false)}
                  className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition hover:bg-[#fcfaf5] hover:text-[#4A1D43] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60"
                  aria-label={pageT.demo.close}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <DemoCVBusinessLargePreview language={language as BusinessCardPreviewLanguage} />
            </div>
          </div>
        )}

        {showSuggestForm && (
          <div className="fixed inset-0 bg-black/80 z-[99999] flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setShowSuggestForm(false)}>
            <div className="bg-white rounded-lg shadow-sm max-w-2xl w-full max-h-[90vh] overflow-y-auto relative z-[100000]">
              <div className="sticky top-0 bg-white border-b px-6 py-4 flex justify-between items-center">
                <div>
                  <h2 className="public-heading text-xl font-medium text-gray-900">{pageT.form.title}</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    {pageT.form.description}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setShowSuggestForm(false);
                    if (onCloseSuggestionForm) onCloseSuggestionForm();
                  }}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSuggestionSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{pageT.form.requestTitle}</label>
                  <input
                    type="text"
                    required
                    value={suggestionForm.title}
                    onChange={(e) => setSuggestionForm({ ...suggestionForm, title: e.target.value })}
                    placeholder={pageT.form.requestPlaceholder}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37]"
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{pageT.form.phone}</label>
                    <input
                      type="tel"
                      required
                      value={suggestionForm.phone}
                      onChange={(e) => setSuggestionForm({ ...suggestionForm, phone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{pageT.form.email}</label>
                    <input
                      type="email"
                      required
                      value={suggestionForm.email}
                      onChange={(e) => setSuggestionForm({ ...suggestionForm, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{pageT.form.message}</label>
                  <textarea
                    required
                    rows={4}
                    value={suggestionForm.message}
                    onChange={(e) => setSuggestionForm({ ...suggestionForm, message: e.target.value })}
                    placeholder={pageT.form.messagePlaceholder}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37]"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSuggestForm(false);
                      if (onCloseSuggestionForm) onCloseSuggestionForm();
                    }}
                    className="flex-1 px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-md hover:bg-[#fcfaf5]"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 text-sm bg-[#4A1D43] text-white rounded-md hover:bg-[#5A2D53]"
                    style={{ border: '1px solid #D4AF37' }}
                  >
                    {t.businesses.form.submit}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <BusinessNeedForm isOpen={showNeedForm} onClose={() => setShowNeedForm(false)} />

        {/* Toast Notification */}
        <Toast
          message={toast.message}
          type={toast.type}
          isVisible={toast.isVisible}
          onClose={() => setToast({ ...toast, isVisible: false })}
          duration={4000}
        />
      </div>
    </div>
  );
};
