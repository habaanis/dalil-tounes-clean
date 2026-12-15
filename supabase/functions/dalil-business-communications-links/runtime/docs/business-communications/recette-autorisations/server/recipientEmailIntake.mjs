// Candidate, server only. No account creation, marketing messages or browser-supplied proof.
import {Buffer} from 'node:buffer';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {createEmailOtpCode,digestEmailOtp} from './emailOtpCore.mjs';
const markets=Object.freeze({
 'Dalil Tounes':{scopeId:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',origin:'https://dalil-tounes.com',domain:'dalil-tounes.com'},
 'Lienora France':{scopeId:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a',origin:'https://lienora.fr',domain:'lienora.fr'}
});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)&&Buffer.from(v,'base64url').toString('base64url')===v;
// Match the existing individualPreparation normalization exactly for email.
const email=v=>{if(typeof v!=='string')return null;const s=v.trim().toLowerCase();return s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s)&&!s.includes('..')?s:null;};
const digest=(secret,value)=>createHmac('sha256',secret).update(JSON.stringify(value)).digest('hex');
const key=(secret,brand,scope,address)=>digest(secret,['communications-v1',brand,scope,'email',address]);
const hash=(secret,brand,action,value)=>digest(secret,['consent-token-v1',brand,action,value]);
const unavailable=()=>({status:'unavailable'});
const received=(challengeRef=randomUUID())=>({status:'received',challengeRef});
// Sandbox delivery validates only the provider request, NEVER recipient possession.
// Live delivery requires a separately verified sender, explicit enablement, and an
// existing free quota. The adapter never accepts a caller-defined message or URL.
export function createBrevoConsentDelivery({brand,apiKey,sender,mode='off',senderVerified=false,freeQuotaVerified=false,fetchImpl=globalThis.fetch}){
 const m=Object.hasOwn(markets,brand)?markets[brand]:null;
 const from=email(sender);
 if(!m||typeof fetchImpl!=='function'||!['off','sandbox','pilot'].includes(mode))throw Error('invalid-context');
 const ready=mode!=='off'&&typeof apiKey==='string'&&apiKey.length>=16&&apiKey.length<=512&&!/[\s\x00-\x1f]/.test(apiKey)&&from!==null&&from===sender&&from.endsWith('@'+m.domain)&&senderVerified===true&&freeQuotaVerified===true;
 return Object.freeze({mode,ready,async send({recipient,challengeRef,confirmationCode,withdrawalToken,language='fr'}={}){
  if(!ready||typeof recipient!=='string'||email(recipient)!==recipient||!uuid(challengeRef)||typeof confirmationCode!=='string'||!/^\d{6}$/.test(confirmationCode)||!token(withdrawalToken)||!['fr','en','ar'].includes(language))return {status:'not-sent'};
  // Use codes rather than tracked secret links. The only URL is the public screen.
  const messages={fr:['V\u00e9rification de votre choix','Vous avez demand\u00e9 \u00e0 v\u00e9rifier votre adresse e-mail. Aucun consentement ne sera enregistr\u00e9 sans votre choix explicite. Ignorez ce message si vous ne l\u2019avez pas demand\u00e9.'],en:['Verify your choice','You requested email verification. No subscription will be activated without your explicit choice. Ignore this message if you did not request it.'],ar:['\u062a\u0623\u0643\u064a\u062f \u0627\u062e\u062a\u064a\u0627\u0631\u0643','\u0644\u0642\u062f \u0637\u0644\u0628\u062a \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0639\u0646\u0648\u0627\u0646 \u0628\u0631\u064a\u062f\u0643 \u0627\u0644\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a. \u0644\u0646 \u064a\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0645\u0648\u0627\u0641\u0642\u062a\u0643 \u062f\u0648\u0646 \u0627\u062e\u062a\u064a\u0627\u0631\u0643 \u0627\u0644\u0635\u0631\u064a\u062d. \u062a\u062c\u0627\u0647\u0644 \u0647\u0630\u0647 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0625\u0630\u0627 \u0644\u0645 \u062a\u0637\u0644\u0628\u0647\u0627.']};
  const [subject,intro]=messages[language];
  const title={fr:'Confirmez votre adresse e-mail',en:'Confirm your email address',ar:'أكد عنوان بريدك الإلكتروني'}[language];
  const label={fr:'Code de confirmation',en:'Confirmation code',ar:'رمز التأكيد'}[language];
  const expiry={fr:'Ce code expire dans 15 minutes.',en:'This code expires in 15 minutes.',ar:'تنتهي صلاحية هذا الرمز خلال 15 دقيقة.'}[language];
  const href=m.origin+'/consentement?lang='+language+'#code.'+challengeRef;
  const colors=brand==='Dalil Tounes'?{ink:'#6d2535',gold:'#b99545',paper:'#fbf8ef'}:{ink:'#174638',gold:'#c4a24e',paper:'#fbfaf5'};
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const textContent=[intro,title+': '+confirmationCode,expiry,href,'Retrait / Unsubscribe: withdraw.'+withdrawalToken].join('\n\n');
  const htmlContent='<!doctype html><html lang="'+language+'" dir="'+(language==='ar'?'rtl':'ltr')+'"><head><meta charset="utf-8"></head><body style="margin:0;background:'+colors.paper+';font-family:Arial,sans-serif;color:#292b28"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:'+colors.paper+';padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid '+colors.gold+';border-radius:18px"><tr><td style="padding:28px"><p style="margin:0 0 20px;color:'+colors.ink+';font-size:15px;font-weight:bold;letter-spacing:1px">'+esc(brand)+'</p><h1 style="margin:0 0 14px;color:'+colors.ink+';font-family:Georgia,serif;font-size:25px">'+esc(title)+'</h1><p style="margin:0 0 20px;line-height:1.6">'+esc(intro)+'</p><div style="margin:0 0 12px;padding:20px;text-align:center;border:1px solid '+colors.gold+';border-radius:12px;background:'+colors.paper+'"><span style="display:block;color:'+colors.ink+';font-size:13px">'+esc(label)+'</span><strong style="display:block;margin-top:8px;color:'+colors.ink+';font-size:34px;letter-spacing:8px;font-variant-numeric:tabular-nums">'+confirmationCode+'</strong></div><p style="margin:0 0 20px;color:#565b55;font-size:14px">'+esc(expiry)+'</p><p style="margin:0 0 26px;text-align:center"><a href="'+href+'" style="display:inline-block;padding:13px 22px;background:'+colors.ink+';border:1px solid '+colors.gold+';border-radius:10px;color:#fff;text-decoration:none;font-weight:bold">'+esc(title)+'</a></p><hr style="border:0;border-top:1px solid #e8e2d4"><p style="margin:18px 0 8px;color:'+colors.ink+';font-weight:bold">Retrait / Unsubscribe</p><p style="margin:0 0 8px;font-size:13px;color:#565b55">Conservez ce code pour retirer votre autorisation / Keep this code to withdraw your permission.</p><code style="display:block;overflow-wrap:anywhere;padding:10px;border-radius:8px;background:#f4f1e8;color:#292b28">withdraw.'+withdrawalToken+'</code></td></tr></table></td></tr></table></body></html>';
  const body={sender:{email:from,name:brand},to:[{email:recipient,contactPixelTrackingConsent:false}],subject,textContent,htmlContent,...(mode==='sandbox'?{headers:{'X-Sib-Sandbox':'drop'}}:{})};
  try{
   const r=await fetchImpl('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
   // A successful HTTP response is provider acceptance, not delivery or consent.
   if(r.status!==201)return {status:'not-confirmed'};
   const d=await r.json();if(typeof d?.messageId!=='string'||!d.messageId||d.messageId.length>512)return {status:'not-confirmed'};
   return {status:mode==='sandbox'?'sandbox-accepted':'provider-accepted'};
  }catch{return {status:'not-confirmed'};}
 }});
}
// verifyInitiation must validate an independent server-issued, one-time pilot
// invitation or equivalent recipient-initiated anti-abuse proof, bound to the
// exact brand/scope/address. It MUST NOT echo a browser assertion. Possession
// of the destination is proved only later by the secret delivered to that address.
// repository.start must atomically recheck scope, contact, current email and
// quotas, then create an unconfirmed challenge (never a consent event). It
// stores only confirmHash, challengeRef and attempt state; never the numeric code.
// repository.confirm must atomically check the challenge, the current contact
// email, the destination digest, expiration, refusal ordering and explicit choice.
export function createRecipientEmailIntake({brand,scopeId,secret,noticeVersion,repository,verifyInitiation,allowRequest,delivery,enabled=false}){
 const m=Object.hasOwn(markets,brand)?markets[brand]:null;
 if(!m||scopeId!==m.scopeId||!Buffer.isBuffer(secret)||secret.length!==32||typeof noticeVersion!=='string'||!noticeVersion.trim()||noticeVersion.length>100||!repository||!['findContact','start','findChallenge','confirm','verifyCode','confirmCode'].every(n=>typeof repository[n]==='function')||typeof verifyInitiation!=='function'||typeof allowRequest!=='function'||typeof delivery?.send!=='function')throw Error('invalid-context');
 const active=()=>enabled===true&&delivery.mode==='pilot'&&delivery.ready===true;
 const contactValid=(c,address)=>c?.brand===brand&&c.scopeId===scopeId&&uuid(c.id)&&email(c.email)===address;
 const codeDigest=(ref,code)=>digestEmailOtp({secret,purpose:'communications-consent',brand,scope:scopeId,channel:'email',challengeRef:ref,code});
 const validDescriptor=(q,confirmHash)=>{
  if(!q||q.scopeId!==scopeId||q.channel!=='email'||q.noticeVersion!==noticeVersion||q.confirmHash!==confirmHash||q.available!==true||!uuid(q.contactId)||typeof q.businessName!=='string'||!q.businessName.trim()||q.businessName.length>120)return null;
  const address=email(q.email);if(!address||q.destinationKey!==key(secret,brand,scopeId,address))return null;
  return {q,address,confirmHash};
 };
 return Object.freeze({
  async request(input,networkContext){
   if(!active())return unavailable();
   try{
    // Strict fields and a bounded invitation: no arbitrary content, URLs, contacts or channels.
    if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).length!==3||!['email','invitation','language'].every(k=>Object.hasOwn(input,k))||!['fr','en','ar'].includes(input.language)||typeof input.invitation!=='string'||input.invitation.length<32||input.invitation.length>2048)return received();
    const address=email(input.email);if(!address||await allowRequest(networkContext)!==true)return received();
    if(await verifyInitiation({brand,scopeId,email:address,invitation:input.invitation,networkContext})!==true)return received();
    const contact=await repository.findContact({scopeId,email:address});if(!contactValid(contact,address))return received();
    const challengeRef=randomUUID(),confirmationCode=createEmailOtpCode(),withdrawalToken=randomBytes(32).toString('base64url');
    const confirmHash=codeDigest(challengeRef,confirmationCode);
    const started=await repository.start({scopeId,contactId:contact.id,channel:'email',email:address,destinationKey:key(secret,brand,scopeId,address),noticeVersion,confirmHash,challengeRef,withdrawHash:hash(secret,brand,'withdraw',withdrawalToken)});
    if(started!==true)return received();
    // No retry on unknown result. An unconfirmed challenge expires automatically.
    await delivery.send({recipient:address,challengeRef,confirmationCode,withdrawalToken,language:input.language});
    return received(challengeRef);
   }catch{return received();}
  },
  async describe({action,digest:confirmHash}={}){
   if(!active()||action!=='confirm'||typeof confirmHash!=='string'||!/^[a-f0-9]{64}$/.test(confirmHash))return null;
   try{const q=await repository.findChallenge({scopeId,confirmHash});const address=email(q?.email);
    if(!q||q.scopeId!==scopeId||q.channel!=='email'||q.noticeVersion!==noticeVersion||q.confirmHash!==confirmHash||q.available!==true||!uuid(q.contactId)||!address||q.destinationKey!==key(secret,brand,scopeId,address)||typeof q.businessName!=='string'||!q.businessName.trim()||q.businessName.length>120)return null;
    return {businessName:q.businessName,channel:'email',noticeVersion,available:true};
   }catch{return null;}
  },
  async inspectCode({challengeRef,code}={}){
   if(!active()||!uuid(challengeRef)||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof repository.verifyCode!=='function')return null;
   try{
    const confirmHash=codeDigest(challengeRef,code);
    if(await repository.verifyCode({scopeId,challengeRef,confirmHash})!==true)return null;
    const q=await repository.findChallenge({scopeId,confirmHash});
    const proof=validDescriptor(q,confirmHash);if(!proof)return null;
    return {digest:confirmHash,businessName:q.businessName,channel:'email',noticeVersion,available:true};
   }catch{return null;}
  },
  async confirmCode({challengeRef,code,explicit}={}){
   if(!active()||explicit!==true||!uuid(challengeRef)||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof repository.confirmCode!=='function')return {status:'unconfirmed'};
   try{
    const confirmHash=codeDigest(challengeRef,code),q=await repository.findChallenge({scopeId,confirmHash}),proof=validDescriptor(q,confirmHash);
    if(!proof)return {status:'unconfirmed'};
    return await repository.confirmCode({scopeId,challengeRef,contactId:q.contactId,email:proof.address,confirmHash,currentDestinationKey:q.destinationKey,noticeVersion,explicit:true})===true?{status:'confirmed'}:{status:'unconfirmed'};
   }catch{return {status:'unconfirmed'};}
  },
  // Call ONLY from the existing receipt-verified recipientConsentHandler, which
  // requires explicit POST and binds the receipt to the displayed notice.
  async act({method,action,value,explicit}={}){
   // Short codes are accepted only by inspectCode/confirmCode with a UUID reference.
   // Legacy long confirmation challenges are not accepted after the OTP migration.
   if(!active()||method!=='POST'||action!=='confirm'||explicit!==true||token(value))return {status:'unconfirmed'};
   return {status:'unconfirmed'};
  }
 });
}
