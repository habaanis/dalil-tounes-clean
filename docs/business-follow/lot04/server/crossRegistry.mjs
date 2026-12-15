import {Buffer} from 'node:buffer';
// Candidate for future commercial preparation/dispatch only. No sending.
// Contact and follower grants remain independent; a withdrawal in either
// registry blocks this destination until explicit cross-registry reconciliation.
import { createHmac } from 'node:crypto';
import { destinationKey, normalizeEmail, canPrepare } from './follow.mjs';
import { followMarket } from './verification.mjs';
export function legacyEmailKey({secret,brand,scope,address}){
  if(!Buffer.isBuffer(secret)||secret.length!==32||!followMarket(brand)||followMarket(brand).scope!==scope||normalizeEmail(address)!==address)throw Error('invalid-context');
  // Exact algorithm of existing recipientEmailIntake.mjs (communications-v1).
  return createHmac('sha256',secret).update(JSON.stringify(['communications-v1',brand,scope,'email',address])).digest('hex');
}
export function createCrossRegistryGuard({brand,legacySecret,followerSecret,readLegacy,readFollower}){
  const market=followMarket(brand);
  if(!market||!Buffer.isBuffer(legacySecret)||legacySecret.length!==32||!Buffer.isBuffer(followerSecret)||followerSecret.length!==32||legacySecret.equals(followerSecret)||typeof readLegacy!=='function'||typeof readFollower!=='function')throw Error('invalid-context');
  return async function evaluate({scope,channel,address,now}){
    try{
      if(scope!==market.scope||channel!=='email'||!Number.isFinite(now))return {suppression:'unknown'};
      const destination=normalizeEmail(address);
      const legacyKey=legacyEmailKey({secret:legacySecret,brand,scope,address:destination});
      const followKey=destinationKey({secret:followerSecret,brand,scope,channel,destination});
      // Readers must use current authoritative server-side data; do not expose
      // addresses or keys in a UI, logs or provider calls. No optimistic fallback.
      const [legacy,follow]=await Promise.all([readLegacy({brand,scope,channel,key:legacyKey}),readFollower({brand,scope,channel,key:followKey})]);
      const valid=(r,key)=>r?.brand===brand&&r.scope===scope&&r.channel===channel&&r.key===key&&r.complete===true&&typeof r.hasWithdrawal==='boolean';
      if(!valid(legacy,legacyKey)||!valid(follow,followKey))return {suppression:'unknown'};
      if(legacy.hasWithdrawal||follow.hasWithdrawal)return {suppression:'blocked'};
      // This output is not permission to send; current proof and all release
      // gates must also be checked. Never re-use the old contact grant.
      return {suppression:'clear',followerEligible:canPrepare({brand,scope,channel,record:follow.current,now,suppression:'clear'})};
    }catch{return {suppression:'unknown'};}
  };
}
