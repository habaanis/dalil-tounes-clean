// Candidate server-only worker, deliberately not wired to production or cron.
// Same transport contract as the existing agenda Web Push worker; no new provider.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const copy={
 fr:['Nouvelle opportunité professionnelle','Une demande est disponible dans votre espace professionnel.'],
 ar:['فرصة مهنية جديدة','يتوفر طلب في فضائك المهني.'],
 en:['New business opportunity','A request is available in your professional account.'],
 it:['Nuova opportunità professionale','Una richiesta è disponibile nel tuo spazio professionale.'],
 ru:['Новая деловая возможность','В вашем профессиональном кабинете доступен запрос.']
};
export function endpointAllowed(endpoint){
 if(typeof endpoint!=='string'||endpoint.length>1599)return false;
 try{
  const u=new URL(endpoint);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash
    &&u.pathname.length>1&&/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|webpush\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)$/.test(u.hostname);
 }catch{return false;}
}
export function buildOpportunityPush(item){
 if(!item||!UUID.test(item.id)||!Object.hasOwn(copy,item.language)||!endpointAllowed(item.endpoint)||typeof item.p256dh!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(item.p256dh)||typeof item.auth!=='string'||!/^[A-Za-z0-9_-]{22}$/.test(item.auth))return null;
 const [title,body]=copy[item.language];
 // Only generic text on the lock screen. No contact, budget, identity or arbitrary URL.
 // Existing shared account route; verify actual service worker navigation before activation.
 const path='/dashboard/entreprise';
 return {subscription:{endpoint:item.endpoint,keys:{p256dh:item.p256dh,auth:item.auth}},notification:{title,body,path,url:path,tag:'dalil-opportunity-'+item.id},options:{TTL:120,urgency:'normal'}};
}
export function outcomeFor(error){
 const status=error?.statusCode;
 if(status===404||status===410)return 'gone';
 if(status===429)return 'rate_limited';
 if([400,401,403,413].includes(status))return 'failed';
 return 'unknown';
}
export async function dispatchOpportunityPush({enabled,rpc,send,max=5}){
 const totals={claimed:0,sent:0,skipped:0,gone:0,failed:0,unknown:0,rate_limited:0,unacknowledged:0};
 if(enabled!==true)return totals;
 const limit=Number.isInteger(max)?Math.min(5,Math.max(1,max)):5;
 await rpc('push_tick',[]);
 for(let i=0;i<limit;i++){
  const claim=await rpc('push_claim',[]);
  if(claim===null)break;
  if(!claim||!UUID.test(claim.id)||!UUID.test(claim.claim))throw Error('invalid_claim');
  totals.claimed++;
  const item=await rpc('push_prepare',[claim.id,claim.claim]);
  const payload=item?.id===claim.id?buildOpportunityPush(item):null;
  let outcome='skipped';
  if(payload){
   try{await send(payload);outcome='sent';}catch(error){outcome=outcomeFor(error);}
  }
  totals[outcome]++;
  // Lost acknowledgement is ambiguous: stop, do not automatically resend.
  try{
   if(await rpc('push_ack',[claim.id,claim.claim,outcome])!==true){totals.unacknowledged++;break;}
  }catch{totals.unacknowledged++;break;}
 }
 return totals;
}
