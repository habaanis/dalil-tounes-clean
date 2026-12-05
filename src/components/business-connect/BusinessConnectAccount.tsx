import { useEffect, useRef, useState } from 'react';
import './businessConnectCompact.css';
import type { SupabaseClient } from '@supabase/supabase-js';
import BusinessConnectPreview from '../../pages/BusinessConnectPreview';
import BusinessOpportunityPushAlerts from './BusinessOpportunityPushAlerts';
import BusinessOpportunityAccount from './BusinessOpportunityAccount';
import { opportunityHostedEnabled } from '../../lib/opportunityHosted';
import { createBusinessConnectStore } from '../../lib/businessConnectStore.mjs';
import type { BusinessConnectStore, ConnectRequest } from '../../lib/businessConnectStore.mjs';
import type { Contact } from '../../pages/BusinessConnectPreview';

// Private pilot only. False remains an explicit emergency build switch.
// The database pilot row and existing RLS are authoritative.
export const businessConnectPilotEnabled = import.meta.env.VITE_BUSINESS_CONNECT_PILOT !== 'false';
export const businessConnectPilotScopeId = '36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export function useBusinessConnectPilot(ownerId:string|undefined,scopeId:string|undefined,getClient:()=>SupabaseClient|Promise<SupabaseClient>) {
  const identity=businessConnectPilotEnabled&&ownerId&&scopeId===businessConnectPilotScopeId?ownerId+':'+scopeId:'';
  const [verified,setVerified]=useState('');
  useEffect(()=>{
    let active=true;
    setVerified('');
    if(!identity||!ownerId||!scopeId)return;
    void (async()=>{
      try{
        const client=await getClient();
        const auth=await client.auth.getUser();
        if(auth.error||auth.data.user?.id!==ownerId||auth.data.user?.is_anonymous===true)return;
        const result=await client.from('dalil_business_connect_pilots').select('scope_id').eq('scope_id',scopeId).maybeSingle();
        if(active&&!result.error&&result.data?.scope_id===scopeId)setVerified(identity);
      }catch{ /* Missing table, offline, or denied: keep the module hidden. */ }
    })();
    return()=>{active=false;};
  },[identity,ownerId,scopeId,getClient]);
  return Boolean(identity&&verified===identity);
}
type Brand = 'Dalil Tounes' | 'Lienora France';
type Locale = 'fr'|'en'|'ar';
type Ready = {status:'ready';store:BusinessConnectStore;contacts:Contact[];incoming:ConnectRequest[];writable:boolean};
type State = Ready | {status:'loading'|'unavailable'|'error'|'saved-reload'};
const inboxCopy = {
  fr:{title:'Nouveaux contacts reçus',empty:'Aucune demande en attente.',accept:'Ajouter comme prospect',refuse:'Refuser',confirm:'Ajouter ces coordonnées au carnet comme prospect ?',discard:'Refuser et supprimer cette demande ?',duplicate:'Ce téléphone ou cet e-mail existe déjà. La demande reste en attente ; aucun contact n’a été modifié.',failed:'Action non confirmée. Actualisez le carnet.',notice:'Coordonnées transmises pour être recontacté au sujet de la demande, sans accord publicitaire. Les demandes non traitées expirent après 30 jours.',paused:'Les ajouts sont suspendus. Vous pouvez encore refuser les demandes.'},
  en:{title:'New contact requests',empty:'No pending requests.',accept:'Add as prospect',refuse:'Decline',confirm:'Add these details as a prospect?',discard:'Decline and delete this request?',duplicate:'This phone or email already exists. The request remains pending; no contact has changed.',failed:'Action not confirmed. Refresh the address book.',notice:'Details submitted for follow-up about the request, not marketing consent. Pending requests expire after 30 days.',paused:'New contacts are paused. You can still decline requests.'},
  ar:{title:'جهات الاتصال الجديدة',empty:'لا توجد طلبات في الانتظار.',accept:'إضافة كحريف محتمل',refuse:'رفض',confirm:'هل تريد إضافة هذه البيانات كحريف محتمل؟',discard:'هل تريد رفض هذا الطلب وحذفه؟',duplicate:'رقم الهاتف أو البريد الإلكتروني موجود بالفعل. يبقى الطلب في الانتظار دون تعديل جهات الاتصال.',failed:'لم يتم تأكيد الإجراء. حدّث الدليل.',notice:'تم إرسال البيانات للتواصل بشأن الطلب فقط، دون موافقة إعلانية. تنتهي الطلبات غير المعالجة بعد 30 يومًا.',paused:'الإضافات معلقة. لا يزال بإمكانك رفض الطلبات.'}
} as const;
const texts = {
  fr:{loading:'Vérification de l’accès Business Connect…',unavailable:'Business Connect n’est pas encore activé pour cet établissement.',error:'Carnet indisponible. Aucune opération non confirmée n’est affichée.',saved:'Modification confirmée. Impossible d’actualiser le carnet. Actualisez avant de poursuivre.',retry:'Actualiser mon carnet'},
  en:{loading:'Checking Business Connect access…',unavailable:'Business Connect is not active for this business.',error:'Address book unavailable. Unconfirmed changes are not displayed.',saved:'Change confirmed, but the address book could not be refreshed. Refresh before continuing.',retry:'Refresh address book'},
  ar:{loading:'جارٍ التحقق من صلاحيات Business Connect…',unavailable:'لم يتم تفعيل Business Connect لهذه المؤسسة.',error:'الدليل غير متاح. لا يتم عرض العمليات غير المؤكدة.',saved:'تم تأكيد التعديل ولكن تعذّر تحديث الدليل. حدّثه قبل المتابعة.',retry:'تحديث دليل الاتصال'}
} as const;

export default function BusinessConnectAccount({brand,ownerId,scopeId,getClient,language='fr'}:{brand:Brand;ownerId:string;scopeId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;language?:Locale}) {
  const [state,setState]=useState<State>({status:'loading'});
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const gate=useRef(false);
  const generation=useRef(0);
  const t=texts[language];
  const inbox=inboxCopy[language];
  const [requestError,setRequestError]=useState('');
  const [requestPage,setRequestPage]=useState(0);
  useEffect(()=>{
    const request=++generation.current;
    gate.current=false;setBusy(false);setRequestError('');setRequestPage(0);setState({status:'loading'});
    if(!businessConnectPilotEnabled || !ownerId || !scopeId){setState({status:'unavailable'});return;}
    void (async()=>{
      try{
        const store=createBusinessConnectStore(await getClient(),brand,ownerId,scopeId);
        const result=await store.load();
        if(generation.current!==request)return;
        setState(result.available?{status:'ready',store,contacts:result.contacts,incoming:result.incoming,writable:result.writable}:{status:'unavailable'});
      }catch{if(generation.current===request)setState({status:'error'});}
    })();
    return ()=>{generation.current++;};
  },[brand,ownerId,scopeId,getClient,revision]);
  if(state.status!=='ready')return <section role={state.status==='error'?'alert':'status'}><p>{state.status==='loading'?t.loading:state.status==='unavailable'?t.unavailable:state.status==='saved-reload'?t.saved:t.error}</p>{state.status!=='loading'&&<button type="button" onClick={()=>setRevision(v=>v+1)}>{t.retry}</button>}</section>;
  const run=async(operation:(store:BusinessConnectStore)=>Promise<void>)=>{
    if(gate.current)throw Error('unconfirmed');
    const request=generation.current;
    gate.current=true;setBusy(true);
    try{
      await operation(state.store);
      if(generation.current!==request)return;
      try{
        const result=await state.store.load();
        if(generation.current===request)setState(result.available?{status:'ready',store:state.store,contacts:result.contacts,incoming:result.incoming,writable:result.writable}:{status:'unavailable'});
      }catch{if(generation.current===request)setState({status:'saved-reload'});}
    }catch(error){
      if(generation.current===request && error instanceof Error && error.message!=='duplicate')setState({status:'error'});
      throw error;
    }finally{if(generation.current===request){gate.current=false;setBusy(false);}}
  };
  const handleRequest=async(id:string,accept:boolean)=>{
    if(busy||(accept&&!state.writable)||!window.confirm(accept?inbox.confirm:inbox.discard))return;
    setRequestError('');
    try{await run(store=>accept?store.acceptRequest(id):store.refuseRequest(id));}
    catch(error){setRequestError(error instanceof Error&&error.message==='duplicate'?inbox.duplicate:inbox.failed);}
  };
  const requestPages=Math.max(1,Math.ceil(state.incoming.length/10));
  const shownRequestPage=Math.min(requestPage,requestPages-1);
  return <section className="bc-account">{brand==='Dalil Tounes'&&scopeId===businessConnectPilotScopeId&&opportunityHostedEnabled&&<BusinessOpportunityAccount key={'hosted:'+ownerId+':'+scopeId} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} onContactAdded={()=>setRevision(v=>v+1)}/>}{brand==='Dalil Tounes'&&scopeId===businessConnectPilotScopeId&&!opportunityHostedEnabled&&import.meta.env.VITE_BUSINESS_OPPORTUNITIES_PUSH_PILOT==='true'&&<BusinessOpportunityPushAlerts key={ownerId+':'+scopeId} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language}/>}<details className="bc-inbox" dir={language==='ar'?'rtl':'ltr'}>
    <summary style={{cursor:'pointer',fontWeight:600}}>{inbox.title} ({state.incoming.length})</summary>
    <p style={{fontSize:13}}>{inbox.notice}</p>{!state.writable&&<p>{inbox.paused}</p>}
    {requestError&&<p role="alert">{requestError}</p>}
    {!state.incoming.length&&<p>{inbox.empty}</p>}
    {state.incoming.slice(shownRequestPage*10,shownRequestPage*10+10).map(request=><article key={request.id} className="bc-contact-row">
      <strong>{request.name||request.company}</strong>{request.name&&request.company&&<p>{request.company}</p>}
      {request.phone&&<p dir="ltr">{request.phone}</p>}{request.email&&<p dir="ltr">{request.email}</p>}
      <small>{new Date(request.receivedAt).toLocaleString(language)}</small>
      <div className="bc-row">
        {state.writable&&<button type="button" disabled={busy} onClick={()=>void handleRequest(request.id,true)}>{inbox.accept}</button>}
        <button type="button" disabled={busy} onClick={()=>void handleRequest(request.id,false)}>{inbox.refuse}</button>
      </div>
    </article>)}
    {requestPages>1&&<div className="bc-row"><button type="button" disabled={shownRequestPage===0} onClick={()=>setRequestPage(shownRequestPage-1)} aria-label={language==='ar'?'السابق':language==='en'?'Previous':'Précédent'}>‹</button><span className="bc-meta">{shownRequestPage+1}/{requestPages}</span><button type="button" disabled={shownRequestPage+1>=requestPages} onClick={()=>setRequestPage(shownRequestPage+1)} aria-label={language==='ar'?'التالي':language==='en'?'Next':'Suivant'}>›</button></div>}
  </details><button type="button" disabled={busy} onClick={()=>setRevision(v=>v+1)}>{t.retry}</button><BusinessConnectPreview brand={brand} initialLanguage={language} live={{contacts:state.contacts,writable:state.writable,busy,save:(contact,editing)=>run(store=>store.save(contact,editing)),importContacts:rows=>run(store=>store.importContacts(rows)),remove:id=>run(store=>store.remove(id))}}/></section>;
}
