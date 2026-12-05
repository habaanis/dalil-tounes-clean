import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
const root=process.cwd();
const dir=await mkdtemp(resolve(root,'docs/business-communications/.account-test-'));
let browser,server,checks=0;
const pass=label=>{checks++;console.log('PASS '+label)};
const fixture=String.raw`
import React,{useState,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import Account,{BusinessCommunicationsAccountView as View,businessCommunicationsPilotEnabled} from '../../../src/components/business-communications/BusinessCommunicationsAccount';
const realOwner='fixture-owner',otherOwner='fixture-other';
const state={authCalls:0,queries:[],writes:0,opened:0,shares:0,agenda:0};
let actor=realOwner,anonymous=false,delay=0,mode='active',withdrawn=false;
const getClient=async()=>({
 auth:{getUser:async()=>{state.authCalls++;return {data:{user:{id:actor,is_anonymous:anonymous}},error:null}}},
 from(table){
   let scope='',cursor='';
   const q={select(){return q},eq(k,v){if(k!=='scope_id')throw Error('unexpected filter');scope=v;return q},order(){return q},limit(){return q},gt(k,v){cursor=v;return q},
   async maybeSingle(){state.queries.push([table,scope]);return {data:mode==='denied'?null:{enabled:mode!=='paused'},error:mode==='error'?{code:'42501'}:null}},
   then(resolve,reject){
     const result=async()=>{state.queries.push([table,scope]);if(delay)await new Promise(r=>setTimeout(r,delay));const data=table.endsWith('_contacts')&&!cursor?[{id:'one',name:scope==='A'?'Contact fictif A':'Contact fictif B',company:'Entreprise exemple',phone:'+12025550100',email:'private@example.test',kind:'prospect',note:'NOTE_PRIVEE_FIXTURE',follow_up:'2026-01-01'},{id:'two',name:'Relance future',company:'',phone:'',email:'',kind:'client',note:'',follow_up:'2099-12-30'}]:[];return {data,error:null}};
     return result().then(resolve,reject);
   },insert(){state.writes++;throw Error('write forbidden')},update(){state.writes++;throw Error('write forbidden')},delete(){state.writes++;throw Error('write forbidden')}};
   return q;
 }
});
function Fixture(){
 const [owner,setOwner]=useState(realOwner),[scope,setScope]=useState('A'),[brand,setBrand]=useState('Dalil Tounes'),[language,setLanguage]=useState('fr'),[view,setView]=useState(false),[revision,setRevision]=useState(0),[sharing,setSharing]=useState(false);
 const open=useCallback(()=>{state.opened++},[]);
 const loadShares=useCallback(async()=>{state.shares++;return withdrawn?[]:[{id:'showcase',kind:'showcase',title:'',target:'showcase',url:'https://lienora.fr/exemple-fictif'}]},[]);
 window.fixture={state,switchScope:()=>setScope('B'),setOwner,changeBrand:()=>setBrand('Lienora France'),setLanguage,show:()=>setView(true),hide:()=>setView(false),reset:()=>setRevision(v=>v+1),setMode:v=>{mode=v},setActor:v=>{actor=v},setAnonymous:v=>{anonymous=v},setDelay:v=>{delay=v},enableSharing:()=>setSharing(true),withdraw:()=>{withdrawn=true},enabled:businessCommunicationsPilotEnabled};
 const props={brand,ownerId:owner,scopeId:scope,getClient,language,onOpenContacts:open,loadShares:sharing?loadShares:undefined,onOpenAgenda:sharing?()=>{state.agenda++}:undefined};
 return <main><div id="disabled"><Account {...props}/></div><div id="fixture">{view&&<View key={revision} {...props}/>}</div></main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
`;
try{
 await writeFile(resolve(dir,'index.html'),'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:12px"><div id="root"></div><script type="module" src="./fixture.tsx"></script></body></html>');
 await writeFile(resolve(dir,'fixture.tsx'),fixture);
 server=await createServer({root,configFile:false,plugins:[react()],server:{host:'127.0.0.1',port:4179,strictPort:true,hmr:false}});
 await server.listen();
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 const url=origin+'/'+relative(root,dir).split('\\').join('/')+'/index.html';
 browser=await chromium.launch({headless:true,executablePath:process.env.BS_CHROME||undefined,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),external=[],errors=[];
 await ctx.route('**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.continue();external.push(route.request().url());return route.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url);await page.waitForFunction(()=>!!window.fixture);
 const api=async(fn,arg)=>page.evaluate(([f,a])=>window.fixture[f](a),[fn,arg]);
 const visible=page.locator('#fixture'),state=()=>page.evaluate(()=>window.fixture.state);
 const waitText=async(pattern)=>{await visible.getByText(pattern).first().waitFor({state:'visible'})};
 const noSecret=async()=>assert.doesNotMatch(await visible.innerText(),/private@example\.test|NOTE_PRIVEE_FIXTURE|\+12025550100/);
 assert.equal(await page.evaluate(()=>window.fixture.enabled),false);assert.equal(await page.locator('#disabled').innerText(),'');assert.equal((await state()).authCalls,0);pass('pilot disabled by default, no data load');
 await api('show');await waitText('Contact fictif A');await noSecret();assert.match(await visible.innerText(),/En retard/);assert.doesNotMatch(await visible.innerText(),/Relance future/);pass('existing follow-up, no phone, email or note displayed');
 assert.equal(await visible.locator('a').count(),0);assert.equal(await visible.getByRole('button').count(),2);pass('read-only view, no send links');
 await visible.getByRole('button',{name:'Mes contacts',exact:true}).click();assert.equal((await state()).opened,1);pass('return to existing contact book');
 await api('setDelay',200);await api('switchScope');await waitText('Contact fictif B');assert.doesNotMatch(await visible.innerText(),/Contact fictif A/);pass('scope switch clears prior contacts');
 await api('setOwner','fixture-other');await waitText('Impossible de vérifier les relances.');assert.doesNotMatch(await visible.innerText(),/Contact fictif [AB]/);pass('wrong actor cannot read contacts');
 await api('setOwner','fixture-owner');await waitText('Contact fictif B');
 await api('setAnonymous',true);await visible.getByRole('button',{name:'Actualiser'}).click();await waitText('Impossible de vérifier les relances.');assert.doesNotMatch(await visible.innerText(),/Contact fictif [AB]/);pass('anonymous actor denied');
 await api('setAnonymous',false);await api('setMode','paused');await visible.getByRole('button',{name:'Actualiser'}).click();await waitText('Ce pilote est suspendu.');assert.doesNotMatch(await visible.innerText(),/Contact fictif [AB]/);pass('paused pilot no contact details');
 await api('setMode','denied');await visible.getByRole('button',{name:'Actualiser'}).click();await waitText('Accès indisponible ou non autorisé.');pass('unavailable pilot');
 await api('setMode','active');await api('setDelay',0);await api('changeBrand');await waitText('Contact fictif B');assert.ok((await state()).queries.some(([table])=>table.startsWith('lienora_')));pass('France uses its own contact store');
 await api('setLanguage','en');await waitText('My sales day');assert.equal(await visible.locator('section').getAttribute('dir'),'ltr');pass('English view');
 await api('setLanguage','ar');await waitText('يومي التجاري');assert.equal(await visible.locator('section').getAttribute('dir'),'rtl');
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}pass('Arabic and responsive widths');
 await api('setLanguage','fr');await api('enableSharing');await waitText('Contenus à partager');assert.equal((await state()).shares,0);pass('publication read only on explicit action');
 await visible.getByRole('button',{name:'Afficher les contenus publiés'}).click();await visible.getByLabel('Contenu',{exact:true}).selectOption('showcase');await visible.getByRole('button',{name:'Vérifier et préparer le lien'}).click();await visible.getByLabel('Lien public à partager').waitFor();assert.equal(await visible.getByLabel('Lien public à partager').inputValue(),'https://lienora.fr/exemple-fictif');assert.equal((await state()).shares,2);pass('public link revalidated before preparation');
 await visible.getByRole('button',{name:'Inviter depuis Mon agenda'}).click();assert.equal((await state()).agenda,1);pass('agenda uses original navigation');
 await api('withdraw');await visible.getByRole('button',{name:'Vérifier et préparer le lien'}).click();await visible.getByRole('alert').waitFor();assert.equal(await visible.getByLabel('Lien public à partager').count(),0);pass('withdrawn publication removes prepared link');
 await noSecret();assert.equal((await state()).writes,0);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);pass('no writes, external requests or JS errors');
 console.log(checks+' account browser assertions passed');
 await ctx.close();
}finally{await browser?.close();await server?.close();await rm(dir,{recursive:true,force:true})}
