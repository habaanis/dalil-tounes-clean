import GuestLinks from './BusinessAgendaGuestLinks';
import BusinessAgendaPushAlerts from './BusinessAgendaPushAlerts';
import { useEffect, useRef, useState } from 'react';
import { businessAgendaPilotScopeId, callAgendaPilot, verifyAgendaPilot, makePilotCapability, parsePilotCapability, type AgendaPilotClient, type Capability } from '../../lib/businessAgendaPilot.mjs';
import type { DayAvailability } from '../../lib/businessAgenda.mjs';

export {businessAgendaPilotScopeId};
const buildEnabled=import.meta.env.VITE_BUSINESS_AGENDA_PILOT==='true';
// The menu can remain visible for an already identified pilot account during a
// transient connection error. Appointment data still requires the server check.
export function useBusinessAgendaPilotAccess(ownerId:string|undefined,scopeId:string|undefined,getClient:AgendaPilotClient){
 const identity=buildEnabled&&ownerId&&scopeId===businessAgendaPilotScopeId?ownerId+':'+scopeId:'';
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<{identity:string;attempt:number;allowed:boolean}|null>(null);
 useEffect(()=>{
  let alive=true;
  if(identity)void verifyAgendaPilot(getClient,ownerId,scopeId,buildEnabled).then(allowed=>{if(alive)setResult({identity,attempt,allowed});});
  return()=>{alive=false;};
 },[identity,ownerId,scopeId,getClient,attempt]);
 const settled=Boolean(identity&&result?.identity===identity&&result.attempt===attempt);
 return {eligible:!!identity,available:settled&&result?.allowed===true,checking:!!identity&&!settled,retry:()=>setAttempt(n=>n+1)};
}
export function useBusinessAgendaPilot(ownerId:string|undefined,scopeId:string|undefined,getClient:AgendaPilotClient){
 return useBusinessAgendaPilotAccess(ownerId,scopeId,getClient).available;
}
export function BusinessAgendaAccessStatus({checking,retry,language}:{checking:boolean;retry:()=>void;language:Locale}){
 const c={
  fr:{title:'Mon agenda',checking:'Vérification de votre accès à l’agenda…',error:'L’accès à l’agenda n’a pas pu être confirmé. Réessayez sans quitter votre compte.',retry:'Réessayer mon agenda'},
  en:{title:'My agenda',checking:'Checking your agenda access…',error:'Your agenda access could not be confirmed. Retry without leaving your account.',retry:'Retry my agenda'},
  ar:{title:'مواعيدي',checking:'جارٍ التحقق من صلاحية الوصول…',error:'تعذّر تأكيد الوصول إلى المواعيد. أعد المحاولة دون مغادرة حسابك.',retry:'إعادة محاولة فتح المواعيد'}
 }[language];
 return <section aria-label={c.title} className="space-y-3"><h2 className="text-xl font-semibold text-[#62212a]">{c.title}</h2><p role={checking?'status':'alert'} className="text-sm">{checking?c.checking:c.error}</p>{!checking&&<button type="button" className="min-h-11 rounded-xl border border-[#d9c397] bg-white px-3 py-2 text-sm font-semibold text-[#62212a]" onClick={retry}>{c.retry}</button>}</section>;
}
type Locale='fr'|'ar'|'en';
type Settings={enabled:boolean;duration:number;week:DayAvailability[];live?:boolean};
type Slot={startAt:string;endAt:string;time:string};
type Appointment={id:string;customerName?:string;customerPhone?:string;subject:string;startAt:string;endAt:string;status:string;deadline:string|null;urgent:boolean};
type Customer={reservation_id:string;subject:string;starts_at:string;ends_at:string;status:string;deadline:string|null};
type PilotNotice={appointmentId:string;revision:number;kind:string;createdAt:string;startAt:string;currentStatus:string};
const noticeCopy={
 fr:{heading:'Notifications',empty:'Aucune notification de test.',hint:'Actualisation automatique pendant que cet écran est ouvert. Les alertes du téléphone sont gérées séparément.',error:'Notifications indisponibles. Réessayez.',refresh:'Actualiser les notifications',current:'État actuel',requested:'Nouvelle demande de rendez-vous',offered:'Rendez-vous accepté, à confirmer',confirmed:'Rendez-vous confirmé',refused:'Demande refusée',expired:'Demande expirée',cancelled_customer:'Annulation par le client',cancelled_professional:'Annulation par le professionnel',completed:'Rendez-vous terminé',response_reminder:'Une réponse est attendue',reminder_24h:'Rappel : rendez-vous dans moins de 24 h',reminder_2h:'Rappel : rendez-vous dans moins de 2 h'},
 en:{heading:'Notifications',empty:'No test notifications.',hint:'Automatically refreshes while this screen is open. Device alerts are managed separately.',error:'Notifications unavailable. Try again.',refresh:'Refresh notifications',current:'Current status',requested:'New appointment request',offered:'Appointment accepted, please confirm',confirmed:'Appointment confirmed',refused:'Request declined',expired:'Request expired',cancelled_customer:'Cancelled by customer',cancelled_professional:'Cancelled by business',completed:'Appointment completed',response_reminder:'A response is required',reminder_24h:'Reminder: appointment in less than 24 hours',reminder_2h:'Reminder: appointment in less than 2 hours'},
 ar:{heading:'الإشعارات',empty:'لا توجد إشعارات تجريبية.',hint:'تحديث تلقائي أثناء فتح هذه الشاشة. تتم إدارة إشعارات الهاتف بشكل منفصل.',error:'الإشعارات غير متاحة. أعد المحاولة.',refresh:'تحديث الإشعارات',current:'الحالة الحالية',requested:'طلب موعد جديد',offered:'تم قبول الموعد، يرجى التأكيد',confirmed:'تم تأكيد الموعد',refused:'تم رفض الطلب',expired:'انتهت مهلة الطلب',cancelled_customer:'ألغاه العميل',cancelled_professional:'ألغاه المهني',completed:'تم الموعد',response_reminder:'الرد مطلوب',reminder_24h:'تذكير: الموعد خلال أقل من 24 ساعة',reminder_2h:'تذكير: الموعد خلال أقل من ساعتين'}
} as const;
const copy={
 fr:{title:'Mon agenda',test:'Espace de test privé — rendez-vous fictifs uniquement. Les deux téléphones doivent être connectés au même compte professionnel. Aucun paiement ni contact réel. Alertes de test uniquement.',pro:'Professionnel',customer:'Client test',refresh:'Actualiser',settings:'Mes disponibilités',enabled:'Autoriser les demandes de test',duration:'Durée (min)',save:'Enregistrer',saved:'Paramètres enregistrés.',days:['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'],from:'Début',to:'Fin',pauseFrom:'Début pause',pauseTo:'Fin pause',list:'Demandes de test',empty:'Aucun rendez-vous de test.',date:'Date (Tunisie)',slots:'Voir les créneaux',noSlots:'Aucun créneau disponible.',choose:'Choisir un créneau',urgent:'Demande urgente',create:'Créer une demande fictive',code:'Code de suivi privé',codeHint:'Conservez ce code sur votre téléphone de test. Ne le partagez pas publiquement.',lookup:'Retrouver mon rendez-vous',retry:'Réessayer la même demande',confirm:'Confirmer',cancel:'Annuler',accept:'Accepter',refuse:'Refuser',complete:'Terminer',error:'Action non confirmée. Actualisez ou réessayez ; aucune réussite n’est supposée.',invalid:'Vérifiez les horaires et le code.',disabled:'Les demandes de test sont désactivées.',loading:'Chargement…',deadline:'Réponse avant',status:{requested:'Demande reçue',offered:'En attente du client',confirmed:'Confirmé',expired:'Expiré',refused:'Refusé',cancelled_customer:'Annulé par le client',cancelled_professional:'Annulé par le professionnel',completed:'Terminé'}},
 en:{title:'My agenda',test:'Private test area — fictional appointments only. Both phones must be signed into the same business account. No real payment or contact. Test alerts only.',pro:'Business',customer:'Test customer',refresh:'Refresh',settings:'My availability',enabled:'Allow test requests',duration:'Duration (min)',save:'Save',saved:'Settings saved.',days:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],from:'From',to:'Until',pauseFrom:'Break start',pauseTo:'Break end',list:'Test requests',empty:'No test appointments.',date:'Date (Tunisia)',slots:'Find available times',noSlots:'No available times.',choose:'Choose a time',urgent:'Urgent request',create:'Create test request',code:'Private tracking code',codeHint:'Keep this code on your test phone. Do not share it publicly.',lookup:'Find my appointment',retry:'Retry the same request',confirm:'Confirm',cancel:'Cancel',accept:'Accept',refuse:'Decline',complete:'Complete',error:'Action unconfirmed. Refresh or retry; success is not assumed.',invalid:'Check hours and code.',disabled:'Test requests are disabled.',loading:'Loading…',deadline:'Respond by',status:{requested:'Request received',offered:'Waiting for customer',confirmed:'Confirmed',expired:'Expired',refused:'Declined',cancelled_customer:'Customer cancelled',cancelled_professional:'Business cancelled',completed:'Completed'}},
 ar:{title:'مواعيدي',test:'مساحة اختبار خاصة — مواعيد افتراضية فقط. يجب تسجيل الدخول إلى نفس الحساب المهني على الهاتفين. لا دفع أو جهات اتصال حقيقية. إشعارات تجريبية فقط.',pro:'المهني',customer:'عميل تجريبي',refresh:'تحديث',settings:'أوقات توفري',enabled:'السماح بالطلبات التجريبية',duration:'المدة (دقيقة)',save:'حفظ',saved:'تم حفظ الإعدادات.',days:['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'],from:'البداية',to:'النهاية',pauseFrom:'بداية الاستراحة',pauseTo:'نهاية الاستراحة',list:'الطلبات التجريبية',empty:'لا توجد مواعيد تجريبية.',date:'التاريخ (تونس)',slots:'عرض الأوقات المتاحة',noSlots:'لا توجد أوقات متاحة.',choose:'اختر وقتًا',urgent:'طلب عاجل',create:'إنشاء طلب تجريبي',code:'رمز متابعة خاص',codeHint:'احتفظ بالرمز على هاتف الاختبار ولا تنشره.',lookup:'البحث عن موعدي',retry:'إعادة محاولة نفس الطلب',confirm:'تأكيد',cancel:'إلغاء',accept:'قبول',refuse:'رفض',complete:'إنهاء',error:'لم يتم تأكيد الإجراء. حدّث أو أعد المحاولة.',invalid:'تحقّق من الأوقات والرمز.',disabled:'الطلبات التجريبية معطلة.',loading:'جارٍ التحميل…',deadline:'الرد قبل',status:{requested:'طلب جديد',offered:'بانتظار العميل',confirmed:'مؤكد',expired:'انتهت المهلة',refused:'مرفوض',cancelled_customer:'ألغاه العميل',cancelled_professional:'ألغاه المهني',completed:'تم الموعد'}}
} as const;
const button='min-h-11 rounded-xl border border-[#d9c397] bg-white px-3 py-2 text-sm font-semibold text-[#62212a] disabled:opacity-40';
const primary='min-h-11 rounded-xl bg-[#8f2530] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const field='min-w-0 w-full rounded-lg border border-[#d9c397] bg-white p-2 text-sm';
const panel='rounded-xl border border-[#e5d8bb] p-3';
const dayFor=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const defaultDate=()=>dayFor(new Date(Date.now()+86400000));
function isSettings(v:unknown):v is Settings{
 if(!v||typeof v!=='object')return false;
 const s=v as Settings;
 return (s.live===undefined||typeof s.live==='boolean')&&typeof s.enabled==='boolean'&&[30,60,90,120].includes(s.duration)&&Array.isArray(s.week)&&s.week.length===7&&s.week.every(d=>d&&typeof d.open==='boolean'&&['from','to','breakFrom','breakTo'].every(k=>typeof d[k as keyof DayAvailability]==='string'));
}
const rowsOf=<T,>(v:unknown):T[]=>{if(!Array.isArray(v))throw Error('unavailable');return v as T[];};

function PilotInbox({ownerId,scopeId,getClient,language,cap,version,live=false}:{ownerId:string;scopeId:string;getClient:AgendaPilotClient;language:Locale;cap?:Capability;version:number;live?:boolean}){
 const t=noticeCopy[language], statuses=copy[language].status;
 const [notices,setNotices]=useState<PilotNotice[]>([]);
 const [failed,setFailed]=useState(false),[reload,setReload]=useState(0),[loading,setLoading]=useState(true);
 const id=cap?.id,token=cap?.token;
 useEffect(()=>{
  let alive=true,active=false;
  async function refresh(){
   if(active||document.visibilityState==='hidden')return;
   active=true;
   try{
    const result=await callAgendaPilot(getClient,ownerId,scopeId,id&&token?{op:'customer_notices',id,token}:{op:'owner_notices'});
    const rows=rowsOf<PilotNotice>(result);
    if(alive){setNotices(rows);setFailed(false);}
   }catch{if(alive){setNotices([]);setFailed(true);}}
   finally{active=false;if(alive)setLoading(false);}
  }
  void refresh();
  const interval=window.setInterval(()=>void refresh(),60000);
  const resume=()=>{if(document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',resume);
  return()=>{alive=false;window.clearInterval(interval);document.removeEventListener('visibilitychange',resume);};
 },[ownerId,scopeId,getClient,id,token,version,reload]);
 const dt=(v:string)=>new Intl.DateTimeFormat(language,{timeZone:'Africa/Tunis',dateStyle:'medium',timeStyle:'short'}).format(new Date(v));
 return <section className={panel} aria-label={t.heading}><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{t.heading} ({notices.length})</h3><button type="button" className={button} onClick={()=>setReload(n=>n+1)}>{t.refresh}</button></div><p className="mt-1 text-xs">{t.hint}</p>{failed?<p role="alert" className="mt-2 text-sm">{t.error}</p>:loading?<p role="status" className="mt-2 text-sm">{copy[language].loading}</p>:notices.length===0?<p className="mt-2 text-sm">{live?({fr:'Aucune notification.',en:'No notifications.',ar:'لا توجد إشعارات.'}[language]):t.empty}</p>:<div className="mt-2 max-h-80 space-y-2 overflow-y-auto">{notices.map(n=><article key={n.appointmentId+':'+n.revision+':'+n.kind} className="rounded-lg border border-[#e5d8bb] p-2 text-sm"><strong>{t[n.kind as keyof typeof t]??n.kind}</strong><p>{dt(n.startAt)}</p><p className="text-xs">{t.current}: {statuses[n.currentStatus as keyof typeof statuses]??n.currentStatus} · {dt(n.createdAt)}</p></article>)}</div>}</section>;
}

export default function BusinessAgendaAccount({ownerId,scopeId,getClient,language='fr',showTestControls=false}:{ownerId:string;scopeId:string;getClient:AgendaPilotClient;language?:Locale;showTestControls?:boolean}){
 const t=copy[language];
 const liveCopy={fr:{info:'Agenda professionnel — rendez-vous sur invitation privée, sans paiement. Le client conserve son lien de suivi ; contactez-le pour l’informer de votre réponse.',list:'Demandes de rendez-vous',empty:'Aucun rendez-vous.',enabled:'Autoriser les nouvelles demandes'},en:{info:'Professional agenda — private invitation only, no payment. The customer keeps their tracking link; contact them with your response.',list:'Appointment requests',empty:'No appointments.',enabled:'Allow new requests'},ar:{info:'مواعيد مهنية عبر دعوة خاصة دون دفع. يحتفظ العميل برابط المتابعة؛ اتصل به لإبلاغه بالرد.',list:'طلبات المواعيد',empty:'لا توجد مواعيد.',enabled:'السماح بالطلبات الجديدة'}}[language];
 const [role,setRole]=useState<'pro'|'customer'>('pro');
 const [settings,setSettings]=useState<Settings|null>(null);
 const live=settings?.live===true;
 // Only isolated browser fixtures opt in to the legacy test interface. No production caller does.
 const testMode=showTestControls&&!live;
 const closedCopy={fr:{info:'Les demandes de rendez-vous ne sont pas encore ouvertes. Vous pouvez préparer vos disponibilités et vos alertes.',empty:'Aucun rendez-vous actuellement.'},en:{info:'Appointment requests are not open yet. You can prepare your availability and alerts.',empty:'No appointments at present.'},ar:{info:'طلبات المواعيد غير مفتوحة بعد. يمكنك إعداد أوقات توفرك والتنبيهات.',empty:'لا توجد مواعيد حاليًا.'}}[language];
 const [items,setItems]=useState<Appointment[]>([]);
 const visibleItems=live||testMode?items:[];
 const [date,setDate]=useState(defaultDate);
 const [slots,setSlots]=useState<Slot[]|null>(null);
 const [picked,setPicked]=useState('');
 const [urgent,setUrgent]=useState(false);
 const [cap,setCap]=useState<Capability|null>(null);
 const [code,setCode]=useState('');
 const [pending,setPending]=useState<{cap:Capability;startAt:string;urgent:boolean}|null>(null);
 const [customer,setCustomer]=useState<Customer|null>(null);
 const [busy,setBusy]=useState(false);
 const [noticeVersion,setNoticeVersion]=useState(0);
 const [message,setMessage]=useState<'saved'|'error'|'invalid'|null>(null);
 const gate=useRef(false), generation=useRef(0);
 const dt=(value:string)=>new Intl.DateTimeFormat(language,{timeZone:'Africa/Tunis',dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
 const status=(value:string)=>t.status[value as keyof typeof t.status]??value;
 const api=(input:Record<string,unknown>)=>callAgendaPilot(getClient,ownerId,scopeId,input);
 const run=async(fn:(alive:()=>boolean)=>Promise<void>)=>{
   if(gate.current)return;
   gate.current=true;setBusy(true);setMessage(null);
   const request=generation.current, alive=()=>generation.current===request;
   try{await fn(alive);if(alive())setNoticeVersion(v=>v+1);}catch{if(alive())setMessage('error');}
   finally{if(alive()){gate.current=false;setBusy(false);}}
 };
 const load=()=>run(async alive=>{const s=await api({op:'settings'});if(!isSettings(s))throw Error('unavailable');const l=s.live===true||showTestControls?rowsOf<Appointment>(await api({op:'list'})):[];if(alive()){setSettings(s);setItems(l);if(s.live===true||!showTestControls)setRole('pro');}});
 useEffect(()=>{
   generation.current++;gate.current=false;setBusy(false);setSettings(null);setItems([]);setCap(null);setCode('');setPending(null);setCustomer(null);setSlots(null);setPicked('');
   void load();
   return()=>{generation.current++;gate.current=false;};
   // The account identity and stable client factory are the lifecycle boundary.
   // eslint-disable-next-line react-hooks/exhaustive-deps
 },[ownerId,scopeId,getClient]);
 const edit=(index:number,patch:Partial<DayAvailability>)=>setSettings(s=>s?{...s,week:s.week.map((d,i)=>i===index?{...d,...patch}:d)}:s);
 const save=()=>settings&&run(async alive=>{const s=await api({op:'configure',enabled:settings.enabled,duration:settings.duration,week:settings.week});if(!isSettings(s))throw Error('unavailable');if(alive()){setSettings(s);setSlots(null);setPicked('');setMessage('saved');}});
 const showSlots=()=>run(async alive=>{const list=rowsOf<Slot>(await api({op:'slots',date}));if(alive()){setSlots(list);setPicked('');}});
 const readCustomer=async(c:Capability,alive:()=>boolean)=>{const r=await api({op:'customer_read',...c}) as Customer;if(!r||r.reservation_id!==c.id)throw Error('unavailable');if(alive())setCustomer(r);};
 const create=()=>run(async alive=>{
   const request=pending??(picked&&slots?.some(s=>s.startAt===picked)?{cap:makePilotCapability(),startAt:picked,urgent}:null);
   if(!request){if(alive())setMessage('invalid');return;}
   if(alive()){setPending(request);setCap(request.cap);setCode(request.cap.id+'.'+request.cap.token);setCustomer(null);}
   const result=await api({op:'create',...request.cap,startAt:request.startAt,urgent:request.urgent}) as {id?:string};
   if(result?.id!==request.cap.id)throw Error('unavailable');
   if(alive())setPending(null);
   await readCustomer(request.cap,alive);
   const list=rowsOf<Appointment>(await api({op:'list'}));if(alive()){setItems(list);setSlots(null);setPicked('');}
 });
 const lookup=()=>run(async alive=>{const c=parsePilotCapability(code);if(!c){if(alive())setMessage('invalid');return;}if(alive()){setCap(c);setCustomer(null);}await readCustomer(c,alive);});
 const customerAction=(action:'confirm'|'cancel')=>cap&&run(async alive=>{await api({op:'customer_action',...cap,action});await readCustomer(cap,alive);});
 const ownerAction=(id:string,action:string)=>run(async alive=>{await api({op:'owner_action',id,action});const list=rowsOf<Appointment>(await api({op:'list'}));if(alive())setItems(list);});
 const page=(role:'pro'|'customer')=>{setRole(role);setMessage(null);if(role==='pro')void load();};
 return <section aria-label={t.title} lang={language} dir={language==='ar'?'rtl':'ltr'} className="space-y-3 text-[#292725]">
 <h2 className="text-xl font-semibold text-[#62212a]">{t.title}</h2><p className="text-sm">{live?liveCopy.info:testMode?t.test:closedCopy.info}</p>
 {testMode&&<div className="grid grid-cols-2 gap-2"><button type="button" disabled={busy} className={role==='pro'?primary:button} aria-pressed={role==='pro'} onClick={()=>page('pro')}>{t.pro}</button><button type="button" disabled={busy} className={role==='customer'?primary:button} aria-pressed={role==='customer'} onClick={()=>page('customer')}>{t.customer}</button></div>}
 {message&&<p role={message==='saved'?'status':'alert'} className="text-sm">{t[message]}</p>}
 {role==='pro'&&settings&&<BusinessAgendaPushAlerts key={ownerId+':'+scopeId} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} live={live} showTestControls={testMode}/>}
 {role==='pro'&&settings&&(live||testMode)&&<PilotInbox key={ownerId+':'+scopeId+':owner'} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} version={noticeVersion} live={live}/>}
 {role==='pro'&&live&&<GuestLinks key={ownerId+':'+scopeId} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} panel={panel} button={button} field={field}/>}
 {testMode&&role==='customer'&&customer&&cap&&customer.reservation_id===cap.id&&<PilotInbox key={ownerId+':'+scopeId+':'+cap.id} ownerId={ownerId} scopeId={scopeId} getClient={getClient} language={language} cap={cap} version={noticeVersion}/>}
 {!settings?<><p role="status">{t.loading}</p><button type="button" disabled={busy} className={button} onClick={load}>{t.refresh}</button></>:role==='pro'?<>
 <details className={panel}><summary className="font-semibold">{t.settings}</summary>
 <fieldset disabled={busy} className="mt-3 space-y-3">{(live||testMode)&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings({...settings,enabled:e.target.checked})}/>{live?liveCopy.enabled:t.enabled}</label>}
 <label className="grid gap-1 text-sm">{t.duration}<select className={field} value={settings.duration} onChange={e=>setSettings({...settings,duration:Number(e.target.value)})}>{[30,60,90,120].map(v=><option key={v}>{v}</option>)}</select></label>
 {settings.week.map((d,i)=><div key={i} className={panel}><label className="flex gap-2 items-center text-sm font-medium"><input type="checkbox" checked={d.open} onChange={e=>edit(i,{open:e.target.checked})}/>{t.days[i]}</label>{d.open&&<div className="mt-2 grid grid-cols-2 gap-2">{(['from','to','breakFrom','breakTo'] as const).map(k=><label key={k} className="min-w-0 grid gap-1 text-xs">{t[k==='breakFrom'?'pauseFrom':k==='breakTo'?'pauseTo':k]}<input aria-label={t.days[i]+' '+t[k==='breakFrom'?'pauseFrom':k==='breakTo'?'pauseTo':k]} type="time" value={d[k]} className={field} onChange={e=>edit(i,{[k]:e.target.value})}/></label>)}</div>}</div>)}
 <button type="button" className={primary} onClick={save}>{t.save}</button></fieldset></details>
 <div className={panel}><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{testMode?t.list:liveCopy.list}</h3><button type="button" disabled={busy} className={button} onClick={load}>{t.refresh}</button></div>
 {!visibleItems.length&&<p className="mt-2 text-sm">{live?liveCopy.empty:testMode?t.empty:closedCopy.empty}</p>}{visibleItems.map(a=><article key={a.id} className="mt-3 border-t border-[#e5d8bb] pt-3 text-sm"><strong>{dt(a.startAt)} · {status(a.status)}</strong><p>{a.subject}</p>{live&&a.customerName&&<p>{a.customerName} · {a.customerPhone}</p>}{a.deadline&&<p>{t.deadline}: {dt(a.deadline)}</p>}<div className="mt-2 flex flex-wrap gap-2">{(a.status==='requested'?[['accept',t.accept],['refuse',t.refuse]]:a.status==='offered'||a.status==='confirmed'?[['cancel',t.cancel],...(a.status==='confirmed'&&Date.parse(a.endAt)<=Date.now()?[['complete',t.complete]]:[])]:[]).map(([action,label])=><button type="button" key={action} disabled={busy} className={button} onClick={()=>{if(action!=='cancel'||window.confirm(t.cancel+' ?'))void ownerAction(a.id,action);}}>{label}</button>)}</div></article>)}</div>
 </>:testMode?<>
 <div className={panel}><fieldset disabled={busy||!!pending} className="grid gap-2"><label className="grid gap-1 text-sm">{t.date}<input type="date" min={dayFor(new Date())} className={field} value={date} onChange={e=>{setDate(e.target.value);setSlots(null);setPicked('');}}/></label><button type="button" className={button} onClick={showSlots}>{t.slots}</button>{slots&&<>{slots.length?<label className="grid gap-1 text-sm">{t.choose}<select aria-label={t.choose} className={field} value={picked} onChange={e=>setPicked(e.target.value)}><option value="">{t.choose}</option>{slots.map(s=><option key={s.startAt} value={s.startAt}>{s.time}</option>)}</select></label>:<p>{t.noSlots}</p>}</>}<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={urgent} onChange={e=>setUrgent(e.target.checked)}/>{t.urgent}</label><button type="button" className={primary} disabled={!picked} onClick={create}>{t.create}</button></fieldset>{pending&&<button type="button" disabled={busy} className={button} onClick={create}>{t.retry}</button>}</div>
 <div className={panel}><label className="grid gap-1 text-sm">{t.code}<input aria-label={t.code} className={field} type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={code} disabled={busy} onChange={e=>{setCode(e.target.value);setCustomer(null);setCap(null);}}/></label><p className="mt-1 text-xs">{t.codeHint}</p><button type="button" disabled={busy||!code} className={'mt-2 '+button} onClick={lookup}>{t.lookup}</button>
 {customer&&<div className="mt-3 border-t border-[#e5d8bb] pt-2 text-sm"><strong>{status(customer.status)}</strong><p>{dt(customer.starts_at)}</p>{customer.deadline&&<p>{t.deadline}: {dt(customer.deadline)}</p>}<div className="mt-2 flex gap-2">{customer.status==='offered'&&<button type="button" className={primary} disabled={busy} onClick={()=>customerAction('confirm')}>{t.confirm}</button>}{['requested','offered','confirmed'].includes(customer.status)&&<button type="button" className={button} disabled={busy} onClick={()=>{if(window.confirm(t.cancel+' ?'))void customerAction('cancel');}}>{t.cancel}</button>}</div></div>}</div>
 </>:null}
 </section>;
}
