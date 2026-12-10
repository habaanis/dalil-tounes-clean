// Professional reminders only. No campaign, recipient acquisition, or notification sending.
import {createProfessionalSessionGate} from './professionalSessionGate.mjs';
import {createReminderOptin} from './reminderOptin.mjs';
import {createReminderOptinHttp} from './reminderOptinHttp.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const brands={'Dalil Tounes':'dalil','Lienora France':'lienora'};
export function createHostedOptinGateway({brand,scopeId,issuer,origins,getUser,rpc,consume,enabled=false,clock}){
 if(!Object.hasOwn(brands,brand)||!uuid(scopeId)||typeof getUser!=='function'||typeof rpc!=='function'||typeof consume!=='function')throw Error('invalid-context');
 const prefix=brands[brand]+'_communications_reminder_';
 const call=async(op,args)=>{const r=await rpc(prefix+op,args);if(r?.error||!r||!Object.hasOwn(r,'data'))throw Error('rpc-unavailable');return r.data;};
 const gate=createProfessionalSessionGate({brand,issuer,getUser,clock,
  readSession:async({sessionId,userId})=>await call('session',{p_scope:scopeId,p_owner:userId,p_session:sessionId})===true?{id:sessionId,userId,active:true}:null,
  readAccess:async({ownerId,scopeId:requested})=>requested===scopeId&&await call('access',{p_scope:scopeId,p_owner:ownerId})===true?{brand,scopeId,ownerId,enabled:true,connectEnabled:true}:null});
 const args=i=>({p_scope:scopeId,p_owner:i.ownerId,p_session:i.sessionId,p_endpoint:i.endpoint,p_key:i.p256dh,p_auth:i.auth});
 const repository={
  async status(i){if(i.scopeId!==scopeId)return null;return call('status',args(i));},
  async set(i,on,notice){
   if(i.scopeId!==scopeId||typeof on!=='boolean'||notice!=='communications-reminders-v1')return false;
   const a=args(i),proof=await call('issue',{...a,p_enabled:on,p_notice:notice});
   if(!uuid(proof)||await consume(scopeId,proof)!==true)return false;
   return await call('confirm',{...a,p_enabled:on,p_proof:proof})===true;
  }
 };
 return async request=>{
  // Verify a live identity before consuming the shared professional rate quota.
  // Cache only within this single request; SQL revalidates the live session on writes.
  let checked=null;
  const verify=async input=>{
   if(input?.scopeId!==scopeId)return null;
   if(!checked)checked={authorization:input.authorization,result:await gate(input)};
   return checked.authorization===input.authorization?checked.result:null;
  };
  const manage=createReminderOptin({brand,verifySession:verify,repository,allowRequest:async({authContext})=>{
   const c=await verify({scopeId,authorization:authContext?.authorization});
   return !!c&&await call('rate',{p_scope:scopeId,p_owner:c.ownerId,p_session:c.sessionId})===true;
  }});
  return createReminderOptinHttp({enabled,origins,manage})(request);
 };
}
