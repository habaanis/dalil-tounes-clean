export function expireAppointments(rows, now) {
  return rows.map(a => (['requested','offered','awaiting_deposit'].includes(a.status) && (now >= a.deadline || now >= a.startAt))
    ? {...a,status:'expired',deadline:null} : a);
}

export function slotAvailable(rows, startAt, endAt, now, exceptId) {
  return !expireAppointments(rows,now).some(a => a.id !== exceptId &&
    ['offered','awaiting_deposit','confirmed'].includes(a.status) && startAt < a.endAt && endAt > a.startAt);
}

export function addRequest(rows, draft, now) {
  const clean=expireAppointments(rows,now);
  const {id,client,subject,startAt,endAt,urgent,depositMillimes}=draft;
  if (!id || clean.some(a=>a.id===id) || typeof client!=='string' || !client.trim() || client.length>100 || typeof subject!=='string' || !subject.trim() || subject.length>120 || !Number.isSafeInteger(startAt) || !Number.isSafeInteger(endAt) || startAt<=now || endAt<=startAt || endAt-startAt>8*3600000 || !Number.isSafeInteger(depositMillimes) || depositMillimes<0 || depositMillimes>100000 || typeof urgent!=='boolean') return {rows:clean,error:'invalid'};
  if(!slotAvailable(clean,startAt,endAt,now))return {rows:clean,error:'busy'};
  return {rows:[...clean,{id,client:client.trim(),subject:subject.trim(),startAt,endAt,urgent,depositMillimes,status:'requested',deadline:Math.min(startAt,now+(urgent?30:1440)*60000),paidDemo:false,reviewRequired:false}],error:null};
}

export function agendaAction(rows,id,action,now) {
  const clean=expireAppointments(rows,now), a=clean.find(r=>r.id===id);
  if(!a)return {rows:clean,error:'invalid'};
  const update=patch=>({rows:clean.map(r=>r.id===id?{...r,...patch}:r),error:null});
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
    return update({status:action==='customer_cancel'?'cancelled_customer':'cancelled_professional',deadline:null,reviewRequired:a.paidDemo});
  if(action==='completed'&&a.status==='confirmed'&&now>=a.endAt)return update({status:'completed',deadline:null});
  if(action==='dispute'&&a.status==='confirmed'&&now>=a.startAt)return update({status:'disputed',deadline:null,reviewRequired:a.paidDemo});
  return reject('transition');
}
