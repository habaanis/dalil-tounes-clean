import assert from 'node:assert/strict';
import {createECDH,randomBytes,randomUUID} from 'node:crypto';
import {createReminderTransport} from '../docs/business-communications/recette-rappels/server/reminderTransport.mjs';
const pair=()=>{const ec=createECDH('prime256v1');ec.generateKeys();const raw=ec.getPrivateKey();return {publicKey:ec.getPublicKey().toString('base64url'),privateKey:Buffer.concat([Buffer.alloc(32-raw.length),raw]).toString('base64url')};};
let calls=0,reply={statusCode:201};
const provider={async sendNotification(s,n,o){calls++;assert.ok(s.endpoint.startsWith('https://fcm.googleapis.com/'));assert.equal(o.timeout,5000);assert.equal(o.TTL,120);assert.equal(o.urgency,'normal');assert.match(o.vapidDetails.publicKey,/^[A-Za-z0-9_-]{87}$/);assert.equal(JSON.parse(n).body,'Des tâches commerciales sont à consulter dans votre espace professionnel.');if(reply instanceof Error)throw reply;return reply;}};
const keys=pair(),other=pair();
const brands=[['Dalil Tounes','https://app.dalil-tounes.com','/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte?tab=communications','dalil'],['Lienora France','https://app.lienora.fr','/espace-client?tab=communications','lienora']];
let checks=0;
for(const [brand,origin,path,tag] of brands){
 const payload={subscription:{endpoint:'https://fcm.googleapis.com/fcm/send/fictional',keys:{p256dh:other.publicKey,auth:randomBytes(16).toString('base64url')}},notification:{title:'Mes communications · '+brand,body:'Des tâches commerciales sont à consulter dans votre espace professionnel.',path,url:origin+path,tag:tag+'-communications-'+randomUUID()},options:{TTL:120,urgency:'normal'}};
 const disabled=createReminderTransport({brand,provider});let before=calls;await assert.rejects(()=>disabled(payload),/disabled/);assert.equal(calls,before);checks++;
 assert.throws(()=>createReminderTransport({brand,provider,...keys,privateKey:other.privateKey,enabled:true}),/invalid-keypair/);checks++;
 const send=createReminderTransport({brand,provider,...keys,enabled:true});
 for(const changed of [{...payload,subscription:{...payload.subscription,endpoint:'https://example.test/'}},{...payload,notification:{...payload.notification,url:'https://example.test/'}},{...payload,notification:{...payload.notification,body:'Client prive'}},{...payload,notification:{...payload.notification,contactId:randomUUID()}},{...payload,options:{...payload.options,TTL:9999}}]){await assert.rejects(()=>send(changed));assert.equal(calls,before);checks++;}
 reply={statusCode:201};await send(payload);assert.equal(calls,++before);checks++;
 reply={statusCode:429};await assert.rejects(()=>send(payload),e=>e.statusCode===429);assert.equal(calls,++before);checks++;
 reply=new Error('simulated network uncertainty');await assert.rejects(()=>send(payload),e=>e===reply);assert.equal(calls,++before);checks++;
 reply={};await assert.rejects(()=>send(payload),/push-not-confirmed/);assert.equal(calls,++before);checks++;
}
console.log(checks+' reminder transport assertions passed (simulated provider; no physical delivery)');
