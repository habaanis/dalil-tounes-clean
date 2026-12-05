const MARKET={"origin":"https://app.dalil-tounes.com","endpoint":"https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-agenda-guest","zone":"Africa/Tunis"};

const strings={
 fr:{title:'Prendre rendez-vous',intro:'Aux Saveurs d’Anis · Invitation privée',hint:'Choisissez un créneau. Votre demande ne bloque pas le créneau tant que le professionnel ne l’a pas acceptée. Vous devrez ensuite confirmer.',date:'Date',slots:'Voir les créneaux',select:'Choisir un créneau',none:'Aucun créneau disponible.',name:'Votre nom',phone:'Votre téléphone',subject:'Motif du rendez-vous',urgent:'Demande urgente',privacyLink:'Politique de confidentialité',privacy:'J’ai compris : mon nom, mon téléphone et le motif servent uniquement à organiser ce rendez-vous. Aucune inscription marketing. La suppression des nom, téléphone et motif dans l’agenda est prévue 90 jours après la fin du rendez-vous. Ne renseignez pas de données sensibles.',submit:'Envoyer la demande',keep:'Conservez ce lien privé pour suivre votre rendez-vous. Ne le partagez pas publiquement.',refresh:'Actualiser mon rendez-vous',confirm:'Confirmer',cancel:'Annuler le rendez-vous',ask:'Confirmer cette annulation ?',invalid:'Vérifiez les champs et le créneau.',error:'Action non confirmée. Réessayez ou actualisez votre rendez-vous.',unavailable:'Ce lien est indisponible ou expiré. Demandez une nouvelle invitation au professionnel.',loading:'Vérification de votre invitation…',response:'Réponse avant',notices:'Historique des notifications',manual:'Le professionnel vous contactera pour vous informer de sa réponse. Les rappels sont visibles ici lorsque vous ouvrez le lien.',status:{requested:'Demande reçue',offered:'Accepté, à confirmer',confirmed:'Confirmé',expired:'Expiré',refused:'Refusé',cancelled_customer:'Annulé par le client',cancelled_professional:'Annulé par le professionnel',completed:'Terminé',response_reminder:'Une réponse est attendue',reminder_24h:'Rappel : dans moins de 24 h',reminder_2h:'Rappel : dans moins de 2 h'}},
 en:{title:'Book an appointment',intro:'Aux Saveurs d’Anis · Private invitation',hint:'Choose a time. Your request does not reserve the slot until the business accepts it. Then you must confirm.',date:'Date',slots:'Find available times',select:'Choose a time',none:'No available times.',name:'Your name',phone:'Your phone',subject:'Reason for appointment',urgent:'Urgent request',privacyLink:'Privacy policy',privacy:'I understand that my name, phone and reason are only used to arrange this appointment. No marketing registration. The name, phone and reason are scheduled to be removed from the agenda 90 days after the appointment ends. Do not enter sensitive information.',submit:'Send request',keep:'Keep this private link to track your appointment. Do not share it publicly.',refresh:'Refresh appointment',confirm:'Confirm',cancel:'Cancel appointment',ask:'Confirm cancellation?',invalid:'Check the fields and selected time.',error:'Action not confirmed. Retry or refresh the appointment.',unavailable:'This link is unavailable or expired. Ask the business for a new invitation.',loading:'Checking your invitation…',response:'Respond by',notices:'Notification history',manual:'The business will contact you about its response. Reminders are visible here when you open the link.',status:{requested:'Request received',offered:'Accepted, please confirm',confirmed:'Confirmed',expired:'Expired',refused:'Declined',cancelled_customer:'Cancelled by customer',cancelled_professional:'Cancelled by business',completed:'Completed',response_reminder:'A response is required',reminder_24h:'Reminder: less than 24 h',reminder_2h:'Reminder: less than 2 h'}},
 ar:{title:'طلب موعد',intro:'Aux Saveurs d’Anis · دعوة خاصة',hint:'اختر وقتًا. لا يحجز الطلب الموعد حتى يقبله المهني، ثم يجب عليك تأكيده.',date:'التاريخ',slots:'عرض الأوقات المتاحة',select:'اختر وقتًا',none:'لا توجد أوقات متاحة.',name:'اسمك',phone:'رقم هاتفك',subject:'سبب الموعد',urgent:'طلب عاجل',privacyLink:'سياسة الخصوصية',privacy:'فهمت أن الاسم والهاتف وسبب الموعد تستعمل فقط لتنظيم الموعد، دون تسجيل تسويقي. من المقرر إزالة الاسم والهاتف وسبب الموعد من سجل المواعيد بعد 90 يومًا من انتهاء الموعد. لا تدخل معلومات حساسة.',submit:'إرسال الطلب',keep:'احتفظ بهذا الرابط الخاص لمتابعة موعدك ولا تنشره.',refresh:'تحديث الموعد',confirm:'تأكيد',cancel:'إلغاء الموعد',ask:'تأكيد الإلغاء؟',invalid:'تحقّق من البيانات والوقت.',error:'لم يتم تأكيد الإجراء. أعد المحاولة أو حدّث الموعد.',unavailable:'الرابط غير متاح أو منتهي الصلاحية. اطلب دعوة جديدة من المهني.',loading:'جارٍ التحقق من الدعوة…',response:'الرد قبل',notices:'سجل الإشعارات',manual:'سيتصل بك المهني لإبلاغك بالرد. تظهر التذكيرات هنا عند فتح الرابط.',status:{requested:'تم استلام الطلب',offered:'تم القبول، يرجى التأكيد',confirmed:'مؤكد',expired:'منتهي',refused:'مرفوض',cancelled_customer:'ألغاه العميل',cancelled_professional:'ألغاه المهني',completed:'تم الموعد',response_reminder:'الرد مطلوب',reminder_24h:'تذكير: أقل من 24 ساعة',reminder_2h:'تذكير: أقل من ساعتين'}}
};
const q=id=>document.getElementById(id);
window.addEventListener('hashchange',()=>location.reload());
const capMatch=location.hash.slice(1).match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/i);
const cap=capMatch?{id:capMatch[1].toLowerCase(),token:capMatch[2].toLowerCase()}:null;
let lang='fr',busy=false,checked=false,current=null,slots=[],pickedDate='',pending=null;
const t=()=>strings[lang];
const say=(key,kind='status')=>{q('message').textContent=key?t()[key]:'';q('message').setAttribute('role',kind);};
function day(value){const p=new Intl.DateTimeFormat('en',{timeZone:MARKET.zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');}
const format=v=>new Intl.DateTimeFormat(lang,{timeZone:MARKET.zone,dateStyle:'medium',timeStyle:'short'}).format(new Date(v));
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function setLang(value){lang=Object.hasOwn(strings,value)?value:'fr';document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';for(const el of document.querySelectorAll('[data-copy]'))el.textContent=t()[el.dataset.copy];render();}
function render(){
 q('request').hidden=!checked||current?.booked===true;
 q('tracking').hidden=!checked||current?.booked!==true;
 q('refresh').hidden=!cap;
 q('confirm').hidden=current?.appointment?.status!=='offered';
 q('cancel').hidden=!['requested','offered','confirmed'].includes(current?.appointment?.status);
 q('request-fields').disabled=busy||!!pending;
 q('retry').hidden=!pending;
 q('retry').disabled=busy;
 q('submit').disabled=busy||!q('slot').value;
 q('refresh').disabled=busy;q('confirm').disabled=busy;q('cancel').disabled=busy;
 if(current?.booked===true&&current.appointment){
 const a=current.appointment;
 q('status').textContent=t().status[a.status]??a.status;
 q('appointment').textContent=format(a.starts_at)+' — '+format(a.ends_at);
 q('reason').textContent=a.subject;
 q('deadline').textContent=a.deadline?t().response+' : '+format(a.deadline):'';
 q('history').replaceChildren(...(Array.isArray(current.notices)?current.notices:[]).map(n=>node('li',(t().status[n.kind]??n.kind)+' · '+format(n.createdAt))));
 }
 q('empty-slots').hidden=!(pickedDate&&!slots.length);
 q('slot').options[0].textContent=t().select;
}
async function request(op,extra={}){
 if(!cap||location.origin!==MARKET.origin)throw Error('unavailable');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
 const r=await fetch(MARKET.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,body:JSON.stringify({op,...cap,...extra})});
 const json=await r.json();if(!r.ok||!Object.hasOwn(json,'data'))throw Error(r.status===403?'unavailable':r.status===409?'conflict':'error');return json.data;
 }finally{clearTimeout(timer);}
}
async function run(fn){
 if(busy)return;busy=true;say('');render();
 try{await fn();}catch(e){if(e.message==='conflict'){pending=null;clearSlots();}if(!checked)say('unavailable','alert');else say(e.message==='unavailable'?'unavailable':'error','alert');}
 finally{busy=false;render();}
}
async function read(){
 const r=await request('read');
 if(!r||typeof r.booked!=='boolean'||r.booked&&!r.appointment)throw Error('error');
 checked=true;current=r;
 if(r.booked){pending=null;for(const id of ['name','phone','subject'])q(id).value='';}
}
q('language').addEventListener('change',e=>setLang(e.target.value));
q('date').min=day(new Date());q('date').max=day(new Date(Date.now()+30*86400000));q('date').value=q('date').min;
function clearSlots(){slots=[];pickedDate='';q('slot').replaceChildren(new Option(t().select,''));render();}
q('date').addEventListener('change',clearSlots);q('slot').addEventListener('change',render);
q('find').addEventListener('click',()=>void run(async()=>{clearSlots();const date=q('date').value;if(!date)return;const data=await request('slots',{date});if(!Array.isArray(data))throw Error('error');slots=data;pickedDate=date;q('slot').replaceChildren(new Option(t().select,''),...slots.map(s=>new Option(s.time,s.startAt)));}));
async function submit(){
 if(!pending){
 const startAt=q('slot').value,name=q('name').value.trim(),phone=q('phone').value.replace(/[\s().-]/g,''),subject=q('subject').value.trim();
 if(!slots.some(s=>s.startAt===startAt)||!name||name.length>100||!/^[+]?[0-9]{8,15}$/.test(phone)||phone==='00000000'||!subject||subject.length>120||!q('ack').checked){say('invalid','alert');return;}
 pending={startAt,urgent:q('urgent').checked,name,phone,subject,acknowledged:true};
 }
 await run(async()=>{const r=await request('create',pending);if(!r?.booked||!r.appointment)throw Error('error');current=r;pending=null;for(const id of ['name','phone','subject'])q(id).value='';});
}
q('request').addEventListener('submit',e=>{e.preventDefault();void submit();});q('retry').addEventListener('click',()=>void submit());
q('refresh').addEventListener('click',()=>void run(read));
q('confirm').addEventListener('click',()=>void run(async()=>{current=await request('action',{action:'confirm'});}));
q('cancel').addEventListener('click',()=>{if(window.confirm(t().ask))void run(async()=>{current=await request('action',{action:'cancel'});});});
setLang('fr');say('loading');if(cap&&location.origin===MARKET.origin)void run(read);else say('unavailable','alert');
