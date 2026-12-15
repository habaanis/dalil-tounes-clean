import BusinessFollowSummaryConnected from '../business-connect/BusinessFollowSummaryConnected';
import BusinessCommunicationsReminderPanel from './BusinessCommunicationsReminderPanel';
import {createHostedOrderResultsCommand} from '../../lib/businessCommunicationsOrderResults.mjs';
import type {OrderResultsCommand} from '../../lib/businessCommunicationsOrderResults.mjs';
import {readExistingReminderSubscription,createReminderPermissionCommand} from '../../lib/businessCommunicationsReminderClient.mjs';
import type {ReminderPermissionCommand,ReminderSubscriptionReader} from '../../lib/businessCommunicationsReminderClient.mjs';
import type {CampaignCommand} from './BusinessCommunicationsCampaignPanel';
import type {ManualPrepare,ManualOpen} from './BusinessCommunicationsManualPanel';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {createCommunicationsPilotClient,type EmailInvitationCommand} from '../../lib/businessCommunicationsPilotClient.mjs';
import BusinessCommunicationsEmailInvitation from './BusinessCommunicationsEmailInvitation';
import { createCommunicationsPersistence } from '../../lib/businessCommunicationsPersistence.mjs';
import type { PersistenceStore } from '../../lib/businessCommunicationsPersistentWorkspace.mjs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadCommunicationsContactContext, type CommunicationsBrand, type CommunicationsContext } from '../../lib/businessCommunicationsContacts.mjs';
import './businessCommunicationsAccount.css';
import BusinessCommunicationsWorkspace from './BusinessCommunicationsWorkspace';
import BusinessCommunicationsSharePanel from './BusinessCommunicationsSharePanel';
import { loadPublishedCommunicationsShares } from '../../lib/businessCommunicationsPublished';
import type { ShareOption } from '../../lib/businessCommunicationsSharing.mjs';

type Locale = 'fr'|'en'|'ar';
type Props = {brand:CommunicationsBrand;ownerId:string;scopeId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;language?:Locale;onOpenContacts:()=>void;onOpenAgenda?:()=>void;loadShares?:()=>Promise<ShareOption[]>;loadPersistence?:()=>Promise<PersistenceStore>;issueEmailInvitation?:EmailInvitationCommand;prepareManual?:ManualPrepare;openComposer?:ManualOpen;campaignCommand?:CampaignCommand;reminderCommand?:ReminderPermissionCommand;readReminderSubscription?:ReminderSubscriptionReader;orderResultsCommand?:OrderResultsCommand};
const copy={
 fr:{title:'Mes communications',subtitle:'Ma journée commerciale',private:'Prévisualisation privée · sans envoi',hint:'Les relances proviennent de votre carnet Mes contacts. Aucun message ne peut être envoyé depuis cette version.',loading:'Vérification de vos relances…',unavailable:'Accès indisponible ou non autorisé.',paused:'Ce pilote est suspendu.',error:'Impossible de vérifier les relances.',retry:'Actualiser',contacts:'Mes contacts',count:'Contacts',overdue:'En retard',today:'Aujourd’hui',none:'Aucune relance arrivée à échéance.',due:'Relances à effectuer',unknown:'Contact sans nom',more:'relances supplémentaires. Retrouvez-les dans Mes contacts.',privacy:'Aucune autorisation de prospection n’est déduite des coordonnées. Les devis et rendez-vous seront raccordés séparément.'},
 en:{title:'My communications',subtitle:'My sales day',private:'Private preview · no sending',hint:'Follow-ups come from your existing My contacts address book. No message can be sent from this version.',loading:'Checking your follow-ups…',unavailable:'Access unavailable or unauthorized.',paused:'This pilot is paused.',error:'Unable to verify follow-ups.',retry:'Refresh',contacts:'My contacts',count:'Contacts',overdue:'Overdue',today:'Today',none:'No follow-ups due.',due:'Follow-ups to complete',unknown:'Unnamed contact',more:'additional follow-ups. Find them in My contacts.',privacy:'Marketing permission is never inferred from contact details. Quotes and appointments will be connected separately.'},
 ar:{title:'مراسلاتي',subtitle:'يومي التجاري',private:'معاينة خاصة · دون إرسال',hint:'تأتي المتابعات من دفتر جهات اتصالي الحالي. لا يمكن إرسال أي رسالة من هذه النسخة.',loading:'جارٍ التحقق من المتابعات…',unavailable:'الوصول غير متاح أو غير مصرح به.',paused:'هذا الاختبار متوقف مؤقتاً.',error:'تعذر التحقق من المتابعات.',retry:'تحديث',contacts:'جهات اتصالي',count:'جهات الاتصال',overdue:'متأخرة',today:'اليوم',none:'لا توجد متابعات مستحقة.',due:'المتابعات المطلوبة',unknown:'جهة اتصال بلا اسم',more:'متابعات إضافية. تجدها في جهات اتصالي.',privacy:'لا تُستنتج موافقة التسويق من بيانات الاتصال. سيتم ربط عروض الأسعار والمواعيد بشكل منفصل.'}
} as const;

// A separate explicit switch, OFF unless a later authorized pilot build enables it.
// This switch is not an authorization boundary; the existing store verifies identity and RLS.
export const businessCommunicationsPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_PILOT === 'true';
export const businessCommunicationsPersistenceEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_PERSISTENCE === 'true';
// Separate gate for the HTTP routes; keep disabled until an authorized hosted pilot is verified.
export const businessCommunicationsHttpPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_HTTP_PILOT === 'true';
export const businessCommunicationsResultsPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_RESULTS_PILOT === 'true';
export const businessCommunicationsRemindersPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_REMINDERS_PILOT === 'true';
export const businessCommunicationsEmailPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_EMAIL_PILOT === 'true';
export const businessCommunicationsManualPilotEnabled = import.meta.env.VITE_BUSINESS_COMMUNICATIONS_MANUAL_PILOT === 'true';
type State = {key:string;status:'loading'|'unavailable'|'paused'|'error'}|{key:string;status:'ready';data:CommunicationsContext};

// Key the entire private view even when embedded directly in a test or another owner screen.
export function BusinessCommunicationsAccountView(props:Props){
 return <BusinessCommunicationsAccountScoped key={JSON.stringify([props.brand,props.ownerId,props.scopeId])} {...props}/>;
}
function BusinessCommunicationsAccountScoped({brand,ownerId,scopeId,getClient,language='fr',onOpenContacts,onOpenAgenda,loadShares,loadPersistence,issueEmailInvitation,prepareManual,openComposer,campaignCommand,reminderCommand,readReminderSubscription,orderResultsCommand}:Props){
 const t=copy[language], heading=useId();
 const [revision,setRevision]=useState(0);
 const key=JSON.stringify([brand,ownerId,scopeId,revision]);
 const [state,setState]=useState<State>({key:'',status:'loading'});
 useEffect(()=>{
   let active=true;
   setState({key,status:'loading'});
   if(!ownerId||!scopeId){setState({key,status:'unavailable'});return;}
   void (async()=>{
     try{
       const data=await loadCommunicationsContactContext({client:await getClient(),brand,ownerId,scopeId,instant:new Date().toISOString()});
       if(!active)return;
       if(!data.available)setState({key,status:'unavailable'});
       else if(!data.writable)setState({key,status:'paused'});
       else setState({key,status:'ready',data});
     }catch{if(active)setState({key,status:'error'});}
   })();
   return()=>{active=false;};
 },[brand,ownerId,scopeId,getClient,key]);
 // Never display a previous owner/scope's result during a switch or refresh.
 const current:State=state.key===key?state:{key,status:'loading'};
 const data=current.status==='ready'?current.data:undefined;
 const names=new Map(data?.contacts.map(c=>[c.id,c]));
 const rows=data?.actions.slice(0,100)??[];
 const date=(value:string)=>new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
 return <section className="bc-communications" data-brand={brand==='Dalil Tounes'?'dalil':'lienora'} dir={language==='ar'?'rtl':'ltr'} aria-labelledby={heading}>
   <header><span className="bcc-eyebrow">{t.private}</span><h2 id={heading}>{t.title}</h2><p>{t.hint}</p></header>
   <div className="bcc-actions"><button type="button" onClick={()=>setRevision(v=>v+1)} disabled={current.status==='loading'}>{t.retry}</button><button type="button" onClick={onOpenContacts}>{t.contacts}</button></div>
   {current.status!=='ready'&&<p role="status">{t[current.status]}</p>}
   {data&&<div aria-live="polite">
      <h3>{t.subtitle}</h3>
      <div className="bcc-stats">
        <div><small>{t.count}</small><strong>{data.contacts.length}</strong></div>
        <div><small>{t.overdue}</small><strong>{data.actions.filter(a=>a.priority==='overdue').length}</strong></div>
        <div><small>{t.today}</small><strong>{data.actions.filter(a=>a.priority==='today').length}</strong></div>
      </div>
      <h3>{t.due}</h3>
      {!rows.length?<p>{t.none}</p>:<ul className="bcc-list">{rows.map(a=>{const c=names.get(a.id);return <li key={a.id}><div><strong>{c?.name||c?.company||t.unknown}</strong>{c?.name&&c.company&&<small>{c.company}</small>}</div><div className="bcc-due" data-priority={a.priority}><strong>{t[a.priority]}</strong><small>{date(a.due)}</small></div></li>;})}</ul>}
      {data.actions.length>rows.length&&<p>{data.actions.length-rows.length} {t.more}</p>}
   </div>}
   {data&&<BusinessCommunicationsReminderPanel key={key + ":ReminderPanel"} scopeId={scopeId} language={language} command={reminderCommand} readSubscription={readReminderSubscription??(reminderCommand?readExistingReminderSubscription:undefined)}/>}
   {data&&brand==='Dalil Tounes'&&issueEmailInvitation&&<BusinessCommunicationsEmailInvitation key={key+':email:'+language} contacts={data.contacts} language={language} issue={issueEmailInvitation}/>}
   {data&&import.meta.env.VITE_BUSINESS_FOLLOW_PROFESSIONAL==='true'&&<BusinessFollowSummaryConnected key={key+':followers'} brand={brand} scopeId={scopeId} language={language} getClient={getClient}/>}
   {data&&<BusinessCommunicationsWorkspace key={key + ":Workspace"} orderResultsScopeId={scopeId} orderResultsCommand={orderResultsCommand} scope={key} brand={brand} contacts={data.contacts} language={language} loadPersistence={loadPersistence} prepareManual={prepareManual} openComposer={openComposer}/>}
   {data&&loadShares&&<BusinessCommunicationsSharePanel key={key + ":SharePanel"} brand={brand} scopeId={scopeId} language={language} load={loadShares} onOpenAgenda={onOpenAgenda} campaignCommand={campaignCommand}/>}
   <p className="bcc-privacy">{t.privacy}</p>
 </section>;
}
export default function BusinessCommunicationsAccount(props:Props){
 const {getClient,brand,ownerId,scopeId}=props;
 const transport=useMemo(()=>{
  if(!businessCommunicationsPilotEnabled||!businessCommunicationsPersistenceEnabled||!businessCommunicationsHttpPilotEnabled||typeof window==='undefined')return undefined;
  try{return createCommunicationsPilotClient({brand,scopeId,ownerId,apiOrigin:window.location.origin,browserOrigin:window.location.origin,getClient,enabled:true});}catch{return undefined;}
 },[brand,scopeId,ownerId,getClient]);
 const reminderCommand=useMemo(()=>{
  if(!businessCommunicationsPilotEnabled||!businessCommunicationsPersistenceEnabled||!businessCommunicationsRemindersPilotEnabled)return undefined;
  try{return createReminderPermissionCommand({brand,scopeId,ownerId,getClient,enabled:true});}catch{return undefined;}
 },[brand,scopeId,ownerId,getClient]);
 const hostedResults=useMemo(()=>{
  if(!businessCommunicationsPilotEnabled||!businessCommunicationsPersistenceEnabled||!businessCommunicationsResultsPilotEnabled)return undefined;
  try{return createHostedOrderResultsCommand({brand,scopeId,ownerId,getClient,enabled:true});}catch{return undefined;}
 },[brand,scopeId,ownerId,getClient]);
 const openManualComposer=useCallback((url:string)=>{
  if(!businessCommunicationsManualPilotEnabled)return;
  const target=new URL(url);
  if(target.protocol!=='mailto:'&&target.origin!=='https://wa.me')throw Error('invalid-composer');
  window.location.assign(url);
 },[]);
 const loadPersistence=useCallback(async()=>createCommunicationsPersistence({client:await getClient(),brand,ownerId,scopeId,enabled:businessCommunicationsPersistenceEnabled}),[getClient,brand,ownerId,scopeId]);
 return businessCommunicationsPilotEnabled?<BusinessCommunicationsAccountView key={JSON.stringify([props.brand,props.ownerId,props.scopeId])} {...props} issueEmailInvitation={businessCommunicationsEmailPilotEnabled?transport?.issueEmailInvitation:undefined} prepareManual={businessCommunicationsManualPilotEnabled?transport?.prepareManual:undefined} openComposer={businessCommunicationsManualPilotEnabled&&transport?openManualComposer:undefined} campaignCommand={transport?.campaignCommand} reminderCommand={reminderCommand??transport?.reminderCommand} readReminderSubscription={undefined} orderResultsCommand={hostedResults??transport?.orderResultsCommand} loadPersistence={businessCommunicationsPersistenceEnabled?loadPersistence:undefined} loadShares={()=>Promise.resolve(props.getClient()).then(client=>loadPublishedCommunicationsShares({client,brand:props.brand,ownerId:props.ownerId,scopeId:props.scopeId}))}/>:null;
}
