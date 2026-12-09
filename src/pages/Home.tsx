import { useLanguage } from '../context/LanguageContext';
import { useTranslation } from '../lib/i18n';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Search, Building2, Handshake, ArrowRight } from 'lucide-react';
import CompanyCountCard from '../components/CompanyCountCard';
import { isSearchBarAllowed } from '../config/searchBars';
import { HERO_IMAGE_URL } from '../constants/images';
import StructuredData from '../components/StructuredData';
import { SEOHead } from '../components/SEOHead';
import { getHomeSeoMeta } from '../lib/seoMetaTemplates';
import { generateOrganizationSchema, generateWebSiteSchema } from '../lib/structuredDataSchemas';
import { supabase } from '../lib/BoltDatabase';
import { notifyAdmin } from '../lib/notifyAdmin';
import React, { lazy, Suspense, useEffect, useState } from 'react';
import InstallAppBanner from '../components/InstallAppBanner';
import { VisitorSuggestions } from '../components/VisitorSuggestions';
import DalilFAQ from '../components/DalilFAQ';
import SearchBar from '../components/SearchBar';
import VisibilityHouseSection from '../components/VisibilityHouseSection';
import { getHomeJobsResidualTranslations } from '../lib/homeJobsResidualTranslations';
import './DalilMobileHome.css';

// Tous les composants lourds (liste Premium, Avis, Témoignages)
// sont chargés paresseusement afin de ne pas bloquer le rendu du Hero / LCP.
const PremiumPartnersSection = lazy(() =>
  import('../components/PremiumPartnersSection').then(m => ({ default: m.PremiumPartnersSection }))
);
const LeisureEventsSection = lazy(() => import('../components/LeisureEventsSection'));
const HomeTestimonials = lazy(() => import('../components/HomeTestimonials'));
const EntrepriseAvisForm = lazy(() => import('../components/EntrepriseAvisForm'));

import { useHomeData } from '../hooks/useHomeData';



interface HomeProps {
  onNavigate?: (page: 'home' | 'businesses' | 'citizens' | 'jobs' | 'subscription' | 'candidateList' | 'businessList') => void;
  onSuggestBusiness?: () => void;
  onNavigateToBusiness?: (businessId: string) => void;
  onSearchSubmit?: (keyword: string, city: string) => void;
}

export const Home = ({ onNavigateToBusiness }: HomeProps = {}) => {
  const { language } = useLanguage();
  const t = useTranslation(language);
  const homeCopy = t as {
    search?: { placeholder?: string };
    homeExtra?: Partial<Record<'slogan' | 'presentNotFindable' | 'editorialTitle' | 'editorialSubtitle' | 'editorialAria' | 'testimonialsTitle', string>>;
  };
  const residualT = getHomeJobsResidualTranslations(language).home;
  const homeLabels = language === 'ar'
    ? { more: 'عرض بقية المزايا', less: 'إخفاء التفاصيل', search: 'البحث عن مؤسسة' }
    : language === 'en'
      ? { more: 'See all benefits', less: 'Show less', search: 'Find a business' }
      : { more: 'Voir la suite', less: 'Réduire', search: 'Rechercher un professionnel' };
  const navigate = useNavigate();
  const { partners, totalCount, certifiedCount, loading } = useHomeData();

  // Tout ce qui est sous la barre de recherche est monté APRÈS le LCP.
  // On déclenche : 2 s après le chargement OU dès que l'utilisateur
  // interagit (scroll / focus / click) — le premier des deux.
  const [belowFoldReady, setBelowFoldReady] = useState(false);
  const [searchArmed, setSearchArmed] = useState(false);
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [showFullMobile, setShowFullMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches);
    setIsPhone(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestForm, setRequestForm] = useState({
    title: '',
    phone: '',
    email: '',
    message: '',
  });
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  useEffect(() => {
    if (belowFoldReady) return;
    const ready = () => setBelowFoldReady(true);
    const timer = window.setTimeout(ready, 2000);
    const events: Array<keyof WindowEventMap> = ['scroll', 'pointerdown', 'keydown', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, ready, { once: true, passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, ready));
    };
  }, [belowFoldReady]);

  const handleNavigateToBusinessDetail = (businessId: number | string) => {
    const id = typeof businessId === 'number' ? businessId.toString() : businessId;

    if (onNavigateToBusiness) {
      onNavigateToBusiness(id);
    } else {
      navigate(`/business/${id}`);
    }
  };

  const scrollToVisibilityHouse = () => {
    document.getElementById('maison-visibilite')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  // ✅ Bouton demande : ouvre le formulaire simple directement sur la page d'accueil
  const handleSuggestBusiness = () => {
    setShowRequestForm(true);
    setRequestSuccess(false);
    setRequestError(null);
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestSubmitting(true);
    setRequestSuccess(false);
    setRequestError(null);

    try {
      const title = requestForm.title.trim();
      const phone = requestForm.phone.trim();
      const email = requestForm.email.trim();
      const message = requestForm.message.trim();

      if (!title) {
        setRequestError('Le titre de votre demande est obligatoire.');
        setRequestSubmitting(false);
        return;
      }

      if (!phone && !email) {
        setRequestError('Merci d’indiquer au moins un téléphone ou un email.');
        setRequestSubmitting(false);
        return;
      }

      if (email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          setRequestError('Format email invalide.');
          setRequestSubmitting(false);
          return;
        }
      }

      if (!message) {
        setRequestError('Merci de décrire brièvement votre demande.');
        setRequestSubmitting(false);
        return;
      }

      const payload = {
        nom_entreprise: title,
        secteur: 'Demande information / inscription',
        ville: null,
        contact_suggere: `${phone || ''}${phone && email ? ' - ' : ''}${email || ''}`.trim(),
        raison_suggestion: `Demande depuis la page d’accueil\n\n${message}`,
        submission_lang: language,
      };

      const { error } = await supabase
        .from('suggestions_entreprises')
        .insert([payload]);

      if (error) {
        console.error('Erreur Supabase:', error);
        setRequestError('Une erreur est survenue. Veuillez réessayer.');
        return;
      }

      notifyAdmin('Nouvelle demande depuis la page accueil', {
        Titre: title,
        Telephone: phone || 'Non renseigné',
        Email: email || 'Non renseigné',
        Message: message,
        Langue: language,
      });

      setRequestSuccess(true);
      setRequestForm({
        title: '',
        phone: '',
        email: '',
        message: '',
      });

      setTimeout(() => {
        setShowRequestForm(false);
        setRequestSuccess(false);
      }, 1800);
    } catch (error) {
      console.error('Erreur demande accueil:', error);
      setRequestError('Une erreur inattendue est survenue. Veuillez réessayer.');
    } finally {
      setRequestSubmitting(false);
    }
  };

  if (isPhone && !showFullMobile) {
    const mobileText = language === 'ar'
      ? { kicker: 'دليل تونس', title: 'اكتشف تونس في مكان واحد', intro: 'الشركات والخدمات والتجارب المحلية، في متناول يدك.', search: 'ابحث عن شركة أو خدمة', tourism: 'اكتشف تونس', business: 'استكشف الشركات', more: 'لماذا دليل تونس؟', full: 'عرض الصفحة الكاملة', searchPlaceholder: 'ابحث عن نشاط أو مدينة...' }
      : language === 'en'
        ? { kicker: 'Dalil Tounes', title: 'Find what matters in Tunisia', intro: 'Businesses, useful services and local experiences in one place.', search: 'Find a business or service', tourism: 'Explore Tunisia', business: 'Browse businesses', more: 'Why Dalil Tounes?', full: 'View the full homepage', searchPlaceholder: 'Search by business or city...' }
        : { kicker: 'Dalil Tounes', title: 'La Tunisie à portée de clic', intro: 'Entreprises, services utiles et expériences locales, au même endroit.', search: 'Rechercher une entreprise', tourism: 'Visiter la Tunisie', business: 'Voir les entreprises', more: 'Pourquoi Dalil Tounes ?', full: 'Voir la page complète', searchPlaceholder: 'Rechercher un métier ou une ville...' };
    return (
      <div>
        <SEOHead
          title={getHomeSeoMeta().title}
          description={getHomeSeoMeta().description}
          keywords={getHomeSeoMeta().keywords}
          canonical={getHomeSeoMeta().canonical}
          currentPath="/"
        />
        <StructuredData data={[generateOrganizationSchema(), generateWebSiteSchema()]} />
        <main className="dalil-mobile-express" dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <section className="dme-hero">
            <p className="dme-kicker">{mobileText.kicker}</p>
            <h1>{mobileText.title}</h1>
            <p>{mobileText.intro}</p>
          </section>
          <section className="dme-search" aria-label={mobileText.search}>
            <h2>{mobileText.search}</h2>
            {isSearchBarAllowed('home') && (searchArmed ? (
              <Suspense fallback={<div style={{ minHeight: 48 }} />}>
                <SearchBar scope="global" autoSearch resultMode="redirectToResults" />
              </Suspense>
            ) : (
              <button
                type="button"
                className="dme-armed"
                onPointerDown={() => setSearchArmed(true)}
                onFocus={() => setSearchArmed(true)}
                onClick={() => setSearchArmed(true)}
              >
                {mobileText.searchPlaceholder}
              </button>
            ))}
          </section>
          <section className="dme-count" aria-label="Réseau Dalil Tounes">
            <CompanyCountCard language={language} totalCount={totalCount} certifiedCount={certifiedCount} loading={loading} />
          </section>
          <nav className="dme-links" aria-label="Accès rapides">
            <a href="/businesses">{mobileText.business}</a>
            <a href="/citizens/tourism">{mobileText.tourism}</a>
          </nav>
          <details className="dme-more">
            <summary>{mobileText.more}<ChevronRight aria-hidden="true" className="h-4 w-4" /></summary>
            <p>{residualT.purposeDescription}</p>
            <a href="/pourquoi-dalil-tounes">{residualT.purposeCta}</a>
          </details>
          <button type="button" className="dme-full" onClick={() => setShowFullMobile(true)}>{mobileText.full}</button>
        </main>
      </div>
    );
  }

  return (
    <div>
      {isPhone && <button type="button" className="dme-return" onClick={() => setShowFullMobile(false)}>{language === 'ar' ? 'العودة إلى الصفحة المختصرة' : language === 'en' ? 'Back to quick view' : 'Retour à la version courte'}</button>}
      <SEOHead
        title={getHomeSeoMeta().title}
        description={getHomeSeoMeta().description}
        keywords={getHomeSeoMeta().keywords}
        canonical={getHomeSeoMeta().canonical}
        currentPath="/"
      />
      <StructuredData data={[generateOrganizationSchema(), generateWebSiteSchema()]} />

      {/* 1. Hero — hauteur fixe (aspect-ratio) pour que l'image LCP soit
           immédiatement stable. Aucun repaint déclenché par l'arrivée
           ultérieure des données Supabase. */}
      <section className="py-4 px-4">
        <div className="max-w-3xl mx-auto">
          <div
            className="relative overflow-hidden rounded-3xl border border-[#D4AF37] text-center"
            style={{ aspectRatio: '3 / 1', minHeight: 180 }}
          >
            <img
              src={HERO_IMAGE_URL}
              alt="Drapeau de la Tunisie"
              className="absolute inset-0 w-full h-full object-cover"
              width="1200"
              height="400"
              fetchPriority="high"
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-black/30" />

            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6">
              <h1 className="text-2xl md:text-3xl font-light text-white mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
                {t.home.connection.title}
              </h1>
              <p className="text-base md:text-lg text-white leading-relaxed italic font-medium" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                {t.home.connection.description}
              </p>
              <div className="mt-3 rounded-2xl border border-white/25 bg-black/25 px-4 py-2.5 backdrop-blur-sm">
                <p className="text-xs font-semibold text-white md:text-sm">
                  {residualT.visibilityQuestion}
                </p>
                <button
                  type="button"
                  onClick={scrollToVisibilityHouse}
                  className="mt-1 text-xs font-bold text-[#D4AF37] underline-offset-4 transition hover:underline focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/70 rounded"
                >
                  {residualT.visibilityCta}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl justify-center px-4 pb-2">
        <button
          type="button"
          onClick={() => document.getElementById('dalil-home-search')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37] bg-[#292725] px-5 py-2.5 text-sm font-semibold text-[#D4AF37] transition hover:bg-[#383634] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {homeLabels.search}
        </button>
      </div>

      {/* 2. {residualT.purposeTitle} */}
      <section id="section-pourquoi" className="py-3 px-4 bg-white scroll-mt-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-3">
            <h2 className="text-lg md:text-xl font-light text-gray-900 mb-1">
              {residualT.purposeTitle}
            </h2>
            <p className="mx-auto max-w-3xl text-[11px] md:text-xs leading-relaxed text-gray-600">
              {residualT.purposeDescription}
            </p>
            <button
              type="button"
              onClick={() => navigate('/pourquoi-dalil-tounes')}
              className="mt-2 inline-flex items-center text-[11px] font-semibold text-[#292725] transition hover:text-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60 rounded"
            >
              {residualT.purposeCta}
            </button>
          </div>

          <details className="group mt-3">
            <summary className="mx-auto inline-flex cursor-pointer list-none items-center gap-2 rounded-xl border border-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#292725] transition hover:bg-[#D4AF37]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292725] [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">{homeLabels.more}</span>
              <span className="hidden group-open:inline">{homeLabels.less}</span>
              <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <div className="mt-4 grid gap-2 text-start md:grid-cols-2 lg:grid-cols-4">
            <div className="group bg-white rounded-xl p-3 border border-[#D4AF37] hover:shadow-[0_6px_20px_rgba(41,39,37,0.12)] transition-all duration-300 hover:scale-105">
              <div className="w-8 h-8 bg-transparent rounded-lg flex items-center justify-center mb-2 group-hover:bg-[#D4AF37]/10 transition-colors">
                <Search className="w-3.5 h-3.5 text-[#292725]" />
              </div>
              <h3 className="text-xs font-medium text-gray-900 mb-1">
                {residualT.findTitle}
              </h3>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {residualT.findText}
              </p>
            </div>

            <div className="group bg-white rounded-xl p-3 border border-[#D4AF37] hover:shadow-[0_6px_20px_rgba(41,39,37,0.12)] transition-all duration-300 hover:scale-105">
              <div className="w-8 h-8 bg-transparent rounded-lg flex items-center justify-center mb-2 group-hover:bg-[#D4AF37]/10 transition-colors">
                <Building2 className="w-3.5 h-3.5 text-[#292725]" />
              </div>
              <h3 className="text-xs font-medium text-gray-900 mb-1">
                {residualT.visibilityTitle}
              </h3>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {residualT.visibilityText}
              </p>
            </div>

            <div className="group bg-white rounded-xl p-3 border border-[#D4AF37] hover:shadow-[0_6px_20px_rgba(41,39,37,0.12)] transition-all duration-300 hover:scale-105">
              <div className="w-8 h-8 bg-transparent rounded-lg flex items-center justify-center mb-2 group-hover:bg-[#D4AF37]/10 transition-colors">
                <Handshake className="w-3.5 h-3.5 text-[#292725]" />
              </div>
              <h3 className="text-xs font-medium text-gray-900 mb-1">
                {residualT.connectTitle}
              </h3>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {residualT.connectText}
              </p>
            </div>

            <div className="group bg-white rounded-xl p-3 border border-[#D4AF37] hover:shadow-[0_6px_20px_rgba(41,39,37,0.12)] transition-all duration-300 hover:scale-105">
              <div className="w-8 h-8 bg-transparent rounded-lg flex items-center justify-center mb-2 group-hover:bg-[#D4AF37]/10 transition-colors">
                <ArrowRight className="w-3.5 h-3.5 text-[#292725]" />
              </div>
              <h3 className="text-xs font-medium text-gray-900 mb-1">
                {residualT.discoverTitle}
              </h3>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {residualT.discoverText}
              </p>
              <button
                type="button"
                onClick={() => navigate('/pourquoi-dalil-tounes')}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#292725] transition hover:text-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/60 rounded"
              >
                {residualT.learnMore}
                <ChevronRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            </div>
          </details>
        </div>
      </section>

      <VisibilityHouseSection totalCount={totalCount} loading={loading} />

      {/* 3. Barre de recherche — le SDK Supabase (chunk vendor-supabase)
           ne se charge qu'au premier focus/clic pour ne pas pénaliser le LCP mobile. */}
      <section id="dalil-home-search" className="scroll-mt-24 py-2 px-4 relative z-[1000] overflow-visible">
        <div className="max-w-5xl mx-auto relative z-[1001] overflow-visible">
          {isSearchBarAllowed('home') && (
            <div className="bg-white rounded-xl border border-[#D4AF37] p-2.5 md:p-3 relative overflow-visible md:shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
              {searchArmed ? (
                <Suspense fallback={<div style={{ minHeight: '56px' }} />}>
                  <SearchBar scope="global" autoSearch resultMode="redirectToResults" />
                </Suspense>
              ) : (
                <button
                  type="button"
                  onFocus={() => setSearchArmed(true)}
                  onPointerDown={() => setSearchArmed(true)}
                  className="w-full text-left h-12 px-3 rounded-lg bg-gray-50 text-gray-500 text-sm cursor-pointer"
                  aria-label={t.home.suggestBusiness}
                >
                  {homeCopy.search?.placeholder || 'Rechercher...'}
                </button>
              )}
            </div>
          )}

         <div className="text-center mt-3">
  <p className="text-xs text-gray-500 mb-2.5">
    {residualT.requestQuestion}
  </p>

  <button
    onClick={handleSuggestBusiness}
    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#292725] text-[#D4AF37] font-bold rounded-xl border border-[#D4AF37] text-sm md:shadow-[0_4px_15px_rgba(212,175,55,0.25)] md:hover:bg-[#383634] md:hover:shadow-[0_6px_25px_rgba(212,175,55,0.4)] md:transition-all md:duration-300 md:hover:scale-105 cursor-pointer"
  >
    {residualT.requestButton}
  </button>
</div>
        </div>
      </section>

      {/* 4. Compteur */}
      <section className="px-4 py-2">
        <CompanyCountCard language={language} totalCount={totalCount} certifiedCount={certifiedCount} loading={loading} />
      </section>

      {/* 5. Établissements à la Une — monté seulement après le LCP (interaction ou 2s) */}
      {belowFoldReady && (
        <Suspense fallback={<div style={{ minHeight: '220px' }} />}>
          <PremiumPartnersSection onCardClick={(id) => handleNavigateToBusinessDetail(id)} partners={partners} loading={loading} />
        </Suspense>
      )}

      {/* 5.5 Slogan Marketing */}
      <section className="py-8 px-4 bg-white">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl md:text-3xl font-light mb-3 text-[#292725]" style={{ fontFamily: "'Playfair Display', serif" }}>
            {homeCopy.homeExtra?.slogan}
          </h2>
          <div className="flex justify-center">
            <div className="w-[40px] h-[1px] bg-[#D4AF37]"></div>
          </div>
        </div>
      </section>

      {/* 6.5 Bannière installation PWA — visible uniquement sur mobile */}
      <section className="py-3 px-4 md:hidden">
        <div className="max-w-5xl mx-auto">
          <InstallAppBanner />
        </div>
      </section>

      {/* 7. Section Marketing Épurée */}
      <section className="py-6 px-4 bg-white relative z-[1]">
        <div className="max-w-2xl mx-auto text-center">
          <p className="text-lg md:text-xl font-light mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>
            <span className="text-[#292725]">{homeCopy.homeExtra?.presentNotFindable}</span>
          </p>

          <div className="flex justify-center">
            <div className="w-[40px] h-[1px] bg-[#D4AF37]"></div>
          </div>
        </div>
      </section>

      {/* 8. Loisirs & Événements — chargé hors du chemin critique LCP */}
      {belowFoldReady && (
        <Suspense fallback={<div className="h-48" />}>
          <LeisureEventsSection />
        </Suspense>
      )}

      {/* Passerelle éditoriale → Blog */}
      <section className="py-8 px-4">
        <div
          className="mx-auto text-center"
          style={{
            maxWidth: '540px',
            borderTop: '1px solid #f0e6d2',
            borderBottom: '1px solid #f0e6d2',
            padding: '0.85rem 1rem',
          }}
        >
          <p style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '0.9rem', color: '#5a5a5a', lineHeight: '1.7', margin: 0 }}>
            {homeCopy.homeExtra?.editorialTitle}
          </p>
          <p style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '0.85rem', color: '#7a7a7a', lineHeight: '1.7', margin: '0.25rem 0 0' }}>
            {homeCopy.homeExtra?.editorialSubtitle}{' '}
            <a
              href="/blog/pourquoi-dalil-tounes-change-la-donne-pour-les-pros-et-les-clients"
              aria-label={homeCopy.homeExtra?.editorialAria}
              style={{
                display: 'inline-block',
                textDecoration: 'none',
                transition: 'transform 0.2s ease',
                fontSize: '1rem',
              }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.25)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
            >
              ☕
            </a>
          </p>
        </div>
      </section>

      {/* Témoignages publics — avis_entreprise avec entreprise_id IS NULL */}
      <section className="py-10 px-4 bg-gradient-to-b from-white to-gray-50 relative z-[1]">
        <div className="max-w-6xl mx-auto relative z-[1]">
          <div className="text-center mb-6">
            <h2
              className="text-2xl md:text-3xl font-light text-[#292725] mb-2"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {homeCopy.homeExtra?.testimonialsTitle || 'Ils parlent de nous'}
            </h2>
            <div className="flex justify-center">
              <div className="w-[40px] h-[1px] bg-[#D4AF37]" />
            </div>
          </div>
          {belowFoldReady && (
            <Suspense fallback={<div style={{ minHeight: '200px' }} />}>
              <HomeTestimonials />
            </Suspense>
          )}
        </div>
      </section>

      {/* Existing FAQ and feedback share one compact area. */}
      <section className="px-4 py-5 bg-[#f7f0e2]" aria-label={language==='ar'?'الأسئلة والاقتراحات':'Questions et suggestions'}>
        <div className="mx-auto max-w-xl space-y-3">
          <DalilFAQ />
          <VisitorSuggestions source={typeof window!=='undefined'&&window.location.hostname.startsWith('app.')?'app':'site'} />
        </div>
      </section>

      {/* Formulaire d'avis public (avis_entreprise, entreprise_id = null) */}
      <section className="py-6 px-4 bg-[#292725] relative z-[1]">
        <div className="max-w-xl mx-auto relative z-[1]">
          <div className="text-center mb-4">
            <h2
              className="text-xl md:text-2xl font-light text-[#D4AF37] mb-1"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Laissez-nous votre avis
            </h2>
            <p className="text-xs text-gray-300">
              Votre retour nous aide à améliorer Dalil Tounes.
            </p>
          </div>
          {belowFoldReady && (
            <Suspense fallback={<div style={{ minHeight: '180px' }} />}>
              <EntrepriseAvisForm entrepriseId={null} />
            </Suspense>
          )}
        </div>
      </section>
      {showRequestForm && (
        <div
          className="fixed inset-0 bg-black/70 z-[99999] flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setShowRequestForm(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#D4AF37]">
            <div className="sticky top-0 bg-white border-b border-[#D4AF37]/40 px-6 py-4 flex items-start justify-between gap-4 rounded-t-2xl">
              <div>
                <h2 className="text-xl font-semibold text-[#292725]">
                  {residualT.requestButton}
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {residualT.requestQuestion} Envoyez-nous votre demande, notre équipe vous recontactera rapidement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestForm(false)}
                className="p-2 rounded-full hover:bg-gray-100 transition"
                aria-label="Fermer le formulaire"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleRequestSubmit} className="p-6 space-y-5">
              {requestSuccess && (
                <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg text-sm">
                  Merci ! Votre demande a été envoyée avec succès. Nous vous recontacterons rapidement.
                </div>
              )}

              {requestError && (
                <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
                  {requestError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Titre de votre demande <span className="text-[#B62226]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={requestForm.title}
                  onChange={(e) => setRequestForm({ ...requestForm, title: e.target.value })}
                  placeholder="Ex : inscription entreprise, candidat emploi, chauffeur privé, professeur..."
                  className="w-full px-4 py-3 border border-[#D4AF37] rounded-lg focus:ring-2 focus:ring-[#292725] focus:border-[#292725] text-sm"
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Téléphone
                  </label>
                  <input
                    type="tel"
                    value={requestForm.phone}
                    onChange={(e) => setRequestForm({ ...requestForm, phone: e.target.value })}
                    placeholder="+216 XX XXX XXX"
                    className="w-full px-4 py-3 border border-[#D4AF37] rounded-lg focus:ring-2 focus:ring-[#292725] focus:border-[#292725] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    value={requestForm.email}
                    onChange={(e) => setRequestForm({ ...requestForm, email: e.target.value })}
                    placeholder="votre@email.com"
                    className="w-full px-4 py-3 border border-[#D4AF37] rounded-lg focus:ring-2 focus:ring-[#292725] focus:border-[#292725] text-sm"
                  />
                </div>
              </div>

              <p className="text-xs text-gray-500">
                Merci d’indiquer au moins un moyen de contact : téléphone ou email.
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Message <span className="text-[#B62226]">*</span>
                </label>
                <textarea
                  required
                  rows={5}
                  value={requestForm.message}
                  onChange={(e) => setRequestForm({ ...requestForm, message: e.target.value })}
                  placeholder="Expliquez brièvement votre demande, votre activité ou votre question..."
                  className="w-full px-4 py-3 border border-[#D4AF37] rounded-lg focus:ring-2 focus:ring-[#292725] focus:border-[#292725] text-sm resize-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestForm(false)}
                  className="flex-1 px-5 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all text-sm font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={requestSubmitting}
                  className="flex-1 px-5 py-3 bg-[#292725] text-[#D4AF37] border border-[#D4AF37] rounded-lg hover:bg-[#383634] transition-all text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {requestSubmitting ? 'Envoi en cours...' : 'Envoyer ma demande'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
