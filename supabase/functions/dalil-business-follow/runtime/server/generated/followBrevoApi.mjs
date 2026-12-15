// Generated from exact rev7 API; provider request and acceptance logic preserved.
import {followProviderMessage} from '../followProviderMessage.mjs';
import {normalizeEmail} from '../follow.mjs';
const markets={'Dalil Tounes':{domain:'dalil-tounes.com'}};
const email=v=>{try{return normalizeEmail(v);}catch{return null;}};
export function createFollowBrevoApiDelivery({brand,apiKey,sender,mode='off',senderVerified=false,freeQuotaVerified=false,fetchImpl=globalThis.fetch}){
 const m=Object.hasOwn(markets,brand)?markets[brand]:null;
 const from=email(sender);
 if(brand!=='Dalil Tounes'||!m||typeof fetchImpl!=='function'||!['off','sandbox','pilot'].includes(mode))throw Error('invalid-context');
 const ready=mode!=='off'&&typeof apiKey==='string'&&apiKey.length>=16&&apiKey.length<=512&&!/[\s\x00-\x1f]/.test(apiKey)&&from!==null&&from===sender&&from==='contact@dalil-tounes.com'&&senderVerified===true&&freeQuotaVerified===true;
 return Object.freeze({mode,ready,async send(input={}){
  if(!ready)return {status:'not-sent'};
  const message=followProviderMessage(input,brand);if(!message)return {status:'not-sent'};
  const body={sender:{email:from,name:brand},to:message.to,subject:message.subject,textContent:message.textContent,htmlContent:message.htmlContent,...(mode==='sandbox'?{headers:{'X-Sib-Sandbox':'drop'}}:{})};
  try{
   const r=await fetchImpl('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
   // A successful HTTP response is provider acceptance, not delivery or consent.
   if(r.status!==201)return {status:'not-confirmed'};
   const d=await r.json();if(typeof d?.messageId!=='string'||!d.messageId||d.messageId.length>512)return {status:'not-confirmed'};
   return {status:mode==='sandbox'?'sandbox-accepted':'provider-accepted'};
  }catch{return {status:'not-confirmed'};}
 }});
}
