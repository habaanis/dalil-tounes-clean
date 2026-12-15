// Server-only boot candidate. Never enable acquisition by default.
import {Buffer} from 'node:buffer';
import {normalizeEmail} from './follow.mjs';
import {followMarket} from './verification.mjs';
import {createHostedFollowRuntime} from './hostedRuntime.mjs';
import {createRev7FollowTransport} from './rev7Transport.mjs';
const config=Object.freeze({
 'Dalil Tounes':{prefix:'DALIL',sql:'dalil',url:'https://kmvjegbtroksjqaqliyv.supabase.co'},
 'Lienora France':{prefix:'LIENORA',sql:'lienora',url:'https://pfrihjrfiynbdtdhqzey.supabase.co'}
});
const parseKey=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?Buffer.from(v,'hex'):null;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const fresh=(value,now,maxMs)=>{const end=typeof value==='string'&&/Z$/.test(value)?Date.parse(value):NaN;return Number.isFinite(now)&&Number.isFinite(end)&&end>now&&end<=now+maxMs;};
// A temporary pilot exception is an explicit test authorization, not a fictional payment.
// Real expired or incompatible terms are never overridden. DT legacy billing rows are
// not known to be authoritative for this module; leave those cases closed for review.
export function createMaintenanceReader({brand,db,readPilotApproval,clock=()=>Date.now()}){
 const m=followMarket(brand);if(!m||typeof readPilotApproval!=='function'||typeof db?.from!=='function')throw Error('invalid-context');
 return async ({brand:asked,scope,ownerId})=>{
  try{
   if(asked!==brand||scope!==m.scope||ownerId!==undefined&&!uuid(ownerId))return null;
   const now=clock(),result=basis=>({brand,scope,active:true,basis,...(ownerId?{ownerId}:{})});
   if(!Number.isFinite(now))return null;
   let rows;
   if(brand==='Lienora France'){
    const r=await db.from('lienora_service_terms').select('profile_id,is_paid,service_ends_at,test_mode').eq('profile_id',scope).eq('test_mode',false).limit(2);
    if(r?.error||!Array.isArray(r?.data))return null;rows=r.data;
    if(rows.length!==0){if(rows.length!==1)return null;const t=rows[0];return t.profile_id===scope&&t.test_mode===false&&t.is_paid===true&&(t.service_ends_at===null||Number.isFinite(Date.parse(t.service_ends_at))&&Date.parse(t.service_ends_at)>now)?result('verified-active'):null;}
   }else{
    const r=await db.from('abonnements').select('entreprise_id').eq('entreprise_id',scope).limit(1);
    if(r?.error||!Array.isArray(r?.data)||r.data.length!==0)return null;
   }
   const approval=await readPilotApproval({brand,scope});
   if(approval?.brand!==brand||approval.scope!==scope||approval.authorized!==true||!fresh(approval.expiresAt,now,86400000))return null;
   return result('verified-legacy-pilot');
  }catch{return null;}
 };
}
export function createFollowEdgeBoot({brand,env,createClient,connectTls,fetchImpl,clock=()=>Date.now()}){
 const m=followMarket(brand),c=config[brand];if(!m||!c||typeof env!=='function'||typeof createClient!=='function'||typeof fetchImpl!=='function')throw Error('invalid-boot');
 const value=name=>{try{return env(name);}catch{return undefined;}};
 const own=name=>value(c.prefix+'_FOLLOW_'+name),old=name=>value(c.prefix+'_COMMUNICATIONS_'+name),flag=name=>own(name)==='true';
 const url=value('SUPABASE_URL'),service=value('SUPABASE_SERVICE_ROLE_KEY'),anon=value('SUPABASE_ANON_KEY');
 if(url!==c.url||typeof service!=='string'||service.length<20||typeof anon!=='string'||anon.length<20||service===anon)throw Error('invalid-project-configuration');
 const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const db=createClient(url,service,opts),auth=createClient(url,anon,opts);
 const keys={destination:parseKey(own('DESTINATION_KEY')),encryption:parseKey(own('ENCRYPTION_KEY')),otp:parseKey(own('OTP_KEY')),withdrawal:parseKey(own('WITHDRAWAL_KEY'))};
 // The older OTP keys must never be reused for the new registry. A missing
 // legacy secret closes acquisition; withdrawal uses only its dedicated key.
 const oldKeys=['CONSENT_SECRET','WITHDRAWAL_SECRET'].map(n=>parseKey(old(n)));
 const independent=oldKeys.every(Boolean)&&Object.values(keys).every(k=>k&&!oldKeys.some(o=>o.equals(k)));
 const mode=flag('ACQUISITION_ENABLED')&&flag('OTP_CONVERGED')&&independent?'pilot':'off';
 let provider=null;
 try{provider=createRev7FollowTransport({brand,providerOptions:brand==='Dalil Tounes'?{mode,apiKey:old('BREVO_API_KEY'),senderVerified:flag('SENDER_VERIFIED')&&old('BREVO_SENDER')===m.sender,freeQuotaVerified:flag('FREE_QUOTA_VERIFIED'),fetchImpl}:{mode,smtpKey:old('BREVO_SMTP_KEY'),smtpLogin:'b70c5a001@smtp-brevo.com',senderVerified:flag('SENDER_VERIFIED'),freeQuotaVerified:flag('FREE_QUOTA_VERIFIED'),smtpAuthVerified:flag('SMTP_AUTH_VERIFIED'),connectTls}});}catch{/* Failed provider configuration must not block withdrawal. */}
 const readFollowPilot=async input=>{if(input.brand!==brand||input.scope!==m.scope)return null;const r=await db.rpc(c.sql+'_follow_pilot_status',{p_scope:m.scope});const p=r?.data;if(r?.error||p?.status!=='available'||p.scope!==m.scope)return null;const ready=await db.rpc(c.sql+'_follow_hosted_ready',{p_scope:m.scope});return {brand,scope:m.scope,followEnabled:p.followEnabled===true,emailEnabled:p.emailEnabled===true&&!ready?.error&&ready?.data===true};};
 const readMaintenance=createMaintenanceReader({brand,db,clock,readPilotApproval:async()=>({brand,scope:m.scope,authorized:flag('LEGACY_PILOT_APPROVED'),expiresAt:own('LEGACY_PILOT_EXPIRES_AT')})});
 const allowPilotAddress=async ({brand:asked,scope,destination})=>{try{return asked===brand&&scope===m.scope&&normalizeEmail(destination)===destination&&normalizeEmail(own('PILOT_ADDRESS'))===destination;}catch{return false;}};
 const pilotAddressReady=()=>{try{return normalizeEmail(own('PILOT_ADDRESS'))===own('PILOT_ADDRESS');}catch{return false;}};
 const readRelease=async()=>({enabled:flag('ACQUISITION_ENABLED')&&pilotAddressReady()&&independent&&provider?.ready===true&&fresh(own('RELEASE_EXPIRES_AT'),clock(),86400000),otpConverged:flag('OTP_CONVERGED'),senderVerified:flag('SENDER_VERIFIED'),freeQuotaAvailable:flag('FREE_QUOTA_VERIFIED')&&flag('NO_PAID_OVERAGE_VERIFIED'),withdrawalPageVerified:flag('WITHDRAWAL_PAGE_VERIFIED'),transportVerified:flag('TRANSPORT_VERIFIED')});
 const guardedDb={from:table=>db.from(table),rpc:(name,args)=>db.rpc(name===c.sql+'_follow_start'?c.sql+'_follow_hosted_start':name===c.sql+'_follow_confirm'?c.sql+'_follow_hosted_confirm':name,args)};
 return createHostedFollowRuntime({brand,projectUrl:url,db:guardedDb,getUser:token=>auth.auth.getUser(token),readMaintenance,readFollowPilot,clock,keys,sitekey:own('TURNSTILE_SITE_KEY'),turnstileSecret:own('TURNSTILE_SECRET'),fetchImpl,transport:m.transport,allowPilotAddress,readRelease,sendFixedMessage:async(...args)=>{try{const r=await db.rpc(c.sql+'_follow_hosted_ready',{p_scope:m.scope});if(r?.error||r?.data!==true)return {status:'not-sent'};return await provider?.sendFixedMessage(...args)??{status:'not-sent'};}catch{return {status:'not-sent'};}}});
}
