// Private isolated candidate. Only aggregate counts from the existing merchant inbox.
import {validateOrderResults} from '../../../../src/lib/businessCommunicationsOrderResults.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const blocked=()=>({status:'blocked'});
export function createOrderResults({brand,verifySession,repository,allowRequest}){
 if(!['Dalil Tounes','Lienora France'].includes(brand)||typeof verifySession!=='function'||typeof repository?.read!=='function'||typeof allowRequest!=='function')throw Error('invalid-context');
 return async function read(req,authContext){
  try{
   if(!req||typeof req!=='object'||Array.isArray(req)||Object.keys(req).length!==2||req.operation!=='read'||!uuid(req.scopeId)||await allowRequest({kind:'boutique-results',authContext})!==true)return blocked();
   const c=await verifySession({authorization:authContext?.authorization,scopeId:req.scopeId});
   if(!c||c.brand!==brand||c.scopeId!==req.scopeId||!uuid(c.ownerId)||!uuid(c.sessionId)||c.sessionVerified!==true||c.anonymous!==false||c.enabled!==true||c.connectEnabled!==true)return blocked();
   const aggregate=await repository.read(c);
   const result={status:'ready',brand,scopeId:c.scopeId,windowDays:30,...aggregate};
   const counts=validateOrderResults(result,{brand,scopeId:c.scopeId});
   return {status:'ready',brand,scopeId:c.scopeId,windowDays:30,...counts};
  }catch{return blocked();}
 };
}
