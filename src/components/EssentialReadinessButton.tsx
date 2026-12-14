import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabaseClient';
import {readinessAvailable,runReadiness,type ReadinessReport} from '../lib/essentialReadinessUi.mjs';

// Temporary, read-only control; mounted behind the existing admin verification.
export default function EssentialReadinessButton({owner,ar}:{owner:string;ar:boolean}){
 const tr=(fr:string,a:string)=>ar?a:fr;
 const [busy,setBusy]=useState(false);
 const [report,setReport]=useState<ReadinessReport|null>(null);
 const [error,setError]=useState(false);
 const mounted=useRef(false),locked=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const launch=async()=>{
  if(locked.current||!readinessAvailable(window.location.origin,Date.now()))return;
  locked.current=true;setBusy(true);setError(false);setReport(null);
  try{
   const result=await runReadiness({
    owner,origin:window.location.origin,now:Date.now,
    verifyOwner:async expected=>{
     if(!mounted.current)return false;
     const user=await supabase.auth.getUser();
     if(user.error||user.data.user?.id!==expected||!mounted.current)return false;
     const access=await supabase.rpc('dalil_registration_is_admin');
     return mounted.current&&!access.error&&access.data===true;
    },
    invoke:()=>supabase.functions.invoke('admin-essential-readiness',{method:'POST'}),
   });
   if(!mounted.current)return;
   if(result.ok)setReport(result.report);else setError(true);
  }finally{locked.current=false;if(mounted.current)setBusy(false)}
 };
 if(typeof window==='undefined'||!readinessAvailable(window.location.origin,Date.now()))return null;
 const state=(value:string)=>value==='confirmed'?tr('Confirmé','مؤكد'):tr('Non confirmé','غير مؤكد');
 return <section className="rounded-xl border border-[#D4AF37] bg-white p-4 space-y-3" aria-label={tr('Diagnostic temporaire','تشخيص مؤقت')}>
  <h2 className="font-semibold">{tr('Diagnostic technique','التشخيص التقني')}</h2>
  <p className="text-sm">{tr('Vérification en lecture seule. Aucune fiche publiée, aucun message envoyé.','فحص للقراءة فقط. لا نشر للبطاقات ولا إرسال للرسائل.')}</p>
  <button type="button" className="rounded-lg bg-[#07543F] px-4 py-2 text-white disabled:opacity-50" onClick={()=>{void launch()}} disabled={busy}>{busy?tr('Diagnostic en cours…','جارٍ التشخيص…'):tr('Lancer le diagnostic','بدء التشخيص')}</button>
  {busy&&<p role="status">{tr('Vérification sécurisée…','جارٍ الفحص الآمن…')}</p>}
  {error&&<p role="alert">{tr('Diagnostic non confirmé. Aucune opération de publication effectuée.','لم يتم تأكيد التشخيص. لم تُجرَ أي عملية نشر.')}</p>}
  {report&&<div role="status" className="space-y-2">
   <p>Supabase : {state(report.transport.database)} · Airtable : {state(report.transport.airtable)}</p>
   <p>{tr('Résultat Airtable','نتيجة Airtable')} : {report.airtableDiagnostic.airtableHttp===null?'—':`HTTP ${report.airtableDiagnostic.airtableHttp}`} · {report.airtableDiagnostic.airtableReason}</p>
   <p className="text-xs">{tr('Tu peux transmettre une capture de ce résultat.','يمكنك إرسال لقطة شاشة لهذه النتيجة.')}</p>
   <pre dir="ltr" className="max-w-full overflow-auto whitespace-pre-wrap break-all rounded bg-gray-50 p-2 text-xs">{JSON.stringify(report,null,2)}</pre>
  </div>}
 </section>;
}
