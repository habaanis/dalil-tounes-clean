import {Buffer} from 'node:buffer';
// Candidate server-only policy: not an endpoint, not imported by the browser.
// The authenticated server must supply an atomic, complete read of the private
// draft, contact and permission evidence. No client-supplied proof is accepted.
import {createHmac} from 'node:crypto';
import {consentDecision} from '../../../../src/lib/businessCommunicationsConsent.mjs';
const brands=['Dalil Tounes','Lienora France'];
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plain=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export function normalizedDestination(channel,coordinate){
 if(typeof coordinate!=='string')return null;
 const v=coordinate.trim();
 if(channel==='email'){
  const s=v.toLowerCase();
  // Conservative ASCII normalization; no plus-tag or provider-specific alias collapsing.
  return s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s)&&!s.includes('..')?s:null;
 }
 if(channel==='whatsapp'){
  const s=v.replace(/[ ()-]/g,'');
  return /^\+[1-9]\d{6,14}$/.test(s)?s:null;
 }
 return null;
}
export function destinationKey({secret,brand,scope,channel,coordinate}){
 if(!Buffer.isBuffer(secret)||secret.length<32||!brands.includes(brand)||!uuid(scope))throw Error('invalid-context');
 const v=normalizedDestination(channel,coordinate);
 return v?createHmac('sha256',secret).update(JSON.stringify(['communications-v1',brand,scope,channel,v])).digest('hex'):null;
}
const deny=reason=>({status:'blocked',reason,sent:false,deliveryVerified:false});
export function individualPreparation({context,draft,contact,evidence,secret,instant,noticeVersion}){
 if(!context||context.enabled!==true||context.connectEnabled!==true||context.sessionVerified!==true||context.anonymous!==false||!uuid(context.ownerId)||!uuid(context.scopeId)||!brands.includes(context.brand))return deny('access-unconfirmed');
 if(!draft||draft.ownerId!==context.ownerId||draft.scopeId!==context.scopeId||!uuid(draft.id)||!Number.isSafeInteger(draft.revision)||draft.revision<1)return deny('draft-unavailable');
 if(!['email','whatsapp'].includes(draft.channel))return deny('channel-disabled');
 if(!Array.isArray(draft.contactIds)||draft.contactIds.length!==1||!uuid(draft.contactIds[0]))return deny('individual-only');
 if(!contact||contact.id!==draft.contactIds[0]||contact.scopeId!==context.scopeId||contact.brand!==context.brand)return deny('contact-unavailable');
 if(!plain(draft.title,100)||!plain(draft.body,2000))return deny('invalid-message');
 // Transactional eligibility must come from the actual original request; this candidate has no trusted request reader yet.
 if(draft.purpose!=='marketing')return deny('verified-request-required');
 const key=destinationKey({secret,brand:context.brand,scope:context.scopeId,channel:draft.channel,coordinate:draft.channel==='email'?contact.email:contact.phone});
 if(!key)return deny('unverified-destination');
 if(!evidence||evidence.complete!==true||evidence.destinationKey!==key||!Array.isArray(evidence.events)||evidence.events.length>10000)return deny('evidence-unconfirmed');
 // Do not ignore a wrong-scope or wrong-destination row from the private repository.
 if(evidence.events.some(e=>!e||e.brand!==context.brand||e.scope!==context.scopeId||e.channel!==draft.channel||e.destinationKey!==key))return deny('evidence-unconfirmed');
 const decision=consentDecision({brand:context.brand,scope:context.scopeId,contactId:contact.id,channel:draft.channel,destinationKey:key,events:evidence.events,instant,noticeVersion});
 if(decision.status!=='allowed')return deny(decision.reason);
 // Only a preview: no address, destination key, evidence ID, external URL or dispatch capability leaves the service.
 return {status:'preview-ready',reason:'verified-explicit',draftId:draft.id,revision:draft.revision,channel:draft.channel,title:draft.title,body:draft.body,sent:false,deliveryVerified:false};
}
