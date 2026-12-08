import {Buffer} from 'node:buffer';
// Private candidate: a purpose-bound reusable opt-out capability referencing an
// existing confirmed double-opt-in challenge. No raw original withdrawal token is needed.
import {createHmac,timingSafeEqual} from 'node:crypto';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const mac=(secret,brand,id)=>createHmac('sha256',secret).update(JSON.stringify(['manual-withdrawal-v1',brand,id])).digest().subarray(0,16);
const valid=(secret,brand)=>Buffer.isBuffer(secret)&&secret.length>=32&&['Dalil Tounes','Lienora France'].includes(brand);
export function createManualWithdrawalToken({secret,brand,challengeId}){
 if(!valid(secret,brand)||!uuid(challengeId))throw Error('invalid-context');
 const id=challengeId.toLowerCase();
 return Buffer.concat([Buffer.from(id.replaceAll('-',''),'hex'),mac(secret,brand,id)]).toString('base64url');
}
export function readManualWithdrawalToken({secret,brand,value}){
 if(!valid(secret,brand)||typeof value!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(value))return null;
 const bytes=Buffer.from(value,'base64url');if(bytes.length!==32||bytes.toString('base64url')!==value)return null;
 const h=bytes.subarray(0,16).toString('hex'),id=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
 return timingSafeEqual(bytes.subarray(16),mac(secret,brand,id))?id:null;
}
// The private reader returns the ORIGINAL withdrawal digest for a confirmed challenge,
// never a contact-supplied identifier. The existing withdrawal function still enforces
// idempotence, destination locking and refusal priority after a later authorization.
export function createManualWithdrawalResolver({secret,brand,readConfirmedChallenge,withdraw}){
 if(!valid(secret,brand)||typeof readConfirmedChallenge!=='function'||typeof withdraw!=='function')throw Error('invalid-context');
 async function resolve(value){
  const id=readManualWithdrawalToken({secret,brand,value});if(!id)return null;
  const row=await readConfirmedChallenge(id);
  if(!row||row.id!==id||row.confirmed!==true||typeof row.withdrawHash!=='string'||!/^[a-f0-9]{64}$/.test(row.withdrawHash))return null;
  return row.withdrawHash;
 }
 return Object.freeze({resolve,async apply(value){
  const digest=await resolve(value);if(!digest)return {status:'unconfirmed'};
  return await withdraw(digest)===true?{status:'withdrawn'}:{status:'unconfirmed'};
 }});
}
