// Server-only delivery coordinator. No network access in this module.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const copy={requested:'Nouvelle demande de rendez-vous',confirmed:'Rendez-vous confirmé',expired:'Demande de rendez-vous expirée',cancelled_customer:'Rendez-vous annulé',cancelled_professional:'Rendez-vous annulé',response_reminder:'Une demande attend votre réponse',reminder_24h:'Rappel : rendez-vous dans moins de 24 h',reminder_2h:'Rappel : rendez-vous dans moins de 2 h'};
export const endpointAllowed=s=>{
 try{const u=new URL(s);return typeof s==='string'&&s.length<1600&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|webpush\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/.test(u.hostname);}catch{return false;}
};
export function buildAgendaPush(item){
 if(!item||!uuid.test(item.id)||!Object.hasOwn(copy,item.kind)||!endpointAllowed(item.endpoint)||typeof item.p256dh!=='string'||!/^[A-Za-z0-9_-]{40,180}$/.test(item.p256dh)||typeof item.auth!=='string'||!/^[A-Za-z0-9_-]{12,100}$/.test(item.auth))return null;
 const path='/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte?tab=agenda';
 return {subscription:{endpoint:item.endpoint,keys:{p256dh:item.p256dh,auth:item.auth}},notification:{title:'Mon agenda · Dalil Tounes',body:copy[item.kind],path,url:'https://app.dalil-tounes.com'+path,tag:'dalil-agenda-'+item.id},options:{TTL:120,urgency:'normal'}};
}
export function pushOutcome(err){
 const status=err?.statusCode;
 if(status===404||status===410)return 'gone';
 if(status===429)return 'rate_limited';
 if([400,401,403,413].includes(status))return 'failed';
 return 'unknown';
}
export async function dispatchAgendaPush({enabled,rpc,send,max=5}){
 const totals={claimed:0,sent:0,rate_limited:0,unknown:0,failed:0,gone:0,skipped:0,unacknowledged:0};
 if(!enabled)return totals;
 const limit=Number.isInteger(max)?Math.min(5,Math.max(1,max)):5;
 await rpc('dalil_agenda_push_tick');
 for(let i=0;i<limit;i++){
  const claim=await rpc('dalil_agenda_push_claim');
  if(claim===null)break;
  if(!claim||!uuid.test(claim.id)||!uuid.test(claim.claim))throw Error('invalid_claim');
  totals.claimed++;
  // Revalidation follows claim, and no secret is kept in the ledger.
  const item=await rpc('dalil_agenda_push_prepare',{p_id:claim.id,p_claim:claim.claim});
  const payload=item?.id===claim.id?buildAgendaPush(item):null;
  let outcome='skipped';
  if(payload){
   try{await send(payload);outcome='sent';}catch(err){outcome=pushOutcome(err);}
  }
  totals[outcome]++;
  // Acknowledgement failure must stop this run; never resend an ambiguous claim.
  try{
   if(await rpc('dalil_agenda_push_ack',{p_id:claim.id,p_claim:claim.claim,p_outcome:outcome})!==true){totals.unacknowledged++;break;}
  }catch{totals.unacknowledged++;break;}
 }
 return totals;
}
export async function authorizeAgendaWorker(req,secret){
 if(req.method!=='POST'||req.headers.has('origin')||typeof secret!=='string'||!/^[a-f0-9]{64}$/.test(secret))return false;
 const supplied=req.headers.get('x-dalil-agenda-worker-token')??'';
 if(!/^[a-f0-9]{64}$/.test(supplied))return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(secret)),crypto.subtle.digest('SHA-256',enc.encode(supplied))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
