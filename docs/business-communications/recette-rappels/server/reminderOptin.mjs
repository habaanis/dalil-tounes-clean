// Private candidate: explicit consent for professional reminders only; not marketing consent.
// The browser supplies its CURRENT registered subscription; no server-generated keys, registration id or owner.
import {endpointAllowed} from '../../../business-agenda/push-worker.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const notice='communications-reminders-v1';
const operations={status:['operation','scopeId','endpoint','p256dh','auth'],set:['operation','scopeId','endpoint','p256dh','auth','enabled','noticeVersion']};
const blocked=()=>({status:'blocked'});
export function createReminderOptin({brand,verifySession,repository,allowRequest}){
 if(!['Dalil Tounes','Lienora France'].includes(brand)||typeof verifySession!=='function'||typeof allowRequest!=='function'||!repository)throw Error('invalid-context');
 return async function manage(req,authContext){
  try{
   if(!req||typeof req!=='object'||Array.isArray(req)||!Object.hasOwn(operations,req.operation)||Object.keys(req).length!==operations[req.operation].length||Object.keys(req).some(k=>!operations[req.operation].includes(k))||!uuid(req.scopeId)||!endpointAllowed(req.endpoint)||typeof req.p256dh!=='string'||!(/^[A-Za-z0-9_-]{87}$/.test(req.p256dh))||typeof req.auth!=='string'||!(/^[A-Za-z0-9_-]{22}$/.test(req.auth)))return blocked();
   if(req.operation==='set'&&(typeof req.enabled!=='boolean'||req.noticeVersion!==notice))return blocked();
   if(await allowRequest({kind:'reminder-optin',authContext})!==true)return blocked();
   const c=await verifySession({authorization:authContext?.authorization,scopeId:req.scopeId});
   if(!c||c.brand!==brand||c.scopeId!==req.scopeId||!uuid(c.ownerId)||!uuid(c.sessionId)||c.sessionVerified!==true||c.anonymous!==false||c.enabled!==true||c.connectEnabled!==true)return blocked();
   const input={scopeId:c.scopeId,ownerId:c.ownerId,sessionId:c.sessionId,endpoint:req.endpoint,p256dh:req.p256dh,auth:req.auth};
   if(req.operation==='set'&&await repository.set(input,req.enabled,notice)!==true)return blocked();
   const enabled=await repository.status(input);
   if(typeof enabled!=='boolean'||req.operation==='set'&&enabled!==req.enabled)return blocked();
   return {status:req.operation==='set'?'saved':'ready',enabled};
  }catch{return blocked();}
 };
}
