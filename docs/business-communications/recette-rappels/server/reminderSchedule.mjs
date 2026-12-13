// Dalil private scheduling adapter. No HTTP entry, credentials, DB mutation or automatic start on import.
// A durable host may call tick() periodically; a dedicated long-lived process may explicitly start().
// The existing SQL daily claim, not this in-memory timer, is the cross-process anti-duplicate boundary.
const tunisClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Tunis',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const fields=['selected','accepted','none','blocked','skipped','failed','unknown','gone','rate_limited','unavailable','unconfirmed'];
const minuteOf=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):null;
function localMinute(instant){
 const d=new Date(instant);
 if(!Number.isFinite(d.getTime()))throw Error('invalid-clock');
 const parts=tunisClock.formatToParts(d);
 return Number(parts.find(p=>p.type==='hour').value)*60+Number(parts.find(p=>p.type==='minute').value);
}
function safeTotals(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==fields.length||fields.some(k=>!Object.hasOwn(value,k)||!Number.isInteger(value[k])||value[k]<0||value[k]>5))return null;
 const {selected,unavailable}=value;
 // A failed batch read may produce unavailable=1 before selecting a device.
 if(fields.slice(1).reduce((sum,k)=>sum+value[k],0)>Math.max(selected,unavailable===1?1:0))return null;
 return Object.freeze(Object.fromEntries(fields.map(k=>[k,value[k]])));
}
export function createReminderSchedule({runReminders,enabled=false,start,end,intervalMs=300000,clock=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout,onReport=()=>{}}={}){
 const first=minuteOf(start),last=minuteOf(end);
 if(typeof runReminders!=='function'||typeof clock!=='function'||typeof setTimer!=='function'||typeof clearTimer!=='function'||typeof onReport!=='function'||!Number.isInteger(intervalMs)||intervalMs<60000||intervalMs>900000||enabled===true&&(first===null||last===null||first>=last))throw Error('invalid-schedule');
 let busy=false,running=false,generation=0,timer=null;
 async function tick(){
  if(enabled!==true)return {status:'disabled'};
  if(busy)return {status:'busy'};
  try{const minute=localMinute(clock());if(minute<first||minute>=last)return {status:'outside-window'};}catch{return {status:'unavailable'};}
  busy=true;
  try{const totals=safeTotals(await runReminders());return totals?{status:'ran',totals}:{status:'unavailable'};}
  catch{return {status:'unavailable'};}
  finally{busy=false;}
 }
 async function cycle(token){
  if(!running||token!==generation)return;
  const report=await tick();
  if(!running||token!==generation)return;
  if(report.status==='ran'||report.status==='unavailable')try{await onReport(report);}catch{/* No raw errors or credentials in logs. */}
  if(running&&token===generation)timer=setTimer(()=>{timer=null;void cycle(token);},intervalMs);
 }
 function startSchedule(){
  if(enabled!==true||running)return false;
  running=true;void cycle(++generation);return true;
 }
 function stopSchedule(){
  if(!running)return false;
  running=false;generation++;
  if(timer!==null){clearTimer(timer);timer=null;}
  // An already reserved delivery is allowed to finish; never clear its daily SQL claim.
  return true;
 }
 return Object.freeze({tick,start:startSchedule,stop:stopSchedule});
}
