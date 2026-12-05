import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import LoginForm from '../components/auth/LoginForm';
import BusinessOpportunityPushAlerts from '../components/business-connect/BusinessOpportunityPushAlerts';
import { opportunityTrialScope } from '../lib/opportunityTransportTrial';

const getClient=()=>import('../lib/supabaseClient').then(m=>m.supabase);
const copy={
 fr:{heading:'Aux Saveurs d’Anis — essai privé',intro:'Test de notification des opportunités commerciales. Aucun client réel, aucune commande, aucun paiement.',login:'Connectez-vous avec votre compte professionnel Dalil Tounes existant.',loading:'Vérification de la connexion…',switchAccount:'Changer de compte',help:'En cas de première ouverture, utilisez « Vérifier les alertes » si nécessaire. Après activation, fermez la page sans forcer l’arrêt du navigateur.'},
 ar:{heading:'Aux Saveurs d’Anis — اختبار خاص',intro:'اختبار إشعارات الفرص التجارية. لا حريف حقيقي ولا طلب ولا دفع.',login:'سجّل الدخول بحسابك المهني الحالي.',loading:'جارٍ التحقق من الاتصال…',switchAccount:'تغيير الحساب',help:'إذا لزم الأمر، تحقق من الإشعارات. بعد التفعيل أغلق الصفحة دون إيقاف المتصفح إجباريًا.'},
 en:{heading:'Aux Saveurs d’Anis — private trial',intro:'Business opportunity notification test. No real customer, order or payment.',login:'Sign in with your existing Dalil Tounes professional account.',loading:'Checking your session…',switchAccount:'Switch account',help:'On first opening, use Check alerts if needed. After enabling, close the page without force-stopping the browser.'}
} as const;
export default function OpportunityTransportTrial(){
 const {user,loading}=useAuth();
 const {language}=useLanguage();
 const lang=language==='ar'?'ar':language==='en'?'en':'fr';
 const t=copy[lang];
 return <main className="min-h-dvh bg-[#fbf8f0] p-5 text-[#543b2e]" dir={lang==='ar'?'rtl':'ltr'}>
  <div className="mx-auto max-w-md rounded-2xl border border-[#dfcfaf] bg-white p-5">
   <h1 className="font-serif text-xl font-semibold">{t.heading}</h1>
   <p className="my-3 text-sm">{t.intro}</p>
   {loading?<p role="status">{t.loading}</p>:user?<>
    <BusinessOpportunityPushAlerts key={user.id} ownerId={user.id} scopeId={opportunityTrialScope} getClient={getClient} language={lang}/>
    <p className="mt-3 text-xs">{t.help}</p>
    <button type="button" className="mt-4 min-h-11 rounded-xl border border-[#cbb485] px-3 text-sm" onClick={()=>void getClient().then(client=>client.auth.signOut({scope:'local'}))}>{t.switchAccount}</button>
   </>:<><p className="my-3 text-sm">{t.login}</p><LoginForm onSuccess={()=>{}}/></>}
  </div>
 </main>;
}
