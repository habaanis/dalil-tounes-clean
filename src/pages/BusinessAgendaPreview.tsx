import { useState } from 'react';
import { addRequest, agendaAction, expireAppointments, availableSlots, defaultWeek, proposeReschedule, resolveReschedule, collectAgendaNotices, linkAgendaContact, agendaContactHistory, type AgendaNotice, type AgendaContact, type NoticeKind, type DayAvailability, type Appointment, type Action, type Status, type Result } from '../lib/businessAgenda.mjs';

type Lang='fr'|'ar'|'en';
const labels={
 fr:{heading:'Mon agenda',demo:'Démonstration isolée : aucune donnée réelle, aucun paiement ni message envoyé.',settings:'Paramètres de démonstration',enabled:'Activer les réservations',deposit:'Acompte demandé (DT, fictif)',duration:'Durée du rendez-vous',customer:'Vue client',professional:'Vue professionnel',date:'Date (Tunisie)',slot:'Créneau disponible',name:'Nom fictif',subject:'Motif du rendez-vous',urgent:'Demande urgente',send:'Demander un rendez-vous',off:'Les réservations sont désactivées.',empty:'Aucun rendez-vous dans cette simulation.',request:'Demandes et rendez-vous',deadline:'Réponse avant',depositLabel:'Acompte fictif',review:'Remboursement ou litige à examiner, aucun versement automatique.',hold:'Les demandes non acceptées ne bloquent pas le créneau. Après acceptation, le créneau est réservé temporairement.',time:'Horloge de simulation',advance:'Avancer de',reset:'Réinitialiser la simulation',busy:'Ce créneau est occupé.',invalid:'Vérifiez les champs et choisissez un créneau futur.',transition:'Cette action n’est plus possible. Vérifiez le délai.',choose:'Choisir un créneau',confirmed:'Confirmé',status:{requested:'Demande reçue',offered:'En attente du client',awaiting_deposit:'En attente de l’acompte fictif',confirmed:'Rendez-vous confirmé',expired:'Demande expirée',refused:'Refusé',cancelled_customer:'Annulé par le client',cancelled_professional:'Annulé par le professionnel',completed:'Terminé',disputed:'À examiner'},actions:{professional_accept:'Accepter',professional_refuse:'Refuser',customer_confirm:'Confirmer',demo_payment:'Simuler le paiement',customer_cancel:'Annuler ma demande',professional_cancel:'Annuler le rendez-vous',completed:'Marquer comme effectué',dispute:'Signaler un désaccord'},sample:'Client démo',sampleSubject:'Entretien de conseil',minutes:'min',hours:'h',reminders:'Les rappels sont informatifs : une réservation confirmée ne sera pas annulée automatiquement à deux heures du rendez-vous.'},
 en:{heading:'My agenda',demo:'Isolated demo: no real records, payments or messages.',settings:'Demo settings',enabled:'Enable bookings',deposit:'Required deposit (TND, simulated)',duration:'Appointment length',customer:'Customer view',professional:'Business view',date:'Date (Tunisia)',slot:'Available time',name:'Fictional name',subject:'Appointment reason',urgent:'Urgent request',send:'Request an appointment',off:'Bookings are disabled.',empty:'No appointments in this simulation.',request:'Requests and appointments',deadline:'Respond by',depositLabel:'Simulated deposit',review:'Refund or dispute requires review; no automatic transfer.',hold:'Unaccepted requests do not hold a slot. Acceptance temporarily holds it.',time:'Simulation clock',advance:'Advance by',reset:'Reset demo',busy:'This slot is occupied.',invalid:'Check fields and choose a future slot.',transition:'This action is no longer available. Check the deadline.',choose:'Choose a slot',confirmed:'Confirmed',status:{requested:'Request received',offered:'Waiting for customer',awaiting_deposit:'Waiting for simulated deposit',confirmed:'Appointment confirmed',expired:'Expired',refused:'Declined',cancelled_customer:'Customer cancelled',cancelled_professional:'Business cancelled',completed:'Completed',disputed:'Under review'},actions:{professional_accept:'Accept',professional_refuse:'Decline',customer_confirm:'Confirm',demo_payment:'Simulate payment',customer_cancel:'Cancel my request',professional_cancel:'Cancel appointment',completed:'Mark completed',dispute:'Report disagreement'},sample:'Demo customer',sampleSubject:'Consultation',minutes:'min',hours:'h',reminders:'Reminders are informational: a confirmed booking will not automatically expire two hours before the appointment.'},
 ar:{heading:'مواعيدي',demo:'عرض تجريبي معزول: لا بيانات حقيقية ولا مدفوعات أو رسائل.',settings:'إعدادات العرض',enabled:'تفعيل الحجوزات',deposit:'تسبقة مطلوبة (دينار، افتراضية)',duration:'مدة الموعد',customer:'واجهة العميل',professional:'واجهة المهني',date:'التاريخ (تونس)',slot:'وقت متاح',name:'اسم افتراضي',subject:'سبب الموعد',urgent:'طلب عاجل',send:'طلب موعد',off:'الحجوزات غير مفعّلة.',empty:'لا توجد مواعيد في هذا العرض.',request:'الطلبات والمواعيد',deadline:'الرد قبل',depositLabel:'تسبقة افتراضية',review:'استرجاع المبلغ أو النزاع قيد المراجعة، دون تحويل تلقائي.',hold:'الطلبات غير المقبولة لا تحجز الوقت. القبول يحجز الوقت مؤقتًا.',time:'ساعة المحاكاة',advance:'تقديم الساعة بمقدار',reset:'إعادة ضبط العرض',busy:'هذا الوقت محجوز.',invalid:'تحقّق من الحقول واختر وقتًا مستقبليًا.',transition:'هذا الإجراء لم يعد متاحًا، تحقّق من المهلة.',choose:'اختر وقتًا',confirmed:'مؤكد',status:{requested:'طلب جديد',offered:'بانتظار العميل',awaiting_deposit:'بانتظار التسبقة الافتراضية',confirmed:'موعد مؤكد',expired:'انتهت المهلة',refused:'مرفوض',cancelled_customer:'ألغاه العميل',cancelled_professional:'ألغاه المهني',completed:'تم الموعد',disputed:'قيد المراجعة'},actions:{professional_accept:'قبول',professional_refuse:'رفض',customer_confirm:'تأكيد',demo_payment:'محاكاة الدفع',customer_cancel:'إلغاء طلبي',professional_cancel:'إلغاء الموعد',completed:'تم الموعد',dispute:'الإبلاغ عن خلاف'},sample:'عميل تجريبي',sampleSubject:'استشارة',minutes:'د',hours:'س',reminders:'التذكيرات للإعلام فقط: لا يلغى الحجز المؤكد تلقائيًا قبل الموعد بساعتين.'}
} as const;
const minutes=60000;
const dayFor=(ms:number)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const extra={
 fr:{availability:'Mes disponibilités',working:'Jour ouvert',opening:'Début',closing:'Fin',pauseStart:'Début pause',pauseEnd:'Fin pause',pauseHint:'Les deux horaires de pause sont facultatifs, mais doivent être renseignés ensemble.',closed:'Dates exceptionnelles fermées',addClosed:'Bloquer la date',removeClosed:'Rouvrir',hoursHint:'Les rendez-vous confirmés et les créneaux déjà réservés ne sont pas annulés par ces réglages.',days:['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'],noSlot:'Aucun créneau disponible à cette date.',reschedule:'Proposer une autre date',newDate:'Nouvelle date',newSlot:'Nouveau créneau',submitMove:'Envoyer la proposition',dismiss:'Fermer',movePending:'Report proposé',moveHint:'Le rendez-vous confirmé initial reste valable jusqu’à l’accord des deux parties.',moveByCustomer:'Proposition du client',moveByPro:'Proposition du professionnel',acceptMove:'Accepter le report',declineMove:'Refuser le report',oldDate:'Date confirmée',paymentHint:'L’acompte fictif reste associé au rendez-vous. Aucun second paiement.',requestsOnly:'Les demandes non acceptées restent soumises aux nouvelles disponibilités.',invalidHours:'Horaires incorrects : aucun créneau proposé pour ce jour.'},
 en:{availability:'My availability',working:'Open day',opening:'From',closing:'Until',pauseStart:'Break starts',pauseEnd:'Break ends',pauseHint:'Both break times are optional but must be provided together.',closed:'Exceptional closed dates',addClosed:'Block date',removeClosed:'Reopen',hoursHint:'These settings do not cancel confirmed appointments or existing holds.',days:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],noSlot:'No available time on this date.',reschedule:'Propose another date',newDate:'New date',newSlot:'New time',submitMove:'Send proposal',dismiss:'Close',movePending:'Reschedule proposed',moveHint:'The original confirmed booking remains valid until both parties agree.',moveByCustomer:'Customer proposal',moveByPro:'Business proposal',acceptMove:'Accept reschedule',declineMove:'Decline reschedule',oldDate:'Confirmed date',paymentHint:'The simulated deposit stays with the booking. No second payment.',requestsOnly:'Unaccepted requests are subject to the updated availability.',invalidHours:'Invalid hours: no slots offered for this day.'},
 ar:{availability:'أوقات توفري',working:'يوم عمل',opening:'البداية',closing:'النهاية',pauseStart:'بداية الاستراحة',pauseEnd:'نهاية الاستراحة',pauseHint:'الاستراحة اختيارية ويجب تحديد وقتي البداية والنهاية معًا.',closed:'تواريخ إغلاق استثنائية',addClosed:'حجب التاريخ',removeClosed:'إعادة الفتح',hoursHint:'لا تلغي هذه الإعدادات المواعيد المؤكدة أو الأوقات المحجوزة مسبقًا.',days:['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'],noSlot:'لا يوجد وقت متاح في هذا التاريخ.',reschedule:'اقتراح موعد آخر',newDate:'التاريخ الجديد',newSlot:'الوقت الجديد',submitMove:'إرسال الاقتراح',dismiss:'إغلاق',movePending:'اقتراح تأجيل',moveHint:'يبقى الموعد الأصلي المؤكد صالحًا حتى موافقة الطرفين.',moveByCustomer:'اقتراح العميل',moveByPro:'اقتراح المهني',acceptMove:'قبول الموعد الجديد',declineMove:'رفض الموعد الجديد',oldDate:'التاريخ المؤكد',paymentHint:'تبقى التسبقة الافتراضية مرتبطة بالموعد دون دفع ثانٍ.',requestsOnly:'تخضع الطلبات غير المقبولة لأوقات التوفر الجديدة.',invalidHours:'الأوقات غير صالحة: لا مواعيد متاحة في هذا اليوم.'}
} as const;
const communication={
 fr:{inbox:'Notifications et rappels',simulated:'Journal de simulation : aucun SMS, WhatsApp, e-mail ou push réel.',noNotices:'Aucune notification pour cette vue.',sentAt:'Simulé le',appointment:'Rendez-vous',respond:'Répondre avant',noticePrefix:'Notification',reminder_24h:'Rappel à 24 h',reminder_2h:'Rappel à 2 h',response_reminder:'Relance avant expiration',reschedule_proposed:'Nouvelle proposition de report',reschedule_reminder:'Relance du report',reschedule_accepted:'Report accepté',reschedule_declined:'Report refusé',reschedule_expired:'Proposition de report expirée',contacts:'Mes contacts — démonstration',contactHint:'Sélection explicite : aucun rapprochement automatique par nom, aucun contact réel chargé.',pickContact:'Choisir un contact fictif',none:'Aucun contact associé',attach:'Rattacher au contact',detach:'Détacher du contact',attached:'Contact associé',history:'Historique des rendez-vous',noHistory:'Aucun rendez-vous associé.',demoNames:['Client démo A','Client démo B','Client démo A'],demoCompanies:['Atelier fictif 1','Atelier fictif 2','Atelier fictif 3']},
 en:{inbox:'Notifications and reminders',simulated:'Simulation log: no real SMS, WhatsApp, email or push.',noNotices:'No notification for this view.',sentAt:'Simulated on',appointment:'Appointment',respond:'Respond by',noticePrefix:'Notification',reminder_24h:'24-hour reminder',reminder_2h:'2-hour reminder',response_reminder:'Reminder before expiry',reschedule_proposed:'New reschedule proposal',reschedule_reminder:'Reschedule reminder',reschedule_accepted:'Reschedule accepted',reschedule_declined:'Reschedule declined',reschedule_expired:'Reschedule proposal expired',contacts:'My contacts — demo',contactHint:'Explicit selection: no automatic matching by name, no real contacts loaded.',pickContact:'Choose a fictional contact',none:'No linked contact',attach:'Link to contact',detach:'Unlink contact',attached:'Linked contact',history:'Appointment history',noHistory:'No linked appointments.',demoNames:['Demo customer A','Demo customer B','Demo customer A'],demoCompanies:['Fictional studio 1','Fictional studio 2','Fictional studio 3']},
 ar:{inbox:'الإشعارات والتذكيرات',simulated:'سجل المحاكاة: لا رسائل نصية أو واتساب أو بريد إلكتروني أو إشعارات فعلية.',noNotices:'لا إشعارات لهذه الواجهة.',sentAt:'تمت المحاكاة في',appointment:'الموعد',respond:'الرد قبل',noticePrefix:'إشعار',reminder_24h:'تذكير قبل 24 ساعة',reminder_2h:'تذكير قبل ساعتين',response_reminder:'تذكير قبل انتهاء المهلة',reschedule_proposed:'اقتراح موعد جديد',reschedule_reminder:'تذكير بالموعد المقترح',reschedule_accepted:'تم قبول الموعد الجديد',reschedule_declined:'تم رفض الموعد الجديد',reschedule_expired:'انتهت مهلة الاقتراح',contacts:'جهات اتصالي — عرض تجريبي',contactHint:'اختيار صريح دون مطابقة تلقائية بالأسماء ودون تحميل جهات اتصال حقيقية.',pickContact:'اختر جهة اتصال افتراضية',none:'لا جهة اتصال مرتبطة',attach:'ربط بجهة الاتصال',detach:'إلغاء الربط',attached:'جهة الاتصال المرتبطة',history:'سجل المواعيد',noHistory:'لا مواعيد مرتبطة.',demoNames:['عميل تجريبي أ','عميل تجريبي ب','عميل تجريبي أ'],demoCompanies:['مؤسسة افتراضية 1','مؤسسة افتراضية 2','مؤسسة افتراضية 3']}
} as const;
const demoScope='demo-asa';
const active:Status[]=['requested','offered','awaiting_deposit','confirmed'];
const actionClass='min-h-11 rounded-xl border border-[#c6ad79] bg-white px-3 py-2 text-sm font-semibold text-[#29443a] disabled:opacity-40';
const primaryClass='min-h-11 rounded-xl bg-[#164b3c] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40';
const panelClass='rounded-2xl border border-[#c6ad79] bg-white p-4 shadow-sm';
const inputClass='min-h-11 w-full rounded-lg border border-[#c6ad79] bg-[#fffdf8] p-2 text-[#222]';
export default function BusinessAgendaPreview(){
 const [lang,setLang]=useState<Lang>('fr');
 const t=labels[lang], x=extra[lang], c=communication[lang];
 const [role,setRole]=useState<'customer'|'professional'>('professional');
 const [enabled,setEnabled]=useState(false);
 const [now,setNow]=useState(()=>Date.now());
 const [rows,setRows]=useState<Appointment[]>([]);
 const [notices,setNotices]=useState<AgendaNotice[]>([]);
 const [contactDrafts,setContactDrafts]=useState<Record<string,string>>({});
 const [historyId,setHistoryId]=useState('');
 const contacts:AgendaContact[]=c.demoNames.map((name,i)=>({id:'demo-contact-'+(i+1),scopeId:demoScope,name,company:c.demoCompanies[i]}));
 const [date,setDate]=useState(()=>dayFor(Date.now()+24*60*minutes));
 const [slot,setSlot]=useState('');
 const [duration,setDuration]=useState(60);
 const [deposit,setDeposit]=useState('0');
 const [name,setName]=useState('');
 const [subject,setSubject]=useState('');
 const [urgent,setUrgent]=useState(false);
 const [feedback,setFeedback]=useState<Result['error']>(null);
 const [week,setWeek]=useState<DayAvailability[]>(defaultWeek);
 const [closedDates,setClosedDates]=useState<string[]>([]);
 const [closeDate,setCloseDate]=useState('');
 const [moveId,setMoveId]=useState<string|null>(null);
 const [moveDate,setMoveDate]=useState('');
 const [moveTime,setMoveTime]=useState('');
 const editDay=(index:number,patch:Partial<DayAvailability>)=>{setWeek(old=>old.map((d,i)=>i===index?{...d,...patch}:d));setSlot('');setMoveTime('');};
 const closeDay=()=>{if(closeDate&&closeDate>=dayFor(now)&&!closedDates.includes(closeDate)){setClosedDates(old=>[...old,closeDate].sort());setCloseDate('');setSlot('');setMoveTime('');}};
 const appointments=expireAppointments(rows,now);
 const dt=(ms:number)=>new Intl.DateTimeFormat(lang,{timeZone:'Africa/Tunis',dateStyle:'medium',timeStyle:'short'}).format(ms);
 const choices=availableSlots(appointments,date,duration,now,week,closedDates);
 const available=choices.map(c=>c.time);
 const moving=appointments.find(a=>a.id===moveId);
 const moveChoices=moving?availableSlots(appointments,moveDate,(moving.endAt-moving.startAt)/minutes,now,week,closedDates,moving.id).filter(c=>c.startAt!==moving.startAt):[];
 const canMove=(a:Appointment)=>!a.reschedule&&now<a.startAt&&(a.status==='confirmed'||a.status==='requested'&&role==='professional');
 const closeMove=()=>{setMoveId(null);setMoveDate('');setMoveTime('');};
 const openMove=(a:Appointment)=>{setMoveId(a.id);setMoveDate(dayFor(a.startAt));setMoveTime('');setFeedback(null);};
 const sendMove=(a:Appointment)=>{const target=moveChoices.find(c=>c.time===moveTime);if(!target||!canMove(a)){setFeedback('invalid');return;}const r=proposeReschedule(appointments,a.id,role,target.startAt,now);apply(r);if(!r.error)closeMove();};
 const apply=(result:Result)=>{setNotices(old=>collectAgendaNotices(rows,result.rows,old,now));setRows(result.rows);setFeedback(result.error);};
 const setLink=(a:Appointment,id:string|null)=>{if(role!=='professional')return;apply(linkAgendaContact(appointments,a.id,demoScope,id,contacts));if(id)setHistoryId(id);setContactDrafts(old=>({...old,[a.id]:id??''}));};
 const visibleNotices=notices.filter(n=>n.recipient===role).slice().reverse();
 const noticeLabel=(kind:NoticeKind)=>kind in t.status?c.noticePrefix+' : '+t.status[kind as Status]:c[kind as Exclude<NoticeKind,Status>];
 const contactLabel=(id?:string|null)=>{const contact=contacts.find(p=>p.id===id);return contact?contact.name+' · '+contact.company:c.none;};
 const history=agendaContactHistory(appointments,demoScope,historyId);
 const request=()=>{
   if(!enabled)return;
   const picked=choices.find(c=>c.time===slot);
   const startAt=picked?.startAt??NaN;
   const amount=Number(deposit);
   const depositMillimes=Math.round(amount*1000);
   if(!available.includes(slot)||!Number.isFinite(amount)||Math.abs(amount*1000-depositMillimes)>0.000001){setFeedback('invalid');return;}
   const r=addRequest(appointments,{id:crypto.randomUUID(),client:name.trim()||t.sample,subject:subject.trim()||t.sampleSubject,startAt,endAt:startAt+duration*minutes,urgent,depositMillimes,scopeId:demoScope},now);
   apply(r);
   if(!r.error){setName('');setSubject('');setSlot('');setUrgent(false);}
 };
 const run=(a:Appointment,action:Action)=>{
   if(action==='professional_accept'&&!availableSlots(appointments,dayFor(a.startAt),(a.endAt-a.startAt)/minutes,now,week,closedDates,a.id).some(c=>c.startAt===a.startAt)){setFeedback('busy');return;}
   apply(agendaAction(appointments,a.id,action,now));closeMove();
 };
 const advance=(m:number)=>{const target=now+m*minutes;const next=expireAppointments(appointments,target);setNotices(old=>collectAgendaNotices(rows,next,old,target));setNow(target);setRows(next);setFeedback(null);};
 const controls=(a:Appointment):Action[]=>{
   if(role==='customer'){
     if(a.status==='offered')return ['customer_confirm','customer_cancel'];
     if(a.status==='awaiting_deposit')return ['demo_payment','customer_cancel'];
     if(['requested','confirmed'].includes(a.status)&&now<a.startAt)return ['customer_cancel'];
     if(a.status==='confirmed'&&now>=a.startAt)return ['dispute'];
   }else{
     if(a.status==='requested')return ['professional_accept','professional_refuse'];
     if(active.includes(a.status)&&now<a.startAt)return ['professional_cancel'];
     if(a.status==='confirmed'&&now>=a.endAt)return ['completed','dispute'];
     if(a.status==='confirmed'&&now>=a.startAt)return ['dispute'];
   }
   return [];
 };
 return <main className="mx-auto max-w-3xl space-y-4 bg-[#fbf8f0] p-4 text-[#292725] sm:p-6" lang={lang} dir={lang==='ar'?'rtl':'ltr'}>
   <header className={panelClass}>
     <div className="flex flex-wrap items-center justify-between gap-2"><small className="font-semibold text-[#786339]">Dalil Tounes · Business Agenda</small><select aria-label="FR / AR / EN" className="rounded-lg border border-[#c6ad79] bg-white p-2" value={lang} onChange={e=>setLang(e.target.value as Lang)}><option value="fr">FR</option><option value="ar">AR</option><option value="en">EN</option></select></div>
     <h1 className="mt-2 text-2xl font-bold text-[#164b3c]">{t.heading}</h1>
     <p className="mt-2 text-sm">{t.demo}</p>
   </header>
   <div className="grid grid-cols-2 gap-2">
     <button type="button" className={role==='professional'?primaryClass:actionClass} aria-pressed={role==='professional'} onClick={()=>{setRole('professional');setFeedback(null);closeMove()}}>{t.professional}</button>
     <button type="button" className={role==='customer'?primaryClass:actionClass} aria-pressed={role==='customer'} onClick={()=>{setRole('customer');setFeedback(null);closeMove()}}>{t.customer}</button>
   </div>
   {role==='professional'&&<section className={panelClass}>
     <h2 className="font-semibold">{t.settings}</h2>
     <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>{t.enabled}</label>
     <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{t.deposit}<input type="number" min="0" max="100" step="0.001" value={deposit} className={inputClass} onChange={e=>setDeposit(e.target.value)}/></label>
     <label className="grid gap-1 text-sm">{t.duration}<select className={inputClass} value={duration} onChange={e=>{setDuration(Number(e.target.value));setSlot('')}}>{[30,60,90,120].map(v=><option key={v} value={v}>{v} {t.minutes}</option>)}</select></label></div>
     <p className="mt-2 text-sm">{t.hold}</p>
     <details className="mt-4 rounded-xl border border-[#e5d8bb] p-3">
       <summary className="cursor-pointer font-semibold text-[#164b3c]">{x.availability}</summary>
       <p className="mt-2 text-xs">{x.hoursHint} {x.requestsOnly}</p>
       <div className="mt-3 grid gap-2">
       {week.map((d,i)=><div key={i} className="rounded-lg border border-[#e5d8bb] p-2">
         <label className="flex items-center gap-2 font-semibold text-sm"><input type="checkbox" checked={d.open} onChange={e=>editDay(i,{open:e.target.checked})}/>{x.days[i]}</label>
         {d.open&&<div className="mt-2 grid grid-cols-2 gap-2">
           <label className="min-w-0 grid gap-1 text-xs">{x.opening}<input aria-label={x.days[i]+' '+x.opening} type="time" value={d.from} className={inputClass} onChange={e=>editDay(i,{from:e.target.value})}/></label>
           <label className="min-w-0 grid gap-1 text-xs">{x.closing}<input aria-label={x.days[i]+' '+x.closing} type="time" value={d.to} className={inputClass} onChange={e=>editDay(i,{to:e.target.value})}/></label>
           <label className="min-w-0 grid gap-1 text-xs">{x.pauseStart}<input aria-label={x.days[i]+' '+x.pauseStart} type="time" value={d.breakFrom} className={inputClass} onChange={e=>editDay(i,{breakFrom:e.target.value})}/></label>
           <label className="min-w-0 grid gap-1 text-xs">{x.pauseEnd}<input aria-label={x.days[i]+' '+x.pauseEnd} type="time" value={d.breakTo} className={inputClass} onChange={e=>editDay(i,{breakTo:e.target.value})}/></label>
           {(!d.from||!d.to||d.from>=d.to||Boolean(d.breakFrom||d.breakTo)&&(!d.breakFrom||!d.breakTo||d.breakFrom<d.from||d.breakTo>d.to||d.breakFrom>=d.breakTo))&&<p role="status" className="col-span-2 text-xs text-[#812e26]">{x.invalidHours}</p>}
         </div>}
       </div>)}
       </div>
       <p className="mt-2 text-xs">{x.pauseHint}</p>
       <div className="mt-4 grid gap-2"><label className="grid gap-1 text-sm font-medium">{x.closed}<input type="date" min={dayFor(now)} value={closeDate} className={inputClass} onChange={e=>setCloseDate(e.target.value)}/></label>
       <button type="button" className={actionClass} disabled={!closeDate||closeDate<dayFor(now)||closedDates.includes(closeDate)} onClick={closeDay}>{x.addClosed}</button>
       {closedDates.map(day=><div key={day} className="flex items-center justify-between gap-2 text-sm"><span>{day}</span><button type="button" className={actionClass} onClick={()=>setClosedDates(old=>old.filter(d=>d!==day))}>{x.removeClosed}</button></div>)}</div>
     </details>
   </section>}
   {role==='customer'&&<section className={panelClass}>
     <h2 className="font-semibold">{t.send}</h2>
     {!enabled?<p className="mt-2 text-sm">{t.off}</p>:<form className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();request()}}>
       <label className="grid gap-1 text-sm">{t.name}<input className={inputClass} maxLength={100} placeholder={t.sample} value={name} onChange={e=>setName(e.target.value)}/></label>
       <label className="grid gap-1 text-sm">{t.subject}<input className={inputClass} maxLength={120} placeholder={t.sampleSubject} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
       <label className="grid gap-1 text-sm">{t.date}<input required type="date" min={dayFor(now)} value={date} className={inputClass} onChange={e=>{setDate(e.target.value);setSlot('')}}/></label>
       <fieldset><legend className="mb-2 text-sm">{t.slot}</legend><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{available.map(h=><button type="button" key={h} className={h===slot?primaryClass:actionClass} aria-pressed={h===slot} onClick={()=>setSlot(h)}>{h}</button>)}</div>{!available.length&&<p className="text-sm">{x.noSlot}</p>}</fieldset>
       <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={urgent} onChange={e=>setUrgent(e.target.checked)}/>{t.urgent}</label>
       <p className="text-sm">{t.depositLabel}: {deposit||'0'} DT · {duration} {t.minutes}</p>
       <button className={primaryClass} type="submit" disabled={!slot||!available.includes(slot)}>{t.send}</button>
     </form>}
   </section>}
   <section className={panelClass}>
     <h2 className="font-semibold">{t.request}</h2>
     <p className="mt-1 text-xs">{t.reminders}</p>
     {feedback&&<p role="alert" className="mt-2 rounded-lg bg-[#fff0e7] p-2 text-sm text-[#812e26]">{t[feedback]}</p>}
     {!appointments.length&&<p className="mt-3 text-sm">{t.empty}</p>}
     <div className="mt-3 grid gap-3">{[...appointments].sort((a,b)=>a.startAt-b.startAt).map(a=><article key={a.id} className="min-w-0 rounded-xl border border-[#e5d8bb] p-3">
       <div className="flex flex-wrap items-start justify-between gap-2"><strong className="break-words">{a.subject}</strong><span className={'rounded-full px-2 py-1 text-xs font-medium '+(a.status==='confirmed'?'bg-[#e2f0e5] text-[#164b3c]':'bg-[#f3ede0] text-[#5b4b2d]')}>{t.status[a.status]}</span></div>
       <p className="mt-1 text-sm break-words">{a.client} · {dt(a.startAt)} · {(a.endAt-a.startAt)/minutes} {t.minutes}</p>
       {a.deadline!==null&&<p className="mt-1 text-sm">{t.deadline}: {dt(a.deadline)}</p>}
       {!!a.depositMillimes&&<p className="text-sm">{t.depositLabel}: {(a.depositMillimes/1000).toLocaleString(lang)} DT</p>}
       {a.reviewRequired&&<p className="mt-2 text-sm">{t.review}</p>}
       {role==='professional'&&<details className="mt-3 rounded-lg border border-[#e5d8bb] p-2 text-sm">
         <summary className="cursor-pointer">{c.attached}: {contactLabel(a.contactId)}</summary>
         <label className="mt-2 grid gap-1">{c.pickContact}<select aria-label={c.pickContact} value={contactDrafts[a.id]??a.contactId??''} className={inputClass} onChange={e=>setContactDrafts(old=>({...old,[a.id]:e.target.value}))}><option value="">{c.none}</option>{contacts.map(p=><option key={p.id} value={p.id}>{contactLabel(p.id)}</option>)}</select></label>
         <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={actionClass} disabled={!(contactDrafts[a.id]??a.contactId)||((contactDrafts[a.id]??a.contactId)===a.contactId)} onClick={()=>setLink(a,contactDrafts[a.id]??a.contactId??null)}>{c.attach}</button>{a.contactId&&<button type="button" className={actionClass} onClick={()=>setLink(a,null)}>{c.detach}</button>}</div>
         <p className="mt-1 text-xs">{c.contactHint}</p>
       </details>}
       {a.reschedule&&<div className="mt-3 rounded-lg border border-[#c6ad79] bg-[#fbf8f0] p-3 text-sm">
         <strong>{x.movePending} · {a.reschedule.by==='customer'?x.moveByCustomer:x.moveByPro}</strong>
         <p className="mt-1">{x.oldDate}: {dt(a.startAt)}</p>
         <p>{x.newDate}: {dt(a.reschedule.startAt)}</p>
         <p>{t.deadline}: {dt(a.reschedule.deadline)}</p>
         <p className="mt-2 text-xs">{x.moveHint}</p>
         {a.paidDemo&&<p className="mt-1 text-xs">{x.paymentHint}</p>}
         {a.reschedule.by!==role&&<div className="mt-2 flex flex-wrap gap-2"><button type="button" className={primaryClass} onClick={()=>apply(resolveReschedule(appointments,a.id,role,true,now))}>{x.acceptMove}</button><button type="button" className={actionClass} onClick={()=>apply(resolveReschedule(appointments,a.id,role,false,now))}>{x.declineMove}</button></div>}
       </div>}
       <div className="mt-3 flex flex-wrap gap-2">{controls(a).map(action=><button type="button" key={action} className={actionClass} onClick={()=>run(a,action)}>{t.actions[action]}</button>)}{canMove(a)&&<button type="button" className={actionClass} onClick={()=>openMove(a)}>{x.reschedule}</button>}</div>
       {moving?.id===a.id&&canMove(a)&&<form className="mt-3 grid gap-2 rounded-lg border border-[#c6ad79] p-3" onSubmit={e=>{e.preventDefault();sendMove(a)}}>
         <label className="grid gap-1 text-sm">{x.newDate}<input type="date" required min={dayFor(now)} className={inputClass} value={moveDate} onChange={e=>{setMoveDate(e.target.value);setMoveTime('')}}/></label>
         <label className="grid gap-1 text-sm">{x.newSlot}<select aria-label={x.newSlot} required className={inputClass} value={moveTime} onChange={e=>setMoveTime(e.target.value)}><option value="">{t.choose}</option>{moveChoices.map(c=><option key={c.time} value={c.time}>{c.time}</option>)}</select></label>
         {a.status==='confirmed'&&<p className="text-xs">{x.moveHint}</p>}
         {!moveChoices.length&&<p className="text-xs">{x.noSlot}</p>}
         <div className="flex flex-wrap gap-2"><button type="submit" className={primaryClass} disabled={!moveChoices.some(c=>c.time===moveTime)}>{x.submitMove}</button><button type="button" className={actionClass} onClick={closeMove}>{x.dismiss}</button></div>
       </form>}
     </article>)}</div>
   </section>
   <section className={panelClass} aria-label={c.inbox}>
     <details>
       <summary className="cursor-pointer font-semibold text-[#164b3c]">{c.inbox} ({visibleNotices.length})</summary>
       <p className="mt-2 text-xs">{c.simulated}</p>
       {!visibleNotices.length&&<p className="mt-2 text-sm">{c.noNotices}</p>}
       <div className="mt-2 grid gap-2">{visibleNotices.map(n=><div key={n.key} className="rounded-lg border border-[#e5d8bb] p-2 text-sm"><strong>{noticeLabel(n.kind)}</strong><p className="break-words">{n.subject} · {c.appointment}: {dt(n.startAt)}</p>{n.deadline!==null&&<p>{c.respond}: {dt(n.deadline)}</p>}<p className="text-xs">{c.sentAt} {dt(n.at)}</p></div>)}</div>
     </details>
   </section>
   {role==='professional'&&<section className={panelClass} aria-label={c.contacts}>
     <details>
       <summary className="cursor-pointer font-semibold text-[#164b3c]">{c.contacts}</summary>
       <p className="mt-2 text-xs">{c.contactHint}</p>
       <label className="mt-2 grid gap-1 text-sm">{c.history}<select aria-label={c.history} value={historyId} className={inputClass} onChange={e=>setHistoryId(e.target.value)}><option value="">{c.pickContact}</option>{contacts.map(p=><option key={p.id} value={p.id}>{contactLabel(p.id)}</option>)}</select></label>
       {historyId&&!history.length&&<p className="mt-2 text-sm">{c.noHistory}</p>}
       <div className="mt-2 grid gap-2">{history.map(a=><div key={a.id} className="rounded-lg border border-[#e5d8bb] p-2 text-sm"><strong>{a.subject}</strong><p>{dt(a.startAt)} · {c.noticePrefix} : {t.status[a.status]}</p></div>)}</div>
     </details>
   </section>}
   <section className={panelClass}>
     <h2 className="font-semibold">{t.time}</h2><p className="mt-1 text-sm">{dt(now)}</p>
     <div className="mt-3 flex flex-wrap gap-2">{[30,120,1440].map(m=><button key={m} type="button" className={actionClass} onClick={()=>advance(m)}>{t.advance} {m===30?'30 '+t.minutes:(m/60)+' '+t.hours}</button>)}</div>
     <button type="button" className={'mt-3 '+actionClass} onClick={()=>{if(rows.length&&!window.confirm(t.reset+' ?'))return;setRows([]);setNotices([]);setContactDrafts({});setHistoryId('');setNow(Date.now());setDate(dayFor(Date.now()+24*60*minutes));setSlot('');setFeedback(null);setEnabled(false);setDeposit('0');setDuration(60);setName('');setSubject('');setUrgent(false);setRole('professional');setWeek(defaultWeek());setClosedDates([]);setCloseDate('');closeMove()}}>{t.reset}</button>
   </section>
 </main>;
}
