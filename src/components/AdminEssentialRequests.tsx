import {useEffect,useRef,useState} from 'react';
import EssentialReviewForm from './EssentialReviewForm';
import EssentialTaxonomyManager from './EssentialTaxonomyManager';
import {CLASSIFICATION_PAGE_KEYS,CLASSIFICATION_CATEGORY_KEYS,classificationReferenceLabels,type ClassificationLabels} from '../lib/essentialClassificationLabels.mjs';
import {useAuth} from '../context/AuthContext';
import {useLanguage} from '../context/LanguageContext';
import {supabase} from '../lib/supabaseClient';
import {parseEssentialAdminList,type EssentialAdminRow} from '../lib/essentialAdminList';

// Read-only candidate. Approval actions remain absent until a tested server
// authority, durable reservation, and publication transport are integrated.
export default function AdminEssentialRequests(){
 const {user,loading:authLoading}=useAuth(); const {language}=useLanguage();
 const ar=language==='ar'; const tr=(fr:string,a:string)=>ar?a:fr;
 const userId=user?.id??null; const current=useRef(userId);current.current=userId;
 const [owner,setOwner]=useState<string|null>(null);
 const [rows,setRows]=useState<EssentialAdminRow[]>([]);
 const [status,setStatus]=useState<'checking'|'loading'|'ready'|'denied'|'error'>('checking');
 const [taxonomyOpen,setTaxonomyOpen]=useState(false);
 const [reference,setReference]=useState<{owner:string;revision:number;labels:ClassificationLabels}|null>(null);
 const [search,setSearch]=useState('');const [query,setQuery]=useState('');const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let live=true; setOwner(null);setRows([]);setStatus('checking');
  if(authLoading)return()=>{live=false};
  if(!userId){setStatus('denied');return()=>{live=false}};
  void(async()=>{try{
   const access=await supabase.rpc('dalil_registration_is_admin');
   if(!live||current.current!==userId)return;
   if(access.error||access.data!==true){setStatus('denied');return}
   setStatus('loading');
   const r=await supabase.rpc('dalil_admin_essential_list',{p_search:query,p_limit:100});
   if(!live||current.current!==userId)return;
   const parsed=r.error?null:parseEssentialAdminList(r.data);
   if(!parsed){setStatus('error');return}
   setRows(parsed);setOwner(userId);setStatus('ready');
  }catch{if(live&&current.current===userId){setRows([]);setOwner(null);setStatus('error')}}})();
  return()=>{live=false};
 },[authLoading,userId,query,revision]);
 const visible=!authLoading&&status==='ready'&&owner===userId&&userId!==null;
 // Optional bilingual labels are fetched once for the admin list, not per dossier.
 // Existing classifications and reservation authority remain entirely unchanged.
 useEffect(()=>{
  let live=true;
  setReference(null);
  if(!visible||!userId||taxonomyOpen)return()=>{live=false};
  void(async()=>{try{
   const [pages,categories]=await Promise.all([
    supabase.from('dalil_category_pages').select('id,legacy_value,label_fr,label_ar,status',{count:'exact'}).eq('status','published').in('legacy_value',Array.from(CLASSIFICATION_PAGE_KEYS)).limit(1000),
    supabase.from('dalil_business_categories').select('id,page_id,legacy_value,label_fr,label_ar,status',{count:'exact'}).eq('status','published').in('legacy_value',Array.from(CLASSIFICATION_CATEGORY_KEYS)).limit(1000)
   ]);
   if(!live||current.current!==userId||pages.error||categories.error||!Array.isArray(pages.data)||!Array.isArray(categories.data)||pages.count!==pages.data.length||categories.count!==categories.data.length)return;
   setReference({owner:userId,revision,labels:classificationReferenceLabels(pages.data,categories.data)});
  }catch{/* Optional reference unavailable: preserve the historical selector. */}})();
  return()=>{live=false};
 },[visible,userId,revision,taxonomyOpen]);
 const referenceLabels=reference?.owner===userId&&reference.revision===revision&&!taxonomyOpen?reference.labels:{};

 return <main dir={ar?'rtl':'ltr'} className="min-h-screen bg-[#FFFCF7] p-4 text-[#292725]">
  <div className="mx-auto max-w-4xl space-y-4">
   <h1 className="text-2xl font-semibold">{tr('Inscriptions Essentielles','طلبات التسجيل المجاني')}</h1>
   <p className="text-sm">{tr('Consultation et contrôles préalables. La publication automatique n’est pas encore active.','عرض الطلبات الواردة. الموافقة الآلية غير مفعّلة بعد.')}</p>
   {!visible&&<p role="status">{authLoading||status==='checking'||status==='loading'?tr('Chargement sécurisé…','جارٍ التحميل الآمن…'):status==='denied'?tr('Accès administrateur requis.','الدخول مخصص للإدارة.'):tr('Liste indisponible.','القائمة غير متاحة.')}</p>}
   {status==='error'&&userId&&<button type="button" className="rounded-lg border p-2" onClick={()=>setRevision(v=>v+1)}>{tr('Réessayer','إعادة المحاولة')}</button>}
   {visible&&<>
    <button type="button" className="rounded-lg border border-[#07543F] p-2 text-[#07543F]" aria-expanded={taxonomyOpen} onClick={()=>setTaxonomyOpen(v=>!v)}>{tr('Référentiel catégories FR/AR','مرجع الفئات بالفرنسية والعربية')}</button>
    {taxonomyOpen&&<EssentialTaxonomyManager key={userId??'none'} ar={ar}/>}
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQuery(search.trim());setRevision(v=>v+1)}}>
     <label className="flex-1">{tr('Rechercher','بحث')}<input className="block w-full rounded-lg border p-2" type="search" value={search} maxLength={160} onChange={e=>setSearch(e.target.value)}/></label>
     <button className="self-end rounded-lg border p-2" type="submit">{tr('Actualiser','تحديث')}</button>
    </form>
    <p>{rows.length} {tr('dossier(s) affiché(s), maximum 100','طلبًا معروضًا، بحد أقصى 100')}</p>
    {rows.map(r=><details key={r.id} className="rounded-xl border border-[#D4AF37] bg-white p-4">
     <summary className="cursor-pointer font-semibold">{r.nom_entreprise||tr('Sans nom','دون اسم')} · {r.ville||'—'}</summary>
     <dl className="mt-3 space-y-2 break-words text-sm"><dt>{tr('Référence','المرجع')}</dt><dd dir="ltr">{r.id}</dd><dt>{tr('Secteur','القطاع')}</dt><dd>{r.secteur||'—'}</dd><dt>{tr('Statut','الحالة')}</dt><dd>{r.statut==='en_attente'?tr('En attente','قيد الانتظار'):r.statut}</dd><dt>{tr('Airtable','Airtable')}</dt><dd>{r.synced_to_airtable&&r.airtable_record_id?tr('Synchronisé','تمت المزامنة'):tr('À vérifier','يحتاج إلى التحقق')}</dd><dt>{tr('Téléphone','الهاتف')}</dt><dd dir="ltr">{r.telephone||'—'}</dd><dt>{tr('E-mail','البريد الإلكتروني')}</dt><dd>{r.email||tr('Non renseigné','غير مذكور')}</dd><dt>{tr('Demande originale','الطلب الأصلي')}</dt><dd className="whitespace-pre-wrap">{r.message||'—'}</dd></dl>
     <EssentialReviewForm key={`${r.id}:${r.snapshotVersion}:${userId}`} row={r} ar={ar} referenceLabels={referenceLabels}/>
    </details>)}
   </>}
  </div>
 </main>;
}
