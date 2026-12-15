// Build the two fixed-purpose transports from the pinned, locally validated rev7 source.
// Does not modify the source OTP modules, read env, install packages or contact any provider.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url));
const pinned={'recipientEmailIntake.mjs':'f20376d2920b84f2615d28caba42c5f3e17c1728a37e4d66e04f297b088b5594','recipientSmtpDelivery.mjs':'883dfce2e12a5491b5de8c9d4e0b9775e766c0b5fb126c442416f48838226c89'};
const load=name=>{const b=readFileSync(join(here,'rev7',name));if(createHash('sha256').update(b).digest('hex')!==pinned[name])throw Error('rev7-source-drift');return b.toString('utf8');};
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error('rev7-anchor-drift');return s.replace(a,b);}
export function generate(){
 const api=load('recipientEmailIntake.mjs');
 const from=api.indexOf('export function createBrevoConsentDelivery('),end=api.indexOf('// verifyInitiation',from),bodyStart=api.indexOf('  // Use codes rather than tracked secret links.',from),bodyEnd=api.indexOf('  try{\n   const r=await fetchImpl(',bodyStart);
 if([from,end,bodyStart,bodyEnd].some(i=>i<0)||!(from<bodyStart&&bodyStart<bodyEnd&&bodyEnd<end))throw Error('rev7-api-drift');
 let a=api.slice(from,bodyStart)+`  const message=followProviderMessage(input,brand);if(!message)return {status:'not-sent'};\n  const body={sender:{email:from,name:brand},to:message.to,subject:message.subject,textContent:message.textContent,htmlContent:message.htmlContent,...(mode==='sandbox'?{headers:{'X-Sib-Sandbox':'drop'}}:{})};\n`+api.slice(bodyEnd,end);
 a=replaceOnce(a,'createBrevoConsentDelivery','createFollowBrevoApiDelivery');
 a=replaceOnce(a,"if(!m||typeof fetchImpl!=='function'", "if(brand!=='Dalil Tounes'||!m||typeof fetchImpl!=='function'");
 a=replaceOnce(a,"from.endsWith('@'+m.domain)","from==='contact@dalil-tounes.com'");
 a=replaceOnce(a,"async send({recipient,challengeRef,confirmationCode,withdrawalToken,language='fr'}={}){\n  if(!ready||typeof recipient!=='string'||email(recipient)!==recipient||!uuid(challengeRef)||typeof confirmationCode!=='string'||!/^\\d{6}$/.test(confirmationCode)||!token(withdrawalToken)||!['fr','en','ar'].includes(language))return {status:'not-sent'};", "async send(input={}){\n  if(!ready)return {status:'not-sent'};");
 const apiPrelude="// Generated from exact rev7 API; provider request and acceptance logic preserved.\nimport {followProviderMessage} from '../followProviderMessage.mjs';\nimport {normalizeEmail} from '../follow.mjs';\nconst markets={'Dalil Tounes':{domain:'dalil-tounes.com'}};\nconst email=v=>{try{return normalizeEmail(v);}catch{return null;}};\n";
 let smtp=load('recipientSmtpDelivery.mjs');
 smtp=replaceOnce(smtp,"import {recipientVerificationMessage} from './recipientVerificationMessage.mjs';","import {followProviderMessage} from '../followProviderMessage.mjs';");
 smtp=replaceOnce(smtp,'createBrevoSmtpConsentDelivery','createFollowBrevoSmtpDelivery');
 smtp=replaceOnce(smtp,"  if(!ready||!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['recipient','challengeRef','confirmationCode','withdrawalToken','language'].includes(k))||!address(input.recipient))return {status:'not-sent'};\n  const message=recipientVerificationMessage({...input,brand,sender});if(!message)return {status:'not-sent'};","  if(!ready)return {status:'not-sent'};\n  const message=followProviderMessage(input,brand);if(!message||!address(message.to[0].email))return {status:'not-sent'};");
 return {'followBrevoApi.mjs':apiPrelude+a,'followBrevoSmtp.mjs':'// Generated from exact rev7 SMTP; TLS, authentication, MIME and protocol preserved.\n'+smtp};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const out=join(here,'..','server','generated');mkdirSync(out,{recursive:true});for(const [name,data] of Object.entries(generate()))writeFileSync(join(out,name),data);console.log('REV7_TRANSPORT_SOURCE=VERIFIED');}
