// Private hosted scheduler bridge. Never import into the frontend.
import {createReminderSchedule} from './reminderSchedule.mjs';
const prefixes=Object.freeze({'Dalil Tounes':'dalil','Lienora France':'lienora'});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const tokenFormat=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const denied=()=>reply(403,{error:'unavailable'});
const unavailable=()=>reply(503,{error:'unavailable'});
const enc=new TextEncoder();
async function authorized(req,token){
 if(req.method!=='POST'||req.headers.has('origin')||new URL(req.url).search||!tokenFormat(token))return false;
 const supplied=req.headers.get('x-communications-worker-token');if(!tokenFormat(supplied))return false;
 const [a,b]=await Promise.all([token,supplied].map(s=>crypto.subtle.digest('SHA-256',enc.encode(s))));
 let diff=0;const x=new Uint8Array(a),y=new Uint8Array(b);for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
async function emptyBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??'')||!req.body)return false;
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,s='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>64){await reader.cancel();return false;}s+=decoder.decode(value,{stream:true});}s+=decoder.decode();return s.trim()==='{}';}
 catch{return false;}finally{reader.releaseLock();}
}
export function createHostedReminderQuery({brand,scopeId,rpc}){
 if(!Object.hasOwn(prefixes,brand)||!uuid(scopeId)||typeof rpc!=='function')throw Error('invalid-host');
 const prefix=prefixes[brand]+'_communications_worker_';
 const str=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&!v.includes('\0');
 const ops={
  pilot_due_reminders:{name:'due',keys:['p_scope','p_limit'],check:a=>a[0]===scopeId&&Number.isInteger(a[1])&&a[1]>=1&&a[1]<=5},
  claim_daily_reminder:{name:'claim',keys:['p_scope','p_owner','p_device'],check:a=>a[0]===scopeId&&uuid(a[1])&&uuid(a[2])},
  read_reminder_device:{name:'read',keys:['p_scope','p_owner','p_device','p_session'],check:a=>a[0]===scopeId&&a.slice(1).every(uuid)},
  pilot_begin_reminder:{name:'begin',keys:['p_id','p_scope','p_owner','p_device','p_session','p_endpoint','p_key','p_auth'],check:a=>uuid(a[0])&&a[1]===scopeId&&a.slice(2,5).every(uuid)&&str(a[5],1600)&&str(a[6],180)&&str(a[7],100)},
  ack_daily_reminder:{name:'ack',keys:['p_id','p_state'],check:a=>uuid(a[0])&&['accepted','failed','unknown','gone','rate_limited','skipped'].includes(a[1])}
 };
 return async(operation,args)=>{
  if(!Object.hasOwn(ops,operation)||!Array.isArray(args))throw Error('operation-denied');
  const op=ops[operation];if(args.length!==op.keys.length||!op.check(args))throw Error('invalid-arguments');
  const params=Object.fromEntries(op.keys.map((k,i)=>[k,args[i]]));if(operation==='ack_daily_reminder')params.p_scope=scopeId;
  try{const response=await rpc(prefix+op.name,params);if(!response||response.error||!Object.hasOwn(response,'data'))throw Error('rpc-error');return response.data;}catch{throw Error('private-query-unavailable');}
 };
}
export function createHostedReminderHandler({enabled=false,workerEnabled=false,scheduleEnabled=false,token,runReminders,start,end,clock}={}){
 const open=enabled===true&&workerEnabled===true&&scheduleEnabled===true&&tokenFormat(token);
 const schedule=createReminderSchedule({enabled:open,runReminders,start,end,clock});
 return async req=>{
  try{
   if(!await authorized(req,token))return denied();
   if(!await emptyBody(req))return denied();
   if(!open)return unavailable();
   const report=await schedule.tick();
   const bad=report.status==='unavailable'||report.status==='ran'&&(report.totals.unavailable>0||report.totals.unconfirmed>0);
   return reply(bad?503:200,report);
  }catch{return unavailable();}
 };
}
