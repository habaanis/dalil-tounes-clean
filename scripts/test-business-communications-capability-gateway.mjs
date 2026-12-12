// Real deployed-source gateway, simulated provider, no real network or production credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createECDH} from 'node:crypto';
import {createCapabilityReminderGateway} from '../supabase/functions/dalil-business-communications-reminder-worker/capabilityReminderGateway.mjs';
const brand='Dalil Tounes',scopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af',token='a'.repeat(64),base='https://worker.example.invalid/functions/v1/test';
const config={scopeId,start:'08:00',end:'10:00'};
const ec=createECDH('prime256v1');ec.generateKeys();
// OpenSSL can omit leading zero bytes in a P-256 scalar. The production
// transport requires the canonical 32-byte VAPID encoding. Normalize TEST keys only.
const pair=ec=>{const raw=ec.getPrivateKey();return {publicKey:ec.getPublicKey().toString('base64url'),privateKey:Buffer.concat([Buffer.alloc(32-raw.length),raw]).toString('base64url')};};
const keys=pair(ec);
let calls=0,keyReads=0,rpcs=0,sends=0,used=false,n=0;
const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
const make=(overrides={})=>createCapabilityReminderGateway({brand,scopeId,consume:async t=>{calls++;if(t!==token||used)return null;used=true;return config;},loadKeys:async()=>{keyReads++;return keys;},rpc:async(name,args)=>{rpcs++;assert.equal(name,'dalil_communications_worker_due');assert.deepEqual(args,{p_scope:scopeId,p_limit:5});return {data:[],error:null};},provider:{sendNotification:async()=>{sends++;throw Error('unexpected network');}},clock:()=>Date.parse('2026-12-08T07:30:00Z'),...overrides});
const req=(opts={})=>new Request(opts.url??base,{method:opts.method??'POST',headers:{'content-type':opts.contentType??'application/json',...(opts.token===null?{}:{'x-communications-worker-token':opts.token??token}),...(opts.origin?{origin:opts.origin}:{})},...(['GET','HEAD'].includes(opts.method)?{}:{body:opts.body??'{}'})});
const handle=make();
for(const opts of [{method:'GET'},{origin:'https://example.invalid'},{url:base+'?scope=x'},{token:null},{token:'bad'},{body:'{"scope":"x"}'},{body:' '.repeat(65)+'{}'},{contentType:'text/plain'}])ok((await handle(req(opts))).status===403,'deployed gateway rejects invalid method, origin, credential or body before SQL');
ok(calls===0&&keyReads===0&&rpcs===0&&sends===0,'invalid requests do not reach private SQL or provider');
ok((await handle(req({token:'b'.repeat(64)}))).status===403&&calls===1&&keyReads===0,'unrecognized capability denied before VAPID read');
ok((await make({consume:async()=>({...config,scopeId:'00000000-0000-4000-8000-000000000022'})})(req())).status===403&&keyReads===0,'SQL response must be exact configured pilot');
ok((await make({consume:async()=>({...config,secret:'never'})})(req())).status===403,'unexpected response fields rejected');
const outside=await make({consume:async()=>config,clock:()=>Date.parse('2026-12-08T03:00:00Z')})(req());
ok(outside.status===200&&(await outside.json()).status==='outside-window'&&keyReads===0&&rpcs===0,'outside-window worker does not read keys or devices');
const result=await handle(req()),body=await result.json();
ok(result.status===200&&body.status==='ran'&&body.totals.selected===0&&keyReads===1&&rpcs===1&&sends===0,'authorized hosted worker runs bounded empty batch');
ok(!JSON.stringify(body).includes(token)&&!JSON.stringify(body).includes(keys.privateKey)&&result.headers.get('cache-control')==='no-store','response has aggregate counts only');
ok((await handle(req())).status===403&&keyReads===1&&rpcs===1,'consumed capability replay denied');
ok((await make({consume:async()=>{throw Error('private-error')}})(req())).status===503,'database failure closes gateway');
const invalidKeys=await make({consume:async()=>config,loadKeys:async()=>({publicKey:'bad',privateKey:'bad'})})(req());
ok(invalidKeys.status===503&&rpcs===1&&sends===0,'invalid key pair fails before device query');
// Deliberately short scalar in a fictional fixture, never used for delivery.
const short=createECDH('prime256v1');short.setPrivateKey(Buffer.from([1]));
const padded=pair(short);let due=0;
ok(short.getPrivateKey().length===1&&Buffer.from(padded.privateKey,'base64url').length===32,'short fixture scalar is encoded as 32 bytes');
const shortResult=await make({consume:async()=>config,loadKeys:async()=>padded,rpc:async(name,args)=>{due++;assert.equal(name,'dalil_communications_worker_due');assert.deepEqual(args,{p_scope:scopeId,p_limit:5});return {data:[],error:null};}})(req());
const shortBody=await shortResult.json();
ok(shortResult.status===200&&shortBody.status==='ran'&&shortBody.totals.selected===0&&due===1&&sends===0,'leading-zero fixture passes real gateway without sending');
const docs='../docs/business-communications/recette-rappels/server/',bundle='../supabase/functions/dalil-business-communications-reminder-worker/';
for(const name of ['hostedReminderGateway.mjs','reminderBatch.mjs','reminderWorker.mjs','reminderTransport.mjs','reminderSchedule.mjs']){
 const original=readFileSync(new URL(docs+name,import.meta.url),'utf8').replaceAll('../../../business-agenda/push-worker.mjs','./agenda-push-worker.mjs').replace("import {createECDH} from 'node:crypto';","import {createECDH} from 'node:crypto';\nimport {Buffer} from 'node:buffer';");
 assert.equal(readFileSync(new URL(bundle+name,import.meta.url),'utf8'),original);
}
assert.equal(readFileSync(new URL(bundle+'agenda-push-worker.mjs',import.meta.url),'utf8'),readFileSync(new URL('../docs/business-agenda/push-worker.mjs',import.meta.url),'utf8'));
ok(true,'Edge bundle equals reviewed source and existing Agenda validator');
console.log(n+' deployed-source capability gateway assertions passed');
