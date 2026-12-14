import HostedBillingPilot from '../components/business-billing/HostedBillingPilot';
import { previewAllowed } from '../components/business-billing/billing-preview-session.mjs';
import { billingPilotHostAllowed } from '../components/business-billing/pilot-connection.mjs';
import ConnectedDistribution from '../components/business-distribution/ConnectedDistribution';
import ConnectedBilateralDistribution from '../components/business-distribution/ConnectedBilateralDistribution';
import ConnectedNetworkPilots from '../components/business-distribution/ConnectedNetworkPilots';
import PlatformLegalLinks from '../components/PlatformLegalLinks';
import BusinessServicesSettings, { businessServicesPilotScopeId } from '../components/business-services/BusinessServicesSettings';
import BusinessConnectAccount, { businessConnectPilotScopeId, useBusinessConnectPilot } from '../components/business-connect/BusinessConnectAccount';
import BusinessAgendaAccount, { BusinessAgendaAccessStatus, businessAgendaPilotScopeId, useBusinessAgendaPilotAccess } from '../components/business-agenda/BusinessAgendaAccount';
import { useState, useEffect, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useNavigate } from 'react-router-dom';
import BusinessCommunicationsAccount, { businessCommunicationsPilotEnabled } from '../components/business-communications/BusinessCommunicationsAccount';
import { MessagesSquare } from 'lucide-react';
import { Award, Users, Building2, Settings, LogOut, Store, Package, BarChart3, ShieldCheck, ClipboardList, CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { isProfessionalEntitlements, type ProfessionalEntitlements } from '../lib/professionalEntitlements';
import { professionalRightsText } from '../lib/professionalRightsTranslations';
import { invalidateShowcaseRecord } from '../lib/showcaseRecordCache';
import OwnerProfileEditor from '../components/OwnerProfileEditor';
import OwnerShowcaseMedia from '../components/OwnerShowcaseMedia';
import BoutiqueProductManagement from '../components/boutique/BoutiqueProductManagement';
import SalesLoyaltyManagement from '../components/boutique/SalesLoyaltyManagement';
import DalilLoyaltyPilot, { dalilLoyaltyPilotScopeId } from '../components/loyalty/DalilLoyaltyPilot';
import BoutiqueCustomerOrders from '../components/boutique/BoutiqueCustomerOrders';
import BoutiqueMerchantOrderAlerts from '../components/boutique/BoutiqueMerchantOrderAlerts';
import { claimMyMiniapps } from '../lib/professionalAccountClaim';
import ProfessionalAccountHome from '../components/ProfessionalAccountHome';

const getConnectClient = () => import('../lib/supabaseClient').then(m=>m.supabase);

type ScopedBoutiqueStats = { entreprise_id: string; push_subscriptions: number; published_products: number; draft_products: number };
interface CompanyDashboardProps {
  onNavigate?: (page: 'home' | 'candidateList') => void;
  clientAppMode?: boolean;
  accountId?: string;
  onPresentationSaved?: (model: 'business' | 'portfolio') => void;
}

export default function CompanyDashboard(props: CompanyDashboardProps) {
  const {user}=useAuth();
  if(!props.clientAppMode)return <ProfessionalAccountHome/>;
  return <IndividualCompanyDashboard key={JSON.stringify([user?.id,props.accountId])} {...props}/>;
}

function IndividualCompanyDashboard({ onNavigate, clientAppMode = false, accountId, onPresentationSaved }: CompanyDashboardProps) {
  const { user, signOut, loading } = useAuth();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const rightsText = professionalRightsText(language);
  const presentationUnavailable = tr("Présentation temporairement indisponible.", "العرض غير متاح مؤقتًا.");
  const [entitlements, setEntitlements] = useState<ProfessionalEntitlements | null>(null);
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'settings' | 'showcase' | 'boutique' | 'orders' | 'stats' | 'connect' | 'agenda' | 'communications' | 'loyalty' | null>(() => new URLSearchParams(window.location.search).get('tab') === 'orders' ? 'orders' : clientAppMode ? 'boutique' : 'showcase');
  const [showWelcome, setShowWelcome] = useState(false);
  const [stats, setStats] = useState<ScopedBoutiqueStats[]>([]);
  const pilotScope=stats.find(row=>row.entreprise_id===businessConnectPilotScopeId && (!accountId||row.entreprise_id===accountId))?.entreprise_id;
  const connectAvailable=useBusinessConnectPilot(user?.id,pilotScope,getConnectClient);
  const [connectLinkPending,setConnectLinkPending]=useState(()=>new URLSearchParams(window.location.search).get('tab')==='connect');
  useEffect(()=>{if(connectLinkPending&&connectAvailable){setConnectLinkPending(false);setActiveTab('connect');}},[connectLinkPending,connectAvailable]);
  useEffect(()=>{if(activeTab==='connect'&&!connectAvailable)setActiveTab('showcase');},[activeTab,connectAvailable]);
  // ClientAccount has already verified the professional account ID. Agenda access must not depend on boutique statistics loading successfully.
  const agendaScope=accountId ? (accountId===businessAgendaPilotScopeId ? accountId : undefined) : stats.find(row=>row.entreprise_id===businessAgendaPilotScopeId)?.entreprise_id;
  const agendaAccess=useBusinessAgendaPilotAccess(user?.id,agendaScope,getConnectClient);
  const agendaAvailable=agendaAccess.available;
  const [agendaLinkPending,setAgendaLinkPending]=useState(()=>new URLSearchParams(window.location.search).get('tab')==='agenda');
  useEffect(()=>{if(agendaLinkPending&&agendaAccess.eligible){setAgendaLinkPending(false);setActiveTab('agenda');}},[agendaLinkPending,agendaAccess.eligible]);
  useEffect(()=>{if(activeTab==='agenda'&&!agendaAccess.eligible)setActiveTab('showcase');},[activeTab,agendaAccess.eligible]);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState(false);
  const loyaltyAvailable=Boolean(clientAppMode && window.location.hostname==='app.dalil-tounes.com' && import.meta.env.VITE_DALIL_LOYALTY_PILOT==='true' && user?.id && accountId===dalilLoyaltyPilotScopeId && !statsLoading && !statsError && stats.some(row=>row.entreprise_id===accountId));
  useEffect(()=>{if(activeTab==='loyalty'&&!loyaltyAvailable)setActiveTab('showcase');},[activeTab,loyaltyAvailable]);
  const communicationsAvailable=Boolean(businessCommunicationsPilotEnabled && clientAppMode && window.location.hostname==='app.dalil-tounes.com' && user?.id && accountId && accountId===pilotScope && connectAvailable && !statsLoading && !statsError);
  // A notification only requests a tab; it never grants access. Wait for the existing verified pilot.
  const [communicationsLinkPending,setCommunicationsLinkPending]=useState(()=>new URLSearchParams(window.location.search).get('tab')==='communications');
  useEffect(()=>{if(communicationsLinkPending&&communicationsAvailable){setCommunicationsLinkPending(false);setActiveTab('communications');}},[communicationsLinkPending,communicationsAvailable]);
  useEffect(()=>{if(activeTab==='communications'&&!communicationsAvailable)setActiveTab('showcase');},[activeTab,communicationsAvailable]);
  const [statsRetry, setStatsRetry] = useState(0);
  const [cvChoice, setCvChoice] = useState<'business'|'portfolio'>('portfolio');
  const [openingChoice, setOpeningChoice] = useState<'photo'|'framed'>('photo');
  const [paletteChoice, setPaletteChoice] = useState<'prestige'|'ivory'|'night'>('ivory');
  const [paletteSaving, setPaletteSaving] = useState(false);
  const [paletteFeedback, setPaletteFeedback] = useState('');
  const [presentationLoading, setPresentationLoading] = useState(false);
  const [presentationSaving, setPresentationSaving] = useState(false);
  const [presentationFeedback, setPresentationFeedback] = useState('');
  const [productTitle, setProductTitle] = useState('');
  const [boutiquePanel, setBoutiquePanel] = useState<'manage'|'create'|'sales'|null>(null);
  const [productKind, setProductKind] = useState<'product'|'gift_pack'|'gift_card'|'service'>('product');
  const [servicesActive,setServicesActive]=useState(false);
  const [productCategory, setProductCategory] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productMode, setProductMode] = useState<'quote' | 'order'>('quote');
  const [productPrice, setProductPrice] = useState('');
  const [productPhoto, setProductPhoto] = useState<File | null>(null);
  const [productPhotoInputKey, setProductPhotoInputKey] = useState(0);
  const [productBusiness, setProductBusiness] = useState('');
  const serviceChoiceAvailable=servicesActive && (productBusiness || stats[0]?.entreprise_id)===businessServicesPilotScopeId;
  const [productSaving, setProductSaving] = useState(false);
  const [productMessage, setProductMessage] = useState('');
  const [productRequests, setProductRequests] = useState<{id:string;entreprise_id:string;title:string;status:string;created_at:string}[]>([]);

  useEffect(() => {
    if (!user?.id) {
      setStats([]);
      setStatsError(false);
      return;
    }
    let cancelled = false;
    setStatsLoading(true);
    setStatsError(false);
    // The database RPC scopes all results to auth.uid(); never accept an entreprise_id from the browser.
    import('../lib/supabaseClient')
      .then(async ({ supabase }: { supabase: SupabaseClient }) => {
        let claimError: unknown = null;
        try { await claimMyMiniapps(supabase); } catch (error) { claimError = error; }
        const result = await supabase.rpc('dalil_professional_boutique_stats');
        // An unavailable claim must not interrupt an already assigned account.
        // New accounts get the existing retry state instead of a false success.
        if (claimError && !result.error && !result.data?.length) throw claimError;
        return result;
      })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) { setStatsError(true); setStats([]); return; }
        setStats(((data ?? []) as ScopedBoutiqueStats[]).filter(row=>!accountId||row.entreprise_id===accountId));
      })
      .catch(() => { if (!cancelled) { setStatsError(true); setStats([]); } })
      .finally(() => { if (!cancelled) setStatsLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id,statsRetry,accountId]);

  useEffect(() => {
    setProductRequests([]);
    if (!user?.id || stats.length === 0) return;
    const allowedIds=stats.map(row=>row.entreprise_id).filter(id=>!accountId||id===accountId);
    if (!allowedIds.length) return;
    let cancelled = false;
    import('../lib/supabaseClient').then(({supabase}) =>
      supabase.from('dalil_boutique_product_requests')
        .select('id,entreprise_id,title,status,created_at')
        .eq('user_id',user.id).in('entreprise_id',allowedIds)
        .order('created_at',{ascending:false}).limit(30)
    ).then(({data,error}) => {
      if (!cancelled && !error) setProductRequests((data ?? []).filter(row=>allowedIds.includes(row.entreprise_id)));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id, stats, accountId]);

  useEffect(() => {
    if (!clientAppMode || !user?.id || !stats[0]?.entreprise_id) return;
    let active=true;
    setPresentationLoading(true);
    setEntitlements(null);
    void import('../lib/supabaseClient').then(({supabase}) =>
      supabase.rpc('dalil_get_my_showcase_entitlements', {p_id: stats[0].entreprise_id})
    ).then(({data,error})=>{
      if (!active) return;
      if (error || !isProfessionalEntitlements(data)) {setPresentationFeedback(rightsText.unavailable);return;}
      setEntitlements(data);
      setCvChoice(data.current_model);
      setOpeningChoice(data.current_opening);
      setPaletteChoice(data.current_palette);
    }).catch(()=>{
      if (active) setPresentationFeedback(presentationUnavailable);
    }).finally(()=>{if(active)setPresentationLoading(false)});
    return ()=>{active=false};
  },[clientAppMode,user?.id,stats,rightsText.unavailable,presentationUnavailable]);

  const savePresentation = async () => {
    if (!user?.id || !stats[0]?.entreprise_id || presentationSaving || !entitlements?.models.includes(cvChoice) || !entitlements.openings.includes(openingChoice)) return;
    setPresentationSaving(true);setPresentationFeedback('');
    try {
      const {supabase} = await import('../lib/supabaseClient');
      const {data,error} = await supabase.rpc('dalil_update_my_cv_presentation',{
        p_entreprise_id:stats[0].entreprise_id,p_modele_cv:cvChoice,p_opening_style:openingChoice
      });
      if(error || data?.modele_cv !== cvChoice || data?.opening_style !== openingChoice) throw error ?? new Error('Save not confirmed');
      invalidateShowcaseRecord(stats[0].entreprise_id);
      // The account's CV return link should reflect the saved selection immediately.
      onPresentationSaved?.(cvChoice);
      setPresentationFeedback(tr("Présentation enregistrée. Le modèle choisi est maintenant le modèle principal de votre CV.", "تم حفظ العرض. أصبح النموذج المختار هو النموذج الرئيسي لصفحتك المهنية."));
    } catch {
      setPresentationFeedback(tr("Enregistrement impossible. Votre présentation actuelle est conservée.", "تعذّر الحفظ. تم الاحتفاظ بعرضك الحالي."));
    } finally {setPresentationSaving(false);}
  };

  const savePalette = async () => {
    if (!user?.id || !stats[0]?.entreprise_id || paletteSaving || !entitlements?.palettes.includes(paletteChoice)) return;
    setPaletteSaving(true);setPaletteFeedback('');
    try {
      const {supabase} = await import('../lib/supabaseClient');
      const {data,error} = await supabase.rpc('dalil_update_my_cv_palette',{
        p_entreprise_id:stats[0].entreprise_id,p_palette:paletteChoice,
      });
      if (error || data?.palette_cv !== paletteChoice) throw error ?? new Error('Save not confirmed');
      invalidateShowcaseRecord(stats[0].entreprise_id);
      setPaletteFeedback(tr("Couleur enregistrée pour le QR et les deux CV.", "تم حفظ اللون لرمز QR والنموذجين."));
    } catch {
      setPaletteFeedback(tr("Couleur non enregistrée. La présentation actuelle est conservée.", "لم يتم حفظ اللون. تم الاحتفاظ بالعرض الحالي."));
    } finally {setPaletteSaving(false);}
  };

  const submitProductProposal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.id || productSaving) return;
    const entrepriseId = productBusiness || stats[0]?.entreprise_id;
    if (!entrepriseId || !stats.some(record => record.entreprise_id === entrepriseId)) return;
    if(productKind==='service'&&!serviceChoiceAvailable){setProductMessage(tr('Module de prestations indisponible.','وحدة الخدمات غير متاحة.'));return;}
    const title = productTitle.trim();
    const category = productKind === 'gift_pack' ? 'Packs cadeaux' : productKind === 'gift_card' ? 'Cartes cadeaux' : productCategory.trim();
    const description = productDescription.trim();
    const price = Number(productPrice);
    if (!productPhoto && productKind!=='service') { setProductMessage(tr("Ajoutez une photo pour proposer un article publiable.", "أضف صورة لاقتراح منتج قابل للنشر.")); return; }
    if (productPhoto && (!['image/jpeg','image/png','image/webp'].includes(productPhoto.type) || productPhoto.size > 5 * 1024 * 1024)) {
      setProductMessage(tr("Photo refusée : utilisez JPG, PNG ou WebP, 5 Mo maximum.", "تم رفض الصورة: استخدم JPG أو PNG أو WebP بحجم لا يتجاوز 5 ميغابايت.")); return;
    }
    if (title.length < 2 || title.length > 120 || category.length > 60 || description.length > 800 ||
      ((productKind === 'gift_pack' || productKind === 'gift_card') && (description.length < 5 || productMode !== 'order')) ||
      (productMode === 'order' && (!Number.isFinite(price) || price <= 0 || price > 100000))) {
      setProductMessage(tr("Vérifiez le nom, la catégorie et le prix.", "تحقّق من الاسم والفئة والسعر.")); return;
    }
    setProductSaving(true); setProductMessage('');
    let uploadedPath = '';
    try {
      const { supabase } = await import('../lib/supabaseClient');
      if (productPhoto) {
        const ext = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const)[productPhoto.type as 'image/jpeg'|'image/png'|'image/webp'];
        uploadedPath = user.id + '/' + crypto.randomUUID() + '.' + ext;
        const { error: uploadError } = await supabase.storage.from('dalil-boutique-submissions')
          .upload(uploadedPath,productPhoto,{upsert:false,contentType:productPhoto.type});
        if (uploadError) throw uploadError;
      }
      const {data,error} = await supabase.from('dalil_boutique_product_requests')
        .insert({user_id:user.id,entreprise_id:entrepriseId,title,description,category:category || null,
          mode:productMode,price:productMode === 'quote' ? null : price,photo_path:uploadedPath || null,...(productKind==='service'?{catalogue_kind:'service'}:{})})
        .select('id,entreprise_id,title,status,created_at').single();
      if (error || !data) throw error ?? new Error('Insertion échouée');
      setProductRequests(current => [data,...current]);
      setProductTitle('');setProductCategory('');setProductDescription('');setProductPrice('');setProductPhoto(null);setProductPhotoInputKey(key => key + 1);
      setProductKind('product');
      setProductMessage(tr("Proposition enregistrée. Elle reste en attente de validation avant toute publication.", "تم تسجيل الاقتراح. سيبقى قيد الموافقة قبل النشر."));
    } catch {
      if (uploadedPath) {
        try {
          const {supabase} = await import('../lib/supabaseClient');
          await supabase.storage.from('dalil-boutique-submissions').remove([uploadedPath]);
        } catch { /* Private orphan, never visible publicly */ }
      }
      setProductMessage(tr("La proposition ou la photo n’a pas pu être enregistrée. Aucun produit n’a été publié.", "تعذّر حفظ الاقتراح أو الصورة. لم يتم نشر أي منتج."));
    } finally { setProductSaving(false); }
  };

  useEffect(() => {
    const isNewUser = localStorage.getItem(`newUser_${user?.id}`);
    if (isNewUser) {
      setShowWelcome(true);
      localStorage.removeItem(`newUser_${user?.id}`);
      setTimeout(() => setShowWelcome(false), 5000);
    }
  }, [user]);

  const openProfessionalTab = (tab: 'settings' | 'showcase' | 'boutique' | 'orders' | 'stats' | 'connect' | 'agenda' | 'communications' | 'loyalty' | null) => {
    setConnectLinkPending(false);
    setAgendaLinkPending(false);
    setCommunicationsLinkPending(false);
    setActiveTab(tab);
    // In the dedicated client app, the selected panel expands directly below
    // its card (Lienora-style accordion). Keep the current scroll position.
    // The full dashboard keeps its existing content-focus behavior.
    if (!clientAppMode && tab !== null) {
      window.requestAnimationFrame(() => {
        document.getElementById('professional-tab-content')?.scrollIntoView({
          behavior: 'smooth', block: 'start',
        });
      });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    if (onNavigate) onNavigate('home');
    else navigate('/');
  };

  if (loading) return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#fbf8f0] p-8 text-center" role="status">{tr("Vérification de votre session…", "جارٍ التحقق من جلستك…")}</main>;
  if (!user) return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#fbf8f0] p-8"><section className="mx-auto max-w-md rounded-2xl border border-[#dac59b] bg-white p-6 text-center"><ShieldCheck className="mx-auto mb-3 text-[#8f2530]" /><h1 className="text-xl font-semibold text-[#62212a]">{tr("Espace professionnel", "المساحة المهنية")}</h1><p className="my-4 text-sm text-gray-700">{tr("Connectez-vous pour accéder à votre espace privé.", "سجّل الدخول للوصول إلى مساحتك الخاصة.")}</p><a className="inline-block rounded-full bg-[#8f2530] px-5 py-3 text-sm font-semibold text-white" href="/connexion">{tr("Se connecter", "تسجيل الدخول")}</a></section></main>;

  const professionalTabContent = (
<div id="professional-tab-content" className="min-w-0 flex-1 scroll-mt-24">
            <div className={clientAppMode ? "rounded-2xl border-[1.5px] border-[#d9c18d] bg-[#fffdfb] p-4 shadow-[0_8px_24px_rgba(74,38,43,0.07)] sm:p-6" : "rounded-2xl border border-[#e8d9bd] bg-white p-4 shadow-sm sm:p-6"}>
              {loyaltyAvailable && activeTab==='loyalty' && user && accountId && <DalilLoyaltyPilot key={user.id+':'+accountId} scopeId={accountId} language={ar?'ar':language==='en'?'en':'fr'} openOnMount/>}
              {agendaAvailable && activeTab==='agenda' && user && agendaScope && <BusinessAgendaAccount key={user.id+':'+agendaScope} ownerId={user.id} scopeId={agendaScope} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'}/>}
              {agendaAccess.eligible && !agendaAvailable && activeTab==='agenda' && <BusinessAgendaAccessStatus checking={agendaAccess.checking} retry={agendaAccess.retry} language={ar?'ar':language==='en'?'en':'fr'}/>}
              {communicationsAvailable && activeTab==='communications' && user && pilotScope && <BusinessCommunicationsAccount key={user.id+':'+pilotScope} brand="Dalil Tounes" ownerId={user.id} scopeId={pilotScope} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'} onOpenContacts={()=>openProfessionalTab('connect')} onOpenAgenda={agendaAccess.eligible&&agendaScope===pilotScope?()=>openProfessionalTab('agenda'):undefined}/>}
              {connectAvailable && activeTab==='connect' && <section>
                {statsLoading ? <p role="status">{tr("Vérification de vos établissements…","جارٍ التحقق من مؤسساتك…")}</p> : statsError || !stats.length ? <p role="status">{tr("Aucun établissement autorisé disponible.","لا توجد مؤسسة مصرح بها.")}</p> : stats.filter(row=>row.entreprise_id===pilotScope).map(row=><BusinessConnectAccount key={user.id+':'+row.entreprise_id} brand="Dalil Tounes" ownerId={user.id} scopeId={row.entreprise_id} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'}/>)}
              </section>}
              {(['showcase', 'boutique', 'stats'] as const).includes(activeTab as 'showcase' | 'boutique' | 'stats') && (
                <section aria-live="polite">
                  <div className="mb-4 flex items-center gap-3">
                    {activeTab === 'showcase' ? <Store className="text-[#8f2530]" /> : activeTab === 'boutique' ? <Package className="text-[#8f2530]" /> : <BarChart3 className="text-[#8f2530]" />}
                    <h2 className="text-xl font-semibold text-[#62212a]">{activeTab === 'showcase' ? tr("Ma vitrine", "واجهتي المهنية") : activeTab === 'boutique' ? tr("Ma boutique", "متجري") : tr("Mes statistiques", "إحصاءاتي")}</h2>
                  </div>
                  {statsLoading ? <p role="status" className="text-sm text-gray-700">{tr("Vérification des droits et chargement…", "جارٍ التحقق من الصلاحيات والتحميل…")}</p>
                    : statsError ? <div role="alert" className="rounded-xl border border-[#dfcda8] bg-[#fbf8f0] p-4 text-sm">
                        <p>{tr("Informations temporairement indisponibles. Votre compte professionnel reste accessible.", "المعلومات غير متاحة مؤقتًا. لا يزال حسابك المهني متاحًا.")}</p>
                        <button type="button" onClick={()=>setStatsRetry(n=>n+1)} className="mt-3 min-h-11 rounded-xl border border-[#d8c394] bg-white px-4 py-2 font-semibold text-[#62212a]">{tr("Réessayer dans mon compte", "إعادة المحاولة في حسابي")}</button>
                      </div>
                    : stats.length === 0 ? <div className="rounded-xl border border-[#dfcda8] bg-[#fbf8f0] p-5">
                      <p className="font-semibold text-[#62212a]">{tr("Établissement non encore associé à votre compte", "المؤسسة غير مرتبطة بحسابك بعد")}</p>
                      <p className="mt-2 text-sm leading-6 text-gray-700">{tr("Pour protéger les données professionnelles, Dalil Tounes doit vérifier votre établissement avant de vous donner accès à sa vitrine, sa boutique et ses statistiques.", "لحماية البيانات المهنية، يتحقق دليل تونس من مؤسستك قبل منحك حق الوصول إلى واجهتها ومتجرها وإحصاءاتها.")}</p>
                    </div>
                    : <div className="space-y-4">{stats.map((record) => <div key={record.entreprise_id} className="rounded-xl border border-[#dfcda8] bg-[#fbf8f0] p-4 sm:p-5">
                      <p className="mb-3 break-all text-xs text-[#684d47]">{clientAppMode ? tr("Établissement vérifié", "مؤسسة موثّقة") : tr("Établissement vérifié : ", "مؤسسة موثّقة: ") + record.entreprise_id}</p>
                      {activeTab === 'stats' ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {([
                          [tr("Abonnements nouveautés", "اشتراكات التحديثات"), record.push_subscriptions],
                          [tr("Produits publiés", "المنتجات المنشورة"), record.published_products],
                          [tr("Produits en attente", "المنتجات قيد المراجعة"), record.draft_products],
                          [tr("Visites", "الزيارات"), null],
                          [tr("Demandes reçues", "الطلبات الواردة"), null],
                        ] as const).map(([label, value]) => <div key={label} className="rounded-xl border border-[#e7d7b8] bg-white p-3">
                          <p className="min-h-9 text-xs text-gray-600">{label}</p>
                          <strong className="text-2xl text-[#8f2530]">{value ?? '—'}</strong>
                        </div>)}
                      </div> : activeTab === 'boutique'
                        ? <p className="text-sm leading-6 text-gray-700">{tr("Votre Boutique est identifiée. Proposez un produit dans le formulaire sécurisé ci-dessous ; aucune publication n'est automatique.", "تم التحقق من متجرك. اقترح منتجًا عبر النموذج الآمن أدناه؛ لا يتم النشر تلقائيًا.")}</p>
                        : <p className="text-sm leading-6 text-gray-700">{tr("Votre établissement est identifié. Les modifications de vitrine seront activées après validation et modération.", "تم التحقق من مؤسستك. تُفعّل تعديلات الواجهة بعد الموافقة والمراجعة.")}</p>}
                    </div>)}</div>}
                  {activeTab==='showcase' && !statsLoading && !statsError && stats.map(row=><div key={row.entreprise_id}>
                    {stats.length>1&&<p>{tr("Établissement", "المؤسسة")} {row.entreprise_id}</p>}
                    <button type="button" className="mb-3 text-sm underline text-[#62212a]" onClick={()=>openProfessionalTab('settings')}>{tr("Modifier les coordonnées et horaires dans Mes paramètres", "تعديل المعلومات وساعات العمل في الإعدادات")}</button>
                    <OwnerProfileEditor id={row.entreprise_id} section="presentation"/>
                    <OwnerShowcaseMedia id={row.entreprise_id} field="logo_url"/>
                    <OwnerShowcaseMedia id={row.entreprise_id} field="image_url"/>
                    <a className="mt-3 inline-block underline" href={'https://app.dalil-tounes.com/'+encodeURIComponent(row.entreprise_id)+'/cv'}>{tr("Prévisualiser ma mini-appli", "معاينة تطبيقي المصغّر")}</a>
                  </div>)}
                  {activeTab === 'showcase' && clientAppMode && stats.length > 0 && !statsLoading && !statsError && <div className="mt-4 rounded-xl border border-[#dfcda8] bg-white p-4">
                    <h3 className="font-semibold text-[#62212a]">{tr("Présentation de ma vitrine", "عرض واجهتي المهنية")}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-gray-600">{entitlements ? entitlements.confirmation_required ? rightsText.unconfirmed : rightsText[entitlements.plan === 'unconfirmed' ? 'legacy' : entitlements.plan] : rightsText.loading}</p>
                    {entitlements && <p className="mt-1 text-xs text-gray-600">{entitlements.models.length === 1 ? rightsText.single : rightsText.choices}</p>}
                    {presentationLoading ? <p role="status" className="mt-3 text-xs">{tr("Chargement…", "جارٍ التحميل…")}</p> : <>
                    <fieldset className="mt-4">
                      <legend className="mb-2 text-sm font-semibold text-[#513b37]">{tr("Modèle de CV", "نموذج الصفحة المهنية")}</legend>
                      <div className="grid grid-cols-2 gap-2">
                        {(['portfolio','business'] as const).map(model=><button key={model} type="button" disabled={!entitlements?.models.includes(model)} onClick={()=>{setCvChoice(model);setPresentationFeedback('')}}
                          aria-pressed={cvChoice===model} className={`disabled:opacity-40 disabled:cursor-not-allowed min-h-11 rounded-xl border px-2 py-2 text-sm font-semibold ${cvChoice===model?'border-[#a88446] bg-[#fbf1df] text-[#62212a]':'border-[#dfcda8] bg-white text-gray-700'}`}>
                          {model==='portfolio'?'CV Portfolio':'CV Business'}
                        </button>)}
                      </div>
                    </fieldset>
                    <fieldset className="mt-4">
                      <legend className="mb-2 text-sm font-semibold text-[#513b37]">{tr("Couleur commune — QR et CV", "اللون الموحّد لرمز QR والصفحة المهنية")}</legend>
                      <div className="grid grid-cols-3 gap-2">
                        {([
                          ['prestige',tr("Vert Prestige", "أخضر فاخر"),'#032D21','#fffdf7'],
                          ['ivory',tr("Ivoire & Or", "عاجي وذهبي"),'#FFF8E7','#3B3126'],
                          ['night',tr("Bleu Nuit", "أزرق ليلي"),'#10243A','#F8F1E4'],
                        ] as const).map(([id,label,bg,fg])=><button key={id} type="button" disabled={!entitlements?.palettes.includes(id)}
                          onClick={()=>{setPaletteChoice(id);setPaletteFeedback('')}}
                          aria-pressed={paletteChoice===id}
                          className={`disabled:opacity-40 disabled:cursor-not-allowed min-h-12 rounded-xl border-2 px-2 py-2 text-xs font-semibold ${paletteChoice===id?'border-[#B3871F] ring-2 ring-[#B3871F]/35':'border-[#d7c7ab]'}`}
                          style={{backgroundColor:bg,color:fg}}>{label}</button>)}
                      </div>
                      <button type="button" onClick={()=>void savePalette()} disabled={paletteSaving || !entitlements?.palettes.includes(paletteChoice)}
                        className="mt-3 min-h-11 w-full rounded-xl border border-[#d8c394] bg-[#fbf1df] px-3 py-2 text-sm font-semibold text-[#62212a] disabled:opacity-50">
                        {paletteSaving?tr("Enregistrement…", "جارٍ الحفظ…"):tr("Appliquer cette couleur au QR et au CV", "تطبيق هذا اللون على رمز QR والصفحة المهنية")}
                      </button>
                      {paletteFeedback && <p role="status" className="mt-2 text-sm text-[#62212a]">{paletteFeedback}</p>}
                    </fieldset>
                    <fieldset className="mt-4">
                      <legend className="mb-2 text-sm font-semibold text-[#513b37]">{tr("Présentation du logo à l'ouverture", "عرض الشعار عند الفتح")}</legend>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" disabled={!entitlements?.openings.includes('photo')} onClick={()=>{setOpeningChoice('photo');setPresentationFeedback('')}} aria-pressed={openingChoice==='photo'}
                          className={`disabled:opacity-40 disabled:cursor-not-allowed min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold ${openingChoice==='photo'?'border-[#a88446] bg-[#fbf1df] text-[#62212a]':'border-[#dfcda8] bg-white text-gray-700'}`}>
                          {tr("A — Photo + logo", "A — صورة وشعار")}
                        </button>
                        <button type="button" disabled={!entitlements?.openings.includes('framed')} onClick={()=>{setOpeningChoice('framed');setPresentationFeedback('')}} aria-pressed={openingChoice==='framed'}
                          className={`disabled:opacity-40 disabled:cursor-not-allowed min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold ${openingChoice==='framed'?'border-[#a88446] bg-[#fbf1df] text-[#62212a]':'border-[#dfcda8] bg-white text-gray-700'}`}>
                          {tr("B — Logo encadré", "B — شعار بإطار")}
                        </button>
                      </div>
                    </fieldset>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <a href={`/${encodeURIComponent(window.location.pathname.split('/')[1])}/cv?preview-model=${cvChoice}&palette=${paletteChoice}&skip-opening=1`}
                        className="inline-flex min-h-10 items-center rounded-xl border border-[#d8c394] px-3 py-2 text-xs font-semibold text-[#573e36]">{tr("Voir le CV", "عرض الصفحة المهنية")}</a>
                      <a href={`/${encodeURIComponent(window.location.pathname.split('/')[1])}?opening-preview=1&opening-style=${openingChoice}`}
                        className="inline-flex min-h-10 items-center rounded-xl border border-[#d8c394] px-3 py-2 text-xs font-semibold text-[#573e36]">{tr("Voir l'ouverture", "معاينة شاشة الفتح")} {openingChoice==='photo'?'A':'B'}</a>
                    </div>
                    <button type="button" onClick={()=>void savePresentation()} disabled={presentationSaving || !entitlements?.models.includes(cvChoice) || !entitlements?.openings.includes(openingChoice)}
                      className="mt-4 min-h-11 w-full rounded-xl bg-[#8f2530] px-4 py-2 font-semibold text-white disabled:opacity-50">
                      {presentationSaving?tr("Enregistrement…", "جارٍ الحفظ…"):tr("Enregistrer mes choix", "حفظ اختياراتي")}
                    </button>
                    {presentationFeedback && <p role="status" className="mt-2 text-sm text-[#62212a]">{presentationFeedback}</p>}
                    </>}
                  </div>}
                  {activeTab === 'boutique' && stats.length > 0 && !statsLoading && !statsError && <>
                    {user && stats.filter(row=>row.entreprise_id===businessServicesPilotScopeId && (!accountId||row.entreprise_id===accountId)).map(row=><BusinessServicesSettings key={user.id+':'+row.entreprise_id} ownerId={user.id} scopeId={row.entreprise_id} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'} onAddService={()=>{setProductBusiness(row.entreprise_id);setProductKind('service');setProductMode('quote');setProductMessage('');setBoutiquePanel('create');}} onChange={enabled=>{setServicesActive(enabled);invalidateShowcaseRecord(row.entreprise_id);}}/>)}
                    <div className="mt-5 grid grid-cols-2 gap-2" aria-label={tr("Gestion de la boutique", "إدارة المتجر")}>
                      <button type="button" aria-expanded={boutiquePanel==='manage'}
                        onClick={()=>setBoutiquePanel(current=>current==='manage'?null:'manage')}
                        className="min-h-11 rounded-xl border border-[#dfcda8] bg-white px-3 py-2 text-sm font-semibold text-[#62212a]">
                        {boutiquePanel==='manage'?tr("− Fermer", "− إغلاق"):tr("＋ Gérer mes articles", "＋ إدارة منتجاتي")}
                      </button>
                      <button type="button" aria-expanded={boutiquePanel==='create'}
                        onClick={()=>setBoutiquePanel(current=>current==='create'?null:'create')}
                        className="min-h-11 rounded-xl border border-[#dfcda8] bg-white px-3 py-2 text-sm font-semibold text-[#62212a]">
                        {boutiquePanel==='create'?tr("− Fermer", "− إغلاق"):tr("＋ Ajouter un article", "＋ إضافة منتج")}
                      </button>
                      <button type="button" aria-expanded={boutiquePanel==='sales'}
                        onClick={()=>setBoutiquePanel(current=>current==='sales'?null:'sales')}
                        className="col-span-2 min-h-11 rounded-xl border border-[#c6ad79] bg-[#fbf1df] px-3 py-2 text-sm font-semibold text-[#62212a]">
                        {boutiquePanel==='sales'?tr("− Fermer Ventes & Fidélité", "− إغلاق المبيعات والولاء"):tr("＋ Ventes & Fidélité", "＋ المبيعات والولاء")}
                      </button>
                      <button type="button" onClick={() => openProfessionalTab('orders')} className="col-span-2 min-h-11 rounded-xl border border-[#c6ad79] bg-white px-3 py-2 text-sm font-semibold text-[#292725]">{tr("Voir mes commandes et devis", "عرض طلباتي وعروض الأسعار")}</button>
                    </div>
                    {boutiquePanel==='manage' && user &&
                      <BoutiqueProductManagement entrepriseIds={stats.map(record => record.entreprise_id)} userId={user.id} />}
                    {boutiquePanel==='sales' && <>
                      <SalesLoyaltyManagement entrepriseIds={stats.map(record => record.entreprise_id)} />
                      <p className="mt-3 text-xs leading-5 text-gray-600">{tr("Ventes & Fidélité conserve les fonctions historiques. Ouvrez Ma fidélisation depuis le bouton principal pour accéder au module séparé.", "تحتفظ المبيعات والولاء بالوظائف التاريخية. افتح برنامجي للولاء من الزر الرئيسي للوصول إلى الوحدة المنفصلة.")}</p>
                    </>}
                  </>}
                  {activeTab === 'boutique' && boutiquePanel==='create' && stats.length > 0 && !statsLoading && !statsError && <div className="mt-3 rounded-xl border border-[#dfcda8] bg-white p-4 sm:p-5">
                    <h3 className="mb-2 font-semibold text-[#62212a]">{tr("Proposer un produit, un pack ou une carte cadeau", "اقتراح منتج أو حزمة هدايا أو بطاقة هدية")}</h3>
                    <p className="mb-4 text-sm text-gray-600">{tr("Même formulaire et même Boutique : le commerçant fixe librement son prix. Les nouveaux articles sont validés avant publication.", "نفس النموذج والمتجر: يحدد التاجر سعره بحرية. تتم مراجعة المنتجات الجديدة قبل نشرها.")}</p>
                    <form onSubmit={submitProductProposal} className="grid gap-3">
                      <fieldset className="grid gap-2">
                        <legend className="mb-1 text-sm font-semibold text-[#62212a]">{tr("Je propose", "أقترح")}</legend>
                        <div className="grid grid-cols-3 gap-2">
                          {([['product',tr("Produit", "منتج")],['gift_pack',tr("Pack cadeau", "حزمة هدايا")],['gift_card',tr("Carte cadeau", "بطاقة هدية")],['service',tr("Prestation", "خدمة")]] as const).filter(([value])=>value!=='service'||serviceChoiceAvailable).map(([value,label])=>
                            <button key={value} type="button" aria-pressed={productKind===value}
                              onClick={()=>{setProductKind(value);setProductMessage('');setProductMode(value==='service'?'quote':'order');}}
                              className={`min-h-11 rounded-xl border px-2 py-2 text-sm ${productKind===value?'border-[#b28b43] bg-[#fbf1df] font-semibold text-[#62212a]':'border-[#dfcda8] bg-white text-gray-700'}`}>
                              {label}
                            </button>)}
                        </div>
                      </fieldset>
                      {stats.length > 1 && <label className="grid gap-1 text-sm">{tr("Établissement", "المؤسسة")}
                        <select className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productBusiness || stats[0].entreprise_id} onChange={e => {setProductBusiness(e.target.value);if(productKind==='service')setProductKind('product');}}>
                          {stats.map(record => <option key={record.entreprise_id} value={record.entreprise_id}>{record.entreprise_id}</option>)}
                        </select>
                      </label>}
                      <label className="grid gap-1 text-sm">{productKind==='gift_pack'?tr("Nom du pack cadeau", "اسم حزمة الهدايا"):productKind==='gift_card'?tr("Nom de la carte cadeau", "اسم بطاقة الهدية"):productKind==='service'?tr("Nom de la prestation", "اسم الخدمة"):tr("Nom du produit", "اسم المنتج")}
                        <input required minLength={2} maxLength={120} className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productTitle} onChange={e => setProductTitle(e.target.value)} placeholder={productKind==='gift_pack'?tr("Ex. Coffret gourmand", "مثال: صندوق حلويات"):productKind==='gift_card'?tr("Ex. Carte cadeau 50 DT", "مثال: بطاقة هدية بـ50 د.ت"):tr("Ex. Plateaux traiteur", "مثال: أطباق ضيافة")} />
                      </label>
                      {(productKind==='product'||productKind==='service') && <label className="grid gap-1 text-sm">{tr("Catégorie (facultative)", "الفئة (اختيارية)")}
                        <input maxLength={60} className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productCategory} onChange={e => setProductCategory(e.target.value)} placeholder={tr("Ex. Traiteur, Desserts, Créations", "مثال: ضيافة، حلويات، إبداعات")} />
                      </label>}
                      {(productKind==='product'||productKind==='service') && <label className="grid gap-1 text-sm">{tr("Type de demande", "نوع الطلب")}
                        <select className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productMode} onChange={e => setProductMode(e.target.value as 'quote'|'order')}>
                          <option value="quote">{tr("Sur devis", "حسب عرض السعر")}</option><option value="order">{tr("Commande avec prix indicatif", "طلب بسعر تقديري")}</option>
                        </select>
                      </label>}
                      {(productMode === 'order' || productKind==='gift_pack' || productKind==='gift_card') && <label className="grid gap-1 text-sm">{productKind==='gift_pack'?tr("Prix du pack en TND", "سعر الحزمة بالدينار التونسي"):productKind==='gift_card'?tr("Montant de la carte en DT", "قيمة البطاقة بالدينار"):tr("Prix en TND", "السعر بالدينار التونسي")}
                        <input required type="number" min="0.01" max="100000" step="0.01" className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productPrice} onChange={e => setProductPrice(e.target.value)} />
                      </label>}
                      <label className="grid gap-1 text-sm">{productKind==='gift_pack'?tr("Contenu du pack", "محتوى الحزمة"):productKind==='gift_card'?tr("Conditions de la carte cadeau", "شروط بطاقة الهدية"):tr("Description", "الوصف")}
                        <textarea rows={3} required={productKind==='gift_pack'||productKind==='gift_card'} minLength={productKind==='gift_pack'||productKind==='gift_card'?5:undefined} maxLength={800} className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" value={productDescription} onChange={e => setProductDescription(e.target.value)} placeholder={productKind==='gift_pack'?tr("Ex. Pâtisseries, dattes et chocolats ; préciser les quantités.", "مثال: حلويات وتمور وشوكولاتة؛ حدّد الكميات."):productKind==='gift_card'?tr("Ex. Valable sur les prestations. Carte activée après vérification du paiement.", "مثال: صالحة للخدمات. تُفعّل البطاقة بعد التحقق من الدفع."):''} />
                      </label>
                      <label className="grid gap-1 text-sm">{productKind==='service'?tr("Photo facultative (JPG, PNG ou WebP, 5 Mo max.)", "الصورة اختيارية (JPG أو PNG أو WebP، بحد أقصى 5 ميغابايت)."):tr("Photo requise pour publication (JPG, PNG ou WebP, 5 Mo max.)", "الصورة مطلوبة للنشر (JPG أو PNG أو WebP، بحد أقصى 5 ميغابايت).")}
                        <input required={productKind!=='service'} key={productPhotoInputKey} type="file" accept="image/jpeg,image/png,image/webp" className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" onChange={event => setProductPhoto(event.target.files?.[0] ?? null)} />
                      </label>
                      <button disabled={productSaving} className="rounded-xl bg-[#8f2530] p-3 font-semibold text-white disabled:opacity-50" type="submit">{productSaving ? tr("Envoi…", "جارٍ الإرسال…") : tr("Soumettre à validation", "إرسال للمراجعة")}</button>
                      {productMessage && <p role="status" className="text-sm text-[#62212a]">{productMessage}</p>}
                    </form>
                    {productRequests.some(request=>stats.some(row=>row.entreprise_id===request.entreprise_id)&&(!accountId||request.entreprise_id===accountId)) && <div className="mt-5 border-t border-[#dfcda8] pt-4">
                      <h4 className="mb-2 font-semibold text-[#62212a]">{tr("Mes propositions récentes", "اقتراحاتي الأخيرة")}</h4>
                      <ul className="space-y-2">{productRequests.filter(request=>stats.some(row=>row.entreprise_id===request.entreprise_id)&&(!accountId||request.entreprise_id===accountId)).map(request => <li key={request.id} className="flex justify-between gap-3 rounded-lg bg-[#fbf8f0] p-3 text-sm">
                        <span className="break-words">{request.title}</span><span className="shrink-0 text-[#62212a]">{request.status === 'pending' ? tr("En attente", "قيد الانتظار") : request.status === 'approved' ? tr("Validée", "تمت الموافقة") : tr("Refusée", "مرفوضة")}</span>
                      </li>)}</ul>
                    </div>}
                  </div>}
                  {activeTab === 'stats' && <p className="mt-3 text-xs text-gray-600">{tr("Un abonnement représente un appareil ou navigateur, pas nécessairement une personne. Les visites et demandes non suivies affichent « — ».", "يمثل الاشتراك جهازًا أو متصفحًا وليس بالضرورة شخصًا. تظهر علامة « — » للزيارات والطلبات غير المتتبعة.")}</p>}

                </section>
              )}
              {activeTab === 'orders' && (
                <section aria-live="polite">
                  {statsLoading ? <p role="status" className="text-sm text-gray-600">{tr("Vérification des droits d’accès…", "جارٍ التحقق من صلاحيات الدخول…")}</p>
                    : statsError ? <div role="alert" className="rounded-xl bg-[#fff7e8] p-4 text-sm">{tr("Vérification des établissements momentanément indisponible.", "التحقق من المؤسسات غير متاح مؤقتًا.")}
                        <button type="button" onClick={()=>setStatsRetry(n=>n+1)} className="ml-2 underline">{tr("Réessayer", "إعادة المحاولة")}</button>
                      </div>
                    : stats.length===0 ? <p className="rounded-xl bg-[#fbf8f0] p-4 text-sm text-[#684d47]">{tr("Aucun établissement encore associé à ce compte. L’accès aux commandes nécessite une attribution vérifiée.", "لا توجد مؤسسة مرتبطة بهذا الحساب بعد. يتطلب الوصول إلى الطلبات إثبات الارتباط بالمؤسسة.")}</p>
                    : <div className="space-y-4">
                        {stats.map(record => <BoutiqueMerchantOrderAlerts key={record.entreprise_id} profileId={record.entreprise_id}/>)}
                        {user && pilotScope && import.meta.env.VITE_BUSINESS_BILLING_HOSTED_PREVIEW==='true' && previewAllowed({flag:import.meta.env.VITE_BUSINESS_BILLING_PREVIEW,existingOwnerVerified:connectAvailable===true,individualAccount:clientAppMode===true,correctPilot:accountId===pilotScope&&pilotScope===businessConnectPilotScopeId,allowedMarket:billingPilotHostAllowed('tn',window.location.hostname)}) && <HostedBillingPilot key={user.id+':'+pilotScope} brand="tn" locale={ar?'ar':language==='en'?'en':'fr'} profileId={pilotScope} ownerId={user.id} getClient={getConnectClient} enabled={true}/>}
                        <BoutiqueCustomerOrders entrepriseIds={stats.map(record=>record.entreprise_id)} />
                      </div>}
                </section>
              )}
              {activeTab === 'settings' && (
                <section>
                  <h2 className="mb-4 text-xl font-semibold text-[#62212a]">{tr("Mes paramètres", "إعدادات مؤسستي")}</h2>
                  {statsLoading?<p role="status">{tr("Vérification des accès…","جارٍ التحقق من الصلاحيات…")}</p>:statsError?<div role="alert">{tr("Accès momentanément indisponible.","الصلاحيات غير متاحة مؤقتًا.")}<button type="button" className="ml-2 underline" onClick={()=>setStatsRetry(n=>n+1)}>{tr("Réessayer","إعادة المحاولة")}</button></div>:accountId&&stats.some(row=>row.entreprise_id===accountId)?<>
                    <OwnerProfileEditor key={user.id+':'+accountId} id={accountId} section="infos"/>
                    <div className="mt-4 rounded-xl border border-[#e8d9bd] p-3">
                      <h3 className="font-semibold text-[#62212a]">{tr("Ma formule","باقتي")}</h3>
                      <p className="mt-2 text-sm text-gray-700">{entitlements?entitlements.confirmation_required?rightsText.unconfirmed:rightsText[entitlements.plan==='unconfirmed'?'legacy':entitlements.plan]:rightsText.loading}</p>
                      <button type="button" className="mt-2 underline text-sm" onClick={()=>openProfessionalTab('showcase')}>{tr("Apparence de ma vitrine","مظهر واجهتي")}</button>
                    </div>
                  </>:<p>{tr("Aucun établissement autorisé disponible.","لا توجد مؤسسة مصرح بها.")}</p>}
                  <a className="mt-4 block text-sm underline" href="https://dalil-tounes.com/dashboard/entreprise">{tr("Retour à mon compte personnel","العودة إلى حسابي الشخصي")}</a>
                </section>
              )}
            </div>
          </div>
  );


  return (
    <div dir={ar ? 'rtl' : 'ltr'} className={clientAppMode ? 'min-h-dvh bg-[#fbf8f0] text-[#4f3a39]' : 'min-h-screen bg-[#fbf8f0]'}>
      {showWelcome && (
        <div className="fixed top-4 right-4 z-50 bg-[#8f2530] text-white px-6 py-4 rounded-lg shadow-2xl animate-slide-in-right">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center">
              <span className="text-2xl">🎉</span>
            </div>
            <div>
              <div className="font-bold text-lg">{tr("Bienvenue sur Dalil Tounes !", "مرحبًا بك في دليل تونس!")}</div>
              <div className="text-sm text-white/80">{tr("Votre compte entreprise a été créé avec succès", "تم إنشاء حساب مؤسستك بنجاح")}</div>
            </div>
          </div>
        </div>
      )}

      <div className={clientAppMode ? "rounded-b-[24px] border-b border-[#c9a15a] bg-gradient-to-br from-[#4a1f2a] via-[#672d3b] to-[#3d1b27] shadow-[0_8px_24px_rgba(62,28,38,0.18)]" : "border-b border-[#e8d9bd] bg-white shadow-sm"}>
        <div className={clientAppMode ? 'mx-auto max-w-3xl px-4 py-4 sm:py-5' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4'}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className={clientAppMode ? "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#d5b879] bg-white/10 text-[#f1d9a8] shadow-inner" : "flex h-12 w-12 items-center justify-center rounded-full bg-[#fbf1df]"}>
                <Building2 className={clientAppMode ? "h-6 w-6 text-[#f1d9a8]" : "h-6 w-6 text-[#8f2530]"} />
              </div>
              <div className="min-w-0">
                {clientAppMode && <p className={`mb-1 text-[9px] font-extrabold ${ar ? "tracking-normal" : "uppercase tracking-[0.24em]"} text-[#e7c98f]`}>{language === "en" ? "DALIL TOUNES" : "DALIL TOUNES"}</p>}
                <h1 className={clientAppMode ? "font-serif text-xl font-semibold leading-tight text-[#fff8ed] sm:text-2xl" : "text-xl font-bold text-gray-900"}>
                  {tr("Mon espace professionnel", "مساحتي المهنية")}
                </h1>
                <a className={clientAppMode ? "mt-1 inline-block text-xs text-[#f0dfc9] underline decoration-[#c9a15a]/70 underline-offset-4 sm:text-sm" : "text-sm text-gray-500 underline"} href="https://dalil-tounes.com/dashboard/entreprise">{tr("Mon compte personnel et mes établissements","حسابي الشخصي ومؤسساتي")}</a>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className={clientAppMode ? "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-[#c9a15a] bg-white/5 px-3 py-2 text-xs font-semibold text-[#fff4e6] transition-colors hover:bg-white/10 sm:px-4 sm:text-sm" : "flex items-center gap-2 px-4 py-2 text-gray-700 hover:text-red-600 transition-colors"}
            >
              <LogOut className="w-5 h-5" />
              <span>{tr("Déconnexion", "تسجيل الخروج")}</span>
            </button>
          </div>
        </div>
      </div>

      {clientAppMode && (
        <section className="mx-auto mt-4 flex max-w-3xl items-center gap-3 rounded-2xl border-[1.5px] border-[#dec895] bg-gradient-to-r from-[#fffaf6] via-[#fffdf9] to-[#f7ece8] px-4 py-4 shadow-sm sm:mt-5 sm:gap-4 sm:px-5" aria-label={language === "en" ? "Professional workspace introduction" : ar ? "مقدمة المساحة المهنية" : "Présentation de l’espace professionnel"}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e2c59b] bg-[#f6e8e2] text-[#8b3c4a]">
            <Store className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-[9px] font-extrabold text-[#9a754c] ${ar ? "tracking-normal" : "uppercase tracking-[0.18em]"}`}>{language === "en" ? "YOUR PROFESSIONAL SPACE" : ar ? "مساحتك المهنية" : "VOTRE ESPACE PROFESSIONNEL"}</p>
            <h2 className="mt-1 font-serif text-[17px] font-semibold leading-tight text-[#62212a]">{language === "en" ? "Your business, all in one place" : ar ? "نشاطك وأدواتك في مكان واحد" : "Votre activité, réunie au même endroit"}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#806c68]">{language === "en" ? "Manage your storefront, shop and customer relationships from your private space." : ar ? "أدر واجهتك ومتجرك وعلاقاتك مع العملاء من مساحتك الخاصة." : "Retrouvez votre vitrine, votre boutique et vos outils de gestion dans un espace privé."}</p>
          </div>
          <div className="hidden shrink-0 flex-col items-center gap-1 border-s border-[#e5d1c1] ps-4 text-[#9b7144] sm:flex">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span className="text-[9px] font-bold tracking-wider">{language === "en" ? "PRIVATE" : ar ? "خاص" : "PRIVÉ"}</span>
          </div>
        </section>
      )}

      <div className={clientAppMode ? 'mx-auto max-w-3xl px-4 py-4 pb-8 sm:py-5' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8'}>
        {!clientAppMode && <p className="mb-5 max-w-2xl text-sm text-[#684d47]">{tr("Retrouvez vos services professionnels dans un seul espace. L’accès aux informations d’une fiche nécessite une attribution vérifiée.", "جميع خدماتك المهنية في مكان واحد. يتطلّب الوصول إلى بيانات المؤسسة إثبات الارتباط بها.")}</p>}
        <div className={clientAppMode ? 'flex flex-col gap-4' : 'flex flex-col gap-5 lg:flex-row'}>
          <div className={clientAppMode ? 'w-full' : 'w-full flex-shrink-0 lg:w-60'}>
            <nav className={clientAppMode ? "grid grid-cols-1 gap-3 border-0 bg-transparent p-0 shadow-none" : "grid grid-cols-2 gap-2 rounded-2xl border border-[#e8d9bd] bg-white p-3 shadow-sm sm:grid-cols-3 lg:flex lg:flex-col"} aria-label={tr("Rubriques professionnelles", "الأقسام المهنية")}>
              {(['digital','commercial','development','management'] as const).map(group=>{
                const tabs=([
                { id: 'showcase', group: 'digital', label: tr("Ma vitrine", "واجهتي المهنية"), description: language === 'en' ? "Models, photos and presentation" : tr("Modèles, photos et présentation", "النماذج والصور والعرض"), Icon: Store },
                { id: 'boutique', group: 'digital', label: tr("Ma boutique", "متجري"), description: language === 'en' ? "Products, catalogue and services" : tr("Produits, catalogue et prestations", "المنتجات والكتالوج والخدمات"), Icon: Package },
                { id: 'orders', group: 'commercial', label: tr("Commandes & devis", "الطلبات وعروض الأسعار"), description: language === 'en' ? "Orders, quotes and follow-up" : tr("Commandes reçues, devis et suivi", "الطلبات المستلمة وعروض الأسعار والمتابعة"), Icon: ClipboardList },
                { id: 'stats', group: 'management', label: tr("Mes statistiques", "إحصاءاتي"), description: language === 'en' ? "Activity and available indicators" : tr("Activité et indicateurs disponibles", "النشاط والمؤشرات المتاحة"), Icon: BarChart3 },
                { id: 'settings', group: 'management', label: tr("Mes paramètres", "إعدادات مؤسستي"), description: language === 'en' ? "Contact details, hours and information" : tr("Coordonnées, horaires et informations", "بيانات الاتصال وساعات العمل والمعلومات"), Icon: Settings },
                { id: 'connect', group: 'commercial', label: tr("Mes contacts", "جهات اتصالي"), description: language === 'en' ? "Clients, prospects and partners" : tr("Clients, prospects et partenaires", "العملاء والعملاء المحتملون والشركاء"), Icon: Users },
                { id: 'loyalty', group: 'development', label: language==='en'?'My loyalty':tr("Ma fidélisation", "برنامج الولاء"), description: language === 'en' ? "Customer cards and rewards" : tr("Cartes et avantages clients", "بطاقات ومزايا العملاء"), Icon: Award },
                { id: 'communications', group: 'development', label: language==='en'?'My communications':tr("Mes communications", "مراسلاتي"), description: language === 'en' ? "Messages and consent-based follow-ups" : tr("Messages et relances consenties", "الرسائل والمتابعات بموافقة"), Icon: MessagesSquare },
                { id: 'agenda', group: 'commercial', label: language==='en'?'My agenda':tr("Mon agenda", "مواعيدي"), description: language === 'en' ? "Appointments and planning" : tr("Rendez-vous et organisation", "المواعيد والتنظيم"), Icon: CalendarDays },
              ] as const).filter(({id})=>(id!=='connect'||connectAvailable)&&(id!=='agenda'||agendaAccess.eligible)&&(id!=='communications'||communicationsAvailable)&&(id!=='loyalty'||loyaltyAvailable)).filter(tab=>tab.group===group);
                if(!tabs.length)return null;
                const title=group==='digital'?tr("Ma présence digitale","حضوري الرقمي"):group==='commercial'?tr("Ma gestion commerciale","إدارتي التجارية"):group==='development'?tr("Mon développement","تطوير أعمالي"):tr("Gestion de mon établissement","إدارة مؤسستي");
                return <section key={group} className={clientAppMode ? "rounded-2xl border-[1.5px] border-[#d8bd83] bg-[#fffaf6] p-3 shadow-[0_4px_14px_rgba(83,47,45,0.05)] sm:p-4" : "col-span-2 rounded-xl border border-[#e8d9bd] p-2 sm:col-span-3"} aria-label={title}>
                  <h3 className={clientAppMode ? `mb-3 px-1 text-[10px] font-extrabold text-[#926f4c] ${ar ? "tracking-normal" : "uppercase tracking-[0.18em]"}` : "mb-1 px-2 text-sm font-semibold text-[#62212a]"}>{title}</h3>
                  <div className={clientAppMode ? 'flex flex-col gap-2' : 'grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1'}>
                    {tabs.map(({id,label,description,Icon})=>(
                      <div key={id} className={clientAppMode ? "space-y-2" : "contents"}>
                      <button type="button" onClick={() => openProfessionalTab(clientAppMode && activeTab === id ? null : id)}
                  aria-current={activeTab === id ? 'page' : undefined}
                  aria-expanded={clientAppMode ? activeTab === id : undefined}
                  aria-controls={clientAppMode && activeTab === id ? 'professional-tab-content' : undefined}
                  className={clientAppMode
                    ? `group flex min-h-[72px] w-full items-center gap-3 rounded-xl border-[1.5px] px-3 py-3 text-start transition-all ${activeTab === id ? 'border-[#b58b45] bg-[#f7e9e5] text-[#642c39] shadow-[0_0_0_1px_rgba(181,139,69,0.12),0_4px_12px_rgba(74,38,43,0.08)]' : 'border-[#dfcfa9] bg-white text-[#584443] hover:border-[#b58b45] hover:bg-[#fffaf5] hover:shadow-[0_0_0_1px_rgba(181,139,69,0.10)]'}`
                    : `flex w-full items-center gap-2 rounded-xl px-3 py-3 text-start text-sm transition-colors ${activeTab === id ? 'bg-[#fbf1df] font-semibold text-[#8f2530]' : 'text-gray-700 hover:bg-gray-50'}`}>
                  <Icon className={clientAppMode ? "h-5 w-5 shrink-0 text-[#9a6a43]" : "h-5 w-5 shrink-0"} />
                  {clientAppMode ? <>
                    <span className="min-w-0 flex-1">
                      <strong className="block font-serif text-[15px] leading-tight text-[#62212a]">{label}</strong>
                      <small className="mt-1 block text-[11px] font-normal leading-snug text-[#846e69]">{description}</small>
                    </span>
                    <span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold ${activeTab === id ? 'border-[#d0ad67] bg-[#6a2d3b] text-[#fff7ed]' : 'border-[#c9a15a] bg-[#fff8ec] text-[#805c31]'}`}>
                      {activeTab === id ? (language === 'en' ? 'Collapse −' : tr("Réduire −", "طيّ −")) : (language === 'en' ? 'Expand +' : tr("Agrandir +", "توسيع +"))}
                    </span>
                  </> : <span>{label}</span>}
                </button>
                      {clientAppMode && activeTab === id && professionalTabContent}
                      </div>
                    ))}
                  </div>
                </section>;
              })}

              {clientAppMode && accountId && user && <section className={clientAppMode ? "rounded-2xl border border-[#ddc48f] bg-[#fbf2f3] p-3 sm:p-4" : "col-span-2 rounded-xl border border-[#e8d9bd] p-2 sm:col-span-3"} aria-label={tr("Services Emploi publics","خدمات التشغيل العامة")}>
                <h3 className={clientAppMode ? "mb-2 px-1 text-sm font-semibold text-[#62212a]" : "mb-1 px-2 text-sm font-semibold text-[#62212a]"}>{tr("Services Emploi publics","خدمات التشغيل العامة")}</h3>
                <p className={clientAppMode ? "px-1 text-xs leading-relaxed text-[#806c68]" : "px-2 text-xs text-gray-600"}>{tr("Accès aux services publics, indépendamment des droits de votre établissement.","خدمات التشغيل العامة مستقلة عن صلاحيات المؤسسة.")}</p>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  <a className={clientAppMode ? "flex min-h-11 items-center justify-center rounded-xl border-[1.5px] border-[#ddc48f] bg-white px-3 py-2 text-center text-xs font-semibold text-[#743947] transition-colors hover:bg-[#fff9f7]" : "flex min-h-11 items-center justify-center rounded-xl border border-[#e8d9bd] p-2 text-center text-xs text-[#62212a]"} href="https://dalil-tounes.com/emplois/publier">{tr("Proposer une offre d’emploi","اقتراح عرض عمل")}</a>
                  <a className={clientAppMode ? "flex min-h-11 items-center justify-center rounded-xl border-[1.5px] border-[#ddc48f] bg-white px-3 py-2 text-center text-xs font-semibold text-[#743947] transition-colors hover:bg-[#fff9f7]" : "flex min-h-11 items-center justify-center rounded-xl border border-[#e8d9bd] p-2 text-center text-xs text-[#62212a]"} href="https://dalil-tounes.com/candidats">{tr("Consulter les talents publics","الاطّلاع على المواهب العامة")}</a>
                </div>
              </section>}
            </nav>
            {clientAppMode && accountId && accountId===businessConnectPilotScopeId && connectAvailable && pilotScope===accountId && user && !statsLoading && !statsError && stats.some(row=>row.entreprise_id===accountId) && <ConnectedDistribution identity={{market:"TN",ownerId:user.id,scopeId:accountId}} locale={ar?"ar":"fr"} getClient={getConnectClient} destinations={{contacts:connectAvailable&&pilotScope===accountId?()=>openProfessionalTab("connect"):undefined,agenda:agendaAvailable&&agendaScope===accountId?()=>openProfessionalTab("agenda"):undefined}}/>}
            {/* Independently server-verified private grants. Flags remain off by default. */}
            {clientAppMode && accountId && user && !statsLoading && !statsError && stats.some(row=>row.entreprise_id===accountId) && <>
              <ConnectedBilateralDistribution identity={{market:"TN",ownerId:user.id,scopeId:accountId}} locale={ar?"ar":"fr"} getClient={getConnectClient}/>
              <ConnectedNetworkPilots identity={{market:"TN",ownerId:user.id,scopeId:accountId}} locale={ar?"ar":"fr"} getClient={getConnectClient}/>
            </>}
          </div>

          {!clientAppMode && professionalTabContent}
        </div>
      </div>
      {clientAppMode && <div className="mx-auto max-w-3xl px-4 pb-6"><PlatformLegalLinks language={language} /></div>}
    </div>
  );
}
