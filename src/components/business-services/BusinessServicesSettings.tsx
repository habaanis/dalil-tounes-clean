import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

// Independent from Business Connect. The server remains the authority.
import { businessServicesPilotScopeId, businessServicesPilotBuildEnabled as releaseEnabled } from '../../lib/businessServicesPublic';
export { businessServicesPilotScopeId };
type Language='fr'|'en'|'ar';
type Props={ownerId:string;scopeId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;language?:Language;locked?:boolean;onChange?:(enabled:boolean)=>void};
type Setting={available:boolean;enabled:boolean};
const copy={
 fr:{title:'Mes prestations',show:'Afficher le module dans ma mini-appli',hide:'Masquer le module',hint:'Vos prestations et vos demandes précédentes sont conservées si vous masquez ce module.',on:'Module activé',off:'Module masqué',busy:'Enregistrement…',error:'État non confirmé. Actualisez avant de réessayer.',refresh:'Actualiser'},
 en:{title:'My services',show:'Show services in my mini-app',hide:'Hide services',hint:'Your services and previous requests are kept when the module is hidden.',on:'Module enabled',off:'Module hidden',busy:'Saving…',error:'State not confirmed. Refresh before retrying.',refresh:'Refresh'},
 ar:{title:'خدماتي',show:'إظهار الخدمات في تطبيقي',hide:'إخفاء الخدمات',hint:'تبقى خدماتك وطلباتك السابقة محفوظة عند إخفاء هذه الوحدة.',on:'الخدمات مفعّلة',off:'الخدمات مخفية',busy:'جارٍ الحفظ…',error:'لم يتم تأكيد الحالة. حدّث الصفحة قبل إعادة المحاولة.',refresh:'تحديث'}
} as const;
async function readSetting(client:SupabaseClient,ownerId:string,scopeId:string):Promise<Setting|null>{
 const auth=await client.auth.getUser();
 if(auth.error||auth.data.user?.id!==ownerId||auth.data.user?.is_anonymous===true)return null;
 const access=await client.from('professional_profile_access').select('entreprise_id').eq('user_id',ownerId).eq('entreprise_id',scopeId).maybeSingle();
 if(access.error||!access.data)return null;
 const result=await client.from('entreprise').select('id,business_services_available,business_services_enabled').eq('id',scopeId).maybeSingle();
 if(result.error||result.data?.id!==scopeId||result.data.business_services_available!==true||typeof result.data.business_services_enabled!=='boolean')return null;
 return {available:true,enabled:result.data.business_services_enabled};
}
export default function BusinessServicesSettings({ownerId,scopeId,getClient,language='fr',locked=false,onChange}:Props){
 const allowed=releaseEnabled&&scopeId===businessServicesPilotScopeId&&Boolean(ownerId);
 const [setting,setSetting]=useState<Setting|null>(null);
 const [revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const generation=useRef(0),gate=useRef(false);
 const callback=useRef(onChange);callback.current=onChange;
 const t=copy[language];
 useEffect(()=>{
   const request=++generation.current;gate.current=false;setSetting(null);setBusy(false);setFailed(false);callback.current?.(false);
   if(allowed)void (async()=>{try{const next=await readSetting(await getClient(),ownerId,scopeId);
   if(generation.current===request){setSetting(next);callback.current?.(next?.enabled===true);}}catch{/* Fail closed on missing schema or access. */}})();
   return()=>{generation.current++;};
 },[allowed,ownerId,scopeId,getClient,revision]);
 async function save(){
   if(!allowed||!setting?.available||locked||gate.current||failed)return;
   gate.current=true;setBusy(true);const request=generation.current;const next=!setting.enabled;
   try{
     const client=await getClient();const current=await readSetting(client,ownerId,scopeId);
     if(!current||current.enabled!==setting.enabled||generation.current!==request)throw Error('Settings changed');
     const result=await client.rpc('dalil_owner_set_services_enabled',{p_scope:scopeId,p_enabled:next});
     if(result.error||result.data!==next)throw Error('Save not confirmed');
     const confirmed=await readSetting(client,ownerId,scopeId);
     if(!confirmed||confirmed.enabled!==next)throw Error('Readback not confirmed');
     if(generation.current===request){setSetting(confirmed);callback.current?.(next);}
   }catch{if(generation.current===request){setFailed(true);callback.current?.(false);}}
   finally{if(generation.current===request){gate.current=false;setBusy(false);}}
 }
 if(!allowed||!setting)return null;
 return <section aria-label={t.title} dir={language==='ar'?'rtl':'ltr'} style={{border:'1px solid #d5bd85',borderRadius:12,padding:12,margin:'12px 0',background:'#fffdf7',color:'#173c31',display:'grid',gap:8}}>
   <strong>{t.title}</strong><span role="status">{failed?t.error:setting.enabled?t.on:t.off}</span>
   <small>{t.hint}</small>
   {failed?<button type="button" onClick={()=>setRevision(v=>v+1)} style={{minHeight:44}}>{t.refresh}</button>:<button type="button" disabled={busy||locked} onClick={()=>void save()} style={{minHeight:44,border:'1px solid #bca16b',borderRadius:9,background:'#174538',color:'white',padding:8}}>{busy?t.busy:setting.enabled?t.hide:t.show}</button>}
 </section>;
}
