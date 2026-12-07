// Candidate integration adapter. No network endpoints, writes, credentials or browser storage.
// The real account must supply a server-authorized scope, BusinessConnectStore.load(),
// and its existing merchant order-list reader. This adapter is NOT server authorization.
const brands=Object.freeze({fr:'EUR',tn:'TND'});
const fail=message=>{throw new Error(message)};
function id(value){if(typeof value!=='string'||!value.trim()||value.length>180||/\s|[\u0000-\u001f\u007f]/.test(value))fail('Invalid identifier');return value;}
function label(value,required=false){if(typeof value!=='string'||value.length>180||/[\u0000-\u001f\u007f]/.test(value)||(required&&!value.trim()))fail('Invalid label');return value.trim();}
function scopeOf(value){if(!value||!Object.hasOwn(brands,value.brand))fail('Unknown brand');return Object.freeze({brand:value.brand,ownerId:id(value.ownerId),profileId:id(value.profileId)});}
const sameScope=(a,b)=>a?.brand===b.brand&&a?.ownerId===b.ownerId&&a?.profileId===b.profileId;
function unique(rows){const ids=new Set();for(const row of rows){const key=id(row.id);if(ids.has(key))fail('Duplicate identifier');ids.add(key);}return rows;}
export function createBillingSourceReader({scope,verifyAccess,loadContacts,loadCurrentRequests}){
  const expected=scopeOf(scope), currency=brands[expected.brand];
  if([verifyAccess,loadContacts,loadCurrentRequests].some(f=>typeof f!=='function'))fail('Missing account interface');
  async function guard(){const actual=await verifyAccess(expected);if(!sameScope(actual,expected)||actual.authenticated!==true||actual.anonymous!==false||actual.billingPilotEnabled!==true)fail('Account not authorized');}
  async function read(){
    await guard();
    const [book,page]=await Promise.all([loadContacts(expected),loadCurrentRequests(expected)]);
    // Existing businessConnectStore.load(): {available,writable,contacts,incoming}.
    if(book?.available!==true||book.writable!==true||!Array.isArray(book.contacts))fail('Contacts unavailable');
    // Existing France response: {profileId,orders}; Dalil adds archived/offset metadata.
    if(page?.profileId!==expected.profileId||(page.archived!==undefined&&page.archived!==false)||!Array.isArray(page.orders))fail('Unconfirmed request list');
    const contacts=unique(book.contacts).map(c=>Object.freeze({id:id(c.id),label:label(c.name,true),company:label(c.company??'')}));
    const requests=unique(page.orders).filter(r=>r.kind==='quote'&&['received','in_progress'].includes(r.status)&&!r.archived_at&&!r.merchant_removed_at).map(r=>{
      if(r.currency!==currency)fail('Wrong currency');
      if(r.profile_id!==undefined&&r.profile_id!==expected.profileId||r.entreprise_id!==undefined&&r.entreprise_id!==expected.profileId)fail('Wrong request scope');
      if(typeof r.quantity!=='number'||!Number.isFinite(r.quantity)||r.quantity<=0||!/^\d+(?:\.\d{1,3})?$/.test(String(r.quantity)))fail('Invalid request quantity');
      return Object.freeze({id:id(r.id),title:label(r.product_title,true),quantity:String(r.quantity),currency});
    });
    await guard();
    return Object.freeze({scope:expected,currency,contacts:Object.freeze(contacts),requests:Object.freeze(requests),complete:typeof page.hasMore==='boolean'?!page.hasMore:null});
  }
  return Object.freeze({
    list:read,
    async confirmSelection({requestId=null,contactId,confirmed}){
      if(confirmed!==true)fail('Explicit contact selection required');
      const snapshot=await read(); // reread both sources and access; no name matching
      const contact=snapshot.contacts.find(c=>c.id===id(contactId));
      if(!contact)fail('Contact no longer available');
      const request=requestId===null?null:snapshot.requests.find(r=>r.id===id(requestId));
      if(requestId!==null&&!request)fail('Request no longer eligible or not on loaded page');
      // Do not import prices, customer notes, phone/email, inbox requests or payment status.
      // This is a preparation intent, not an accepted quote or authority to write.
      return Object.freeze({kind:'quote_preparation',scope:expected,currency,contactId:contact.id,sourceRequestId:request?.id??null,title:request?.title??'',quantity:request?.quantity??null,unitPrice:null,canIssue:false,canTransmit:false});
    }
  });
}
// Deliberately local: the quote book rejects non-DEMO identifiers.
export async function prepareDemoQuote({reader,book,selection,fields,now}){
  const intent=await reader.confirmSelection(selection);
  if(![intent.scope.ownerId,intent.scope.profileId,intent.contactId,...(intent.sourceRequestId?[intent.sourceRequestId]:[])].every(v=>v.startsWith('DEMO-')))fail('Simulation only');
  if(fields?.contactId!==undefined&&fields.contactId!==intent.contactId)fail('Contact mismatch');
  if(intent.sourceRequestId&&(fields?.title!==intent.title||fields?.lines?.[0]?.quantity!==intent.quantity))fail('Request seed mismatch');
  return book.create(intent.scope,{...fields,contactId:intent.contactId,sourceRequestId:intent.sourceRequestId},now);
}
