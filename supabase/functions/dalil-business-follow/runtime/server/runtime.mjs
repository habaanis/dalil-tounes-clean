import {createFollowService,withdrawalDigest} from './follow.mjs';
import {createFollowHttp} from './http.mjs';
import {createFollowerRpc} from './rpc.mjs';
import {createFollowProfessional} from './professional.mjs';
import {createVerificationDelivery} from './verification.mjs';
import {brandOrigins,createFollowGate,createTurnstileVerifier,createVerifiedOwnerBridge} from './gates.mjs';
// Composition only. No Deno.serve, env lookup, provider secrets, remote client, or production switch.
// Every dependency is supplied by the existing server runtime after reconciliation and review.
export function createFollowRuntime({brand,keys,rpc,sitekey,turnstileSecret,fetchImpl,transport,allowPilotAddress,readRelease,sendFixedMessage,readPublication,readPilot,verifyExistingSession,readEntitlement}){
 const db=createFollowerRpc({brand,rpc}),origins=brandOrigins(brand);
 // The private withdrawal key and database are the only dependencies of withdrawal.
 // A broken intake configuration must never close this path.
 const withdraw=async({token})=>{
  try{const result=await db.withdraw({digest:withdrawalDigest({secret:keys?.withdrawal,token})});return result?.status==='revoked'?{status:'revoked'}:{status:'unconfirmed'};}catch{return {status:'unconfirmed'};}
 };
 let acquisition={available:async()=>false,start:async()=>({status:'unavailable'}),confirm:async()=>({status:'unconfirmed'})};
 try{
  const delivery=createVerificationDelivery({brand,transport,allowPilotAddress,readRelease,sendFixedMessage});
  const gate=createFollowGate({brand,readPublication,readPilot,transportReady:delivery.ready});
  const verifyChallenge=createTurnstileVerifier({brand,secret:turnstileSecret,fetchImpl});
  if(typeof sitekey!=='string'||!sitekey||sitekey.length>128)throw Error('invalid-sitekey');
  acquisition=createFollowService({brand,keys,db,gate,verifyChallenge,allowDestination:allowPilotAddress,deliverCode:delivery.deliverCode});
 }catch{/* Remain closed without exposing configuration details. */}
 let professional;
 try{professional=createFollowProfessional({brand,verifyOwner:createVerifiedOwnerBridge({brand,verifyExistingSession,readEntitlement}),db});}catch{}
 return createFollowHttp({service:{...acquisition,withdraw},origins,sitekey:typeof sitekey==='string'&&sitekey.length>0&&sitekey.length<=128?sitekey:'unavailable',professional});
}
