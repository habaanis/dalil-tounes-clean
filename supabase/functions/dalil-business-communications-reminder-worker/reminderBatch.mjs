// Shared batch coordinator for local/private HTTP runtime and hosted worker.
import {dispatchDailyReminder} from './reminderWorker.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function createReminderBatch({brand,scopeId,enabled=false,queryService,send}){
 if(!['Dalil Tounes','Lienora France'].includes(brand)||!uuid(scopeId)||typeof queryService!=='function'||enabled===true&&typeof send!=='function')throw Error('invalid-worker-context');
 return async function runReminders(){
  const totals={selected:0,accepted:0,none:0,blocked:0,skipped:0,failed:0,unknown:0,gone:0,rate_limited:0,unavailable:0,unconfirmed:0};
  if(enabled!==true)return totals;
  let batch;
  try{batch=await queryService('pilot_due_reminders',[scopeId,5]);}catch{totals.unavailable++;return totals;}
  if(!Array.isArray(batch)||batch.length>5||batch.some(b=>b?.brand!==brand||b.scopeId!==scopeId||!['ownerId','deviceId','sessionId'].every(k=>uuid(b[k])))||new Set(batch.map(b=>b.deviceId)).size!==batch.length){totals.unavailable++;return totals;}
  totals.selected=batch.length;
  for(const binding of batch){
   const b=[scopeId,binding.ownerId,binding.deviceId,binding.sessionId];
   const outcome=await dispatchDailyReminder({enabled:true,binding,repository:{
    claim:()=>queryService('claim_daily_reminder',b.slice(0,3)),
    begin:(id,_,sub)=>queryService('pilot_begin_reminder',[id,...b,sub.endpoint,sub.keys.p256dh,sub.keys.auth]),
    ack:(id,state)=>queryService('ack_daily_reminder',[id,state])
   },readDevice:()=>queryService('read_reminder_device',b),send});
   if(!Object.hasOwn(totals,outcome.status)||outcome.status==='selected'){totals.unavailable++;break;}
   totals[outcome.status]++;
   if(['unconfirmed','unavailable'].includes(outcome.status))break;
  }
  return totals;
 };
}
