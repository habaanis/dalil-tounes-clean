import {useEffect,useId,useRef,useState} from 'react';
import type {CommunicationsContact} from '../../lib/businessCommunicationsContacts.mjs';
import type {EmailInvitationCommand} from '../../lib/businessCommunicationsPilotClient.mjs';
type Locale='fr'|'en'|'ar';
const copy={
 fr:{title:'Demander une autorisation e-mail',notice:'Pilote privé. Le lien doit être transmis volontairement au destinataire. Aucun message commercial ni consentement automatique.',contact:'Contact',choose:'Choisir un contact',issue:'Créer le lien de confirmation',busy:'Création…',ready:'Lien privé à transmettre au contact',copy:'Copier le lien',copied:'Lien copié',failed:'Invitation indisponible pour ce contact.',copyFailed:'Sélectionne le lien pour le copier manuellement.'},
 en:{title:'Request email permission',notice:'Private pilot. Share the link voluntarily with the recipient. No commercial message or automatic consent.',contact:'Contact',choose:'Choose a contact',issue:'Create confirmation link',busy:'Creating…',ready:'Private link to share with the contact',copy:'Copy link',copied:'Link copied',failed:'Invitation unavailable for this contact.',copyFailed:'Select the link to copy it manually.'},
 ar:{title:'طلب الموافقة عبر البريد الإلكتروني',notice:'اختبار خاص. شارك الرابط طوعاً مع المستلم. لا توجد رسائل تسويقية أو موافقة تلقائية.',contact:'جهة الاتصال',choose:'اختر جهة اتصال',issue:'إنشاء رابط التأكيد',busy:'جارٍ الإنشاء…',ready:'رابط خاص لمشاركته مع جهة الاتصال',copy:'نسخ الرابط',copied:'تم نسخ الرابط',failed:'الدعوة غير متاحة لجهة الاتصال هذه.',copyFailed:'حدد الرابط لنسخه يدوياً.'}
} as const;
export default function BusinessCommunicationsEmailInvitation({contacts,language,issue}:{contacts:CommunicationsContact[];language:Locale;issue:EmailInvitationCommand}){
 const t=copy[language],field=useId(),generation=useRef(0),working=useRef(false);
 const [contactId,setContactId]=useState(''),[link,setLink]=useState(''),[status,setStatus]=useState<'idle'|'busy'|'ready'|'copied'|'failed'|'copyFailed'>('idle');
 useEffect(()=>()=>{generation.current++;working.current=false;},[]);
 const valid=contacts.some(c=>c.id===contactId);
 const run=async()=>{
  if(working.current||!valid)return;
  working.current=true;const g=++generation.current;setLink('');setStatus('busy');
  try{
   const r=await issue({contactId,language});
   if(generation.current!==g)return;
   setLink(r.url);setStatus('ready');
  }catch{if(generation.current===g)setStatus('failed');}
  finally{if(generation.current===g)working.current=false;}
 };
 const copyLink=async()=>{if(!link)return;const g=generation.current;try{await navigator.clipboard.writeText(link);if(generation.current===g)setStatus('copied');}catch{if(generation.current===g)setStatus('copyFailed');}};
 return <section className="bcc-sharing">
  <h3>{t.title}</h3><p>{t.notice}</p>
  <label htmlFor={field}>{t.contact}</label>
  <select id={field} value={valid?contactId:''} disabled={status==='busy'} onChange={e=>{generation.current++;setContactId(e.target.value);setLink('');setStatus('idle');}}><option value="">{t.choose}</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name||c.company||t.contact}</option>)}</select>
  <div className="bcc-actions"><button type="button" disabled={!valid||status==='busy'} onClick={()=>void run()}>{status==='busy'?t.busy:t.issue}</button></div>
  {link&&valid&&<><label htmlFor={field+'-url'}>{t.ready}</label><input id={field+'-url'} type="text" readOnly value={link} dir="ltr" onFocus={e=>e.currentTarget.select()}/><div className="bcc-actions"><button type="button" onClick={()=>void copyLink()}>{t.copy}</button></div></>}
  {status==='failed'||status==='copyFailed'?<p role="alert">{t[status]}</p>:status==='copied'?<p role="status">{t.copied}</p>:null}
 </section>;
}
