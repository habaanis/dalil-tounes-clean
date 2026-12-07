// Local demonstrator only. No transport, database, official numbering or public access.
import {calculateQuoteLines,draftFromOrder} from './billing-draft.mjs';
const fail=m=>{throw new Error(m)};
const ident=v=>{if(typeof v!=='string'||!/^DEMO-[A-Za-z0-9._:-]{1,140}$/.test(v))fail('Fictional identifier required');return v;};
const currencies=Object.freeze({fr:'EUR',tn:'TND'});
const scopeKey=s=>{if(!s||!Object.hasOwn(currencies,s.brand))fail('Unknown brand');return JSON.stringify([s.brand,ident(s.ownerId),ident(s.profileId)]);};
const text=(v,max=180)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/.test(v))fail('Invalid text');return v.trim();};
const date=v=>{if(!Number.isSafeInteger(v)||v<0)fail('Invalid clock');return v;};
const clone=v=>structuredClone(v);
function payload(scope,fields,now){
  const currency=currencies[scope.brand];
  if(!fields||!Array.isArray(fields.lines))fail('Invalid quote');
  const contactId=ident(fields.contactId), title=text(fields.title), expiresAt=date(fields.expiresAt);
  if(expiresAt<=now)fail('Expiry must be future');
  const lines=fields.lines.map(l=>({description:text(l.description),quantity:String(l.quantity),unitPrice:String(l.unitPrice)}));
  const discountPercent=String(fields.discountPercent??'0');
  const amounts=calculateQuoteLines(lines,discountPercent,currency);
  return {contactId,title,expiresAt,lines,discountPercent,amounts};
}
export function createLocalQuoteBook(){
  const items=new Map(),orders=new Map(),requestQuotes=new Map();let seq=0;
  const get=(scope,id)=>{const q=items.get(ident(id));if(!q||q.scope!==scopeKey(scope))fail('Wrong quote scope');return q;};
  const checked=(scope,id,revision)=>{const q=get(scope,id);if(q.revision!==revision)fail('Stale revision');return q;};
  return Object.freeze({
    create(scope,fields,now){const k=scopeKey(scope);date(now);const p=payload(scope,fields,now);const sourceRequestId=fields.sourceRequestId==null?null:ident(fields.sourceRequestId);const sourceKey=sourceRequestId===null?null:JSON.stringify([k,sourceRequestId]);if(sourceKey&&requestQuotes.has(sourceKey))fail('Request already has a demo quote');const q={...p,sourceRequestId,id:`DEMO-Q-${++seq}`,scope:k,brand:scope.brand,ownerId:scope.ownerId,profileId:scope.profileId,currency:currencies[scope.brand],revision:1,status:'draft',createdAt:now,environment:'simulation',canTransmit:false};items.set(q.id,q);if(sourceKey)requestQuotes.set(sourceKey,q.id);return clone(q);},
    edit(scope,id,revision,fields,now){date(now);const q=checked(scope,id,revision);if(q.status!=='draft')fail('Not editable');if(fields.sourceRequestId!==undefined&&fields.sourceRequestId!==q.sourceRequestId)fail('Immutable source request');if(q.sourceRequestId&&fields.contactId!==q.contactId)fail('Explicit relinking requires a new controlled workflow');Object.assign(q,payload(scope,fields,now),{revision:q.revision+1});return clone(q);},
    prepare(scope,id,revision,now){date(now);const q=checked(scope,id,revision);if(q.status!=='draft'||now>=q.expiresAt)fail('Not preparable');q.status='prepared';q.preparedAt=now;return clone(q);},
    // Explicit simulation of customer response; no real recipient, link or email.
    mockResponse(scope,id,revision,{contactId,decision,mockConsent},now){date(now);const q=checked(scope,id,revision);if(q.status!=='prepared'||now>=q.expiresAt||contactId!==q.contactId||mockConsent!==true||!['accepted','refused'].includes(decision))fail('Invalid mock response');q.status=decision;q.responseAt=now;return clone(q);},
    convert(scope,id,revision){const q=checked(scope,id,revision);if(!['accepted','converted'].includes(q.status))fail('Not accepted');if(orders.has(q.id))return clone(orders.get(q.id));const order={brand:q.brand,ownerId:q.ownerId,profileId:q.profileId,currency:q.currency,contactId:q.contactId,id:`DEMO-O-${++seq}`,quoteId:q.id,quoteRevision:q.revision,sourceRequestId:q.sourceRequestId,status:'received',environment:'simulation'};const draft=draftFromOrder({scope,order,quote:q});q.status='converted';const result={order,draft};orders.set(q.id,result);return clone(result);},
    history(scope,contactId){const k=scopeKey(scope);ident(contactId);return [...items.values()].filter(q=>q.scope===k&&q.contactId===contactId).map(clone);},
    read(scope,id){return clone(get(scope,id));}
  });
}
