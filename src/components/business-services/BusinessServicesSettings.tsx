import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

// Independent from Business Connect. The server remains the authority.
import { businessServicesPilotScopeId, businessServicesPilotBuildEnabled as releaseEnabled } from '../../lib/businessServicesPublic';
export { businessServicesPilotScopeId };
import {serviceButtonLabel,serviceLabelOptions,serviceLabelLocales,normalizeServiceLabels,validateServiceLabel,type ServiceLabels} from '../../lib/businessServiceLabels';
type Language='fr'|'en'|'ar';
type Props={ownerId:string;scopeId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;language?:Language;locked?:boolean;onChange?:(enabled:boolean)=>void;onAddService?:()=>void;addServiceUrl?:string};
type Setting={available:boolean;enabled:boolean;labels:ServiceLabels;labelsReady:boolean;publishedCount:number|null};
const copy={
 fr:{title:'Mes prestations',show:'Afficher le module dans ma mini-appli',hide:'Masquer le module',hint:'Vos prestations et vos demandes précédentes sont conservées si vous masquez ce module.',on:'Module activé',off:'Module masqué',busy:'Enregistrement…',error:'État non confirmé. Actualisez avant de réessayer.',refresh:'Actualiser'},
 en:{title:'My services',show:'Show services in my mini-app',hide:'Hide services',hint:'Your services and previous requests are kept when the module is hidden.',on:'Module enabled',off:'Module hidden',busy:'Saving…',error:'State not confirmed. Refresh before retrying.',refresh:'Refresh'},
 ar:{title:'خدماتي',show:'إظهار الخدمات في تطبيقي',hide:'إخفاء الخدمات',hint:'تبقى خدماتك وطلباتك السابقة محفوظة عند إخفاء هذه الوحدة.',on:'الخدمات مفعّلة',off:'الخدمات مخفية',busy:'جارٍ الحفظ…',error:'لم يتم تأكيد الحالة. حدّث الصفحة قبل إعادة المحاولة.',refresh:'تحديث'}
} as const;
const labelCopy={
 fr:{heading:'Intitulé du bouton',locale:'Langue de la vitrine',custom:'Intitulé personnalisé',save:'Enregistrer le nom',reset:'Nom par défaut',saved:'Intitulé enregistré.',invalid:'Saisissez un intitulé valide (28 caractères maximum).',hint:'Seul le nom du bouton change.'},
 en:{heading:'Button label',locale:'Showcase language',custom:'Custom label',save:'Save label',reset:'Default label',saved:'Label saved.',invalid:'Enter a valid label (28 characters maximum).',hint:'Only the button name changes.'},
 ar:{heading:'عنوان الزر',locale:'لغة الواجهة',custom:'عنوان مخصص',save:'حفظ العنوان',reset:'العنوان الافتراضي',saved:'تم حفظ العنوان.',invalid:'أدخل عنوانًا صالحًا (28 حرفًا كحد أقصى).',hint:'يتغير اسم الزر فقط.'}
} as const;
const publicationCopy={
 fr:{label:'Nom du bouton public',empty:'Module activé, mais aucune prestation publiée : le bouton reste invisible sur votre vitrine.',ready:'Au moins une prestation est publiée. Le bouton peut apparaître dans Business et Portfolio.',unknown:'Publication non vérifiée. Actualisez pour connaître son état.',add:'Ajouter une prestation',refresh:'Actualiser la publication',explanation:"Créez une prestation avec ou sans photo, puis soumettez-la à validation. Changer le nom du bouton ne crée pas une prestation."},
 en:{label:'Public button name',empty:'Module enabled, but no service is published: the button remains hidden on your showcase.',ready:'At least one service is published. The button can appear in Business and Portfolio.',unknown:'Publication not verified. Refresh to check.',add:'Add a service',refresh:'Refresh publication',explanation:"Create a service with or without a photo and submit it for approval. Changing the button name does not create a service."},
 ar:{label:'اسم الزر العام',empty:'الوحدة مفعّلة، ولكن لا توجد خدمة منشورة: يبقى الزر مخفيًا في واجهتك.',ready:'توجد خدمة منشورة واحدة على الأقل. يمكن أن يظهر الزر في Business وPortfolio.',unknown:'لم يتم التحقق من النشر. حدّث الحالة.',add:'إضافة خدمة',refresh:'تحديث حالة النشر',explanation:"أضف خدمة مع صورة أو بدونها وأرسلها للمراجعة. تغيير اسم الزر لا ينشئ خدمة."}
} as const;
async function readSetting(client:SupabaseClient,ownerId:string,scopeId:string):Promise<Setting|null>{
 const auth=await client.auth.getUser();
 if(auth.error||auth.data.user?.id!==ownerId||auth.data.user?.is_anonymous===true)return null;
 const access=await client.from('professional_profile_access').select('entreprise_id').eq('user_id',ownerId).eq('entreprise_id',scopeId).maybeSingle();
 if(access.error||!access.data)return null;
 const result=await client.from('entreprise').select('id,business_services_available,business_services_enabled').eq('id',scopeId).maybeSingle();
 if(result.error||result.data?.id!==scopeId||result.data.business_services_available!==true||typeof result.data.business_services_enabled!=='boolean')return null;
 const [labelRows,published]=await Promise.all([client.from('dalil_business_services_labels').select('locale,label').eq('scope_id',scopeId),client.rpc('dalil_public_services',{p_scope:scopeId,p_limit:1})]);
 return {available:true,enabled:result.data.business_services_enabled,labels:normalizeServiceLabels(labelRows.data),labelsReady:!labelRows.error,publishedCount:published.error||!Array.isArray(published.data)?null:published.data.length};
}
export default function BusinessServicesSettings({ownerId,scopeId,getClient,language='fr',locked=false,onChange,onAddService,addServiceUrl}:Props){
 const allowed=releaseEnabled&&scopeId===businessServicesPilotScopeId&&Boolean(ownerId);
 const [setting,setSetting]=useState<Setting|null>(null);
 const [revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false);
 const [labelLocale,setLabelLocale]=useState<Language>(language);
 const [labelDraft,setLabelDraft]=useState('');
 const [labelNotice,setLabelNotice]=useState('');
 const [failed,setFailed]=useState(false);
 const generation=useRef(0),gate=useRef(false);
 const callback=useRef(onChange);callback.current=onChange;
 const t=copy[language],lt=labelCopy[language],pt=publicationCopy[language];
 useEffect(()=>{setLabelDraft(setting?.labels[labelLocale]??'');},[setting?.labels,labelLocale]);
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
 async function saveLabel(value:string){
   if(!allowed||!setting?.labelsReady||locked||gate.current||failed)return;
   const next=validateServiceLabel(value);
   if(next===null){setLabelNotice(lt.invalid);return;}
   gate.current=true;setBusy(true);setLabelNotice('');const request=generation.current,locale=labelLocale;
   try{
     const client=await getClient();const current=await readSetting(client,ownerId,scopeId);
     if(!current?.labelsReady||(current.labels[locale]??'')!==(setting.labels[locale]??'')||generation.current!==request)throw Error('Label changed');
     const result=await client.rpc('dalil_owner_set_services_label',{p_scope:scopeId,p_locale:locale,p_label:next});
     if(result.error||result.data!==next)throw Error('Save not confirmed');
     const confirmed=await readSetting(client,ownerId,scopeId);
     if(!confirmed?.labelsReady||(confirmed.labels[locale]??'')!==next)throw Error('Readback not confirmed');
     if(generation.current===request){setSetting(confirmed);setLabelDraft(next);setLabelNotice(lt.saved);callback.current?.(confirmed.enabled);}
   }catch{if(generation.current===request){setFailed(true);setLabelNotice(t.error);}}
   finally{if(generation.current===request){gate.current=false;setBusy(false);}}
 }
 if(!allowed||!setting)return null;
 return <section aria-label={t.title} dir={language==='ar'?'rtl':'ltr'} style={{border:'1px solid #d5bd85',borderRadius:12,padding:12,margin:'12px 0',background:'#fffdf7',color:'#173c31',display:'grid',gap:8}}>
   <strong>{t.title}</strong><span role="status">{failed?t.error:setting.enabled?t.on:t.off}</span>
   <small>{t.hint}</small>
   <div style={{display:'grid',gap:6,padding:8,border:'1px solid #d5bd85',borderRadius:8}}>
     <span>{pt.label} : <strong>{serviceButtonLabel(setting.labels,language)}</strong></span>
     {setting.enabled&&!failed&&<small role="status">{setting.publishedCount===null?pt.unknown:setting.publishedCount===0?pt.empty:pt.ready}</small>}
     <small>{pt.explanation}</small>
     {setting.enabled&&!failed&&!locked&&(onAddService?<button type="button" disabled={busy} onClick={onAddService} style={{minHeight:44}}>{pt.add}</button>:addServiceUrl?<a href={addServiceUrl} style={{minHeight:44,display:'flex',alignItems:'center',textDecoration:'underline'}}>{pt.add}</a>:null)}
     {!failed&&<button type="button" disabled={busy} onClick={()=>setRevision(v=>v+1)} style={{minHeight:36}}>{pt.refresh}</button>}
   </div>
   {failed?<button type="button" onClick={()=>setRevision(v=>v+1)} style={{minHeight:44}}>{t.refresh}</button>:<button type="button" disabled={busy||locked} onClick={()=>void save()} style={{minHeight:44,border:'1px solid #bca16b',borderRadius:9,background:'#174538',color:'white',padding:8}}>{busy?t.busy:setting.enabled?t.hide:t.show}</button>}
   {setting.labelsReady&&<details><summary>{lt.heading}</summary>
     <label style={{display:'grid',gap:4,marginTop:8}}>{lt.locale}<select disabled={busy||locked||failed} value={labelLocale} onChange={e=>{setLabelLocale(e.target.value as Language);setLabelNotice('');}}>{serviceLabelLocales.map(locale=><option key={locale} value={locale}>{locale.toUpperCase()}</option>)}</select></label>
     <div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'8px 0'}}>{serviceLabelOptions[labelLocale].map(name=><button type="button" disabled={busy||locked||failed} key={name} onClick={()=>setLabelDraft(name)}>{name}</button>)}</div>
     <label style={{display:'grid',gap:4}}>{lt.custom}<input disabled={busy||locked||failed} maxLength={28} value={labelDraft} placeholder={serviceButtonLabel(undefined,labelLocale)} onChange={e=>{setLabelDraft(e.target.value);setLabelNotice('');}}/></label>
     <small>{lt.hint}</small>
     <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:8}}><button type="button" disabled={busy||locked||failed} onClick={()=>void saveLabel(labelDraft)}>{lt.save}</button><button type="button" disabled={busy||locked||failed} onClick={()=>void saveLabel('')}>{lt.reset}</button></div>
     {labelNotice&&<p role="status">{labelNotice}</p>}
   </details>}
 </section>;
}
