// Provider-facing fixed message, never accepts an arbitrary subject, URL or body.
import {Buffer} from 'node:buffer';
import {verificationMessage} from './verification.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function followProviderMessage(input,brand){
 try{
  const fields=['scope','destination','locale','code','withdrawalToken'];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==fields.length||!fields.every(k=>Object.hasOwn(input,k)))return null;
  if(typeof input.withdrawalToken!=='string'||Buffer.from(input.withdrawalToken,'base64url').toString('base64url')!==input.withdrawalToken)return null;
  const m=verificationMessage({brand,...input});
  const htmlContent='<!doctype html><html lang="'+input.locale+'" dir="'+(input.locale==='ar'?'rtl':'ltr')+'"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;line-height:1.55"><h1>'+esc(m.subject)+'</h1>'+m.textContent.split('\n\n').map((p,i)=>i===1?'<p style="font-size:30px;font-weight:bold;letter-spacing:5px">'+esc(p)+'</p>':'<p>'+esc(p)+'</p>').join('')+'</body></html>';
  return {to:[{email:m.to,contactPixelTrackingConsent:false}],subject:m.subject,textContent:m.textContent,htmlContent};
 }catch{return null;}
}
