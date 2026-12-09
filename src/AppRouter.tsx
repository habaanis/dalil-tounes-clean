import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Component, lazy, Suspense, useEffect } from 'react';
import { Layout } from './components/Layout';
import SearchBar from './components/SearchBar';
import LanguageSelector from './components/LanguageSelector';
import { getCvPaletteTheme } from './lib/cvPalette';
import { isDedicatedClientHostname } from './lib/clientAppUrl';
import { isOpportunityTrialRoute } from './lib/opportunityTransportTrial';

if (typeof window !== 'undefined') {
  (window as Window & { __DALIL_SEARCHBAR_STATIC__?: typeof SearchBar }).__DALIL_SEARCHBAR_STATIC__ = SearchBar;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return; }
    // Lazy route content can mount after the location changes.
    const reveal = () => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!target) return false;
      for (let node: HTMLElement | null = target; node; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement) node.open = true;
      }
      target.scrollIntoView({ block: 'start' });
      return true;
    };
    if (reveal()) return;
    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    observer.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), 10000);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [pathname, hash]);
  return null;
}

function CommercialRedirect({ section }: { section?: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/subscription', search, hash: hash || (section ? `#${section}` : '') }} replace />;
}

function CitizenServicesRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/citizens/services', search }} replace />;
}

function CitizenShopsRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/citizens/shops', search }} replace />;
}

function RetiredMarketplaceRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/citizens', search }} replace />;
}

const BusinessConnectPreview = lazy(() => import('./pages/BusinessConnectPreview'));
const BusinessServicesPreview = lazy(() => import('./pages/BusinessServicesPreview'));
const BusinessAgendaPreview = lazy(() => import('./pages/BusinessAgendaPreview'));
const PrestigeOpeningPreview = lazy(() => import('./pages/PrestigeOpeningPreview'));
const SeparationPreview = lazy(() => import('./pages/SeparationPreview'));
const PlatformHome = lazy(() => import('./pages/SeparationPreview').then(m => ({ default: m.PlatformHome })));
const Subscription = lazy(() => import('./pages/SubscriptionWithJourney'));
const PaiementConfirmation = lazy(() => import('./pages/PaiementConfirmation'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Businesses = lazy(() => import('./pages/Businesses').then(m => ({ default: m.Businesses })));
const Citizens = lazy(() => import('./pages/Citizens'));
const CitizensHealth = lazy(() => import('./pages/CitizensHealth'));
const ThermalismPage = lazy(() => import('./pages/ThermalismPage'));
const CitizensLeisure = lazy(() => import('./pages/CitizensLeisure'));
const CitizensShops = lazy(() => import('./pages/CitizensShops'));
const CitizensServices = lazy(() => import('./pages/CitizensServicesLocalized'));
const CitizensTourism = lazy(() => import('./pages/CitizensTourism'));
const TravelBooklets = lazy(() => import('./components/TravelBooklets'));
const TourismGuideTopic = lazy(() => import('./pages/TourismGuideTopic'));
const CultureEvents = lazy(() => import('./pages/CultureEvents'));
const Jobs = lazy(() => import('./pages/Jobs').then(m => ({ default: m.Jobs })));
const PartnerSearch = lazy(() => import('./pages/PartnerSearch').then(m => ({ default: m.PartnerSearch })));
const BusinessEvents = lazy(() => import('./pages/BusinessEvents').then(m => ({ default: m.BusinessEvents })));
const BusinessNeeds = lazy(() => import('./pages/BusinessNeeds'));
const BusinessDetail = lazy(() => import('./components/BusinessShowcaseDetail'));
const BusinessQr = lazy(() => import('./pages/BusinessQr'));
const ClientAccount = lazy(() => import('./pages/ClientAccount'));
const OpportunityTransportTrial = lazy(() => import('./pages/OpportunityTransportTrial'));
const ClientAccountLogin = lazy(() => import('./pages/ClientAccount').then(m => ({default:m.ClientAccountLogin})));

const LegacyBusinessRedirect = lazy(() => import('./components/LegacyBusinessRedirect').then(m => ({ default: m.LegacyBusinessRedirect })));
const TransportInscription = lazy(() => import('./pages/TransportInscription'));
const Education = lazy(() => import('./pages/EducationNew'));
const EducationEventForm = lazy(() => import('./pages/EducationEventForm'));
const AdminSourcing = lazy(() => import('./pages/AdminSourcing'));
const AroundMe = lazy(() => import('./pages/AroundMe'));
const SearchDebug = lazy(() => import('./pages/debug/SearchDebug'));
const EntrepriseDebug = lazy(() => import('./pages/debug/EntrepriseDebug'));
const I18nDebug = lazy(() => import('./pages/debug/I18nDebug'));
const CandidateProfile = lazy(() => import('./pages/CandidateProfile'));
const CandidateList = lazy(() => import('./pages/CandidateList'));
const PublishJob = lazy(() => import('./pages/PublishJob'));
const BusinessList = lazy(() => import('./pages/BusinessList'));
const PartnerDirectory = lazy(() => import('./pages/PartnerDirectory'));
const CandidateJobMatches = lazy(() => import('./pages/CandidateJobMatches'));
const JobCandidateMatches = lazy(() => import('./pages/JobCandidateMatches'));
const PartnerRequestsAdmin = lazy(() => import('./pages/PartnerRequestsAdmin'));
const AdminInscriptionsLoisirs = lazy(() => import('./pages/AdminInscriptionsLoisirs'));
const AdminAvis = lazy(() => import('./pages/AdminAvis'));
const AdminSuggestions = lazy(() => import('./pages/AdminSuggestions'));
const AdminBoutiqueProposals = lazy(() => import('./pages/AdminBoutiqueProposals'));
const SuperModeration = lazy(() => import('./pages/SuperModeration'));
const AdminPremium = lazy(() => import('./pages/AdminPremium'));
const AdminOpeningModels = lazy(() => import('./pages/AdminOpeningModels'));
const AdminCommercial = lazy(() => import('./pages/AdminCommercial'));
const AdminDownloads = lazy(() => import('./pages/AdminDownloads'));
const AdminEmploi = lazy(() => import('./pages/AdminEmploi'));
const AdminHub = lazy(() => import('./components/AdminHub'));
const AdminNavigation = lazy(() => import('./components/AdminHub').then(m => ({ default: m.AdminNavigation })));
const AdminRouteGuard = lazy(() => import('./components/AdminHub').then(m => ({ default: m.AdminRouteGuard })));
const AdminBusinessNeeds = lazy(() => import('./pages/AdminBusinessNeeds'));
const Auth = lazy(() => import('./pages/Auth'));
const CandidateDashboard = lazy(() => import('./pages/CandidateDashboard'));
const CompanyDashboard = lazy(() => import('./pages/CompanyDashboard'));
const BecomePartner = lazy(() => import('./pages/BecomePartner'));
const PourquoiDalilTounes = lazy(() => import('./pages/PourquoiDalilTounes'));
const Blog = lazy(() => import('./pages/blog/Blog'));
const BlogPost = lazy(() => import('./pages/blog/BlogPost'));
const Contact = lazy(() => import('./pages/legal/Contact'));
const MentionsLegales = lazy(() => import('./pages/legal/MentionsLegales'));
const CGU = lazy(() => import('./pages/legal/CGU'));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy'));
const SitemapPage = lazy(() => import('./pages/legal/Sitemap'));
const InfoAvis = lazy(() => import('./pages/legal/InfoAvis'));
const MetierSousCatVillePage = lazy(() => import('./pages/seo/MetierSousCatVillePage'));
const MetierPage = lazy(() => import('./pages/seo/MetierPage'));
const VillePage = lazy(() => import('./pages/seo/VillePage'));
const SecteurPage = lazy(() => import('./pages/seo/SecteurPage'));
const GouvernoratPage = lazy(() => import('./pages/seo/GouvernoratPage'));
const SuggestBusiness = lazy(() => import('./pages/SuggestBusiness').then(m => ({ default: m.SuggestBusiness })));
const BusinessRegistration = lazy(() => import('./pages/BusinessRegistration'));
const CardPreview = lazy(() => import('./pages/CardPreview'));
const CertifiedBusinesses = lazy(() => import('./pages/CertifiedBusinesses'));

function ClientCvRoute() {
  const { pathname, search } = useLocation();
  const selectedModel = new URLSearchParams(search).get('preview-model');
  useEffect(() => {
    const identifier = pathname.split('/')[1];
    if (!identifier || (selectedModel !== 'portfolio' && selectedModel !== 'business')) return;
    try { window.sessionStorage.setItem('dalil-return-cv:' + identifier.toLowerCase(), selectedModel); }
    catch { /* Storage can be unavailable in embedded browsers. */ }
  }, [pathname, selectedModel]);
  if (!isDedicatedClientHostname(window.location.hostname)) return <NotFound />;
  const theme = getCvPaletteTheme(new URLSearchParams(search).get('palette'));

  return (
    <>
      <div className="dalil-client-cv-toolbar-wrap" style={{ backgroundColor: theme.page }}>
        <div id="dalil-client-cv-toolbar" className="mx-auto flex min-h-[46px] w-full max-w-[430px] items-center justify-between gap-2 px-3 py-1" dir="ltr">
          <span id="dalil-client-cv-back-slot" className="inline-flex min-w-0 items-center" />
          <LanguageSelector clientApp />
        </div>
      </div>
      <BusinessDetail />
    </>
  );
}

function RootSlugRoute() {
  return isDedicatedClientHostname(window.location.hostname) ? <BusinessQr /> : <MetierSousCatVillePage />;
}

const PageLoader = () => (
  <div className="min-h-[130px] bg-[#FAF9F6]" aria-hidden="true" />
);

// A full-viewport green fallback used to flash on every lazy QR / CV transition.
// Keep a small, readable loading affordance on first load instead of blanking the app.
const ClientPageLoader = () => (
  <div className="mx-auto mt-10 w-[min(90%,354px)] rounded-2xl border border-[#D6AA43]/60 bg-[#FFF9EC] px-4 py-3 text-center text-sm text-[#17392F]" role="status" aria-live="polite">
    Chargement de votre mini-appli…
  </div>
);

class RouteLoadBoundary extends Component<{ children: React.ReactNode; routeKey: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('[Dalil Tounes] Page loading failed:', error);
  }

  componentDidUpdate(previous: { routeKey: string }) {
    if (previous.routeKey !== this.props.routeKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="mx-auto my-12 max-w-lg rounded-xl border border-[#D4AF37]/40 bg-white p-6 text-center" role="alert">
          <h2 className="text-xl font-semibold text-[#4A1D43]">La page ne s'est pas chargée</h2>
          <p className="mt-3 text-sm text-gray-700">Une erreur temporaire de chargement est survenue. Vous pouvez réessayer.</p>
          <button type="button" className="mt-4 rounded-lg bg-[#4A1D43] px-5 py-2.5 text-sm font-semibold text-white" onClick={() => window.location.reload()}>Réessayer</button>
        </main>
      );
    }
    return this.props.children;
  }
}

function AppRouter() {
  const location = useLocation();
  const isClientAppRoute = isDedicatedClientHostname(window.location.hostname)
    && window.location.pathname !== '/';

  // Load both client routes as soon as the mini-app is open, so the first
  // QR ↔ CV navigation doesn't suspend and reveal the old green route fallback.
  useEffect(() => {
    if (!isClientAppRoute) return;
    void Promise.all([
      import('./pages/BusinessQr'),
      import('./components/BusinessShowcaseDetail'),
      import('./components/BusinessShowcaseLienoraDetail'),
    ]).catch(() => { /* Online fallback remains usable if preloading fails. */ });
  }, [isClientAppRoute]);

  if (isOpportunityTrialRoute(window.location.hostname, location.pathname)) return <RouteLoadBoundary routeKey={location.pathname}><Suspense fallback={<ClientPageLoader />}><OpportunityTransportTrial /></Suspense></RouteLoadBoundary>;
  return (
    <Layout>
      <ScrollToTop />
      <RouteLoadBoundary routeKey={location.pathname}>
      <Suspense fallback={isClientAppRoute ? <ClientPageLoader /> : <PageLoader />}>
        <AdminNavigation />
        <Routes>
          <Route path="/" element={<PlatformHome />} />
          <Route path="/apercu-ouverture-prestige" element={<PrestigeOpeningPreview />} />

          <Route path="/citizens" element={<Citizens />} />
          <Route path="/citizens/health" element={<CitizensHealth />} />
          <Route path="/citizens/sante" element={<CitizensHealth />} />
          <Route path="/citizens/health/thermalisme" element={<ThermalismPage />} />
          <Route path="/citizens/tourism/thermalisme" element={<ThermalismPage />} />
          <Route path="/citizens/admin" element={<CitizenServicesRedirect />} />
          <Route path="/citizens/leisure" element={<CitizensLeisure />} />
          <Route path="/citizens/loisirs" element={<CitizensLeisure />} />
          <Route path="/citizens/shops" element={<CitizensShops />} />
          <Route path="/citizens/magasins" element={<CitizenShopsRedirect />} />
          <Route path="/citizens/services" element={<CitizensServices />} />
          <Route path="/citizens/tourism" element={<CitizensTourism />} />
          <Route path="/carnets-de-voyage" element={<TravelBooklets />} />
          <Route path="/carnets-de-voyage/route-des-ksour" element={<TravelBooklets detail />} />
          <Route path="/citizens/tourisme" element={<CitizensTourism />} />
          <Route path="/citizens/tourism/guide/:slug" element={<TourismGuideTopic />} />

          <Route path="/recherche" element={<Businesses />} />

          <Route path="/businesses" element={<Businesses />} />
          <Route path="/entreprises" element={<Businesses />} />
          <Route path="/entreprises-certifiees" element={<CertifiedBusinesses />} />
          <Route path="/business/:id/:slug?" element={<LegacyBusinessRedirect />} />
          <Route path="/entreprises/:id/:slug?" element={<LegacyBusinessRedirect />} />
          <Route path="/entreprise/id/:id" element={<BusinessDetail />} />
          <Route path="/entreprise/:villeSlug/:slug" element={<BusinessDetail />} />
          <Route path="/entreprise/:slug" element={<BusinessDetail />} />
          <Route path="/cv/:slug" element={<BusinessDetail />} />
          <Route path="/p/:slug" element={<BusinessDetail />} />
          <Route path="/qr-business/:id/cv" element={<BusinessDetail />} />
          <Route path="/qr-business/:id" element={<BusinessQr />} />
          <Route path="/:slug/cv" element={<ClientCvRoute />} />
          <Route path="/:slug/compte" element={<ClientAccount />} />
          <Route path="/:slug/connexion" element={<ClientAccountLogin />} />

          <Route path="/jobs" element={<Jobs />} />
          <Route path="/emploi" element={<Jobs />} />
          <Route path="/emplois" element={<Jobs />} />
          <Route path="/emplois/publier" element={<PublishJob />} />
          <Route path="/emplois/mes-recommandations" element={<CandidateJobMatches />} />
          <Route path="/emplois/:jobId/candidats" element={<JobCandidateMatches />} />

          <Route path="/education" element={<Education />} />
          <Route path="/education-event-form" element={<EducationEventForm />} />

          <Route path="/culture-events" element={<CultureEvents />} />
          <Route path="/evenements" element={<CultureEvents />} />

          <Route path="/marketplace" element={<RetiredMarketplaceRedirect />} />
          <Route path="/marche-local" element={<RetiredMarketplaceRedirect />} />
          <Route path="/local-marketplace" element={<RetiredMarketplaceRedirect />} />

          <Route path="/around-me" element={<AroundMe />} />
          <Route path="/autour-de-moi" element={<AroundMe />} />

          <Route path="/auth" element={<Auth />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/signup" element={<Auth />} />
          <Route path="/connexion" element={<Auth />} />
          <Route path="/inscription" element={<Auth />} />

          <Route path="/dashboard/candidat" element={<CandidateDashboard />} />
          <Route path="/dashboard/entreprise" element={<CompanyDashboard />} />

          <Route path="/inscription-entreprise" element={<BusinessRegistration />} />
          <Route path="/subscription" element={<Subscription />} />
          <Route path="/cv-business" element={<CommercialRedirect section="cv-professionnels" />} />
          <Route path="/preview/business-connect" element={<BusinessConnectPreview />} />
          <Route path="/preview/business-services" element={<BusinessServicesPreview />} />
          <Route path="/preview/business-agenda" element={<BusinessAgendaPreview />} />
          <Route path="/preview/separation-plateforme-cv" element={<SeparationPreview />} />
          <Route path="/abonnement" element={<CommercialRedirect />} />
          <Route path="/paiement/confirmation" element={<PaiementConfirmation />} />
          <Route path="/concept" element={<Navigate to="/#concept" replace />} />
          <Route path="/devenir-partenaire" element={<BecomePartner />} />
          <Route path="/notre-concept" element={<Navigate to="/#concept" replace />} />
          <Route path="/pourquoi-dalil-tounes" element={<PourquoiDalilTounes />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogPost />} />

          <Route path="/partner-search" element={<PartnerSearch />} />
          <Route path="/partner-directory" element={<PartnerDirectory />} />
          <Route path="/annuaire-partenaires" element={<PartnerDirectory />} />

          <Route path="/business-events" element={<BusinessEvents />} />
          <Route path="/besoins-professionnels" element={<BusinessNeeds />} />
          <Route path="/besoins-professionnels/public" element={<Navigate to="/besoins-professionnels" replace />} />
          <Route path="/transport-inscription" element={<TransportInscription />} />
          <Route path="/candidate-profile" element={<CandidateProfile />} />
          <Route path="/candidates" element={<CandidateList />} />
          <Route path="/candidats" element={<CandidateList />} />
          <Route path="/business-list" element={<BusinessList />} />
          <Route path="/suggest-business" element={<SuggestBusiness />} />

          <Route element={<AdminRouteGuard />}>
            <Route path="/admin/partner-requests" element={<PartnerRequestsAdmin />} />
            <Route path="/admin/inscriptions-loisirs" element={<AdminInscriptionsLoisirs />} />
            <Route path="/admin/sourcing" element={<AdminSourcing />} />
            <Route path="/admin/avis" element={<AdminAvis />} />
            <Route path="/admin/suggestions" element={<AdminSuggestions />} />
            <Route path="/admin/boutique-proposals" element={<AdminBoutiqueProposals />} />
            <Route path="/admin/super-moderation" element={<SuperModeration />} />
            <Route path="/admin/premium" element={<AdminPremium />} />
            <Route path="/admin/opening-models" element={<AdminOpeningModels />} />
            <Route path="/admin/abonnements" element={<AdminPremium />} />
            <Route path="/admin/commercial" element={<AdminCommercial />} />
            <Route path="/admin/downloads" element={<AdminDownloads />} />
            <Route path="/admin/business-needs" element={<AdminBusinessNeeds />} />
            <Route path="/admin" element={<AdminHub />} />
            <Route path="/admin/emploi" element={<AdminEmploi />} />
          </Route>
          <Route path="/commercial" element={<AdminCommercial />} />

          <Route path="/card-preview" element={<CardPreview />} />
          <Route path="/searchDebug" element={<SearchDebug />} />
          <Route path="/debug/entreprise" element={<EntrepriseDebug />} />
          <Route path="/debug/i18n" element={<I18nDebug />} />

          <Route path="/contact" element={<Contact />} />
          <Route path="/mentions-legales" element={<MentionsLegales />} />
          <Route path="/cgu" element={<CGU />} />
          <Route path="/politique-confidentialite" element={<PrivacyPolicy />} />
          <Route path="/plan-du-site" element={<SitemapPage />} />
          <Route path="/info-avis" element={<InfoAvis />} />

          <Route path="/ville/:villeSlug" element={<VillePage />} />
          <Route path="/secteur/:secteurSlug" element={<SecteurPage />} />
          <Route path="/gouvernorat/:gouvernoratSlug" element={<GouvernoratPage />} />
          <Route path="/metier/:metierSlug" element={<MetierPage />} />
          <Route path="/:slug" element={<RootSlugRoute />} />

          <Route path="/#/*" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </RouteLoadBoundary>
    </Layout>
  );
}

export default AppRouter;
