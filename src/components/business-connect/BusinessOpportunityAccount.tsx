import {useEffect,useRef,useState} from 'react';
import {opportunityAction,type OpportunityClient} from '../../lib/opportunityHosted';
import BusinessOpportunityPushAlerts from './BusinessOpportunityPushAlerts';
type Language='fr'|'ar'|'en';
type Opportunity={request_id:string;title:string;description:string;category:string;governorate:string;city:string;urgency:string;deadline:string|null;budget_min:number|null;budget_max:number|null;expires_at:string;slots_used:number;unlock_status:string};
type Alert={request_id:string;read_at:string|null};
type Status={enabled:boolean;enrolled:boolean};
type State={status:Status;balance:number;rows:Opportunity[];alerts:Alert[]};
const cls='min-h-11 rounded-lg border border-[#d4bf93] bg-white px-3 py-2 text-sm disabled:opacity-50';
const copy={
 fr:{title:'Opportunités commerciales',closed:'Service privé préparé, actuellement fermé.',notEnrolled:'Le professionnel doit donner son accord pour participer au pilote.',credits:'Crédits gratuits du pilote',unread:'Nouvelles opportunités',refresh:'Actualiser',empty:'Aucune opportunité disponible.',unlock:'Débloquer — 1 crédit',confirm:'Utiliser un crédit pour recevoir ce prospect dans Mes contacts ? Le résultat commercial n’est pas garanti.',unlocked:'Prospect disponible dans Mes contacts.',refunded:'Crédit restitué',read:'Marquer comme lu',new:'Nouvelle',report:'Signaler un problème',success:'Action enregistrée.',savedReload:'Action confirmée. Actualisez pour voir le résultat.',error:'Action non confirmée. Vérifiez vos droits et actualisez.',loading:'Vérification…',expires:'Valable jusqu’au',budget:'Budget indicatif',reasons:['Coordonnées invalides','Fraude suspectée','Erreur de la plateforme','Devis refusé','Pas de réponse','Autre']},
 ar:{title:'الفرص التجارية',closed:'الخدمة الخاصة جاهزة لكنها مغلقة حاليًا.',notEnrolled:'يجب أن يوافق المهني على المشاركة.',credits:'أرصدة الاختبار المجانية',unread:'فرص جديدة',refresh:'تحديث',empty:'لا فرص متاحة.',unlock:'فتح الاتصال — رصيد واحد',confirm:'استخدام رصيد لإضافة الحريف المحتمل إلى جهات الاتصال؟ لا ضمان للنتيجة التجارية.',unlocked:'الحريف المحتمل متاح في جهات اتصالي.',refunded:'تم إرجاع الرصيد',read:'تحديد كمقروء',new:'جديدة',report:'الإبلاغ عن مشكلة',success:'تم تسجيل الإجراء.',savedReload:'تم تأكيد الإجراء. حدّث لعرض النتيجة.',error:'الإجراء غير مؤكد. تحقق من الصلاحيات وحدّث.',loading:'جارٍ التحقق…',expires:'صالحة إلى',budget:'الميزانية التقديرية',reasons:['بيانات غير صالحة','اشتباه في احتيال','خطأ المنصة','رفض العرض','لا رد','أخرى']},
 en:{title:'Business opportunities',closed:'Private service prepared, currently closed.',notEnrolled:'Professional consent is needed to join the pilot.',credits:'Free pilot credits',unread:'New opportunities',refresh:'Refresh',empty:'No opportunities available.',unlock:'Unlock — 1 credit',confirm:'Use one credit to add the prospect to My contacts? A commercial outcome is not guaranteed.',unlocked:'Prospect available in My contacts.',refunded:'Credit returned',read:'Mark as read',new:'New',report:'Report a problem',success:'Action recorded.',savedReload:'Action confirmed. Refresh to see the result.',error:'Action not confirmed. Check access and refresh.',loading:'Checking…',expires:'Available until',budget:'Indicative budget',reasons:['Invalid contact','Suspected fraud','Platform error','Quote refused','No reply','Other']}
} as const;
const reasons=['invalid_contact','suspected_fraud','platform_error','quote_refused','no_reply','other'];
export default function BusinessOpportunityAccount({ownerId,scopeId,getClient,language,onContactAdded}:{ownerId:string;scopeId:string;getClient:OpportunityClient;language:Language;onContactAdded:()=>void}){
 const t=copy[language];
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[error,setError]=useState(false),[reason,setReason]=useState<Record<string,string>>({});
 const lock=useRef(false),generation=useRef(0);
 async function api<T>(action:string,fields:Record<string,unknown>={}){return opportunityAction<T>(getClient,action,{scope_id:scopeId,...fields},ownerId);}
 async function load():Promise<State>{
  const status=await api<Status>('release_status');
  if(!status.enabled||!status.enrolled)return {status,balance:0,rows:[],alerts:[]};
  const [balance,rows,alerts]=await Promise.all([api<number>('balance'),api<Opportunity[]>('list'),api<Alert[]>('notifications')]);
  return {status,balance,rows,alerts};
 }
 useEffect(()=>{const n=++generation.current;setState(null);setBusy(false);lock.current=false;setFeedback('');setError(false);void load().then(x=>{if(generation.current===n)setState(x);}).catch(()=>{if(generation.current===n){setError(true);setFeedback(t.error);}});return()=>{generation.current++;};},[ownerId,scopeId,getClient,t.error]);
 const run=async(action:string,fields:Record<string,unknown>={})=>{
  if(lock.current)return;lock.current=true;setBusy(true);setFeedback('');setError(false);const n=generation.current;let saved=false;
  try{
   if(action!=='refresh'){await api(action,fields);saved=true;}
   const next=await load();if(generation.current!==n)return;setState(next);setFeedback(t.success);
  }catch{if(generation.current===n){setError(!saved);setFeedback(saved?t.savedReload:t.error);}}
  finally{if(generation.current===n){lock.current=false;setBusy(false);if(saved&&action==='unlock')onContactAdded();}}
 };
 return <section className="mb-3 rounded-xl border border-[#dfcfaf] bg-[#fffcf8] p-3" dir={language==='ar'?'rtl':'ltr'}>
  <h3 className="font-semibold text-[#563a2b]">{t.title}</h3>
  <button type="button" className={'mt-2 '+cls} disabled={busy} onClick={()=>void run('refresh')}>{t.refresh}</button>
  {feedback&&<p role={error?'alert':'status'} className="mt-2 text-sm">{feedback}</p>}
  {state&&<BusinessOpportunityPushAlerts ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} functionName="dalil-opportunities-release"/>}
  {!state?!feedback&&<p role="status">{t.loading}</p>:!state.status.enabled?<p className="mt-2 text-sm">{t.closed}</p>:!state.status.enrolled?<p className="mt-2 text-sm">{t.notEnrolled}</p>:<>
   <p className="my-2 text-sm"><strong>{t.credits} : {state.balance}</strong> · {t.unread} : {state.alerts.filter(x=>!x.read_at).length}</p>
   {!state.rows.length&&<p className="text-sm">{t.empty}</p>}
   {state.rows.map(q=>{const unread=state.alerts.some(a=>a.request_id===q.request_id&&!a.read_at);return <article className="my-2 rounded-xl border bg-white p-3 text-sm" key={q.request_id}>
    <strong>{q.title}</strong>{unread&&<span className="ms-2 text-xs font-semibold">{t.new}</span>}
    <p>{q.category} · {q.city} · {q.governorate}</p><p className="my-1 whitespace-pre-wrap">{q.description}</p><p className="text-xs">{t.expires} {new Date(q.expires_at).toLocaleString(language)}</p>
    {(q.budget_min!==null||q.budget_max!==null)&&<p className="text-xs">{t.budget} : {q.budget_min??'—'} / {q.budget_max??'—'} DT</p>}
    <div className="mt-2 flex flex-wrap gap-2">
     {unread&&<button type="button" className={cls} disabled={busy} onClick={()=>void run('mark_notification_read',{request_id:q.request_id})}>{t.read}</button>}
     {q.unlock_status==='locked'&&<button type="button" className={cls} disabled={busy||state.balance<1||q.slots_used>=3} onClick={()=>window.confirm(t.confirm)&&void run('unlock',{request_id:q.request_id})}>{t.unlock}</button>}
     {q.unlock_status==='unlocked'&&<p>{t.unlocked}</p>}
     {q.unlock_status==='refunded'&&<p>{t.refunded}</p>}
    </div>
    {q.unlock_status==='unlocked'&&<div className="mt-2 flex flex-wrap items-center gap-2"><select className={cls} value={reason[q.request_id]||reasons[0]} onChange={e=>setReason(old=>({...old,[q.request_id]:e.target.value}))}>{reasons.map((x,i)=><option key={x} value={x}>{t.reasons[i]}</option>)}</select><button className={cls} type="button" disabled={busy} onClick={()=>void run('report',{request_id:q.request_id,reason:reason[q.request_id]||reasons[0]})}>{t.report}</button></div>}
   </article>;})}
  </>}
 </section>;
}
