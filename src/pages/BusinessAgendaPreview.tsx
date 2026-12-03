import { useState } from 'react';
import { addRequest, agendaAction, expireAppointments, slotAvailable, type Appointment, type Action, type Status, type Result } from '../lib/businessAgenda.mjs';

type Lang='fr'|'ar'|'en';
const labels={
 fr:{heading:'Mon agenda',demo:'Démonstration isolée : aucune donnée réelle, aucun paiement ni message envoyé.',settings:'Paramètres de démonstration',enabled:'Activer les réservations',deposit:'Acompte demandé (DT, fictif)',duration:'Durée du rendez-vous',customer:'Vue client',professional:'Vue professionnel',date:'Date (Tunisie)',slot:'Créneau disponible',name:'Nom fictif',subject:'Motif du rendez-vous',urgent:'Demande urgente',send:'Demander un rendez-vous',off:'Les réservations sont désactivées.',empty:'Aucun rendez-vous dans cette simulation.',request:'Demandes et rendez-vous',deadline:'Réponse avant',depositLabel:'Acompte fictif',review:'Remboursement ou litige à examiner, aucun versement automatique.',hold:'Les demandes non acceptées ne bloquent pas le créneau. Après acceptation, le créneau est réservé temporairement.',time:'Horloge de simulation',advance:'Avancer de',reset:'Réinitialiser la simulation',busy:'Ce créneau est occupé.',invalid:'Vérifiez les champs et choisissez un créneau futur.',transition:'Cette action n’est plus possible. Vérifiez le délai.',choose:'Choisir un créneau',confirmed:'Confirmé',status:{requested:'Demande reçue',offered:'En attente du client',awaiting_deposit:'En attente de l’acompte fictif',confirmed:'Rendez-vous confirmé',expired:'Demande expirée',refused:'Refusé',cancelled_customer:'Annulé par le client',cancelled_professional:'Annulé par le professionnel',completed:'Terminé',disputed:'À examiner'},actions:{professional_accept:'Accepter',professional_refuse:'Refuser',customer_confirm:'Confirmer',demo_payment:'Simuler le paiement',customer_cancel:'Annuler ma demande',professional_cancel:'Annuler le rendez-vous',completed:'Marquer comme effectué',dispute:'Signaler un désaccord'},sample:'Client démo',sampleSubject:'Entretien de conseil',minutes:'min',hours:'h',reminders:'Les rappels futurs seront informatifs : une réservation confirmée ne sera pas annulée automatiquement à deux heures du rendez-vous.'},
 en:{heading:'My agenda',demo:'Isolated demo: no real records, payments or messages.',settings:'Demo settings',enabled:'Enable bookings',deposit:'Required deposit (TND, simulated)',duration:'Appointment length',customer:'Customer view',professional:'Business view',date:'Date (Tunisia)',slot:'Available time',name:'Fictional name',subject:'Appointment reason',urgent:'Urgent request',send:'Request an appointment',off:'Bookings are disabled.',empty:'No appointments in this simulation.',request:'Requests and appointments',deadline:'Respond by',depositLabel:'Simulated deposit',review:'Refund or dispute requires review; no automatic transfer.',hold:'Unaccepted requests do not hold a slot. Acceptance temporarily holds it.',time:'Simulation clock',advance:'Advance by',reset:'Reset demo',busy:'This slot is occupied.',invalid:'Check fields and choose a future slot.',transition:'This action is no longer available. Check the deadline.',choose:'Choose a slot',confirmed:'Confirmed',status:{requested:'Request received',offered:'Waiting for customer',awaiting_deposit:'Waiting for simulated deposit',confirmed:'Appointment confirmed',expired:'Expired',refused:'Declined',cancelled_customer:'Customer cancelled',cancelled_professional:'Business cancelled',completed:'Completed',disputed:'Under review'},actions:{professional_accept:'Accept',professional_refuse:'Decline',customer_confirm:'Confirm',demo_payment:'Simulate payment',customer_cancel:'Cancel my request',professional_cancel:'Cancel appointment',completed:'Mark completed',dispute:'Report disagreement'},sample:'Demo customer',sampleSubject:'Consultation',minutes:'min',hours:'h',reminders:'Future reminders are informational: a confirmed booking will not automatically expire two hours before the appointment.'},
 ar:{heading:'مواعيدي',demo:'عرض تجريبي معزول: لا بيانات حقيقية ولا مدفوعات أو رسائل.',settings:'إعدادات العرض',enabled:'تفعيل الحجوزات',deposit:'تسبقة مطلوبة (دينار، افتراضية)',duration:'مدة الموعد',customer:'واجهة العميل',professional:'واجهة المهني',date:'التاريخ (تونس)',slot:'وقت متاح',name:'اسم افتراضي',subject:'سبب الموعد',urgent:'طلب عاجل',send:'طلب موعد',off:'الحجوزات غير مفعّلة.',empty:'لا توجد مواعيد في هذا العرض.',request:'الطلبات والمواعيد',deadline:'الرد قبل',depositLabel:'تسبقة افتراضية',review:'استرجاع المبلغ أو النزاع قيد المراجعة، دون تحويل تلقائي.',hold:'الطلبات غير المقبولة لا تحجز الوقت. القبول يحجز الوقت مؤقتًا.',time:'ساعة المحاكاة',advance:'تقديم الساعة بمقدار',reset:'إعادة ضبط العرض',busy:'هذا الوقت محجوز.',invalid:'تحقّق من الحقول واختر وقتًا مستقبليًا.',transition:'هذا الإجراء لم يعد متاحًا، تحقّق من المهلة.',choose:'اختر وقتًا',confirmed:'مؤكد',status:{requested:'طلب جديد',offered:'بانتظار العميل',awaiting_deposit:'بانتظار التسبقة الافتراضية',confirmed:'موعد مؤكد',expired:'انتهت المهلة',refused:'مرفوض',cancelled_customer:'ألغاه العميل',cancelled_professional:'ألغاه المهني',completed:'تم الموعد',disputed:'قيد المراجعة'},actions:{professional_accept:'قبول',professional_refuse:'رفض',customer_confirm:'تأكيد',demo_payment:'محاكاة الدفع',customer_cancel:'إلغاء طلبي',professional_cancel:'إلغاء الموعد',completed:'تم الموعد',dispute:'الإبلاغ عن خلاف'},sample:'عميل تجريبي',sampleSubject:'استشارة',minutes:'د',hours:'س',reminders:'التذكيرات المستقبلية للإعلام فقط: لا يلغى الحجز المؤكد تلقائيًا قبل الموعد بساعتين.'}
} as const;
const minutes=60000;
const dayFor=(ms:number)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const startFor=(date:string,time:string)=>Date.parse(date+'T'+time+':00+01:00');
const hours=Array.from({length:18},(_,i)=>String(9+Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00'));
const active:Status[]=['requested','offered','awaiting_deposit','confirmed'];
const actionClass='min-h-11 rounded-xl border border-[#c6ad79] bg-white px-3 py-2 text-sm font-semibold text-[#29443a] disabled:opacity-40';
const primaryClass='min-h-11 rounded-xl bg-[#164b3c] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40';
const panelClass='rounded-2xl border border-[#c6ad79] bg-white p-4 shadow-sm';
const inputClass='min-h-11 w-full rounded-lg border border-[#c6ad79] bg-[#fffdf8] p-2 text-[#222]';
export default function BusinessAgendaPreview(){
 const [lang,setLang]=useState<Lang>('fr');
 const t=labels[lang];
 const [role,setRole]=useState<'customer'|'professional'>('professional');
 const [enabled,setEnabled]=useState(false);
 const [now,setNow]=useState(()=>Date.now());
 const [rows,setRows]=useState<Appointment[]>([]);
 const [date,setDate]=useState(()=>dayFor(Date.now()+24*60*minutes));
 const [slot,setSlot]=useState('');
 const [duration,setDuration]=useState(60);
 const [deposit,setDeposit]=useState('0');
 const [name,setName]=useState('');
 const [subject,setSubject]=useState('');
 const [urgent,setUrgent]=useState(false);
 const [feedback,setFeedback]=useState<Result['error']>(null);
 const appointments=expireAppointments(rows,now);
 const dt=(ms:number)=>new Intl.DateTimeFormat(lang,{timeZone:'Africa/Tunis',dateStyle:'medium',timeStyle:'short'}).format(ms);
 const available=hours.filter(h=>{const s=startFor(date,h);return Number.isFinite(s)&&s>now&&s+duration*minutes<=startFor(date,'18:00')&&slotAvailable(appointments,s,s+duration*minutes,now);});
 const apply=(result:Result)=>{setRows(result.rows);setFeedback(result.error);};
 const request=()=>{
   if(!enabled)return;
   const startAt=startFor(date,slot);
   const amount=Number(deposit);
   const depositMillimes=Math.round(amount*1000);
   if(!available.includes(slot)||!Number.isFinite(amount)||Math.abs(amount*1000-depositMillimes)>0.000001){setFeedback('invalid');return;}
   const r=addRequest(appointments,{id:crypto.randomUUID(),client:name.trim()||t.sample,subject:subject.trim()||t.sampleSubject,startAt,endAt:startAt+duration*minutes,urgent,depositMillimes},now);
   apply(r);
   if(!r.error){setName('');setSubject('');setSlot('');setUrgent(false);}
 };
 const run=(a:Appointment,action:Action)=>apply(agendaAction(appointments,a.id,action,now));
 const advance=(m:number)=>{const target=now+m*minutes;setNow(target);setRows(expireAppointments(appointments,target));setFeedback(null);};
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
     <button type="button" className={role==='professional'?primaryClass:actionClass} aria-pressed={role==='professional'} onClick={()=>{setRole('professional');setFeedback(null)}}>{t.professional}</button>
     <button type="button" className={role==='customer'?primaryClass:actionClass} aria-pressed={role==='customer'} onClick={()=>{setRole('customer');setFeedback(null)}}>{t.customer}</button>
   </div>
   {role==='professional'&&<section className={panelClass}>
     <h2 className="font-semibold">{t.settings}</h2>
     <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>{t.enabled}</label>
     <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{t.deposit}<input type="number" min="0" max="100" step="0.001" value={deposit} className={inputClass} onChange={e=>setDeposit(e.target.value)}/></label>
     <label className="grid gap-1 text-sm">{t.duration}<select className={inputClass} value={duration} onChange={e=>{setDuration(Number(e.target.value));setSlot('')}}>{[30,60,90,120].map(v=><option key={v} value={v}>{v} {t.minutes}</option>)}</select></label></div>
     <p className="mt-2 text-sm">{t.hold}</p>
   </section>}
   {role==='customer'&&<section className={panelClass}>
     <h2 className="font-semibold">{t.send}</h2>
     {!enabled?<p className="mt-2 text-sm">{t.off}</p>:<form className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();request()}}>
       <label className="grid gap-1 text-sm">{t.name}<input className={inputClass} maxLength={100} placeholder={t.sample} value={name} onChange={e=>setName(e.target.value)}/></label>
       <label className="grid gap-1 text-sm">{t.subject}<input className={inputClass} maxLength={120} placeholder={t.sampleSubject} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
       <label className="grid gap-1 text-sm">{t.date}<input required type="date" min={dayFor(now)} value={date} className={inputClass} onChange={e=>{setDate(e.target.value);setSlot('')}}/></label>
       <fieldset><legend className="mb-2 text-sm">{t.slot}</legend><div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{available.map(h=><button type="button" key={h} className={h===slot?primaryClass:actionClass} aria-pressed={h===slot} onClick={()=>setSlot(h)}>{h}</button>)}</div>{!available.length&&<p className="text-sm">{t.busy}</p>}</fieldset>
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
       <div className="mt-3 flex flex-wrap gap-2">{controls(a).map(action=><button type="button" key={action} className={actionClass} onClick={()=>run(a,action)}>{t.actions[action]}</button>)}</div>
     </article>)}</div>
   </section>
   <section className={panelClass}>
     <h2 className="font-semibold">{t.time}</h2><p className="mt-1 text-sm">{dt(now)}</p>
     <div className="mt-3 flex flex-wrap gap-2">{[30,120,1440].map(m=><button key={m} type="button" className={actionClass} onClick={()=>advance(m)}>{t.advance} {m===30?'30 '+t.minutes:(m/60)+' '+t.hours}</button>)}</div>
     <button type="button" className={'mt-3 '+actionClass} onClick={()=>{if(rows.length&&!window.confirm(t.reset+' ?'))return;setRows([]);setNow(Date.now());setDate(dayFor(Date.now()+24*60*minutes));setSlot('');setFeedback(null);setEnabled(false);setDeposit('0');setDuration(60);setName('');setSubject('');setUrgent(false);setRole('professional')}}>{t.reset}</button>
   </section>
 </main>;
}
