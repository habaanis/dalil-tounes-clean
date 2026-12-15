import {Buffer} from 'node:buffer';
import { createHmac, createCipheriv, createDecipheriv, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createEmailOtpCode, digestEmailOtp } from './emailOtpCore.mjs';

export const CHANNELS = Object.freeze(['push', 'email', 'whatsapp', 'sms']);
export const NOTICE = 'business-follow-v1';
const BRANDS = new Set(['Dalil Tounes', 'Lienora France']);
const HEX = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
function assert(value, reason = 'invalid-input') { if (!value) throw new Error(reason); }
function key(value) { assert(Buffer.isBuffer(value) && value.length === 32, 'invalid-key'); return value; }
function hmac(secret, ...parts) { return createHmac('sha256', key(secret)).update(JSON.stringify(parts)).digest('hex'); }
function context(brand, scope, channel) {
  assert(BRANDS.has(brand) && typeof scope === 'string' && scope.length > 0 && scope.length <= 100 && /^[a-zA-Z0-9_-]+$/.test(scope) && CHANNELS.includes(channel));
  return [brand, scope, channel];
}
export function normalizeEmail(value) {
  assert(typeof value === 'string');
  const email = value.trim().toLowerCase();
  assert(email.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email));
  const [local, domain] = email.split('@');
  assert(local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !email.includes('..') && domain.split('.').every(x=>x.length <= 63 && !x.startsWith('-') && !x.endsWith('-')));
  return email;
}
export function normalizePhone(value) {
  assert(typeof value === 'string'); const phone = value.replace(/[\s().-]/g, '');
  assert(/^\+[1-9]\d{7,14}$/.test(phone)); return phone;
}
export function destinationKey({secret, brand, scope, channel, destination}) {
  assert(typeof destination === 'string' && destination.length > 0 && destination.length <= 4096);
  return hmac(secret, 'follower-destination-v1', ...context(brand, scope, channel), destination);
}
export function encryptDestination({secret, brand, scope, channel, destinationKey:dk, destination}) {
  assert(HEX.test(dk)); assert(typeof destination === 'string' && destination.length > 0 && destination.length <= 4096);
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  cipher.setAAD(Buffer.from(JSON.stringify(['follower-v1', ...context(brand, scope, channel), dk])));
  const data = Buffer.concat([cipher.update(destination, 'utf8'), cipher.final()]);
  return {v:1, iv:iv.toString('base64url'), data:data.toString('base64url'), tag:cipher.getAuthTag().toString('base64url')};
}
export function decryptDestination({secret,brand,scope,channel,destinationKey:dk,envelope}) {
  assert(envelope?.v === 1 && HEX.test(dk));
  assert(typeof envelope.iv === 'string' && typeof envelope.data === 'string' && typeof envelope.tag === 'string');
  const iv=Buffer.from(envelope.iv,'base64url'), tag=Buffer.from(envelope.tag,'base64url');
  assert(iv.length===12 && tag.length===16 && envelope.data.length<=6000);
  const decipher=createDecipheriv('aes-256-gcm',key(secret),iv);
  decipher.setAAD(Buffer.from(JSON.stringify(['follower-v1', ...context(brand,scope,channel),dk]))); decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(envelope.data,'base64url')),decipher.final()]).toString('utf8');
}
export function codeDigest({secret,brand,scope,channel,destinationKey:dk,id,code}) {
  assert(HEX.test(dk) && UUID.test(id) && typeof code === 'string' && /^\d{6}$/.test(code));
  return digestEmailOtp({secret,purpose:'business-follow',brand,scope,channel,destinationKey:dk,challengeRef:id,code});
}
export function withdrawalDigest({secret,token}) { assert(typeof token === 'string' && tokenFormat.test(token)); return hmac(secret,'follower-withdraw-v1',token); }
// Derived before sending, so the exact same private withdrawal token can be recovered after confirmation.
export function challengeWithdrawalToken({secret,brand,scope,channel,destinationKey:dk,id}) {
  assert(HEX.test(dk) && UUID.test(id));
  return createHmac('sha256',key(secret)).update(JSON.stringify(['follower-withdraw-issue-v2',...context(brand,scope,channel),dk,id])).digest('base64url');
}
export function createCode() { return createEmailOtpCode(); }
export function createToken() { return randomBytes(32).toString('base64url'); }
export function sameDigest(a,b) { return typeof a==='string' && typeof b==='string' && HEX.test(a) && HEX.test(b) && timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex')); }
export function checkKeys(keys) {
  const values = ['destination','encryption','otp','withdrawal'].map(k=>key(keys?.[k]));
  assert(new Set(values.map(k=>k.toString('hex'))).size === values.length,'non-independent-keys');
}
// Never treats a historic contact, legacy permission, or browser subscription as proof.
// A positive consent is eligible only after cross-registry suppression is explicitly resolved.
export function canPrepare({record, brand, scope, channel, now, suppression}) {
  if (!BRANDS.has(brand) || !CHANNELS.includes(channel) || !Number.isFinite(now) || suppression !== 'clear') return false;
  if (!record || record.brand!==brand || record.scope!==scope || record.channel!==channel || record.state!=='allowed' || record.notice!==NOTICE || record.explicit!==true || !UUID.test(record.proofId||'')) return false;
  const end = Date.parse(record.expiresAt), start=Date.parse(record.confirmedAt);
  return Number.isFinite(start) && Number.isFinite(end) && start<=now && now<end && end>start;
}
// Framework-independent application layer. No provider or production network client is included.
// The only supported acquisition channel in this candidate is email; the others fail closed.
export function createFollowService({brand,keys,db,gate,verifyChallenge,deliverCode,allowDestination=async()=>true}) {
  assert(BRANDS.has(brand)); checkKeys(keys);
  assert([gate,verifyChallenge,deliverCode,allowDestination].every(f=>typeof f==='function'));
  async function available(scope,origin) {
    try { return (await gate({brand,scope,origin,channel:'email'})) === true; } catch { return false; }
  }
  async function start({scope,origin,locale,channel,email,consent,notice,challenge}) {
    // Gate and anti-abuse must come from trusted server adapters. No identity in client request is trusted.
    if (channel!=='email' || consent!==true || notice!==NOTICE || !['fr','ar','en'].includes(locale) || !await available(scope,origin)) return {status:'unavailable'};
    if (typeof challenge!=='string' || challenge.length<1 || challenge.length>4096 || await verifyChallenge({challenge,scope,origin,action:'business_follow'})!==true) return {status:'unavailable'};
    let destination; try { destination=normalizeEmail(email); } catch {return {status:'invalid'};}
    if(await allowDestination({brand,scope,destination})!==true)return {status:'unavailable'};
    const dk=destinationKey({secret:keys.destination,brand,scope,channel,destination});
    const id=randomUUID(),code=createCode(),digest=codeDigest({secret:keys.otp,brand,scope,channel,destinationKey:dk,id,code});
    const envelope=encryptDestination({secret:keys.encryption,brand,scope,channel,destinationKey:dk,destination});
    const withdrawalToken=challengeWithdrawalToken({secret:keys.withdrawal,brand,scope,channel,destinationKey:dk,id});
    const withdraw=withdrawalDigest({secret:keys.withdrawal,token:withdrawalToken});
    const result=await db.start({scope,channel,dk,id,digest,envelope,notice,locale,withdraw});
    if(result?.status!=='pending') return {status:'unavailable'};
    // Provider rejection must never be shown as an active subscription. Invalidate this exact challenge only.
    try { if (await deliverCode({destination,code,locale,scope,withdrawalToken})!==true) throw new Error('delivery-unconfirmed'); }
    catch { await db.cancel({scope,channel,dk,id}); return {status:'unavailable'}; }
    return {status:'pending',id};
  }
  async function confirm({scope,origin,channel,email,id,code}) {
    if(channel!=='email'||!await available(scope,origin)||typeof id!=='string'||!UUID.test(id)||typeof code!=='string'||!/^\d{6}$/.test(code))return {status:'unconfirmed'};
    let destination; try{destination=normalizeEmail(email);}catch{return {status:'unconfirmed'};}
    if(await allowDestination({brand,scope,destination})!==true)return {status:'unconfirmed'};
    const dk=destinationKey({secret:keys.destination,brand,scope,channel,destination});
    const digest=codeDigest({secret:keys.otp,brand,scope,channel,destinationKey:dk,id,code});
    const token=challengeWithdrawalToken({secret:keys.withdrawal,brand,scope,channel,destinationKey:dk,id}),withdraw=withdrawalDigest({secret:keys.withdrawal,token});
    const result=await db.confirm({scope,channel,dk,id,digest,withdraw});
    return result?.status==='allowed'?{status:'allowed',withdrawalToken:token}:{status:'unconfirmed'};
  }
  // Withdrawal remains available independently of acquisition or transport flags.
  async function withdraw({token}) {
    if(typeof token!=='string'||!tokenFormat.test(token))return {status:'unconfirmed'};
    const result=await db.withdraw({digest:withdrawalDigest({secret:keys.withdrawal,token})});
    return result?.status==='revoked'?{status:'revoked'}:{status:'unconfirmed'};
  }
  return Object.freeze({available,start,confirm,withdraw});
}
