import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
import {buildOpportunityPush} from '../docs/recette/opportunites-commerciales-push-worker.mjs';

const origin='http://127.0.0.1:4179';
const endpoint='https://fcm.googleapis.com/fcm/send/fixture-browser';
let server,browser,dir;
const fixture=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import Alerts from '../../src/components/business-connect/BusinessOpportunityPushAlerts';
const actor='11111111-1111-4111-8111-111111111111',scope='recipe-a';
let active=false,orders=true,permissionCalls=0,subscribeCalls=0,unsubscribeCalls=0,grant=true,enabled=true,hasSub=true,owner=actor;
const key=new Uint8Array(65);key[0]=4;
const encoded=btoa(String.fromCharCode(...key)).replace(/=/g,'');
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/fixture-browser',options:{applicationServerKey:key.buffer},toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/fixture-browser',keys:{p256dh:'A'.repeat(87),auth:'B'.repeat(22)}}),unsubscribe:async()=>{unsubscribeCalls++;orders=false;return true;}};
Object.defineProperty(window,'PushManager',{configurable:true,value:function(){}});
Object.defineProperty(window,'Notification',{configurable:true,value:{permission:'default',requestPermission:async()=>{permissionCalls++;return grant?'granted':'denied';}}});
Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{getRegistration:async()=>({active:{},pushManager:{getSubscription:async()=>hasSub?sub:null,subscribe:async()=>{subscribeCalls++;hasSub=true;return sub;}}})}});
window.fixtureState=()=>({active,orders,permissionCalls,subscribeCalls,unsubscribeCalls});
const getClient=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}},error:null}),getUser:async()=>({data:{user:{id:owner,is_anonymous:false}},error:null})},functions:{invoke:async(name,{body:b})=>{
 if(name!=='dalil-opportunities-pilot'||b.scope_id!==scope)return {error:'forbidden'};
 let data;
 switch(b.action){
  case 'push_config':data={enabled,...(enabled?{publicKey:encoded}:{})};break;
  case 'push_status':data=active;break;
  case 'push_subscribe':
   if(!enabled||b.consent!==true||b.endpoint!==sub.endpoint||b.language!=='fr')return {error:'invalid'};
   active=true;data='subscribed';break;
  case 'push_unsubscribe':if(b.endpoint!==sub.endpoint)return {error:'invalid'};active=false;data='unsubscribed';break;
  default:return {error:'unknown'};
 }
 return {data:{code:'ok',data},error:null};
}}});
const root=createRoot(document.getElementById('root'));
let rev=0;
function render(){root.render(<Alerts key={rev++} ownerId={actor} scopeId={scope} getClient={getClient} language="fr"/>);}
window.fixtureDeny=()=>{grant=false;hasSub=false;orders=false;render();};
window.fixtureGrant=()=>{grant=true;};
window.fixtureDisable=()=>{enabled=false;render();};
window.fixtureForeign=()=>{owner='other';render();};
render();
`;
const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>';
const blank='<!doctype html><html lang="fr"><meta charset="utf-8"><title>Fixture locale uniquement</title><body>Fixture locale</body></html>';
try{
 dir=await mkdtemp('scripts/opportunity-push-fixture-');
 await writeFile(dir+'/index.html',html);
 await writeFile(dir+'/main.jsx',fixture);
 await writeFile(dir+'/worker-app.html',blank);
 await writeFile(dir+'/driver.html',blank);
 server=await createServer({configFile:false,envFile:false,plugins:[react()],esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:4179,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const wait=loc=>loc.waitFor({state:'visible',timeout:15000});
 const enable='Activer les alertes d’opportunités',disable='Désactiver les alertes d’opportunités';
 await page.goto(origin+'/'+dir+'/index.html');
 await wait(button(enable));assert.equal((await page.evaluate(()=>window.fixtureState())).permissionCalls,0);
 await button(enable).click();await wait(page.getByText('Alertes autorisées sur cet appareil.',{exact:true}));
 assert.deepEqual(await page.evaluate(()=>window.fixtureState()),{active:true,orders:true,permissionCalls:1,subscribeCalls:0,unsubscribeCalls:0});
 await button(disable).click();await wait(page.getByText('Alertes désactivées sur cet appareil.',{exact:true}));
 assert.deepEqual(await page.evaluate(()=>window.fixtureState()),{active:false,orders:true,permissionCalls:1,subscribeCalls:0,unsubscribeCalls:0});
 console.log('PASS: explicit opt-in and opt-out preserve existing order subscription');
 await page.evaluate(()=>window.fixtureDeny());await wait(button(enable));
 await button(enable).click();await wait(page.getByText('Autorisez les notifications dans les réglages du téléphone.',{exact:true}));
 assert.equal((await page.evaluate(()=>window.fixtureState())).subscribeCalls,0);
 await page.evaluate(()=>window.fixtureGrant());await button(enable).click();
 await wait(page.getByText('Alertes autorisées sur cet appareil.',{exact:true}));
 assert.equal((await page.evaluate(()=>window.fixtureState())).subscribeCalls,1);
 await page.evaluate(()=>window.fixtureDisable());await wait(button(disable));
 await button(disable).click();await wait(page.getByText('Le service n’est pas encore ouvert.',{exact:true}));
 assert.equal(await button(enable).count(),0);
 await page.evaluate(()=>window.fixtureForeign());await wait(page.getByText('Action non confirmée. Réessayez.',{exact:true}));
 assert.equal(await button(enable).count(),0);assert.deepEqual(errors,[]);
 console.log('PASS: denied permission, new device, closed pilot, and foreign identity');
 await ctx.close();

 // Real Chromium service worker, with simulated CDP delivery and no remote push provider.
 // The app page is closed; a blank instrumentation page remains to inspect notifications.
 const real=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'allow'});
 await real.grantPermissions(['notifications'],{origin});
 await real.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const driver=await real.newPage();await driver.goto(origin+'/'+dir+'/driver.html');
 const cdp=await real.newCDPSession(driver);
 let registrationId;
 cdp.on('ServiceWorker.workerRegistrationUpdated',event=>{for(const r of event.registrations)if(r.scopeURL===origin+'/'&&!r.isDeleted)registrationId=r.registrationId;});
 await cdp.send('ServiceWorker.enable');
 const app=await real.newPage();await app.goto(origin+'/'+dir+'/worker-app.html');
 await app.evaluate(async()=>{await navigator.serviceWorker.register('/service-worker.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;});
 for(let i=0;i<60&&!registrationId;i++)await new Promise(r=>setTimeout(r,250));
 assert.ok(registrationId,'browser must report real service worker registration');
 await app.close();assert.equal(real.pages().length,1);assert.ok(driver.url().endsWith('/driver.html'));
 await cdp.send('ServiceWorker.stopAllWorkers');
 const payload=buildOpportunityPush({id:'11111111-1111-4111-8111-111111111111',endpoint,p256dh:'A'.repeat(87),auth:'B'.repeat(22),language:'fr'}).notification;
 const tag=payload.tag;
 await cdp.send('ServiceWorker.deliverPushMessage',{origin,registrationId,data:JSON.stringify(payload)});
 // Capture the actual observed notification in the same polling operation.
 // Chromium's headless notification can be cleared before a second read.
 let notes=[];
 const end=Date.now()+15000;
 // Poll explicit serialized snapshots, not a Playwright truthiness handle.
 while(Date.now()<end){
  const snapshot=await driver.evaluate(async tag=>{
   const reg=await navigator.serviceWorker.getRegistration();
   if(!reg)return '[]';
   return JSON.stringify((await reg.getNotifications({tag})).filter(n=>n.tag===tag)
     .map(n=>({title:n.title,body:n.body,tag:n.tag,data:n.data})));
  },tag);
  notes=JSON.parse(snapshot);
  if(notes.length)break;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.equal(notes.length,1);assert.equal(notes[0].title,payload.title);assert.equal(notes[0].body,payload.body);assert.equal(notes[0].data.path||notes[0].data.url,'/dashboard/entreprise?tab=connect');
 console.log('PASS: actual worker displays simulated push after application page closed (not physical Android or network delivery)');
 await real.close();
}finally{
 await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true});
}
