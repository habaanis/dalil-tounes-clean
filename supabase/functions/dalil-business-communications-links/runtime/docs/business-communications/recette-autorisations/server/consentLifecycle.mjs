import {Buffer} from 'node:buffer';
// Server-only candidate. No public endpoint, no transport, no production secrets.
// A future trusted intake must verify the recipient initiated the request.
// Never pass a browser body as trustedRequest or currentContact.
import {createHmac,randomBytes} from 'node:crypto';
import {destinationKey} from './individualPreparation.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export function consentTokenHash(secret,brand,action,value){
 if(!Buffer.isBuffer(secret)||secret.length<32||!['Dalil Tounes','Lienora France'].includes(brand)||!['confirm','withdraw'].includes(action)||!token(value))throw Error('invalid-token');
 return createHmac('sha256',secret).update(JSON.stringify(['consent-token-v1',brand,action,value])).digest('hex');
}
export function createConsentLifecycle({repository,brand,secret,noticeVersion}){
 if(!repository||!Buffer.isBuffer(secret)||secret.length<32||!['Dalil Tounes','Lienora France'].includes(brand)||typeof noticeVersion!=='string'||!noticeVersion.trim()||noticeVersion.length>100)throw Error('invalid-context');
 const hash=(action,value)=>consentTokenHash(secret,brand,action,value);
 const key=(scope,channel,contact)=>destinationKey({secret,brand,scope,channel,coordinate:channel==='email'?contact.email:contact.phone});
 const validContact=(c,scope,id)=>c&&c.brand===brand&&c.scopeId===scope&&c.id===id;
 const unconfirmed=()=>({status:'unconfirmed'});
 return Object.freeze({
  // Only for the trusted recipient-intake/delivery service; the raw tokens MUST NOT
  // be returned to a professional or logged. A challenge is not a grant.
  async issue(trustedRequest){
   const q=trustedRequest;
   if(!q||q.verifiedRecipientInitiation!==true||q.brand!==brand||!uuid(q.scopeId)||!uuid(q.contactId)||!['email','whatsapp'].includes(q.channel))return unconfirmed();
   const c=await repository.readContact(q.scopeId,q.contactId);
   if(!validContact(c,q.scopeId,q.contactId))return unconfirmed();
   const destination=key(q.scopeId,q.channel,c);
   if(!destination||q.destinationKey!==destination)return unconfirmed();
   const confirmationToken=randomBytes(32).toString('base64url'),withdrawalToken=randomBytes(32).toString('base64url');
   const issued=await repository.start({scopeId:q.scopeId,contactId:q.contactId,channel:q.channel,destinationKey:destination,noticeVersion,confirmHash:hash('confirm',confirmationToken),withdrawHash:hash('withdraw',withdrawalToken)});
   if(!issued)return unconfirmed();
   return {status:'challenge-created',internalDeliveryOnly:{confirmationToken,withdrawalToken}};
  },
  // GET/link scanning cannot mutate consent. Explicit recipient POST only.
  // Never use a contact ID, destination key or permission supplied by the recipient body.
  async act({method,action,value,explicit}={}){
   if(method!=='POST'||explicit!==true||!['confirm','withdraw'].includes(action)||!token(value))return unconfirmed();
   try{
    const digest=hash(action,value);
    if(action==='withdraw')return await repository.withdraw(digest)===true?{status:'withdrawn'}:unconfirmed();
    const q=await repository.findChallenge(digest);
    if(!q||!uuid(q.scopeId)||!uuid(q.contactId)||!['email','whatsapp'].includes(q.channel))return unconfirmed();
    const c=await repository.readContact(q.scopeId,q.contactId);
    if(!validContact(c,q.scopeId,q.contactId))return unconfirmed();
    const destination=key(q.scopeId,q.channel,c);
    if(!destination)return unconfirmed();
    const confirmed=await repository.confirm({confirmHash:digest,currentDestinationKey:destination,noticeVersion,explicit:true});
    return confirmed===true?{status:'confirmed'}:unconfirmed();
   }catch{return unconfirmed();}
  }
 });
}
