import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import LoginForm from '../components/auth/LoginForm';
import SignupForm from '../components/auth/SignupForm';
import CompanyDashboard from './CompanyDashboard';
import { claimMyMiniapps } from '../lib/professionalAccountClaim';

function safeSlug(slug?:string) { return (slug || '').trim().toLowerCase(); }

// Respect the CV the professional actually came from, not a fixed Business link.
// The QR supplies ?cv=; the CV route remembers explicit Portfolio/Business selection.
// If neither is available, use the published default model when it is known.
type CvModel = 'business' | 'portfolio';
function selectedCvModel(slug:string|undefined,search:string,defaultModel:CvModel='business'):CvModel {
  const explicit=new URLSearchParams(search).get('cv');
  if(explicit==='business'||explicit==='portfolio')return explicit;
  try {
    const remembered=window.sessionStorage.getItem('dalil-return-cv:'+safeSlug(slug));
    if(remembered==='business'||remembered==='portfolio')return remembered;
  } catch { /* Private or embedded browsers can block storage. */ }
  return defaultModel;
}
function cvReturnPath(slug:string|undefined,model:CvModel):string {
  return '/' + encodeURIComponent(slug || '') + '/cv?preview-model=' + model + '&skip-opening=1';
}
function withCvContext(path:string,model:CvModel,search=''):string {
  const query=new URLSearchParams();
  query.set('cv',model);
  const tab=new URLSearchParams(search).get('tab');
  if(tab==='orders'||tab==='agenda'||tab==='connect'||tab==='communications')query.set('tab',tab);
  return path + '?' + query.toString();
}

export function ClientAccountLogin() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const {slug} = useParams<{slug:string}>();
  const {user,loading}=useAuth();
  const navigate = useNavigate();
  const {search}=useLocation();
  const returnModel=selectedCvModel(slug,search);
  const [mode,setMode]=useState<'login'|'signup'>('login');
  const accountPath = withCvContext('/' + encodeURIComponent(slug || '') + '/compte',returnModel,search);
  const cvPath = cvReturnPath(slug,returnModel);
  if (!slug || (window.location.hostname !== 'app.dalil-tounes.com' && window.location.hostname !== 'dalil-tounes-clean-git-ui-dalil-profe-c65416-haba-anis-projects.vercel.app')) return <p>{tr("Page indisponible.","الصفحة غير متاحة.")}</p>;
  if (loading) return <main dir={ar ? 'rtl' : 'ltr'} role="status" className="min-h-dvh bg-[#fbf8f0] p-6">{tr("Vérification…","جارٍ التحقق…")}</main>;
  if (user) return <div dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] p-5"><Link to={accountPath} className="inline-block rounded-xl border border-[#d7bf8a] bg-white px-4 py-3 text-[#552c30]">{tr("Ouvrir mon compte professionnel","فتح حسابي المهني")}</Link></div>;
  return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] px-4 py-6 text-[#4b302f]">
    <div className="mx-auto max-w-md">
      <Link to={cvPath} className="mb-5 inline-flex min-h-11 items-center text-sm underline">{tr("← Retour à mon CV","العودة إلى صفحتي المهنية →")} {returnModel==='portfolio'?'Portfolio':'Business'}</Link>
      <div className="mb-4 text-center"><h1 className="font-serif text-xl font-semibold">{tr("Mon compte professionnel","حسابي المهني")}</h1><p className="mt-2 text-sm">{tr("Utilisez votre compte Dalil Tounes existant. Aucun nouveau compte n’est nécessaire.","استخدم حسابك الحالي على دليل تونس. لا حاجة إلى إنشاء حساب جديد.")}</p></div>
      {mode==='login'
        ? <LoginForm onSuccess={()=>navigate(accountPath,{replace:true})} onSwitchToSignup={()=>setMode('signup')} />
        : <SignupForm professionalMode returnPath={accountPath} onSuccess={()=>navigate(accountPath,{replace:true})} onSwitchToLogin={()=>setMode('login')} />}
    </div>
  </main>;
}

export default function ClientAccount() {
  const {slug}=useParams<{slug:string}>();
  const {user}=useAuth();
  return <VerifiedClientAccount key={JSON.stringify([user?.id,slug])}/>;
}

function VerifiedClientAccount() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const {slug} = useParams<{slug:string}>();
  const {user,loading,signOut}=useAuth();
  const navigate=useNavigate();
  const {search}=useLocation();
  const [publishedModel,setPublishedModel]=useState<CvModel>('business');
  const [savedModel,setSavedModel]=useState<CvModel|null>(null);
  // Once the professional saves a choice, it wins over the old ?cv= return context.
  const returnModel=savedModel ?? selectedCvModel(slug,search,publishedModel);
  const onPresentationSaved=(model:CvModel)=>{
    setSavedModel(model);
    setPublishedModel(model);
    try { window.sessionStorage.setItem('dalil-return-cv:'+safeSlug(slug),model); }
    catch { /* storage may be unavailable in an embedded browser */ }
    // Keep browser history and subsequent account links aligned with the new model.
    const query=new URLSearchParams(search);
    query.set('cv',model);
    navigate({search:'?'+query.toString()},{replace:true});
  };
  const [state,setState]=useState<'checking'|'allowed'|'denied'|'error'>('checking');
  const [retry,setRetry]=useState(0);
  const [accountId,setAccountId]=useState('');
  const accountLogin=withCvContext('/' + encodeURIComponent(slug || '') + '/connexion',returnModel,search);
  const cvPath=cvReturnPath(slug,returnModel);
  useEffect(()=>{
    let active=true;
    setState('checking');
    if (!user?.id || !slug) return;
    const key=safeSlug(slug);
    void (async()=>{
      const {data:identity,error:identityError}=await supabase.auth.getUser();
      if(identityError || identity.user?.id!==user.id){if(active)setState('error');return;}
      if(!active)return;
      const isId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
      // UUID links originate from verified grants. Never reinterpret an ID as a slug.
      // Resolve the public model when possible, but do not make a public label a condition of ownership.
      let businessId:string|null=null;
      let savedModel='';
      if(isId){
        businessId=key;
        const {data:record}=await supabase.from('entreprise').select('id,modele_cv').eq('id',key).maybeSingle();
        savedModel=String(record?.modele_cv||'').toLowerCase();
      }else{
        const [{data:short,error:shortError},{data:long,error:longError}] = await Promise.all([
          supabase.from('entreprise').select('id,modele_cv').eq('slug_court',key).maybeSingle(),
          supabase.from('entreprise').select('id,modele_cv').eq('slug',key).maybeSingle(),
        ]);
        if(shortError||longError||(short?.id&&long?.id&&short.id!==long.id)){if(active)setState('error');return;}
        businessId=short?.id||long?.id||null;
        savedModel=String(short?.modele_cv||long?.modele_cv||'').toLowerCase();
      }
      if(active && savedModel)setPublishedModel(savedModel.includes('portfolio')?'portfolio':'business');
      if (!businessId) { if(active)setState('denied'); return; }
      const readAccess = () => supabase.from('professional_profile_access')
        .select('entreprise_id').eq('user_id',user.id).eq('entreprise_id',businessId).maybeSingle();
      let {data,error}=await readAccess();
      if (!data && !error) {
        await claimMyMiniapps(supabase);
        ({data,error}=await readAccess());
      }
      if(active){setAccountId(data ? businessId : '');setState(error ? 'error' : data ? 'allowed':'denied');}
    })().catch(()=>{if(active)setState('error')});
    return ()=>{active=false};
  },[slug,user?.id,retry]);
  if(!slug || (window.location.hostname!=='app.dalil-tounes.com' && window.location.hostname!=='dalil-tounes-clean-git-ui-dalil-profe-c65416-haba-anis-projects.vercel.app')) return <p>{tr("Page indisponible.","الصفحة غير متاحة.")}</p>;
  if(loading || (user && state==='checking')) return <main dir={ar ? 'rtl' : 'ltr'} role="status" className="min-h-dvh bg-[#fbf8f0] p-6">{tr("Vérification de votre accès…","جارٍ التحقق من صلاحية دخولك…")}</main>;
  if(!user) return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] p-6 text-[#4b302f]"><div className="mx-auto max-w-md rounded-2xl border border-[#d9c59d] bg-white p-5 text-center"><h1 className="font-serif text-xl">{tr("Mon compte professionnel","حسابي المهني")}</h1><p className="my-4 text-sm">{tr("Connectez-vous pour retrouver votre espace privé.","سجّل الدخول للوصول إلى مساحتك الخاصة.")}</p><Link className="inline-flex min-h-11 items-center rounded-full bg-[#8f2530] px-5 text-white" to={accountLogin}>{tr("Se connecter","تسجيل الدخول")}</Link></div></main>;
  if(state==='error')return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] p-6 text-center text-[#4b302f]">
    <div className="mx-auto max-w-md rounded-2xl border border-[#d9c59d] bg-white p-5">
      <p role="alert">{tr("Le compte professionnel n’a pas pu être chargé. Vous pouvez réessayer sans quitter cet espace.","تعذّر تحميل الحساب المهني. يمكنك المحاولة مجددًا دون مغادرة هذه المساحة.")}</p>
      <button type="button" onClick={()=>setRetry(n=>n+1)} className="mt-4 min-h-11 rounded-xl bg-[#8f2530] px-5 text-white">{tr("Réessayer mon compte","إعادة محاولة فتح حسابي")}</button>
      <Link className="mt-3 block min-h-11 rounded-xl border border-[#d9c59d] px-4 py-3" to={accountLogin}>{tr("Revenir à la connexion professionnelle","العودة إلى تسجيل الدخول المهني")}</Link>
      <Link className="mt-3 inline-block underline" to={cvPath}>{tr("Voir le CV","عرض الصفحة المهنية")}</Link>
    </div>
  </main>;
  if(state!=='allowed')return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] p-6 text-center text-[#4b302f]">
    <div className="mx-auto max-w-md rounded-2xl border border-[#d9c59d] bg-white p-5">
      <p>{tr("Ce compte n’est pas encore associé à cette vitrine.","هذا الحساب غير مرتبط بهذه الواجهة المهنية بعد.")}</p>
      <button type="button" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#8f2530] px-5 text-white" onClick={()=>void signOut()}>{tr("Changer de compte","تغيير الحساب")}</button>
      <a className="mt-3 block underline" href="https://dalil-tounes.com/dashboard/entreprise">{tr("Mes établissements","مؤسساتي")}</a>
      <Link className="mt-3 block underline" to={cvPath}>{tr("Voir le CV","عرض الصفحة المهنية")}</Link>
    </div>
  </main>;
  return <div dir={ar ? 'rtl' : 'ltr'} className="min-h-dvh bg-[#fbf8f0] pb-[env(safe-area-inset-bottom)]"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 pt-3"><Link className="inline-flex min-h-11 items-center text-sm underline" to={cvPath}>{tr("← Retour à mon CV","العودة إلى صفحتي المهنية →")} {returnModel==='portfolio'?'Portfolio':'Business'}</Link><Link className="inline-flex min-h-11 items-center text-sm underline" to={'/'+encodeURIComponent(slug)+'?lang='+encodeURIComponent(language)}>{tr("QR Business","رمز QR للأعمال")}</Link></div><CompanyDashboard key={user.id+':'+accountId} accountId={accountId} clientAppMode onPresentationSaved={onPresentationSaved} onNavigate={(page)=>{if(page==='home')navigate(cvReturnPath(slug, savedModel ?? returnModel));}} /></div>;
}
