// Candidate private transport. Reuses the existing Agenda provider, no automatic retries.
// A registered device must already have been authorized and reserved by reminderWorker.
import {createECDH} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {endpointAllowed} from './agenda-push-worker.mjs';
const brands={
 'Dalil Tounes':{origin:'https://app.dalil-tounes.com',subject:'https://dalil-tounes.com',path:'/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte?tab=communications',tag:'dalil'},
 'Lienora France':{origin:'https://app.lienora.fr',subject:'https://lienora.fr',path:'/espace-client?tab=communications',tag:'lienora'}
};
const body='Des tâches commerciales sont à consulter dans votre espace professionnel.';
const own=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const bytes=(s,size)=>{
 if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('invalid-key');
 const b=Buffer.from(s,'base64url');
 if(b.length!==size||b.toString('base64url')!==s)throw Error('invalid-key');
 return b;
};
function validateKeys(publicKey,privateKey){
 const pub=bytes(publicKey,65),priv=bytes(privateKey,32),ec=createECDH('prime256v1');
 ec.setPrivateKey(priv);
 if(!ec.getPublicKey().equals(pub))throw Error('invalid-keypair');
}
export function createReminderTransport({brand,provider,publicKey,privateKey,enabled=false}){
 if(!Object.hasOwn(brands,brand))throw Error('invalid-brand');
 const b=brands[brand];
 if(enabled===true){
  if(typeof provider?.sendNotification!=='function')throw Error('invalid-provider');
  validateKeys(publicKey,privateKey);
 }
 return async function send(payload){
  if(enabled!==true)throw Error('transport-disabled');
  if(!own(payload,['subscription','notification','options']))throw Error('invalid-payload');
  const {subscription:s,notification:n,options:o}=payload;
  if(!own(s,['endpoint','keys'])||!endpointAllowed(s.endpoint)||!own(s.keys,['p256dh','auth']))throw Error('invalid-subscription');
  bytes(s.keys.p256dh,65);bytes(s.keys.auth,16);
  if(!own(n,['title','body','path','url','tag'])||n.title!=='Mes communications · '+brand||n.body!==body||n.path!==b.path||n.url!==b.origin+b.path||typeof n.tag!=='string'||!new RegExp('^'+b.tag+'-communications-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$','i').test(n.tag))throw Error('invalid-notification');
  if(!own(o,['TTL','urgency'])||o.TTL!==120||o.urgency!=='normal')throw Error('invalid-options');
  // Use the VAPID pair for this registration, supplied ONLY by a private server.
  // A resolved provider response is acceptance, never proof of display or delivery.
  const response=await provider.sendNotification(s,JSON.stringify(n),{TTL:120,urgency:'normal',timeout:5000,vapidDetails:{subject:b.subject,publicKey,privateKey}});
  if(!Number.isInteger(response?.statusCode)||response.statusCode<200||response.statusCode>=300){
   const e=Error('push-not-confirmed');if(Number.isInteger(response?.statusCode))e.statusCode=response.statusCode;throw e;
  }
 };
}
