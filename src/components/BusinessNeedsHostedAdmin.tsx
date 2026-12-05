import {useEffect,useRef,useState} from 'react';
import {useLanguage} from '../context/LanguageContext';
import BusinessNeedForm from './BusinessNeedForm';
import type {PilotNeedInput} from '../lib/businessNeedsPilot.mjs';
import {opportunityAction,opportunityHostedScope} from '../lib/opportunityHosted';
const getClient=()=>import('../lib/supabaseClient').then(m=>m.supabase);
type RequestRow={id:string;title:string;category:string;city:string;governorate:string;status:string;urgency:string;created_at:string;expires_at:string|null};
type ReportRow={id:string;request_id:string;reason:string;status:string};
type Snapshot={enabled:boolean;enrolled:boolean;scope_id:string;requests:RequestRow[];reports:ReportRow[]};
const cls='min-h-10 rounded-lg border border-[#d4bf93] bg-white px-3 py-2 text-sm disabled:opacity-50';
const copy={
 fr:{title:'Opportunités commerciales',closed:'Service privé préparé, actuellement fermé.',desc:'Pilote privé Aux Saveurs d’Anis. Aucun achat ni paiement. Les demandes historiques restent séparées.',refresh:'Actualiser',enroll:'Activer le portefeuille pilote (5 crédits gratuits)',consent:'Je confirme l’accord du professionnel pour participer au pilote.',pause:'Suspendre le professionnel',resume:'Réactiver le professionnel',add:'Enregistrer une demande',approve:'Valider et alerter Aux Saveurs d’Anis',confirm:'Le métier et la localisation correspondent-ils à ce professionnel ? Confirmer l’invitation.',close:'Clôturer / refuser',withdraw:'Retirer le consentement et les coordonnées',confirmClose:'Confirmer cette action ?',source:'Origine de la demande',reports:'Signalements',refund:'Restituer le crédit après vérification',reject:'Refuser la restitution',verified:'Problème vérifié',note:'Motif de vérification',loading:'Vérification…',error:'Action non confirmée. Vérifiez les droits, le consentement et les doublons.',success:'Action enregistrée.',empty:'Aucune demande privée.',pending:'En attente',approved:'Validée',closedRow:'Clôturée',rejected:'Refusée',reasons:['Contact invalide','Fraude confirmée','Erreur de la plateforme']},
 ar:{title:'الفرص التجارية',closed:'الخدمة الخاصة جاهزة لكنها مغلقة حاليًا.',desc:'اختبار خاص لمؤسسة Aux Saveurs d’Anis. دون شراء أو دفع. الطلبات السابقة منفصلة.',refresh:'تحديث',enroll:'تفعيل محفظة الاختبار (5 أرصدة مجانية)',consent:'أؤكد موافقة المهني على المشاركة.',pause:'تعليق حساب المهني',resume:'إعادة التفعيل',add:'تسجيل طلب',approve:'اعتماد الطلب وإشعار Aux Saveurs d’Anis',confirm:'هل المهنة والموقع مناسبان؟ أكد الدعوة.',close:'إغلاق / رفض',withdraw:'سحب الموافقة وبيانات الاتصال',confirmClose:'تأكيد الإجراء؟',source:'مصدر الطلب',reports:'البلاغات',refund:'إرجاع الرصيد بعد التحقق',reject:'رفض الإرجاع',verified:'تم التحقق من المشكلة',note:'سبب التحقق',loading:'جارٍ التحقق…',error:'الإجراء غير مؤكد. تحقق من الصلاحيات والموافقة والتكرار.',success:'تم تسجيل الإجراء.',empty:'لا طلبات خاصة.',pending:'قيد الانتظار',approved:'معتمد',closedRow:'مغلق',rejected:'مرفوض',reasons:['بيانات غير صالحة','احتيال مؤكد','خطأ المنصة']},
 en:{title:'Business opportunities',closed:'Private service prepared, currently closed.',desc:'Private Aux Saveurs d’Anis pilot. No purchase or payment. Historical requests remain separate.',refresh:'Refresh',enroll:'Enroll pilot wallet (5 free credits)',consent:'I confirm the professional agreed to participate.',pause:'Suspend professional',resume:'Reactivate professional',add:'Record request',approve:'Approve and alert Aux Saveurs d’Anis',confirm:'Does this request match the professional’s activity and location? Confirm invitation.',close:'Close / reject',withdraw:'Withdraw consent and contact details',confirmClose:'Confirm this action?',source:'Request source',reports:'Reports',refund:'Return credit after verification',reject:'Reject refund',verified:'Issue verified',note:'Verification note',loading:'Checking…',error:'Action not confirmed. Check access, consent and duplicates.',success:'Action recorded.',empty:'No private requests.',pending:'Pending',approved:'Approved',closedRow:'Closed',rejected:'Rejected',reasons:['Invalid contact','Confirmed fraud','Platform error']}
} as const;
const sourceOptions=['phone','whatsapp','site','app'] as const;
const reasons=['invalid_contact','confirmed_fraud','platform_error'] as const;
export default function BusinessNeedsHostedAdmin(){
 const {language}=useLanguage();const lang=language==='ar'?'ar':language==='en'?'en':'fr';const t=copy[lang];
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[form,setForm]=useState(false),[consent,setConsent]=useState(false),[feedback,setFeedback]=useState(''),[error,setError]=useState(false);
 const [source,setSource]=useState<typeof sourceOptions[number]>('phone');
 const [decisions,setDecisions]=useState<Record<string,{verified:boolean;note:string;reason:string}>>({});
 const lock=useRef(false);
 const load=async()=>{const x=await opportunityAction<Snapshot>(getClient,'admin_snapshot');if(x.scope_id!==opportunityHostedScope)throw Error('scope');setData(x);};
 useEffect(()=>{let mounted=true;void opportunityAction<Snapshot>(getClient,'admin_snapshot').then(x=>{if(mounted&&x.scope_id===opportunityHostedScope)setData(x);}).catch(()=>{if(mounted){setError(true);setFeedback(t.error);}});return()=>{mounted=false;};},[t.error]);
 const run=async(action:string,fields:Record<string,unknown>={})=>{
  if(lock.current)return false;lock.current=true;setBusy(true);setFeedback('');setError(false);
  let saved=false;
  try{if(action!=='refresh'){await opportunityAction(getClient,action,fields);saved=true;}await load();setFeedback(t.success);return true;}
  catch{setError(true);setFeedback(saved?t.success+' '+t.refresh:t.error);return saved;}
  finally{lock.current=false;setBusy(false);}
 };
 const submit=async(input:PilotNeedInput)=>{
  const ok=await run('submit',{source,requester_kind:input.requesterKind,title:input.title,description:input.description,category:input.category,governorate:input.governorate,city:input.city,urgency:input.urgency,deadline:input.deadline||null,budget_min:input.budget_min?Number(input.budget_min):null,budget_max:input.budget_max?Number(input.budget_max):null,name:input.contact_name,company:input.company_name,phone:input.contact_phone,whatsapp:input.sameWhatsApp?input.contact_phone:input.whatsapp,email:input.contact_email,consent:input.consent});
  return ok?null:t.error;
 };
 const labels:Record<string,string>={pending_review:t.pending,approved:t.approved,closed:t.closedRow,rejected:t.rejected};
 return <section className="mx-auto my-4 max-w-5xl rounded-2xl border border-[#dcc79a] bg-[#fffcf8] p-4" dir={lang==='ar'?'rtl':'ltr'}>
  <h2 className="text-xl font-semibold text-[#4a1d43]">{t.title}</h2><p className="my-2 text-sm">{t.desc}</p>
  <button className={cls} type="button" disabled={busy} onClick={()=>void run('refresh')}>{t.refresh}</button>
  {feedback&&<p role={error?'alert':'status'} className="my-2 text-sm">{feedback}</p>}
  {!data?!feedback&&<p role="status">{t.loading}</p>:<>
   {!data.enabled?<p role="status" className="my-3">{t.closed}</p>:<div className="my-3 space-y-3">
    {!data.enrolled?<><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t.consent}</label>
    <div className="flex flex-wrap gap-2"><button className={cls} disabled={busy||!consent} onClick={()=>void run('enroll',{scope_id:data.scope_id,consent:true})}>{t.enroll}</button><button className={cls} disabled={busy||!consent} onClick={()=>void run('set_enrollment',{scope_id:data.scope_id,enabled:true,consent:true})}>{t.resume}</button></div></>:<button className={cls} disabled={busy} onClick={()=>window.confirm(t.confirmClose)&&void run('set_enrollment',{scope_id:data.scope_id,enabled:false,consent:false})}>{t.pause}</button>}
    <div className="flex flex-wrap items-center gap-2"><label className="text-sm">{t.source} <select className={cls} value={source} onChange={e=>setSource(e.target.value as typeof sourceOptions[number])}>{sourceOptions.map(s=><option key={s} value={s}>{s==='phone'?(lang==='ar'?'الهاتف':lang==='en'?'Phone':'Téléphone'):s==='app'?(lang==='ar'?'التطبيق':'Application'):s==='site'?'Site':'WhatsApp'}</option>)}</select></label><button className={cls} disabled={busy} onClick={()=>setForm(true)}>{t.add}</button></div>
    <BusinessNeedForm isOpen={form} onClose={()=>setForm(false)} onHostedSubmit={submit}/>
   </div>}
   {data.requests.length===0&&<p className="my-3 text-sm">{t.empty}</p>}
   {data.requests.map(q=><article key={q.id} className="my-2 rounded-xl border bg-white p-3 text-sm"><strong>{q.title}</strong><p>{q.category} · {q.city} · {labels[q.status]||q.status}</p><div className="mt-2 flex flex-wrap gap-2">
    {data.enabled&&data.enrolled&&q.status==='pending_review'&&<button className={cls} disabled={busy} onClick={()=>window.confirm(t.confirm)&&void run('approve',{request_id:q.id,scope_ids:[data.scope_id]})}>{t.approve}</button>}
    {['pending_review','approved'].includes(q.status)&&<button className={cls} disabled={busy} onClick={()=>window.confirm(t.confirmClose)&&void run('close_request',{request_id:q.id,withdraw_consent:false})}>{t.close}</button>}
    <button className={cls} disabled={busy} onClick={()=>window.confirm(t.confirmClose)&&void run('close_request',{request_id:q.id,withdraw_consent:true})}>{t.withdraw}</button>
   </div></article>)}
   {data.reports.length>0&&<h3 className="mt-4 font-semibold">{t.reports}</h3>}
   {data.reports.map(q=>{const d=decisions[q.id]||{verified:false,note:'',reason:'invalid_contact'};const set=(patch:Partial<typeof d>)=>setDecisions(old=>({...old,[q.id]:{...d,...patch}}));return <article key={q.id} className="my-2 rounded-xl border bg-white p-3 text-sm"><p>{data.requests.find(x=>x.id===q.request_id)?.title||q.request_id} · {q.reason} · {q.status}</p>{q.status==='pending'&&<div className="mt-2 space-y-2"><label className="flex gap-2"><input type="checkbox" checked={d.verified} onChange={e=>set({verified:e.target.checked})}/>{t.verified}</label><select className={cls} value={d.reason} onChange={e=>set({reason:e.target.value})}>{reasons.map((x,i)=><option key={x} value={x}>{t.reasons[i]}</option>)}</select><label className="block">{t.note}<input className="block w-full rounded border p-2" maxLength={500} value={d.note} onChange={e=>set({note:e.target.value})}/></label><div className="flex flex-wrap gap-2"><button className={cls} disabled={busy||!d.verified||!d.note.trim()} onClick={()=>window.confirm(t.confirmClose)&&void run('decide_report',{report_id:q.id,verified:true,reason:d.reason,verification_note:d.note})}>{t.refund}</button><button className={cls} disabled={busy} onClick={()=>window.confirm(t.confirmClose)&&void run('decide_report',{report_id:q.id,verified:false,reason:d.reason,verification_note:d.note})}>{t.reject}</button></div></div>}</article>;})}
  </>}
 </section>;
}
