import {useCallback,useEffect,useRef,useState} from 'react';
import type {Draft} from '../../lib/businessCommunicationsWorkspace.mjs';
type Locale='fr'|'en'|'ar';
type Request={operation:'inspect'|'open';draftId:string;revision:number;language:Locale;receipt?:string;explicit?:true};
type Ready={status:'ready';draftId:string;revision:number;channel:'email'|'whatsapp';title:string;body:string;receipt:string;sent:false;deliveryVerified:false};
export type ManualPrepare=(request:Request)=>Promise<unknown>;
export type ManualOpen=(url:string)=>void;
const copy={
 fr:{inspect:'Vérifier et préparer le message',openEmail:'Ouvrir mon e-mail',openWhatsapp:'Ouvrir WhatsApp',hint:'Vérification de l’autorisation. Tu pourras relire le message dans ta messagerie avant de l’envoyer.',blocked:'Autorisation ou préparation non confirmée. Aucune messagerie ouverte.',busy:'Vérification en cours…',opened:'Ouverture de la messagerie demandée. Aucun envoi confirmé.',review:'Aperçu du message avec désabonnement',ack:'Je vérifie le destinataire et le message avant de l’envoyer.',cancel:'Annuler'},
 en:{inspect:'Check and prepare message',openEmail:'Open my email',openWhatsapp:'Open WhatsApp',hint:'Permission is checked. Review the message in your own messaging app before sending.',blocked:'Permission or preparation not confirmed. No composer opened.',busy:'Checking…',opened:'Composer opening requested. No sending confirmed.',review:'Message preview with unsubscribe',ack:'I will check the recipient and message before sending.',cancel:'Cancel'},
 ar:{inspect:'التحقق وإعداد الرسالة',openEmail:'فتح البريد الإلكتروني',openWhatsapp:'فتح واتساب',hint:'يتم التحقق من الموافقة. راجع الرسالة في تطبيق المراسلة قبل إرسالها.',blocked:'لم يتم تأكيد الموافقة أو الإعداد. لم يتم فتح تطبيق المراسلة.',busy:'جارٍ التحقق…',opened:'تم طلب فتح تطبيق المراسلة. لم يتم تأكيد الإرسال.',review:'معاينة الرسالة مع رابط إلغاء الاشتراك',ack:'سأتحقق من المستلم والرسالة قبل الإرسال.',cancel:'إلغاء'}
} as const;
function ready(v:unknown,d:Draft,revision:number):v is Ready{
 if(!v||typeof v!=='object')return false;
 const r=v as Partial<Ready>;
 return r.status==='ready'&&r.draftId===d.id&&r.revision===revision&&r.channel===d.channel&&r.title===d.title&&typeof r.body==='string'&&r.body.length<=4000&&typeof r.receipt==='string'&&/^[a-f0-9]{64}$/.test(r.receipt)&&r.sent===false&&r.deliveryVerified===false;
}
// Reject control characters without disabling the project's lint rule.
const hasControl=(value:string)=>Array.from(value).some(ch=>{const code=ch.charCodeAt(0);return code<32||code===127;});
function safeComposer(value:unknown,channel:Draft['channel']):value is string{
 if(typeof value!=='string'||value.length>8000||hasControl(value))return false;
 try{
  const u=new URL(value);
  if(channel==='whatsapp')return u.origin==='https://wa.me'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&/^\/[1-9]\d{6,14}$/.test(u.pathname)&&[...u.searchParams.keys()].join(',')==='text';
  if(u.protocol!=='mailto:'||u.host||u.hash||[...u.searchParams.keys()].join(',')!=='subject,body')return false;
  const to=decodeURIComponent(u.pathname);return /^[^\s,;<>@]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(to)&&!hasControl(to)&&!hasControl(u.searchParams.get('subject')||'');
 }catch{return false;}
}
export default function BusinessCommunicationsManualPanel({draft,revision,language,prepare,openComposer}:{draft:Draft;revision:number;language:Locale;prepare:ManualPrepare;openComposer:ManualOpen}){
 const t=copy[language],generation=useRef(0),working=useRef(false);
 const [preview,setPreview]=useState<Ready|null>(null),[ack,setAck]=useState(false),[status,setStatus]=useState<'idle'|'busy'|'blocked'|'opened'>('idle');
 // Invalidate every in-flight operation on scope change, cancellation or unmount.
 const invalidate=useCallback(()=>{generation.current++;working.current=false;},[]);
 useEffect(()=>{invalidate();setPreview(null);setAck(false);setStatus('idle');return invalidate;},[draft.id,revision,language,prepare,openComposer,invalidate]);
 const cancel=()=>{invalidate();setPreview(null);setAck(false);setStatus('idle')};
 const run=async(operation:'inspect'|'open')=>{
  if(working.current||operation==='open'&&(!preview||!ack))return;
  working.current=true;const g=++generation.current;setStatus('busy');
  try{
   const result=await prepare({operation,draftId:draft.id,revision,language,...(operation==='open'?{receipt:preview!.receipt,explicit:true as const}:{})});
   if(generation.current!==g)return;
   if(operation==='inspect'&&ready(result,draft,revision)){setPreview(result);setAck(false);setStatus('idle');return;}
   if(operation==='open'&&result&&typeof result==='object'){
    const r=result as {status?:string;channel?:string;url?:unknown;sent?:boolean;deliveryVerified?:boolean};
    if(r.status==='composer-ready'&&r.channel===draft.channel&&r.sent===false&&r.deliveryVerified===false&&safeComposer(r.url,draft.channel)){
     setPreview(null);setAck(false);openComposer(r.url);setStatus('opened');return;
    }
   }
   setPreview(null);setAck(false);setStatus('blocked');
  }catch{if(generation.current===g){setPreview(null);setAck(false);setStatus('blocked');}}
  finally{if(generation.current===g)working.current=false;}
 };
 return <div className="bcc-manual-panel">
  <small>{t.hint}</small>
  {preview?<><strong>{t.review}</strong><p className="bcc-draft-text">{preview.body}</p><label><input type="checkbox" checked={ack} disabled={status==='busy'} onChange={e=>setAck(e.target.checked)}/> {t.ack}</label><div className="bcc-actions"><button type="button" disabled={!ack||status==='busy'} onClick={()=>void run('open')}>{draft.channel==='email'?t.openEmail:t.openWhatsapp}</button><button type="button" onClick={cancel}>{t.cancel}</button></div></>:<div className="bcc-actions"><button type="button" disabled={status==='busy'} onClick={()=>void run('inspect')}>{t.inspect}</button></div>}
  {status!=='idle'&&<p role={status==='blocked'?'alert':'status'}>{t[status]}</p>}
 </div>;
}
