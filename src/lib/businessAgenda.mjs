export function expireAppointments(rows, now) {
  return rows.map(a => {
    if (['requested','offered','awaiting_deposit'].includes(a.status) && (now >= a.deadline || now >= a.startAt))
      return {...a,status:'expired',deadline:null,reschedule:null,revision:(a.revision??0)+1,statusAt:now};
    if(a.reschedule && (a.status!=='confirmed'||now>=a.reschedule.deadline||now>=a.startAt||now>=a.reschedule.startAt))
      return {...a,reschedule:null,revision:(a.revision??0)+1};
    return a;
  });
}

export function slotAvailable(rows, startAt, endAt, now, exceptId) {
  return !expireAppointments(rows,now).some(a => a.id !== exceptId &&
    (['offered','awaiting_deposit','confirmed'].includes(a.status) && startAt < a.endAt && endAt > a.startAt ||
    a.status==='confirmed' && a.reschedule && startAt < a.reschedule.endAt && endAt > a.reschedule.startAt));
}

export function addRequest(rows, draft, now) {
  const clean=expireAppointments(rows,now);
  const {id,client,subject,startAt,endAt,urgent,depositMillimes}=draft;
  if (!id || clean.some(a=>a.id===id) || typeof client!=='string' || !client.trim() || client.length>100 || typeof subject!=='string' || !subject.trim() || subject.length>120 || !Number.isSafeInteger(startAt) || !Number.isSafeInteger(endAt) || startAt<=now || endAt<=startAt || endAt-startAt>8*3600000 || !Number.isSafeInteger(depositMillimes) || depositMillimes<0 || depositMillimes>100000 || typeof urgent!=='boolean') return {rows:clean,error:'invalid'};
  if(!slotAvailable(clean,startAt,endAt,now))return {rows:clean,error:'busy'};
  return {rows:[...clean,{id,client:client.trim(),subject:subject.trim(),startAt,endAt,urgent,depositMillimes,status:'requested',deadline:Math.min(startAt,now+(urgent?30:1440)*60000),paidDemo:false,reviewRequired:false,reschedule:null,scopeId:draft.scopeId,contactId:null,revision:1,statusAt:now,confirmedAt:null,scheduleVersion:0}],error:null};
}

export function agendaAction(rows,id,action,now) {
  const clean=expireAppointments(rows,now), a=clean.find(r=>r.id===id);
  if(!a)return {rows:clean,error:'invalid'};
  const update=patch=>({rows:clean.map(r=>r.id===id?{...r,...patch,revision:(r.revision??0)+1,statusAt:now,...(patch.status==='confirmed'?{confirmedAt:now,scheduleVersion:(r.scheduleVersion??0)+1}:{})}:r),error:null});
  const reject=error=>({rows:clean,error});
  const deadline=Math.min(a.startAt,now+(a.urgent?30:120)*60000);
  if(action==='professional_accept'&&a.status==='requested'){
    if(now>=a.startAt||!slotAvailable(clean,a.startAt,a.endAt,now,id))return reject('busy');
    return update({status:'offered',deadline});
  }
  if(action==='professional_refuse'&&a.status==='requested')return update({status:'refused',deadline:null});
  if(action==='customer_confirm'&&a.status==='offered'){
    if(a.depositMillimes>0)return update({status:'awaiting_deposit'});
    return update({status:'confirmed',deadline:null});
  }
  if(action==='demo_payment'&&a.status==='awaiting_deposit'&&a.depositMillimes>0)return update({status:'confirmed',deadline:null,paidDemo:true});
  if(['customer_cancel','professional_cancel'].includes(action)&&['requested','offered','awaiting_deposit','confirmed'].includes(a.status)&&now<a.startAt)
    return update({status:action==='customer_cancel'?'cancelled_customer':'cancelled_professional',deadline:null,reviewRequired:a.paidDemo,reschedule:null});
  if(action==='completed'&&a.status==='confirmed'&&now>=a.endAt)return update({status:'completed',deadline:null,reschedule:null});
  if(action==='dispute'&&a.status==='confirmed'&&now>=a.startAt)return update({status:'disputed',deadline:null,reviewRequired:a.paidDemo,reschedule:null});
  return reject('transition');
}

const minute=60000;
export const defaultWeek=()=>Array.from({length:7},()=>({open:true,from:'09:00',to:'18:00',breakFrom:'',breakTo:''}));
function timeMinutes(value) {
  if(typeof value!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value))return NaN;
  return Number(value.slice(0,2))*60+Number(value.slice(3,5));
}
function dateMidnight(date) {
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN;
  const utc=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(utc)&&new Date(utc).toISOString().slice(0,10)===date?utc:NaN;
}
export function availableSlots(rows,date,duration,now,week,closedDates,exceptId) {
  const utc=dateMidnight(date);
  if(!Number.isFinite(utc)||!Number.isSafeInteger(duration)||duration<30||duration>480||duration%30!==0||closedDates.includes(date))return [];
  const day=week[new Date(utc).getUTCDay()];
  if(!day?.open)return [];
  const from=timeMinutes(day.from),to=timeMinutes(day.to);
  const pause=Boolean(day.breakFrom||day.breakTo),pf=timeMinutes(day.breakFrom),pt=timeMinutes(day.breakTo);
  if(!Number.isFinite(from)||!Number.isFinite(to)||from>=to||pause&&(!Number.isFinite(pf)||!Number.isFinite(pt)||pf<from||pt>to||pf>=pt))return [];
  const result=[];
  // Simulation only: Tunisia currently UTC+01:00. Production must use Africa/Tunis on the server.
  const midnight=utc-60*minute;
  for(let m=from;m+duration<=to;m+=30){
    if(pause&&m<pt&&m+duration>pf)continue;
    const start=midnight+m*minute,end=start+duration*minute;
    if(start>now&&slotAvailable(rows,start,end,now,exceptId))
      result.push({time:String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),startAt:start,endAt:end});
  }
  return result;
}
export function proposeReschedule(rows,id,by,startAt,now) {
  const clean=expireAppointments(rows,now),a=clean.find(r=>r.id===id);
  const reject=error=>({rows:clean,error});
  if(!a||!['customer','professional'].includes(by)||!Number.isSafeInteger(startAt)||startAt<=now||startAt===a.startAt)return reject('invalid');
  if(now>=a.startAt||a.reschedule||!(a.status==='confirmed'||a.status==='requested'&&by==='professional'))return reject('transition');
  const endAt=startAt+(a.endAt-a.startAt);
  if(!Number.isSafeInteger(endAt)||!slotAvailable(clean,startAt,endAt,now,id))return reject('busy');
  const deadline=Math.min(a.startAt,startAt,now+(a.urgent?30:120)*minute);
  if(deadline<=now)return reject('transition');
  const patch=a.status==='requested'?{startAt,endAt,status:'offered',deadline,statusAt:now}:{reschedule:{by,startAt,endAt,deadline,proposedAt:now}};
  return {rows:clean.map(r=>r.id===id?{...r,...patch,revision:(r.revision??0)+1}:r),error:null};
}
export function resolveReschedule(rows,id,by,accept,now){
  const clean=expireAppointments(rows,now),a=clean.find(r=>r.id===id);
  const reject=error=>({rows:clean,error});
  if(!a||!['customer','professional'].includes(by)||typeof accept!=='boolean')return reject('invalid');
  if(a.status!=='confirmed'||!a.reschedule||a.reschedule.by===by)return reject('transition');
  const {startAt,endAt}=a.reschedule;
  if(accept&&!slotAvailable(clean,startAt,endAt,now,id))return reject('busy');
  return {rows:clean.map(r=>r.id===id?{...r,...(accept?{startAt,endAt,confirmedAt:now,scheduleVersion:(r.scheduleVersion??0)+1}:{}),reschedule:null,revision:(r.revision??0)+1}:r),error:null};
}

// Pure, in-memory simulation only. No transport, personal data or external writes.
const statusRecipients={
 requested:['professional'],offered:['customer'],awaiting_deposit:['customer'],
 confirmed:['customer','professional'],expired:['customer','professional'],refused:['customer'],
 cancelled_customer:['professional','customer'],cancelled_professional:['customer','professional'],
 completed:['customer','professional'],disputed:['customer','professional']
};
const both=['customer','professional'];
const other=party=>party==='customer'?'professional':'customer';
export function collectAgendaNotices(previous, rows, history, now) {
  const clean=expireAppointments(rows,now);
  const old=new Map(previous.map(a=>[a.id,a]));
  const keys=new Set(history.map(n=>n.key));
  const result=[...history];
  const add=(a,kind,parties,version,startAt=a.startAt,deadline=null)=>{
    for(const recipient of parties){
      const key=[a.id,kind,version,recipient].join(':');
      if(keys.has(key))continue;
      keys.add(key);
      result.push({key,appointmentId:a.id,kind,recipient,at:now,subject:a.subject,startAt,deadline});
    }
  };
  for(const a of clean){
    const p=old.get(a.id), version=a.revision??0;
    if(!p||p.status!==a.status){
      if(statusRecipients[a.status])add(a,a.status,statusRecipients[a.status],version,a.startAt,a.deadline);
    }
    if(a.status==='confirmed'&&p?.status==='confirmed'){
      if(a.reschedule&&!p.reschedule)add(a,'reschedule_proposed',[other(a.reschedule.by)],version,a.reschedule.startAt,a.reschedule.deadline);
      if(!a.reschedule&&p.reschedule){
        const expired=now>=p.reschedule.deadline||now>=p.startAt||now>=p.reschedule.startAt;
        const kind=a.startAt!==p.startAt?'reschedule_accepted':expired?'reschedule_expired':'reschedule_declined';
        add(a,kind,both,version,a.startAt);
      }
    }
    if(['requested','offered','awaiting_deposit'].includes(a.status)&&Number.isFinite(a.statusAt)&&Number.isFinite(a.deadline)&&now<a.deadline&&now>=a.statusAt+(a.deadline-a.statusAt)/2){
      add(a,'response_reminder',[a.status==='requested'?'professional':'customer'],version,a.startAt,a.deadline);
    }
    if(a.status==='confirmed'&&a.reschedule&&Number.isFinite(a.reschedule.proposedAt)&&now<a.reschedule.deadline&&now>=a.reschedule.proposedAt+(a.reschedule.deadline-a.reschedule.proposedAt)/2){
      add(a,'reschedule_reminder',[other(a.reschedule.by)],version,a.reschedule.startAt,a.reschedule.deadline);
    }
    // A late confirmation is itself a notice: do not send stale reminders.
    // On a clock jump, send only the most recent eligible reminder, not a burst.
    if(a.status==='confirmed'&&Number.isFinite(a.confirmedAt)&&now<a.startAt){
      for(const [lead,kind] of [[120,'reminder_2h'],[1440,'reminder_24h']]){
        const due=a.startAt-lead*minute;
        if(a.confirmedAt<due&&now>=due){add(a,kind,both,a.scheduleVersion??0);break;}
      }
    }
  }
  return result;
}
export function linkAgendaContact(rows,id,scopeId,contactId,contacts){
  const a=rows.find(r=>r.id===id);
  if(!a||typeof scopeId!=='string'||!scopeId||a.scopeId!==scopeId||contactId!==null&&(!contacts.some(c=>c.id===contactId&&c.scopeId===scopeId)))return {rows:[...rows],error:'invalid'};
  return {rows:rows.map(r=>r.id===id?{...r,contactId}:r),error:null};
}
export function agendaContactHistory(rows,scopeId,contactId){
  if(!scopeId||!contactId)return [];
  return rows.filter(r=>r.scopeId===scopeId&&r.contactId===contactId).sort((a,b)=>b.startAt-a.startAt);
}
