import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
const app='http://127.0.0.1:4178';
let server,browser,dir,checks=0,writes=0;
const pass=label=>{checks++;console.log('PASS '+label)};
const fixture=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import Account,{BusinessAgendaAccessStatus,businessAgendaPilotScopeId,useBusinessAgendaPilotAccess} from '../../src/components/business-agenda/BusinessAgendaAccount';
const actor='11111111-1111-4111-8111-111111111111';
const day={open:true,from:'09:00',to:'18:00',breakFrom:'',breakTo:''};
const fixtureMode=new URLSearchParams(location.search).get('mode')??'test';
const settings={enabled:true,duration:60,week:Array.from({length:7},()=>({...day})),live:fixtureMode==='live'};
const ops=[];window.agendaFixtureOps=()=>ops.slice();
const startAt=new Date(Date.now()+3*86400000).toISOString(),endAt=new Date(Date.parse(startAt)+3600000).toISOString();
const rows=[],events=[];
let statusChecks=0;
let agendaSubscribed=fixtureMode!=='test',orderSubscribed=true,permissionCalls=0,subscribeCalls=0,unsubscribeCalls=0,hasSubscription=true,grantPermission=true;
const fixtureEndpoint='https://fcm.googleapis.com/fcm/send/fixture-ui';
const key=new Uint8Array(65);key[0]=4;
const encoded=btoa(String.fromCharCode(...key)).replace(/=/g,'');
const sub={endpoint:fixtureEndpoint,options:{applicationServerKey:key.buffer},toJSON:()=>({endpoint:fixtureEndpoint,keys:{p256dh:'A'.repeat(87),auth:'B'.repeat(22)}}),unsubscribe:async()=>{unsubscribeCalls++;orderSubscribed=false;return true;}};
Object.defineProperty(window,'PushManager',{configurable:true,value:function(){}});
Object.defineProperty(window,'Notification',{configurable:true,value:{permission:'default',requestPermission:async()=>{permissionCalls++;return grantPermission?'granted':'denied';}}});
Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{getRegistration:async()=>({active:{},pushManager:{getSubscription:async()=>hasSubscription?sub:null,subscribe:async()=>{subscribeCalls++;hasSubscription=true;return sub;}}})}});
window.agendaFixtureDevice=()=>({agendaSubscribed,orderSubscribed,permissionCalls,subscribeCalls,unsubscribeCalls});
window.agendaFixtureNewDevice=()=>{hasSubscription=false;orderSubscribed=false;grantPermission=false;};
window.agendaFixtureGrant=()=>{grantPermission=true;};
let revision=0;
function event(row,kind,recipients){for(const recipient of recipients)events.push({appointmentId:row.id,revision:++revision,kind,recipient,createdAt:new Date().toISOString(),startAt:row.startAt});}
if(fixtureMode!=='test'){const r={id:'11111111-2222-4333-8444-555555555555',subject:fixtureMode==='live'?'Rendez-vous réel simulé':'DEMANDE FICTIVE À MASQUER',startAt,endAt,status:fixtureMode==='live'?'requested':'refused',deadline:null,urgent:false};rows.push(r);event(r,fixtureMode==='live'?'requested':'refused',['professional']);}
function notices(role,id){return events.filter(n=>n.recipient===role&&(!id||n.appointmentId===id)).map(({recipient,...n})=>({...n,currentStatus:rows.find(a=>a.id===n.appointmentId).status})).reverse();}
const getClient=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}},error:null}),getUser:async()=>({data:{user:{id:actor}},error:null})},functions:{invoke:async(_name,{body:b})=>{
 ops.push(b.op);let data;const row=rows.find(a=>a.id===b.id),valid=row&&row.token===b.token;
 switch(b.op){
 case 'status':statusChecks++;if(statusChecks===1&&fixtureMode==='test')return {error:'temporary network failure'};data={available:true};break;
 case 'push_config':data={enabled:true,publicKey:encoded};break;
 case 'push_status':data={subscribed:agendaSubscribed};break;
 case 'push_subscribe':if(b.endpoint!==fixtureEndpoint||b.p256dh.length!==87||b.auth.length!==22)return {error:'invalid'};agendaSubscribed=true;data={subscribed:true};break;
 case 'push_unsubscribe':if(b.endpoint!==fixtureEndpoint)return {error:'invalid'};agendaSubscribed=false;data={subscribed:false};break;
 case 'settings':data=settings;break;
 case 'configure':data={...settings,enabled:b.enabled,duration:b.duration,week:b.week};break;
 case 'guest_invites':data=[];break;
 case 'list':data=rows.map(({token,...r})=>r);break;
 case 'slots':data=[{startAt,endAt,time:'10:00'}];break;
 case 'owner_notices':data=notices('professional');break;
 case 'customer_notices':if(!valid)return {error:'denied'};data=notices('customer',row.id);break;
 case 'create':{const r={id:b.id,token:b.token,subject:'TEST',startAt,endAt,status:'requested',deadline:null,urgent:false};rows.push(r);event(r,'requested',['professional']);data={id:r.id};break;}
 case 'owner_action':row.status='offered';event(row,'offered',['customer']);data={status:row.status};break;
 case 'customer_read':if(!valid)return {error:'denied'};data={reservation_id:row.id,subject:row.subject,starts_at:row.startAt,ends_at:row.endAt,status:row.status,deadline:null};break;
 case 'customer_action':if(!valid)return {error:'denied'};row.status='confirmed';event(row,'confirmed',['customer','professional']);data={status:row.status};break;
 default:return {error:'invalid'};
 }
 return {data:{data},error:null};
}}});
window.addFixtureReminder=()=>{const r=rows[0];event(r,'reminder_2h',['customer','professional']);};
function GateFixture(){
 const [scope,setScope]=React.useState(businessAgendaPilotScopeId);
 const [owner,setOwner]=React.useState(actor);
 const access=useBusinessAgendaPilotAccess(owner,scope,getClient);
 return <><button onClick={()=>setScope('different-scope')}>Autre établissement</button><button onClick={()=>setOwner('33333333-3333-4333-8333-333333333333')}>Autre compte</button><button onClick={()=>{setScope(businessAgendaPilotScopeId);setOwner(actor);}}>Retour pilote</button>{access.eligible&&<nav aria-label="Rubriques professionnelles"><button>Mon agenda</button></nav>}{access.eligible&&(access.available?<Account key={owner+':'+scope} ownerId={owner} scopeId={scope} getClient={getClient} {...(fixtureMode==='test'?{showTestControls:true}:{})}/>:<BusinessAgendaAccessStatus checking={access.checking} retry={access.retry} language="fr"/>)}</>;
}
createRoot(document.getElementById('root')).render(<GateFixture/>);
`;
try{
 dir=await mkdtemp('scripts/agenda-account-fixture-');
 await writeFile(dir+'/index.html','<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>');
 await writeFile(dir+'/main.jsx',fixture);
 server=await createServer({configFile:false,envFile:false,define:{'import.meta.env.VITE_BUSINESS_AGENDA_PILOT':JSON.stringify('true')},plugins:[react()],esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:4178,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
 await ctx.route('**/*',route=>{const r=route.request();if(new URL(r.url()).origin===app&&['GET','HEAD'].includes(r.method()))return route.continue();if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes++;return route.abort()});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const wait=loc=>loc.waitFor({state:'visible',timeout:15000});
 const inbox=page.getByRole('region',{name:'Notifications',exact:true});
 await page.goto(app+'/'+dir+'/index.html');
 await wait(button('Mon agenda'));await wait(button('Réessayer mon agenda'));
 assert.equal(await inbox.count(),0);pass('Identified pilot keeps the menu when the access check fails, with no agenda data');
 await button('Réessayer mon agenda').click();await wait(inbox.getByText('Aucune notification de test.',{exact:true}));pass('Retry restores access after server confirmation');
 const alerts=page.getByRole('region',{name:'Alertes de rendez-vous',exact:true});
 await wait(button('Activer les alertes de rendez-vous'));
 assert.equal((await page.evaluate(()=>window.agendaFixtureDevice())).permissionCalls,0);pass('No permission prompt before opt-in');
 await button('Activer les alertes de rendez-vous').click();await wait(alerts.getByText('Alertes autorisées sur cet appareil.',{exact:true}));
 assert.deepEqual(await page.evaluate(()=>window.agendaFixtureDevice()),{agendaSubscribed:true,orderSubscribed:true,permissionCalls:1,subscribeCalls:0,unsubscribeCalls:0});pass('Explicit opt-in reuses browser registration, not order consent');
 await button('Désactiver les alertes de rendez-vous').click();await wait(alerts.getByText('Alertes désactivées sur cet appareil.',{exact:true}));
 assert.deepEqual(await page.evaluate(()=>window.agendaFixtureDevice()),{agendaSubscribed:false,orderSubscribed:true,permissionCalls:1,subscribeCalls:0,unsubscribeCalls:0});pass('Opt-out preserves order alerts and browser subscription');
 await button('Client test').click();assert.equal(await inbox.count(),0);pass('No customer inbox without a verified appointment');
 assert.equal(await alerts.count(),0);pass('No professional alert controls in customer view');
 await button('Voir les créneaux').click();await page.getByLabel('Choisir un créneau',{exact:true}).selectOption({label:'10:00'});
 await button('Créer une demande fictive').click();await wait(inbox.getByText('Aucune notification de test.',{exact:true}));
 const code=await page.getByLabel('Code de suivi privé',{exact:true}).inputValue();assert.ok(code.length>64);
 await button('Professionnel').click();await wait(inbox.getByText('Nouvelle demande de rendez-vous',{exact:true}));pass('Owner sees new request');
 await button('Accepter').click();await button('Client test').click();await button('Retrouver mon rendez-vous').click();
 await wait(inbox.getByText('Rendez-vous accepté, à confirmer',{exact:true}));assert.equal(await inbox.getByText('Nouvelle demande de rendez-vous',{exact:true}).count(),0);pass('Customer sees acceptance without owner-only notices');
 await button('Confirmer').click();await wait(inbox.getByText('Rendez-vous confirmé',{exact:true}));
 await page.evaluate(()=>window.addFixtureReminder());await button('Actualiser les notifications').click();await wait(inbox.getByText('Rappel : rendez-vous dans moins de 2 h',{exact:true}));
 assert.equal(await inbox.getByText('Rendez-vous confirmé',{exact:true}).count(),1);pass('Reminder displayed without a duplicate confirmation');
 await page.getByLabel('Code de suivi privé',{exact:true}).fill('invalid');assert.equal(await inbox.count(),0);pass('Changing tracking code clears prior customer inbox');
 await page.getByLabel('Code de suivi privé',{exact:true}).fill(code);await button('Retrouver mon rendez-vous').click();await wait(inbox.getByText('Rendez-vous confirmé',{exact:true}));
 await button('Professionnel').click();await wait(inbox.getByText('Rendez-vous confirmé',{exact:true}));pass('Owner also sees confirmation');
 await button('Client test').click();await page.evaluate(()=>window.agendaFixtureNewDevice());
 await button('Professionnel').click();await wait(button('Activer les alertes de rendez-vous'));
 await button('Activer les alertes de rendez-vous').click();await wait(alerts.getByText('Autorisez les notifications dans les réglages du téléphone.',{exact:true}));
 assert.equal((await page.evaluate(()=>window.agendaFixtureDevice())).subscribeCalls,0);pass('Denied permission never subscribes');
 await page.evaluate(()=>window.agendaFixtureGrant());
 await button('Activer les alertes de rendez-vous').click();await wait(alerts.getByText('Alertes autorisées sur cet appareil.',{exact:true}));
 assert.deepEqual(await page.evaluate(()=>window.agendaFixtureDevice()),{agendaSubscribed:true,orderSubscribed:false,permissionCalls:3,subscribeCalls:1,unsubscribeCalls:0});pass('New device may register independently without order alerts');
 await button('Désactiver les alertes de rendez-vous').click();await wait(alerts.getByText('Alertes désactivées sur cet appareil.',{exact:true}));
 await button('Autre établissement').click();await page.getByRole('navigation',{name:'Rubriques professionnelles'}).waitFor({state:'detached'});
 assert.equal(await inbox.count(),0);pass('Other business has no agenda menu or data');
 await button('Retour pilote').click();await wait(inbox.getByText('Rendez-vous confirmé',{exact:true}));
 await button('Autre compte').click();await wait(button('Réessayer mon agenda'));assert.equal(await inbox.count(),0);pass('Session change never exposes the prior agenda');
 // Exercise the default production interface separately with a closed server state and old fictitious history.
 for(const viewport of [{width:360,height:640},{width:1280,height:800}]){
  await page.setViewportSize(viewport);
  await page.goto(app+'/'+dir+'/index.html?mode=closed');
  await wait(page.getByText('Aucun rendez-vous actuellement.',{exact:true}));
  await wait(alerts.getByText('Alertes autorisées sur cet appareil.',{exact:true}));
  await wait(page.getByText('Les demandes de rendez-vous ne sont pas encore ouvertes. Vous pouvez préparer vos disponibilités et vos alertes.',{exact:true}));
  await wait(page.getByRole('heading',{name:'Demandes de rendez-vous',exact:true}));
  assert.equal(await inbox.count(),0);
  for(const label of ['Client test','Professionnel','Créer une demande fictive','Demandes de test','Autoriser les demandes de test','DEMANDE FICTIVE À MASQUER','Demande refusée','Alertes de test uniquement']){
   assert.equal(await page.getByText(label,{exact:false}).count(),0,'hidden from default interface: '+label);
  }
  await page.getByText('Mes disponibilités',{exact:true}).click();
  await wait(page.getByRole('button',{name:'Enregistrer',exact:true}));
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click();
  await wait(page.getByText('Paramètres enregistrés.',{exact:true}));
  await button('Actualiser').click();
  await wait(page.getByText('Aucun rendez-vous actuellement.',{exact:true}));
  const calls=await page.evaluate(()=>window.agendaFixtureOps());
  for(const op of ['list','owner_notices','create','guest_invite','guest_invites','push_subscribe','push_unsubscribe'])assert.ok(!calls.includes(op),'closed default must not call '+op);
  assert.equal((await page.evaluate(()=>window.agendaFixtureDevice())).agendaSubscribed,true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 pass('Closed default account: no legacy test panels, rows or notices fetched, settings saved and alerts retained; mobile and desktop');
 await page.goto(app+'/'+dir+'/index.html?mode=live');
 await wait(page.getByText('Rendez-vous réel simulé',{exact:true}));
 await wait(inbox.getByText('Nouvelle demande de rendez-vous',{exact:true}));
 assert.equal(await button('Client test').count(),0);
 await wait(button('Accepter'));
 assert.equal(await page.getByText('Les demandes de rendez-vous ne sont pas encore ouvertes.',{exact:false}).count(),0);
 const liveCalls=await page.evaluate(()=>window.agendaFixtureOps());
 assert.ok(liveCalls.includes('list')&&liveCalls.includes('owner_notices')&&liveCalls.includes('guest_invites'));
 assert.ok(!liveCalls.includes('create')&&!liveCalls.includes('guest_invite'));
 pass('Live server state retains actual appointments, owner notices and private invitation controls, without test controls');
 assert.deepEqual(errors,[]);assert.equal(writes,0);pass('No browser errors or external writes');
 console.log('Business Agenda private account browser: '+checks+' checks passed');
}finally{await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true})}
