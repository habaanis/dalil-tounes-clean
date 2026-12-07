// Composed server candidate, outside deployed routes. Two distinct trusted SQL connections.
// queryService/queryRegistrar must use fixed parameterized SQL and separate credentials;
// neither is exposed to clients. No local or hosted DB is created by importing this module.
import {smallBody} from '../../../business-agenda/pilot-gateway-handler.mjs';
import {createCommunicationsRequestLimiter} from './requestLimits.mjs';
import {createCampaignLinks} from '../../recette-liens/server/campaignLinks.mjs';
import {createCampaignPublicationRepository} from '../../recette-liens/server/publicationRepository.mjs';
import {createReminderOptin} from '../../recette-rappels/server/reminderOptin.mjs';
import {createReminderOptinHttp} from '../../recette-rappels/server/reminderOptinHttp.mjs';
import {dispatchDailyReminder} from '../../recette-rappels/server/reminderWorker.mjs';
import {createReminderSchedule} from '../../recette-rappels/server/reminderSchedule.mjs';
import {createOrderResults} from '../../recette-resultats/server/orderResults.mjs';
import {createManualPilotRuntime} from './manualPilotRuntime.mjs';
const domains={'Dalil Tounes':'https://dalil-tounes.com','Lienora France':'https://lienora.fr'};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const exactOrigin=(value,loopback)=>{try{const u=new URL(value);return u.origin===value&&(u.protocol==='https:'||(loopback===true&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));}catch{return false;}};
const response=(status,body,headers={})=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const gone=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Content-Type':'text/plain; charset=utf-8'}});
export function createPilotRuntime({brand,scopeId,apiOrigin,origins,verifySession,queryService,queryRegistrar,enabled=false,workerEnabled=false,send,manualConfig,allowLoopback=false}){
 if(!Object.hasOwn(domains,brand)||!uuid(scopeId)||!exactOrigin(apiOrigin,allowLoopback)||!Array.isArray(origins)||!origins.length||origins.some(x=>!exactOrigin(x,allowLoopback))||typeof verifySession!=='function'||typeof queryService!=='function'||typeof queryRegistrar!=='function'||queryRegistrar===queryService||workerEnabled===true&&typeof send!=='function')throw Error('invalid-context');
 const trusted=new Set(origins);
 const verify=async input=>{
  if(input?.scopeId!==scopeId)return null;
  const c=await verifySession(input);
  return c?.brand===brand&&c.scopeId===scopeId&&uuid(c.ownerId)&&uuid(c.sessionId)&&c.sessionVerified===true&&c.anonymous===false&&c.enabled===true&&c.connectEnabled===true?c:null;
 };
 const allowRequest=createCommunicationsRequestLimiter({brand,queryPrivate:queryService,enabled});
 const publication=createCampaignPublicationRepository({brand,queryPrivate:queryService});
 const find=code=>queryService('pilot_campaign_find',[scopeId,code]);
 const repository={
  find,list:c=>queryService('pilot_campaign_list',[scopeId,c.ownerId,c.sessionId]),
  create:async(c,r)=>await queryService('pilot_campaign_change',[scopeId,c.ownerId,c.sessionId,'create',r.code,r.targetId,r.label])===true?find(r.code):null,
  revoke:async(c,code)=>await queryService('pilot_campaign_change',[scopeId,c.ownerId,c.sessionId,'revoke',code,'',''])===true?find(code):null,
  recordRedirect:r=>r.scopeId===scopeId?publication.recordRedirect(r):false
 };
 const campaigns=createCampaignLinks({brand,verifySession:verify,repository,readPublication:r=>r.scopeId===scopeId?publication.readPublication(r):null,allowRequest});
 const registrationArgs=i=>[scopeId,i.ownerId,i.sessionId,i.endpoint,i.p256dh,i.auth];
 const optin=createReminderOptin({brand,verifySession:verify,allowRequest,repository:{set:(i,on,notice)=>queryRegistrar('set_reminder_optin',[...registrationArgs(i),on,notice]),status:i=>queryRegistrar('reminder_optin_status',registrationArgs(i))}});
 const reminderHttp=createReminderOptinHttp({enabled,origins,manage:optin,allowLoopback});
 const results=createOrderResults({brand,verifySession:verify,allowRequest,repository:{read:c=>queryService('read_boutique_results',[scopeId,c.ownerId,c.sessionId])}});
 const manual=createManualPilotRuntime({brand,scopeId,verifySession:verify,queryPrivate:queryService,allowProfessional:allowRequest,allowRecipient:createCommunicationsRequestLimiter({brand,queryPrivate:queryService,enabled:manualConfig?.recipientEnabled===true}),enabled,config:manualConfig});
 async function handle(req){
  try{
   const url=new URL(req.url);
   if(url.pathname==='/consentement'||url.pathname.startsWith('/consentement/'))return manual.recipient&&url.origin===domains[brand]?manual.recipient(req,{}):gone();
   if(url.pathname.startsWith('/c/'))return enabled===true&&url.origin===domains[brand]?campaigns.resolve(req,{}):gone();
   if(url.origin!==apiOrigin)return response(404,{error:'unavailable'});
   if(url.pathname==='/api/communications/reminders')return reminderHttp(req);
   if(!['/api/communications/campaigns','/api/communications/results',...(manual.prepare?['/api/communications/manual']:[])].includes(url.pathname))return response(404,{error:'unavailable'});
   const origin=req.headers.get('origin')??'',headers={'Vary':'Origin'};
   if(!trusted.has(origin))return response(403,{error:'unavailable'},headers);
   Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name'});
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Cache-Control':'no-store'}});
   if(req.method!=='POST'||url.search)return response(405,{error:'invalid'},headers);
   if(enabled!==true)return response(503,{error:'unavailable'},headers);
   const authorization=req.headers.get('authorization')??'';
   if(authorization.length>10000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return response(401,{error:'unauthorized'},headers);
   if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return response(415,{error:'invalid'},headers);
   let body;try{body=await smallBody(req);}catch{return response(400,{error:'invalid'},headers);}
   const result=await (url.pathname.endsWith('/campaigns')?campaigns.manage(body,{authorization,origin}):url.pathname.endsWith('/manual')&&manual.prepare?manual.prepare(body,{authorization,origin}):results(body,{authorization,origin}));
   const statuses=url.pathname.endsWith('/manual')?['ready','composer-ready']:['ready','created','revoked'];
   if(!result||!statuses.includes(result.status))return response(403,{error:'unavailable'},headers);
   return response(200,{data:result},headers);
  }catch{return response(503,{error:'unavailable'});}
 }
 async function runReminders(){
  // Trusted scheduler entry only; not reachable from handle(). A real schedule and VAPID transport are separate.
  const totals={selected:0,accepted:0,none:0,blocked:0,skipped:0,failed:0,unknown:0,gone:0,rate_limited:0,unavailable:0,unconfirmed:0};
  if(enabled!==true||workerEnabled!==true)return totals;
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
 }
 // Private process/cron integration only. Neither schedule nor worker is exposed by handle().
 // The caller must explicitly enable this scheduler, the pilot and the worker.
 function reminderSchedule(config={}){
  return createReminderSchedule({...config,runReminders,enabled:brand==='Dalil Tounes'&&enabled===true&&workerEnabled===true&&config.enabled===true});
 }
 return Object.freeze({handle,runReminders,reminderSchedule});
}
