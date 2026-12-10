// Candidate server-side decision policy ONLY. No integration with live permission data.
// Events must be read from a trusted private repository, with destination keys generated server-side.
// Never accept events, timestamps, proofs or destination keys from the browser as authority.
const supported=['email','whatsapp','push'];
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200;
const time=v=>typeof v==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const destination=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function consentDecision({brand,scope,contactId,channel,destinationKey,events,instant,noticeVersion}){
 const result=(status,reason,evidenceId=null)=>({status,reason,evidenceId});
 if(!['Dalil Tounes','Lienora France'].includes(brand)||!text(scope)||!text(contactId)||!time(instant)||!text(noticeVersion)||!Array.isArray(events))throw Error('invalid-context');
 if(!supported.includes(channel))return result('blocked','channel-disabled');
 if(!destination(destinationKey))return result('unknown','unverified-destination');
 const now=Date.parse(instant);
 // Refusals apply across duplicate contacts sharing the same destination.
 const related=events.filter(e=>e&&e.brand===brand&&e.scope===scope&&e.channel===channel&&e.destinationKey===destinationKey);
 const seen=new Set();
 for(const e of related){
  if(!text(e.id)||seen.has(e.id)||(e.contactId!==null&&!text(e.contactId))||!time(e.at)||Date.parse(e.at)>now||!['allowed','refused','revoked'].includes(e.status)||e.purpose!=='marketing')return result('blocked','inconsistent-evidence');
  seen.add(e.id);
 }
 const denies=related.filter(e=>e.status!=='allowed').sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const lastDeny=denies.length?Date.parse(denies[0].at):-Infinity;
 const grants=related.filter(e=>e.contactId===contactId&&e.status==='allowed'&&e.explicit===true&&e.noticeVersion===noticeVersion&&text(e.proofId)&&['double-opt-in','verified-explicit'].includes(e.source)&&time(e.expiresAt)&&Date.parse(e.expiresAt)>now&&Date.parse(e.expiresAt)>Date.parse(e.at)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const grant=grants[0];
 if(denies.length&&(!grant||Date.parse(grant.at)<=lastDeny||grant.reconsent!==true))return result('refused','destination-opt-out');
 if(!grant)return result('unknown','no-current-proof');
 // A newer invalid/unverified grant must not silently resurrect an older proof.
 if(related.some(e=>e.status==='allowed'&&e.contactId===contactId&&e.id!==grant.id&&Date.parse(e.at)>=Date.parse(grant.at)))return result('blocked','ambiguous-grant');
 return result('allowed','verified-explicit',grant.proofId);
}
