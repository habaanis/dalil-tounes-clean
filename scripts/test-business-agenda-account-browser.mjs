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
import Account,{businessAgendaPilotScopeId} from '../../src/components/business-agenda/BusinessAgendaAccount';
const actor='11111111-1111-4111-8111-111111111111';
const day={open:true,from:'09:00',to:'18:00',breakFrom:'',breakTo:''};
const settings={enabled:true,duration:60,week:Array.from({length:7},()=>day)};
const startAt=new Date(Date.now()+3*86400000).toISOString(),endAt=new Date(Date.parse(startAt)+3600000).toISOString();
const rows=[],events=[];
let revision=0;
function event(row,kind,recipients){for(const recipient of recipients)events.push({appointmentId:row.id,revision:++revision,kind,recipient,createdAt:new Date().toISOString(),startAt:row.startAt});}
function notices(role,id){return events.filter(n=>n.recipient===role&&(!id||n.appointmentId===id)).map(({recipient,...n})=>({...n,currentStatus:rows.find(a=>a.id===n.appointmentId).status})).reverse();}
const getClient=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}},error:null}),getUser:async()=>({data:{user:{id:actor}},error:null})},functions:{invoke:async(_name,{body:b})=>{
 let data;const row=rows.find(a=>a.id===b.id),valid=row&&row.token===b.token;
 switch(b.op){
 case 'settings':data=settings;break;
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
createRoot(document.getElementById('root')).render(<Account ownerId={actor} scopeId={businessAgendaPilotScopeId} getClient={getClient}/>);
`;
try{
 dir=await mkdtemp('scripts/agenda-account-fixture-');
 await writeFile(dir+'/index.html','<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>');
 await writeFile(dir+'/main.jsx',fixture);
 server=await createServer({configFile:false,envFile:false,plugins:[react()],esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:4178,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
 await ctx.route('**/*',route=>{const r=route.request();if(new URL(r.url()).origin===app&&['GET','HEAD'].includes(r.method()))return route.continue();if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes++;return route.abort()});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const wait=loc=>loc.waitFor({state:'visible',timeout:15000});
 const inbox=page.getByRole('region',{name:'Notifications',exact:true});
 await page.goto(app+'/'+dir+'/index.html');await wait(inbox.getByText('Aucune notification de test.',{exact:true}));
 await button('Client test').click();assert.equal(await inbox.count(),0);pass('No customer inbox without a verified appointment');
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
 assert.deepEqual(errors,[]);assert.equal(writes,0);pass('No browser errors or external writes');
 console.log('Business Agenda private account browser: '+checks+' checks passed');
}finally{await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true})}
