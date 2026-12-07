// Indicative allocations only, amounts excluding unverified tax; never fiscal documents.
const fail=m=>{throw new Error(m)};
const ident=x=>{if(typeof x!=='string'||!/^DEMO-[A-Za-z0-9._:-]{1,140}$/.test(x))fail('Fictional identifier required');return x;};
const currency=s=>{if(!s||!['fr','tn'].includes(s.brand))fail('Unknown brand');ident(s.ownerId);ident(s.profileId);return s.brand==='fr'?'EUR':'TND';};
const scoped=(s,r)=>{if(!r||r.brand!==s.brand||r.ownerId!==s.ownerId||r.profileId!==s.profileId||r.currency!==currency(s))fail('Wrong scope');};
const money=x=>{if(!Number.isSafeInteger(x)||x<=0)fail('Invalid amount');return x;};
const flags={environment:'simulation',officialNumber:null,canIssue:false,canTransmit:false,taxMinor:null,totalMinor:null,taxStatus:'unverified'};
const base=(d)=>({brand:d.brand,ownerId:d.ownerId,profileId:d.profileId,currency:d.currency,contactId:d.contactId,orderId:d.orderId,quoteId:d.quoteId,quoteRevision:d.quoteRevision,sourceKey:d.sourceKey});
export function planDraftDocuments(scope,draft,deposits){
  scoped(scope,draft);if(draft.kind!=='draft_invoice'||draft.status!=='draft'||draft.canIssue!==false||draft.canTransmit!==false||draft.officialNumber!==null||draft.taxStatus!=='unverified')fail('Not a non-fiscal draft');
  [draft.orderId,draft.quoteId,draft.contactId].forEach(ident);if(!Number.isSafeInteger(draft.quoteRevision)||draft.quoteRevision<1||draft.sourceKey!==JSON.stringify([draft.brand,draft.profileId,draft.orderId,draft.quoteId,draft.quoteRevision]))fail('Wrong source');
  const net=money(draft.netMinor);if(!Array.isArray(deposits)||deposits.length>20)fail('Invalid deposit list');let used=0;const ids=new Set();
  const parts=deposits.map(d=>{const id=ident(d.id),amount=money(d.netMinor);if(ids.has(id)||amount>net-used)fail('Duplicate or excessive deposit');ids.add(id);used+=amount;return Object.freeze({...base(draft),...flags,id,kind:'draft_deposit',netMinor:amount});});
  // Allocations, not collected payments. Full allocation means no separate positive balance draft.
  const balance=net-used;
  return Object.freeze({deposits:Object.freeze(parts),balance:balance?Object.freeze({...base(draft),...flags,id:`DEMO-BALANCE-${draft.orderId}`,kind:'draft_balance',netMinor:balance}):null,netMinor:net,allocatedMinor:used,balanceMinor:balance});
}
export function planCredit(scope,source,previousCredits,newCredit){
  scoped(scope,source);if(source.kind!=='fictional_invoice_fixture'||source.environment!=='simulation'||source.officialNumber!==null||source.canTransmit!==false)fail('Fictional original required');
  const sourceId=ident(source.id),contactId=ident(source.contactId),net=money(source.netMinor);if(!Array.isArray(previousCredits)||previousCredits.length>100)fail('Invalid credits');const ids=new Set();let used=0;
  for(const p of previousCredits){scoped(scope,p);if(p.kind!=='draft_credit'||p.sourceId!==sourceId||p.contactId!==contactId||p.environment!=='simulation'||p.officialNumber!==null||p.canTransmit!==false)fail('Wrong credit source');const id=ident(p.id),amount=money(p.netMinor);if(ids.has(id)||amount>net-used)fail('Duplicate or excessive previous credit');ids.add(id);used+=amount;}
  const id=ident(newCredit?.id),amount=money(newCredit?.netMinor);if(ids.has(id)||id===sourceId||amount>net-used)fail('Duplicate or excessive credit');
  return Object.freeze({...flags,brand:source.brand,ownerId:source.ownerId,profileId:source.profileId,currency:source.currency,contactId,sourceId,id,kind:'draft_credit',netMinor:amount,remainingCreditableMinor:net-used-amount});
}
