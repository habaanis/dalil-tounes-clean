import BusinessServicesSettings, { businessServicesPilotScopeId } from '../components/business-services/BusinessServicesSettings';
import BusinessConnectAccount, { businessConnectPilotScopeId, useBusinessConnectPilot } from '../components/business-connect/BusinessConnectAccount';
import BusinessAgendaAccount, { BusinessAgendaAccessStatus, businessAgendaPilotScopeId, useBusinessAgendaPilotAccess } from '../components/business-agenda/BusinessAgendaAccount';
import { useState, useEffect } from 'react';
import { Briefcase, Users, Building2, Settings, LogOut, CalendarDays } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {supabase} from '../lib/supabaseClient';
import { claimMyMiniapps } from '../lib/professionalAccountClaim';
import JobPostForm from '../components/forms/JobPostForm';

const getConnectClient = () => supabase;

interface CompanyDashboardProps {
  onNavigate?: (page: any) => void;
}

export default function CompanyDashboard({ onNavigate }: CompanyDashboardProps) {
  const { user, signOut, loading:authLoading } = useAuth();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const [activeTab, setActiveTab] = useState<'jobs' | 'candidates' | 'settings' | 'connect' | 'agenda'>('jobs');
  const [accountState,setAccountState]=useState<{ownerId:string;ids:string[]}|null>(null);
  const accounts=accountState?.ownerId===user?.id?(accountState?.ids??[]):[];
  const pilotScope=accounts.find(id=>id===businessConnectPilotScopeId);
  const connectAvailable=useBusinessConnectPilot(user?.id,pilotScope,getConnectClient);
  const agendaScope=accounts.find(id=>id===businessAgendaPilotScopeId);
  const agendaAccess=useBusinessAgendaPilotAccess(user?.id,agendaScope,getConnectClient);
  const agendaAvailable=agendaAccess.available;
  useEffect(()=>{if(activeTab==='agenda'&&!agendaAccess.eligible)setActiveTab('jobs');},[activeTab,agendaAccess.eligible]);
  const [accountError,setAccountError]=useState(false);
  const [accessRetry,setAccessRetry]=useState(0);
  const [accessLoading,setAccessLoading]=useState(true);
  useEffect(()=>{let current=true;setAccountState(null);setAccountError(false);setAccessLoading(Boolean(user?.id));
    if(user?.id)void (async()=>{
      let claimError: unknown = null;
      try { await claimMyMiniapps(supabase); } catch(error) { claimError = error; }
      const {data,error}=await supabase.from('professional_profile_access').select('entreprise_id').eq('user_id',user.id);
      // Preserve existing access if automatic association is temporarily unavailable.
      if(current){setAccountError(Boolean(error || (claimError && !data?.length)));setAccountState({ownerId:user.id,ids:error?[]:(data||[]).map(row=>row.entreprise_id)});}
    })().catch(()=>{if(current){setAccountError(true);setAccountState(null);}}).finally(()=>{if(current)setAccessLoading(false);});
    return ()=>{current=false};
  },[user?.id,accessRetry]);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    const isNewUser = localStorage.getItem(`newUser_${user?.id}`);
    if (isNewUser) {
      setShowWelcome(true);
      localStorage.removeItem(`newUser_${user?.id}`);
      setTimeout(() => setShowWelcome(false), 5000);
    }
  }, [user]);

  const handleSignOut = async () => {
    await signOut();
    if(onNavigate)onNavigate('home');else window.location.assign('/');
  };

  if(authLoading)return <p role="status" className="p-4">{tr('Chargement du compte…','جارٍ تحميل الحساب…')}</p>;
  if(!user)return <div dir={ar?'rtl':'ltr'} className="p-4"><h1 className="font-semibold">{tr('Mon compte professionnel','حسابي المهني')}</h1><p className="my-2">{tr('Connectez-vous avec votre compte existant, puis ouvrez le menu de l’application.','سجّل الدخول بحسابك الحالي ثم افتح قائمة التطبيق.')}</p><a className="inline-flex min-h-11 items-center rounded-xl border px-4" href="/login">{tr('Connexion','تسجيل الدخول')}</a></div>;
  return (
    <div dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-gray-50">
      {showWelcome && (
        <div className="fixed top-4 right-4 z-50 bg-gradient-to-r from-orange-500 to-orange-600 text-white px-6 py-4 rounded-lg shadow-2xl animate-slide-in-right">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center">
              <span className="text-2xl">🎉</span>
            </div>
            <div>
              <div className="font-bold text-lg">{tr("Bienvenue sur Dalil Tounes !", "مرحبًا بك في دليل تونس!")}</div>
              <div className="text-sm text-orange-100">{tr("Votre compte entreprise a été créé avec succès", "تم إنشاء حساب مؤسستك بنجاح")}</div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                <Building2 className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {tr("Tableau de bord Entreprise", "لوحة تحكم المؤسسة")}
                </h1>
                <p className="text-sm text-gray-500">{user?.email}</p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:text-red-600 transition-colors"
            >
              <LogOut className="w-5 h-5" />
              <span>{tr("Déconnexion", "تسجيل الخروج")}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="w-full lg:w-64 flex-shrink-0 space-y-2">
            {accounts.map(id=><a key={id} href={'https://app.dalil-tounes.com/'+encodeURIComponent(id)+'/compte'} className="block rounded-xl border p-3">{tr("Mes informations et ma vitrine", "معلوماتي وواجهتي المهنية")}{accounts.length>1?' · '+id:''}</a>)}
            {accessLoading&&<p role="status" className="p-2 text-sm">{tr('Vérification de vos accès professionnels…','جارٍ التحقق من صلاحياتك المهنية…')}</p>}
            {!accessLoading&&accountError&&<p role="alert" className="p-2 text-sm">{tr('Impossible de charger les accès professionnels.','تعذّر تحميل صلاحيات الدخول المهنية.')}</p>}
            {!accessLoading&&!accountError&&accounts.length===0&&<p className="p-2 text-sm">{tr('Aucune vitrine associée à ce compte. Vérifiez que vous utilisez le bon compte professionnel.','لا توجد واجهة مرتبطة بهذا الحساب. تأكد من استخدام حسابك المهني.')}</p>}
            {!accessLoading&&(accountError||accounts.length===0)&&<button type="button" className="min-h-11 w-full rounded-xl border bg-white p-2 text-sm" onClick={()=>setAccessRetry(n=>n+1)}>{tr('Réessayer mes accès professionnels','إعادة التحقق من الصلاحيات المهنية')}</button>}
            <nav className="bg-white rounded-lg shadow-sm p-4 space-y-2">
              {connectAvailable && user && pilotScope && <button type="button" onClick={()=>setActiveTab('connect')} aria-current={activeTab==='connect'?'page':undefined} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${activeTab==='connect'?'bg-orange-50 text-orange-700':'text-gray-700 hover:bg-gray-50'}`}><Users className="w-5 h-5"/><span className="font-medium">{tr("Mes contacts", "جهات اتصالي")}</span></button>}
              {agendaAccess.eligible && user && agendaScope && <button type="button" onClick={()=>setActiveTab('agenda')} aria-current={activeTab==='agenda'?'page':undefined} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${activeTab==='agenda'?'bg-orange-50 text-orange-700':'text-gray-700 hover:bg-gray-50'}`}><CalendarDays className="w-5 h-5"/><span className="font-medium">{language==='en'?'My agenda':tr("Mon agenda", "مواعيدي")}</span></button>}
              <button
                onClick={() => setActiveTab('jobs')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'jobs'
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Briefcase className="w-5 h-5" />
                <span className="font-medium">{tr("Mes offres", "عروضي")}</span>
              </button>
              <button
                onClick={() => setActiveTab('candidates')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'candidates'
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Users className="w-5 h-5" />
                <span className="font-medium">{tr("Candidats", "المترشحون")}</span>
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Settings className="w-5 h-5" />
                <span className="font-medium">{tr("Paramètres", "الإعدادات")}</span>
              </button>
            </nav>
          </div>

          <div className="flex-1 min-w-0">
            <div className={activeTab==='agenda'?'bg-white rounded-lg shadow-sm p-3 sm:p-6':'bg-white rounded-lg shadow-sm p-6'}>
              {agendaAvailable && activeTab==='agenda' && user && agendaScope && <BusinessAgendaAccount key={user.id+':'+agendaScope} ownerId={user.id} scopeId={agendaScope} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'}/>}
              {agendaAccess.eligible && !agendaAvailable && activeTab==='agenda' && <BusinessAgendaAccessStatus checking={agendaAccess.checking} retry={agendaAccess.retry} language={ar?'ar':language==='en'?'en':'fr'}/>}
              {connectAvailable && activeTab==='connect' && user && accounts.filter(id=>id===pilotScope).map(id=><BusinessConnectAccount key={user.id+':'+id} brand="Dalil Tounes" ownerId={user.id} scopeId={id} addServiceUrl={'https://app.dalil-tounes.com/'+encodeURIComponent(id)+'/compte'} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'}/>)}
              {activeTab==='settings' && user && accounts.filter(id=>id===businessServicesPilotScopeId).map(id=><BusinessServicesSettings key={user.id+':'+id} ownerId={user.id} scopeId={id} getClient={getConnectClient} language={ar?'ar':language==='en'?'en':'fr'}/>)}
              {activeTab === 'jobs' && (
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">{tr("Publier une offre d'emploi", "نشر عرض عمل")}</h2>
                  {user && <JobPostForm userId={user.id} />}
                </div>
              )}

              {activeTab === 'candidates' && (
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">{tr("Candidats disponibles", "المترشحون المتاحون")}</h2>
                  <div className="text-center py-12 text-gray-500">
                    <Users className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                    <p>{tr("Aucun candidat pour le moment", "لا يوجد مترشحون حاليًا")}</p>
                    <button
                      onClick={() => onNavigate?onNavigate('candidateList'):window.location.assign('/candidats')}
                      className="mt-4 px-6 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                    >
                      {tr("Voir les candidats", "عرض المترشحين")}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'settings' && (
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">{tr("Paramètres", "الإعدادات")}</h2>
                  <div className="space-y-4">
                    <div className="border-b pb-4">
                      <h3 className="font-semibold text-gray-900 mb-2">{tr("Email", "البريد الإلكتروني")}</h3>
                      <p className="text-gray-600">{user?.email}</p>
                    </div>
                    <div className="border-b pb-4">
                      <h3 className="font-semibold text-gray-900 mb-2">{tr("Type de compte", "نوع الحساب")}</h3>
                      <p className="text-gray-600">{tr("Entreprise", "مؤسسة")}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
