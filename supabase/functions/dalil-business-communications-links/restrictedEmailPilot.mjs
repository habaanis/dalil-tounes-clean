// R2 candidate: server-only pinned OTP boundary; no raw OTP, token or key logging.
import {Buffer} from 'node:buffer';
import {createHmac} from 'node:crypto';
const scopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af',brand='Dalil Tounes',prefix='dalil_communications_';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const email=v=>{if(typeof v!=='string')return null;const s=v.trim().toLowerCase();return s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s)&&!s.includes('..')?s:null;};
const validSecret=v=>Buffer.isBuffer(v)&&v.length===32;
const pin=(secret,address)=>createHmac('sha256',secret).update(JSON.stringify(['communications-v1',brand,scopeId,'email',address])).digest('hex');
const unavailable=()=>({data:null,error:{message:'unavailable'}});
const publicOps=new Set(['reminder_session','reminder_access','recipient_rate','withdraw_challenge','withdraw_descriptor','withdraw_consent']);
const privateOps=new Set(['email_contact','email_issue','email_invite_read','email_code_start','email_code_verify','email_challenge','email_code_confirm']);
const exact=(a,keys)=>Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
function pinnedRpc(rpc,selected,secret){
 if(typeof rpc!=='function')throw Error('invalid-context');
 const active=uuid(selected?.contactId)&&typeof selected.email==='string'&&email(selected.email)===selected.email&&validSecret(secret);
 const selectedContact=active?selected.contactId:null,selectedEmail=active?selected.email:null,selectedKey=active?pin(secret,selectedEmail):null;
 return async function guarded(name,args){
  if(typeof name!=='string'||!name.startsWith(prefix)||!args||typeof args!=='object'||Array.isArray(args)||args.p_scope!==scopeId)return unavailable();
  const op=name.slice(prefix.length);
  if(!publicOps.has(op)&&!privateOps.has(op))return unavailable();
  if(privateOps.has(op)&&!active)return unavailable();
  if(['email_contact','email_issue','email_code_start','email_code_confirm'].includes(op)&&args.p_contact!==selectedContact)return unavailable();
  if(['email_issue','email_invite_read','email_code_start','email_code_confirm'].includes(op)&&(args.p_email!==selectedEmail||args.p_key!==selectedKey))return unavailable();
  if(['email_code_start','email_code_verify','email_code_confirm'].includes(op)&&(!uuid(args.p_code_ref)||!digest(args.p_confirm)))return unavailable();
  if(op==='email_code_confirm'&&args.p_explicit!==true)return unavailable();
  if(op==='email_challenge'&&!digest(args.p_confirm))return unavailable();
  if(op==='email_code_verify'){
   // Do not accept contact, key or email from caller. SQL checks them before counting a guess.
   if(!exact(args,['p_scope','p_code_ref','p_confirm']))return unavailable();
   args={...args,p_contact:selectedContact,p_email:selectedEmail,p_key:selectedKey};
  }
  try{
   const r=await rpc(name,args);
   if(!r||r.error||!Object.hasOwn(r,'data'))return unavailable();
   if(['email_contact','email_invite_read','email_challenge'].includes(op)&&r.data!==null){
    const row=r.data,id=op==='email_challenge'?row?.contactId:row?.id;
    if(!row||Array.isArray(row)||id!==selectedContact||row.scopeId!==scopeId||email(row.email)!==selectedEmail||(op==='email_challenge'&&row.destinationKey!==selectedKey))return unavailable();
   }
   return {data:r.data,error:null};
  }catch{return unavailable();}
 };
}
export function createRestrictedEmailPilot({contactId,address,rpc,delivery,consentSecret}){
 if(!uuid(contactId)||typeof address!=='string'||email(address)!==address||!validSecret(consentSecret)||typeof rpc!=='function'||delivery?.mode!=='pilot'||typeof delivery.send!=='function')throw Error('invalid-pilot');
 const enabled=delivery.ready===true;
 return Object.freeze({rpc:pinnedRpc(rpc,enabled?{contactId,email:address}:null,consentSecret),delivery:Object.freeze({mode:'pilot',ready:enabled,async send(input){return enabled&&input?.recipient===address?delivery.send(input):{status:'not-sent'};}})});
}
