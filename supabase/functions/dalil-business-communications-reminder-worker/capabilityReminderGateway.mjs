// Private one-use scheduler transport; no caller-selected scope, recipient, time or message.
import {createHostedReminderQuery} from './hostedReminderGateway.mjs';
import {createReminderBatch} from './reminderBatch.mjs';
import {createReminderTransport} from './reminderTransport.mjs';
import {createReminderSchedule} from './reminderSchedule.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const time=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const deny=()=>reply(403,{error:'unavailable'});
async function emptyBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??'')||!req.body)return false;
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,body='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>64){await reader.cancel();return false;}body+=decoder.decode(value,{stream:true});}return (body+decoder.decode()).trim()==='{}';}
 catch{return false;}finally{reader.releaseLock();}
}
export function createCapabilityReminderGateway({brand,scopeId,consume,loadKeys,rpc,provider,clock=()=>Date.now()}){
 if(!['Dalil Tounes','Lienora France'].includes(brand)||!uuid(scopeId)||![consume,loadKeys,rpc,clock].every(x=>typeof x==='function')||typeof provider?.sendNotification!=='function')throw Error('invalid-context');
 return async function handle(req){
  try{
   if(req.method!=='POST'||req.headers.has('origin')||new URL(req.url).search)return deny();
   const token=req.headers.get('x-communications-worker-token')??'';
   if(!/^[a-f0-9]{64}$/.test(token)||!await emptyBody(req))return deny();
   const c=await consume(token);
   if(!c||Object.keys(c).length!==3||c.scopeId!==scopeId||!time(c.start)||!time(c.end)||c.start>=c.end)return deny();
   const queryService=createHostedReminderQuery({brand,scopeId,rpc});
   const runReminders=async()=>{
    const k=await loadKeys();
    const send=createReminderTransport({brand,provider,publicKey:k?.publicKey,privateKey:k?.privateKey,enabled:true});
    return createReminderBatch({brand,scopeId,enabled:true,queryService,send})();
   };
   const schedule=createReminderSchedule({enabled:true,start:c.start,end:c.end,runReminders,clock});
   const report=await schedule.tick();
   const bad=report.status==='unavailable'||report.status==='ran'&&(report.totals.unavailable>0||report.totals.unconfirmed>0);
   return reply(bad?503:200,report);
  }catch{return reply(503,{error:'unavailable'});}
 };
}
