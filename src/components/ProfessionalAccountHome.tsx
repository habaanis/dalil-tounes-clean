import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import ProfessionalEstablishmentLinks from './ProfessionalEstablishmentLinks';

export default function ProfessionalAccountHome() {
  const { user, loading, signOut }=useAuth();
  const {language}=useLanguage();
  const tr=(fr:string,ar:string,en:string)=>language==='ar'?ar:language==='en'?en:fr;
  const dir=language==='ar'?'rtl':'ltr';
  if(loading)return <main dir={dir} className="p-6" role="status">{tr("Vérification de la session…","جارٍ التحقق من الجلسة…","Checking session…")}</main>;
  if(!user)return <main dir={dir} className="p-6"><a href="/login" className="underline">{tr("Connectez-vous pour accéder à votre compte.","سجّل الدخول للوصول إلى حسابك.","Sign in to your account.")}</a></main>;
  return <main dir={dir} className="min-h-screen bg-[#fbf8f0] p-4 sm:p-6">
    <div className="mx-auto max-w-3xl">
      <section className="mb-5 rounded-2xl border border-[#e8d9bd] bg-white p-4 shadow-sm" aria-label={tr("Mon compte personnel","حسابي الشخصي","My personal account")}>
        <h1 className="text-xl font-semibold text-[#62212a]">{tr("Mon compte personnel","حسابي الشخصي","My personal account")}</h1>
        <p className="mt-2 break-all text-sm text-gray-700">{user.email}</p>
        <button type="button" className="mt-3 rounded-xl border border-[#e8d9bd] px-4 py-2 text-sm text-[#62212a]" onClick={()=>void signOut()}>{tr("Déconnexion","تسجيل الخروج","Sign out")}</button>
      </section>
      <ProfessionalEstablishmentLinks key={user.id} userId={user.id} language={language} claimExisting={true}/>
      <section className="rounded-2xl border border-[#e8d9bd] bg-white p-4 shadow-sm" aria-label={tr("Services publics Emploi","خدمات التشغيل العامة","Public employment services")}>
        <h2 className="font-semibold text-[#62212a]">{tr("Services publics Emploi","خدمات التشغيل العامة","Public employment services")}</h2>
        <p className="mt-2 text-sm text-gray-600">{tr("Ces services publics restent accessibles indépendamment de votre établissement.","هذه الخدمات العامة متاحة بغض النظر عن مؤسستك.","These public services are independent of your business.")}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <a href="/emplois/publier" className="rounded-xl border border-[#e8d9bd] p-3 text-sm text-[#62212a] underline">{tr("Proposer une offre d’emploi","اقتراح عرض عمل","Submit a job offer")}</a>
          <a href="/candidats" className="rounded-xl border border-[#e8d9bd] p-3 text-sm text-[#62212a] underline">{tr("Consulter les talents publics","الاطّلاع على المواهب العامة","Browse public talent profiles")}</a>
        </div>
      </section>
    </div>
  </main>;
}
