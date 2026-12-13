// Candidate, server only. No account creation, marketing messages or browser-supplied proof.
import {Buffer} from 'node:buffer';
import {createHmac,randomBytes} from 'node:crypto';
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
const received=()=>({status:'received'});
// Sandbox delivery validates only the provider request, NEVER recipient possession.
// Live delivery requires a separately verified sender, explicit enablement, and an
// existing free quota. The adapter never accepts a caller-defined message or URL.
export function createBrevoConsentDelivery({brand,apiKey,sender,mode='off',senderVerified=false,freeQuotaVerified=false,fetchImpl=globalThis.fetch}){
 const m=Object.hasOwn(markets,brand)?markets[brand]:null;
 const from=email(sender);
 if(!m||typeof fetchImpl!=='function'||!['off','sandbox','pilot'].includes(mode))throw Error('invalid-context');
 const ready=mode!=='off'&&typeof apiKey==='string'&&apiKey.length>=16&&apiKey.length<=512&&!/[\s\x00-\x1f]/.test(apiKey)&&from!==null&&from===sender&&from.endsWith('@'+m.domain)&&senderVerified===true&&freeQuotaVerified===true;
 return Object.freeze({mode,ready,async send({recipient,confirmationToken,withdrawalToken,language='fr'}={}){
  if(!ready||typeof recipient!=='string'||email(recipient)!==recipient||!token(confirmationToken)||!token(withdrawalToken)||confirmationToken===withdrawalToken||!['fr','en','ar'].includes(language))return {status:'not-sent'};
  // Use codes rather than tracked secret links. The only URL is the public screen.
  const messages={fr:['V\u00e9rification de votre choix','Vous avez demand\u00e9 \u00e0 v\u00e9rifier votre adresse e-mail. Aucun consentement ne sera enregistr\u00e9 sans votre choix explicite. Ignorez ce message si vous ne l\u2019avez pas demand\u00e9.'],en:['Verify your choice','You requested email verification. No subscription will be activated without your explicit choice. Ignore this message if you did not request it.'],ar:['\u062a\u0623\u0643\u064a\u062f \u0627\u062e\u062a\u064a\u0627\u0631\u0643','\u0644\u0642\u062f \u0637\u0644\u0628\u062a \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0639\u0646\u0648\u0627\u0646 \u0628\u0631\u064a\u062f\u0643 \u0627\u0644\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a. \u0644\u0646 \u064a\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0645\u0648\u0627\u0641\u0642\u062a\u0643 \u062f\u0648\u0646 \u0627\u062e\u062a\u064a\u0627\u0631\u0643 \u0627\u0644\u0635\u0631\u064a\u062d. \u062a\u062c\u0627\u0647\u0644 \u0647\u0630\u0647 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0625\u0630\u0627 \u0644\u0645 \u062a\u0637\u0644\u0628\u0647\u0627.']};
  const [subject,intro]=messages[language];
  const body={sender:{email:from,name:brand},to:[{email:recipient,contactPixelTrackingConsent:false}],subject,textContent:[intro,m.origin+'/consentement?lang='+language,'Confirmation: confirm.'+confirmationToken,'Retrait / Unsubscribe: withdraw.'+withdrawalToken,'Confirmation: 15 min.'].join('\n\n'),...(mode==='sandbox'?{headers:{'X-Sib-Sandbox':'drop'}}:{})};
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
// quotas, then create an unconfirmed challenge (never a consent event).
// repository.confirm must atomically check the challenge, the current contact
// email, the destination digest, expiration, refusal ordering and explicit choice.
export function createRecipientEmailIntake({brand,scopeId,secret,noticeVersion,repository,verifyInitiation,allowRequest,delivery,enabled=false}){
 const m=Object.hasOwn(markets,brand)?markets[brand]:null;
 if(!m||scopeId!==m.scopeId||!Buffer.isBuffer(secret)||secret.length!==32||typeof noticeVersion!=='string'||!noticeVersion.trim()||noticeVersion.length>100||!repository||!['findContact','start','findChallenge','confirm'].every(n=>typeof repository[n]==='function')||typeof verifyInitiation!=='function'||typeof allowRequest!=='function'||typeof delivery?.send!=='function')throw Error('invalid-context');
 const active=()=>enabled===true&&delivery.mode==='pilot'&&delivery.ready===true;
 const contactValid=(c,address)=>c?.brand===brand&&c.scopeId===scopeId&&uuid(c.id)&&email(c.email)===address;
 const challenge=async value=>{
  if(!token(value))return null;
  const confirmHash=hash(secret,brand,'confirm',value),q=await repository.findChallenge({scopeId,confirmHash});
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
    const confirmationToken=randomBytes(32).toString('base64url'),withdrawalToken=randomBytes(32).toString('base64url');
    const started=await repository.start({scopeId,contactId:contact.id,channel:'email',email:address,destinationKey:key(secret,brand,scopeId,address),noticeVersion,confirmHash:hash(secret,brand,'confirm',confirmationToken),withdrawHash:hash(secret,brand,'withdraw',withdrawalToken)});
    if(started!==true)return received();
    // No retry on unknown result. An unconfirmed challenge expires automatically.
    await delivery.send({recipient:address,confirmationToken,withdrawalToken,language:input.language});
    return received();
   }catch{return received();}
  },
  async describe({action,digest:confirmHash}={}){
   if(!active()||action!=='confirm'||typeof confirmHash!=='string'||!/^[a-f0-9]{64}$/.test(confirmHash))return null;
   try{const q=await repository.findChallenge({scopeId,confirmHash});const address=email(q?.email);
    if(!q||q.scopeId!==scopeId||q.channel!=='email'||q.noticeVersion!==noticeVersion||q.confirmHash!==confirmHash||q.available!==true||!uuid(q.contactId)||!address||q.destinationKey!==key(secret,brand,scopeId,address)||typeof q.businessName!=='string'||!q.businessName.trim()||q.businessName.length>120)return null;
    return {businessName:q.businessName,channel:'email',noticeVersion,available:true};
   }catch{return null;}
  },
  // Call ONLY from the existing receipt-verified recipientConsentHandler, which
  // requires explicit POST and binds the receipt to the displayed notice.
  async act({method,action,value,explicit}={}){
   if(!active()||method!=='POST'||action!=='confirm'||explicit!==true)return {status:'unconfirmed'};
   try{const proof=await challenge(value);if(!proof)return {status:'unconfirmed'};
    return await repository.confirm({scopeId,contactId:proof.q.contactId,email:proof.address,confirmHash:proof.confirmHash,currentDestinationKey:proof.q.destinationKey,noticeVersion,explicit:true})===true?{status:'confirmed'}:{status:'unconfirmed'};
   }catch{return {status:'unconfirmed'};}
  }
 });
}
