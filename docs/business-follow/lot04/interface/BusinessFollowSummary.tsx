import {useEffect,useState} from 'react';
type Channel='push'|'email'|'whatsapp'|'sms';
type Count={channel:Channel;active:number;pending:number;revoked:number;expired:number};
type Result={status:'available';channels:Count[];commercialSending:false}|{status:'unavailable'};
const copy={
 fr:{channel:'Canal',title:'Mes abonnements clients',note:'Comptages par canal. Un même client peut suivre plusieurs canaux. Aucun envoi commercial activé.',push:'Push',email:'E-mail',whatsapp:'WhatsApp',sms:'SMS',active:'Confirmés',pending:'En attente',revoked:'Retirés',expired:'Expirés',unavailable:'Accès aux abonnements non confirmé.',loading:'Chargement…'},
 en:{channel:'Channel',title:'My customer subscriptions',note:'Counts by channel. A customer may follow several channels. Commercial sending is disabled.',push:'Push',email:'Email',whatsapp:'WhatsApp',sms:'SMS',active:'Confirmed',pending:'Pending',revoked:'Withdrawn',expired:'Expired',unavailable:'Subscription access not confirmed.',loading:'Loading…'},
 ar:{channel:'القناة',title:'اشتراكات الحرفاء',note:'الأعداد حسب القناة. يمكن للحريف متابعة عدة قنوات. الإرسال التجاري غير مفعّل.',push:'الإشعارات',email:'البريد الإلكتروني',whatsapp:'واتساب',sms:'رسائل قصيرة',active:'مؤكد',pending:'في الانتظار',revoked:'ملغى',expired:'منتهي',unavailable:'لم يتم تأكيد الوصول إلى الاشتراكات.',loading:'جارٍ التحميل…'}
} as const;
// load must be bound to the existing authenticated owner session; never a direct browser service-role RPC.
export default function BusinessFollowSummary({scopeId,language,load}:{scopeId:string;language?:string;load:(scopeId:string,signal:AbortSignal)=>Promise<Result>}){
 const locale=language==='ar'?'ar':language==='en'?'en':'fr',t=copy[locale];
 const [snapshot,setSnapshot]=useState<{scopeId:string;result:Result}|null>(null);
 useEffect(()=>{const ctrl=new AbortController();setSnapshot(null);void load(scopeId,ctrl.signal).then(result=>{if(!ctrl.signal.aborted)setSnapshot({scopeId,result});}).catch(()=>{if(!ctrl.signal.aborted)setSnapshot({scopeId,result:{status:'unavailable'}});});return()=>ctrl.abort();},[scopeId,load]);
 const result=snapshot?.scopeId===scopeId?snapshot.result:null;
 return <section className="bc-account" dir={locale==='ar'?'rtl':'ltr'} lang={locale} aria-label={t.title}><h2>{t.title}</h2><p className="bc-meta">{t.note}</p>
 {!result?<p role="status">{t.loading}</p>:result.status!=='available'?<p role="status">{t.unavailable}</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'start'}}><thead><tr><th scope="col">{t.channel}</th><th scope="col">{t.active}</th><th scope="col">{t.pending}</th><th scope="col">{t.revoked}</th><th scope="col">{t.expired}</th></tr></thead><tbody>{result.channels.map(row=><tr key={row.channel}><th scope="row">{t[row.channel]}</th><td>{row.active}</td><td>{row.pending}</td><td>{row.revoked}</td><td>{row.expired}</td></tr>)}</tbody></table></div>}
 </section>;
}
