// Isolated server coordinator. Reuses the existing Agenda Web Push validation and outcome rules.
// No real network, no browser endpoint, no implicit consent. The repository and device reader
// must be trusted, private adapters. Only one attempt per device/day; ambiguous send is never retried.
import {endpointAllowed,pushOutcome} from '../../../business-agenda/push-worker.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const brands={
 'Dalil Tounes':{origin:'https://app.dalil-tounes.com',path:'/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte?tab=communications',tag:'dalil'},
 'Lienora France':{origin:'https://app.lienora.fr',path:'/espace-client?tab=communications',tag:'lienora'}
};
const matches=(a,b)=>a&&['brand','scopeId','ownerId','deviceId','sessionId'].every(k=>a[k]===b[k]);
export function buildReminderPush(binding,device,id){
 const brand=brands[binding?.brand];
 if(!brand||!uuid(id)||!matches(device,binding)||device.active!==true||!endpointAllowed(device.endpoint)||!(/^[A-Za-z0-9_-]{87}$/.test(device.p256dh||''))||!(/^[A-Za-z0-9_-]{22}$/.test(device.auth||'')))return null;
 return {subscription:{endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth}},notification:{title:'Mes communications · '+binding.brand,body:'Des tâches commerciales sont à consulter dans votre espace professionnel.',path:brand.path,url:brand.origin+brand.path,tag:brand.tag+'-communications-'+id},options:{TTL:120,urgency:'normal'}};
}
export async function dispatchDailyReminder({enabled,binding,repository,readDevice,send}){
 if(enabled!==true)return {status:'disabled'};
 if(!binding||!Object.hasOwn(brands,binding.brand)||!['scopeId','ownerId','deviceId','sessionId'].every(k=>uuid(binding[k]))||!repository||typeof readDevice!=='function'||typeof send!=='function')return {status:'blocked'};
 let id;
 try{id=await repository.claim(binding);}catch{return {status:'unavailable'};}
 if(id===null)return {status:'none'};
 if(!uuid(id))return {status:'unavailable'};
 const finish=async outcome=>{try{return await repository.ack(id,outcome)===true?{status:outcome}:{status:'unconfirmed'};}catch{return {status:'unconfirmed'};}};
 let payload;
 try{
  const device=await readDevice(binding);
  payload=buildReminderPush(binding,device,id);
  if(!payload)return finish('skipped');
  // A stale task, withdrawal, lost rights or concurrent delivery must fail here.
  // Do NOT acknowledge a failed transition: a concurrent worker may own the attempt.
  if(await repository.begin(id,binding,payload.subscription)!==true)return {status:'blocked'};
 }catch{return {status:'unavailable'};}
 let outcome='accepted';
 try{await send(payload);}catch(e){outcome=pushOutcome(e);}
 return finish(outcome);
}
