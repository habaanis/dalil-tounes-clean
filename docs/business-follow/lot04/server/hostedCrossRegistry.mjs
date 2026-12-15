// Server-only suppression check using a single SQL snapshot. No dispatch path.
import {Buffer} from 'node:buffer';
import {legacyEmailKey} from './crossRegistry.mjs';
import {destinationKey,normalizeEmail,canPrepare} from './follow.mjs';
import {followMarket} from './verification.mjs';
export function createHostedCrossRegistryGuard({brand,legacySecret,followerSecret,rpc}){
 const m=followMarket(brand),prefix=brand==='Dalil Tounes'?'dalil':'lienora';
 if(!m||typeof rpc!=='function'||!Buffer.isBuffer(legacySecret)||legacySecret.length!==32||!Buffer.isBuffer(followerSecret)||followerSecret.length!==32||legacySecret.equals(followerSecret))throw Error('invalid-context');
 return async ({scope,channel,address,now})=>{
  try{
   if(scope!==m.scope||channel!=='email'||!Number.isFinite(now))return {suppression:'unknown'};
   const destination=normalizeEmail(address),p_legacy_key=legacyEmailKey({secret:legacySecret,brand,scope,address:destination}),p_follow_key=destinationKey({secret:followerSecret,brand,scope,channel,destination});
   const r=await rpc(prefix+'_follow_cross_status',{p_scope:scope,p_legacy_key,p_follow_key}),v=r?.data;
   if(r?.error||v?.status!=='available'||v.scope!==scope||typeof v.legacyBlocked!=='boolean'||typeof v.followBlocked!=='boolean'||!Object.hasOwn(v,'current'))return {suppression:'unknown'};
   if(v.legacyBlocked||v.followBlocked)return {suppression:'blocked'};
   return {suppression:'clear',followerEligible:canPrepare({brand,scope,channel,record:v.current?{...v.current,brand,scope,channel}:null,now,suppression:'clear'})};
  }catch{return {suppression:'unknown'};}
 };
}
