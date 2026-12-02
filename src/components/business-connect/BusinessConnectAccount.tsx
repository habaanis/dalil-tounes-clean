import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import BusinessConnectPreview from '../../pages/BusinessConnectPreview';
import { createBusinessConnectStore } from '../../lib/businessConnectStore.mjs';
import type { BusinessConnectStore } from '../../lib/businessConnectStore.mjs';
import type { Contact } from '../../pages/BusinessConnectPreview';

export const businessConnectPilotEnabled = import.meta.env.VITE_BUSINESS_CONNECT_PILOT === 'true';
type Brand = 'Dalil Tounes' | 'Lienora France';
type Locale = 'fr'|'en'|'ar';
type Ready = {status:'ready';store:BusinessConnectStore;contacts:Contact[];writable:boolean};
type State = Ready | {status:'loading'|'unavailable'|'error'|'saved-reload'};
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
  useEffect(()=>{
    const request=++generation.current;
    gate.current=false;setBusy(false);setState({status:'loading'});
    if(!businessConnectPilotEnabled || !ownerId || !scopeId){setState({status:'unavailable'});return;}
    void (async()=>{
      try{
        const store=createBusinessConnectStore(await getClient(),brand,ownerId,scopeId);
        const result=await store.load();
        if(generation.current!==request)return;
        setState(result.available?{status:'ready',store,contacts:result.contacts,writable:result.writable}:{status:'unavailable'});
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
        if(generation.current===request)setState(result.available?{status:'ready',store:state.store,contacts:result.contacts,writable:result.writable}:{status:'unavailable'});
      }catch{if(generation.current===request)setState({status:'saved-reload'});}
    }catch(error){
      if(generation.current===request && error instanceof Error && error.message!=='duplicate')setState({status:'error'});
      throw error;
    }finally{if(generation.current===request){gate.current=false;setBusy(false);}}
  };
  return <section><button type="button" disabled={busy} onClick={()=>setRevision(v=>v+1)}>{t.retry}</button><BusinessConnectPreview brand={brand} initialLanguage={language} live={{contacts:state.contacts,writable:state.writable,busy,save:(contact,editing)=>run(store=>store.save(contact,editing)),importContacts:rows=>run(store=>store.importContacts(rows)),remove:id=>run(store=>store.remove(id))}}/></section>;
}
