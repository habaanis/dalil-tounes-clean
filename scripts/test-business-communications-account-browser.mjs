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
import Account,{BusinessCommunicationsAccountView as View,businessCommunicationsPilotEnabled,businessCommunicationsPersistenceEnabled} from '../../../src/components/business-communications/BusinessCommunicationsAccount';
const realOwner='fixture-owner',otherOwner='fixture-other';
const state={authCalls:0,queries:[],writes:0,opened:0,shares:0,agenda:0};
let actor=realOwner,anonymous=false,delay=0,mode='active',withdrawn=false;
let storageDenied=false,failSave=false,saveDelay=0,storedWrites=0,loads=0,manualAllowed=true,manualBadUrl=false,manualCalls=0,composerCalls=[];
const savedByScope=new Map();const campaignRows=new Map();
const repository=(key)=>{
 let data=savedByScope.get(key);
 if(!data){data={drafts:[],opportunities:[],history:[]};savedByScope.set(key,data)}
 const check=()=>{if(storageDenied)throw Error('denied')};
 const write=async(fn)=>{check();storedWrites++;if(saveDelay)await new Promise(r=>setTimeout(r,saveDelay));check();if(failSave)throw Error('unconfirmed');return fn()};
 const history=(kind,id,event,revision)=>data.history.unshift({id:crypto.randomUUID(),draft_id:kind==='draft'?id:null,opportunity_id:kind==='opportunity'?id:null,event,revision,occurred_at:new Date().toISOString()});
 const update=(kind,input)=>write(()=>{const row=data[kind==='draft'?'drafts':'opportunities'].find(x=>x.id===input.id);if(!row||row.revision!==input.revision)throw Error('reload-required');Object.assign(row,input.changes,{revision:row.revision+1});history(kind,row.id,kind+'-updated',row.revision);return {id:row.id,revision:row.revision}});
 return {load:async()=>{loads++;check();return structuredClone(data)},
 createDraft:input=>write(()=>{data.drafts.push({...input,reminderDate:input.reminderDate??null,reminderDone:false,revision:1,state:'draft',permission:'unverified',sent:false,deliveryVerified:false,incomplete:false});history('draft',input.id,'draft-created',1);return input.id}),
 createOpportunity:input=>write(()=>{data.opportunities.push({...input,reminderDate:input.reminderDate??null,reminderDone:false,revision:1});history('opportunity',input.id,'opportunity-created',1);return {id:input.id,revision:1}}),
 updateDraft:input=>update('draft',input),updateOpportunity:input=>update('opportunity',input)};
};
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
 const [owner,setOwner]=useState(realOwner),[scope,setScope]=useState('A'),[brand,setBrand]=useState('Dalil Tounes'),[language,setLanguage]=useState('fr'),[view,setView]=useState(false),[revision,setRevision]=useState(0),[sharing,setSharing]=useState(false),[persistent,setPersistent]=useState(false);
 const open=useCallback(()=>{state.opened++},[]);
 const loadPersistence=useCallback(async()=>repository(JSON.stringify([brand,owner,scope])),[brand,owner,scope]);
 const prepareManual=useCallback(async request=>{manualCalls++;const d=savedByScope.get(JSON.stringify([brand,owner,scope]))?.drafts.find(x=>x.id===request.draftId);if(!manualAllowed||!d||d.revision!==request.revision)return {status:'blocked'};if(request.operation==='inspect')return {status:'ready',draftId:d.id,revision:d.revision,channel:d.channel,title:d.title,body:d.body+'\\nLien de retrait fictif',receipt:'a'.repeat(64),sent:false,deliveryVerified:false};return {status:'composer-ready',channel:d.channel,url:typeof manualBadUrl==='string'?manualBadUrl:manualBadUrl?'https://foreign.example.test/':'mailto:recipient@fictional.test?subject=Test&body=Fictif',sent:false,deliveryVerified:false}},[brand,owner,scope]);
 const openComposer=useCallback(url=>{composerCalls.push(url)},[]);
 const campaignCommand=useCallback(async r=>{const key=JSON.stringify([brand,owner,scope]);let rows=campaignRows.get(key);if(!rows){rows=[];campaignRows.set(key,rows)}if(r.scopeId!==scope||actor!==owner)return {status:'blocked'};if(r.operation==='list')return {status:'ready',links:structuredClone(rows)};if(r.operation==='create'&&!withdrawn){const code='FixtureCode1',row={code,label:r.label,targetId:r.targetId,active:true,url:'https://lienora.fr/c/'+code,redirectCount:0};rows.push(row);return {status:'created',link:row}}if(r.operation==='revoke'){const row=rows.find(x=>x.code===r.code);if(row){row.active=false;row.url=null;return {status:'revoked',link:row}}}return {status:'blocked'}},[brand,owner,scope]);
 const loadShares=useCallback(async()=>{state.shares++;return withdrawn?[]:[{id:'showcase',kind:'showcase',title:'',target:'showcase',url:'https://lienora.fr/exemple-fictif'}]},[]);
 window.fixture={state,switchScope:()=>setScope('B'),setOwner,changeBrand:()=>setBrand('Lienora France'),setLanguage,show:()=>setView(true),hide:()=>setView(false),reset:()=>setRevision(v=>v+1),setMode:v=>{mode=v},setActor:v=>{actor=v},setAnonymous:v=>{anonymous=v},setDelay:v=>{delay=v},enableSharing:()=>setSharing(true),withdraw:()=>{withdrawn=true},enablePersistence:()=>setPersistent(true),setManualAllowed:v=>{manualAllowed=v},setManualBadUrl:v=>{manualBadUrl=v},manualStats:()=>({calls:manualCalls,opens:composerCalls.length}),denyStorage:v=>{storageDenied=v},failSave:v=>{failSave=v},saveDelay:v=>{saveDelay=v},getStorageStats:()=>({writes:storedWrites,loads}),enabled:businessCommunicationsPilotEnabled,persistenceEnabled:businessCommunicationsPersistenceEnabled};
 const props={brand,ownerId:owner,scopeId:scope,getClient,language,onOpenContacts:open,loadPersistence:persistent?loadPersistence:undefined,prepareManual:persistent?prepareManual:undefined,openComposer:persistent?openComposer:undefined,loadShares:sharing?loadShares:undefined,campaignCommand:sharing?campaignCommand:undefined,onOpenAgenda:sharing?()=>{state.agenda++}:undefined};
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
 const waitText=async(pattern)=>{await visible.getByText(pattern).filter({visible:true}).first().waitFor({state:'visible'})};
 const noSecret=async()=>assert.doesNotMatch(await visible.innerText(),/private@example\.test|NOTE_PRIVEE_FIXTURE|\+12025550100/);
 assert.equal(await page.evaluate(()=>window.fixture.enabled),false);assert.equal(await page.evaluate(()=>window.fixture.persistenceEnabled),false);assert.equal(await page.locator('#disabled').innerText(),'');assert.equal((await state()).authCalls,0);pass('pilot disabled by default, no data load');
 await api('show');await waitText('Contact fictif A');await noSecret();assert.match(await visible.innerText(),/En retard/);assert.doesNotMatch(await visible.innerText(),/Relance future/);pass('existing follow-up, no phone, email or note displayed');
 assert.equal(await visible.locator('a').count(),0);assert.equal(await visible.locator('a').count(),0);assert.equal(await visible.locator('[data-communications-workspace]').count(),1);pass('private view, no send links');
 await visible.getByRole('button',{name:'Mes contacts',exact:true}).click();assert.equal((await state()).opened,1);pass('return to existing contact book');
 const ws=visible.locator('[data-communications-workspace]');await ws.locator(':scope > summary').click();await ws.getByText('Préparer un brouillon',{exact:true}).click();
 await ws.locator('.bcc-workspace-section').nth(0).getByLabel('Contact',{exact:true}).selectOption('one');await ws.getByLabel('Modèle de message').selectOption('intro');await ws.getByRole('button',{name:'Enregistrer le brouillon temporaire'}).click();await ws.locator('.bcc-workspace-section').nth(0).locator('.bcc-workspace-item > strong').filter({hasText:/^Présentation commerciale$/}).waitFor();await ws.getByText('Aucun message envoyé',{exact:false}).first().waitFor();pass('individual draft without send permission');
 await ws.getByLabel('Destinataires envisagés').selectOption('prospect');await ws.getByLabel('Motif').selectOption('request');await ws.getByLabel('Titre du brouillon').fill('Groupe fictif');await ws.getByLabel('Texte du brouillon').fill('Exemple');assert.equal(await ws.getByRole('button',{name:'Enregistrer le brouillon temporaire'}).isDisabled(),true);await ws.getByLabel('Motif').selectOption('marketing');await ws.getByRole('button',{name:'Enregistrer le brouillon temporaire'}).click();await ws.locator('.bcc-workspace-section').nth(0).locator('.bcc-workspace-item > strong').filter({hasText:/^Groupe fictif$/}).waitFor();pass('group marketing draft only, no group request');
 const results=ws.locator('[data-communications-results]');await results.locator('summary').click();await results.getByText('Brouillons valides',{exact:true}).waitFor();assert.equal(await results.locator('.bcc-stats > div').filter({hasText:'Brouillons valides'}).locator('strong').innerText(),'2');assert.equal(await results.getByText('Non mesuré',{exact:true}).count(),3);pass('lot 15 results reflect drafts, not fabricated visits or sales');
 const schedule=ws.locator('[data-communications-schedule]');await schedule.locator('summary').click();const draftTask=schedule.locator('.bcc-workspace-item').filter({hasText:'Présentation commerciale'});await draftTask.getByLabel('Date de traitement').fill('2099-12-29');await draftTask.getByRole('button',{name:'Programmer la tâche'}).click();await draftTask.getByText(/2099-12-29/).waitFor();await draftTask.getByRole('button',{name:'Marquer le rappel traité'}).click();await draftTask.getByRole('button',{name:'Programmer la tâche'}).waitFor();await schedule.locator('summary').click();await results.locator('summary').click();pass('lot 15 schedule and completion of a manual draft task');
 await ws.getByText('Nouvelle opportunité',{exact:true}).click();const opp=ws.locator('.bcc-workspace-section').nth(1);await opp.getByLabel('Contact',{exact:true}).selectOption('one');await opp.getByLabel('Nom de l’opportunité').fill('Projet fictif');await opp.getByLabel('Rappel manuel (facultatif)').fill('2099-12-30');await opp.getByRole('button',{name:'Ajouter une opportunité temporaire'}).click();await opp.getByText('Projet fictif',{exact:true}).waitFor();await opp.getByLabel('Étape déclarée · Projet fictif').selectOption('negotiation');pass('opportunity and stage tracking');
 await ws.getByText('Mes rappels manuels',{exact:true}).click();const rem=ws.locator('[data-communications-reminders]');await rem.getByText('Projet fictif',{exact:true}).waitFor();await rem.getByLabel('Nouvelle date').fill('2099-12-31');await rem.getByRole('button',{name:'Reporter',exact:true}).click();await rem.getByText(/2099-12-31/).waitFor();await rem.getByRole('button',{name:'Marquer le rappel traité'}).click();await rem.getByText('Aucun élément pour le moment.').waitFor();pass('postpone and complete manual reminder');
 await ws.getByText('Historique de cette session',{exact:true}).click();const history=ws.locator('[data-communications-history]');await history.getByLabel('Filtrer l’historique').selectOption('two');await history.getByText('Aucun élément pour le moment.').waitFor();await history.getByLabel('Filtrer l’historique').selectOption('one');await history.getByText('Projet fictif',{exact:true}).first().waitFor();pass('history filters by contact');
 await api('setDelay',200);await api('switchScope');await waitText('Contact fictif B');assert.doesNotMatch(await visible.innerText(),/Contact fictif A|Projet fictif|Groupe fictif/);await ws.locator(':scope > summary').click();await ws.getByText('Historique de cette session',{exact:true}).click();await ws.locator('[data-communications-history]').getByText('Aucun élément pour le moment.').waitFor();pass('scope switch clears prior contacts and workspace');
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
 const campaigns=visible.locator('[data-campaign-panel]');await campaigns.getByLabel('Nom du lien commercial').fill('Campagne fictive');await campaigns.getByRole('button',{name:'Créer le lien commercial'}).click();await campaigns.locator('.bcc-campaign-row > strong').filter({hasText:/^Campagne fictive$/}).waitFor();assert.equal(await campaigns.getByLabel('Sélectionner le lien court',{exact:true}).inputValue(),'https://lienora.fr/c/FixtureCode1');assert.equal(await campaigns.locator('svg').count(),1);pass('campaign creation reloads short link and local QR');
 assert.equal(await campaigns.locator('[data-redirect-count]').innerText(),'Redirections générées : 0');pass('campaign displays confirmed zero redirects rather than fabricated visits');
 const downloadPromise=page.waitForEvent('download');await campaigns.getByRole('button',{name:'Télécharger le QR SVG'}).click();const downloaded=await downloadPromise;assert.equal(downloaded.suggestedFilename(),'QR-commercial-FixtureCode1.svg');assert.equal(await downloaded.failure(),null);pass('campaign QR SVG export');
 await campaigns.getByRole('button',{name:'Désactiver le lien',exact:true}).click();assert.equal(await campaigns.locator('svg').count(),1);await campaigns.getByRole('button',{name:'Confirmer la désactivation définitive'}).click();await campaigns.getByText('Désactivé',{exact:true}).waitFor();assert.equal(await campaigns.locator('svg').count(),0);assert.equal(await campaigns.getByLabel('Sélectionner le lien court',{exact:true}).count(),0);pass('explicit permanent deactivation removes QR and URL');
 await visible.getByRole('button',{name:'Inviter depuis Mon agenda'}).click();assert.equal((await state()).agenda,1);pass('agenda uses original navigation');
 await api('withdraw');await visible.getByRole('button',{name:'Vérifier et préparer le lien'}).click();await visible.getByRole('alert').waitFor();assert.equal(await visible.getByLabel('Lien public à partager').count(),0);pass('withdrawn publication removes prepared link');
 await api('hide');await visible.locator('[data-communications-workspace]').waitFor({state:'detached'});
 await api('enablePersistence');await api('show');
 const persistent=visible.locator('[data-communications-workspace][data-workspace-mode="persistent"]');
 await persistent.waitFor({state:'visible'});assert.equal(await visible.locator('[data-communications-workspace]').count(),1);
 await persistent.getByText('Mon suivi commercial',{exact:true}).click();await persistent.getByRole('button',{name:'Recharger le suivi'}).waitFor();
 await persistent.getByText('Préparer un brouillon',{exact:true}).click();
 const form=persistent.locator('.bcc-workspace-section').nth(0);
 await form.getByLabel('Contact',{exact:true}).selectOption('one');await form.getByLabel('Titre du brouillon').fill('Brouillon conserve');await form.getByLabel('Texte du brouillon').fill('Texte fictif conserve');
 await form.getByRole('button',{name:'Enregistrer le brouillon',exact:true}).click();await form.locator('.bcc-workspace-item > strong').filter({hasText:/^Brouillon conserve$/}).waitFor();await persistent.getByText('Sauvegarde confirmée.',{exact:true}).waitFor();pass('persistent mode confirms write only after reload');
 const manual=form.locator('.bcc-manual-panel');const inspect=manual.getByRole('button',{name:'Vérifier et préparer le message'});await inspect.click();await manual.getByText('Aperçu du message avec désabonnement',{exact:true}).waitFor();const launch=manual.getByRole('button',{name:'Ouvrir mon e-mail',exact:true});assert.equal(await launch.isDisabled(),true);assert.equal((await api('manualStats')).opens,0);pass('manual composer requires separate explicit acknowledgment');
 await manual.getByRole('checkbox').check();await api('setManualAllowed',false);await launch.click();await manual.getByRole('alert').waitFor();assert.equal((await api('manualStats')).opens,0);pass('revocation after preview prevents composer');
 await api('setManualAllowed',true);await inspect.click();await manual.getByRole('checkbox').check();await api('setManualBadUrl',true);await launch.click();await manual.getByRole('alert').waitFor();assert.equal((await api('manualStats')).opens,0);pass('unexpected composer URL is blocked');
 for(const malicious of ['mailto:recipient%00@fictional.test?subject=Test&body=Fictif','mailto:recipient@fictional.test?subject=Test%0D%0ABcc%3Aother%40fictional.test&body=Fictif']){
  await api('setManualBadUrl',malicious);await inspect.click();await manual.getByRole('checkbox').check();await launch.click();await manual.getByRole('alert').waitFor();assert.equal((await api('manualStats')).opens,0);pass('encoded control characters in composer rejected');
 }
 await api('setManualBadUrl',false);await inspect.click();await manual.getByRole('checkbox').check();await launch.click();await manual.getByText('Ouverture de la messagerie demandée. Aucun envoi confirmé.',{exact:true}).waitFor();assert.equal((await api('manualStats')).opens,1);pass('manual handoff requests composer without claiming send');
 await persistent.getByText('Nouvelle opportunité',{exact:true}).click();const savedOpp=persistent.locator('.bcc-workspace-section').nth(1);
 await savedOpp.getByLabel('Contact',{exact:true}).selectOption('one');await savedOpp.getByLabel('Nom de l’opportunité').fill('Projet conserve');await savedOpp.getByLabel('Rappel manuel (facultatif)').fill('2099-12-30');await savedOpp.getByRole('button',{name:'Ajouter une opportunité',exact:true}).click();await savedOpp.getByLabel('Étape déclarée · Projet conserve').selectOption('negotiation');await persistent.getByText('Sauvegarde confirmée.',{exact:true}).waitFor();pass('persistent opportunity update');
 await api('hide');await persistent.waitFor({state:'detached'});await api('show');await persistent.waitFor({state:'visible'});assert.equal(await visible.locator('[data-communications-workspace]').count(),1);await persistent.getByText('Mon suivi commercial',{exact:true}).click();await persistent.getByText('Préparer un brouillon',{exact:true}).click();await form.locator('.bcc-workspace-item > strong').filter({hasText:/^Brouillon conserve$/}).waitFor();
 await persistent.getByText('Nouvelle opportunité',{exact:true}).click();assert.equal(await savedOpp.getByLabel('Étape déclarée · Projet conserve').inputValue(),'negotiation');
 await persistent.getByText('Historique commercial',{exact:true}).click();await persistent.getByText('Opportunité modifiée',{exact:false}).first().waitFor();pass('close and reopen restores drafts opportunities and server history');
 await persistent.getByText('Mes rappels manuels',{exact:true}).click();const savedRem=persistent.locator('[data-communications-reminders]');
 await savedRem.getByLabel('Nouvelle date').fill('2099-12-31');await savedRem.getByRole('button',{name:'Reporter',exact:true}).click();await savedRem.getByText(/2099-12-31/).waitFor();await savedRem.getByRole('button',{name:'Marquer le rappel traité'}).click();await savedRem.getByText('Aucun élément pour le moment.').waitFor();pass('persistent reminder postpone and complete');
 await api('failSave',true);await form.getByLabel('Contact',{exact:true}).selectOption('one');await form.getByLabel('Titre du brouillon').fill('Sauvegarde incertaine');await form.getByLabel('Texte du brouillon').fill('Fictif');await form.getByRole('button',{name:'Enregistrer le brouillon',exact:true}).click();await persistent.getByRole('alert').waitFor();assert.equal(await persistent.getByText('Sauvegarde confirmée.',{exact:true}).count(),0);assert.equal(await persistent.locator('.bcc-workspace-section').count(),0);pass('failed save clears stale view and never claims success');
 await api('failSave',false);await persistent.getByRole('button',{name:'Recharger le suivi'}).click();await persistent.getByText('Préparer un brouillon',{exact:true}).click();await form.locator('.bcc-workspace-item > strong').filter({hasText:/^Brouillon conserve$/}).waitFor();assert.equal(await form.locator('.bcc-workspace-item > strong').filter({hasText:/^Sauvegarde incertaine$/}).count(),0);pass('explicit reload recovers confirmed data');
 await api('denyStorage',true);await persistent.getByRole('button',{name:'Recharger le suivi'}).click();await persistent.getByRole('alert').waitFor();assert.equal(await persistent.locator('.bcc-workspace-section').count(),0);assert.equal(await persistent.getByText('Enregistrer le brouillon temporaire',{exact:true}).count(),0);pass('denied storage never falls back to temporary mode');
 await api('denyStorage',false);await persistent.getByRole('button',{name:'Recharger le suivi'}).click();await persistent.getByText('Préparer un brouillon',{exact:true}).waitFor();
 await api('setOwner','fixture-other');await persistent.waitFor({state:'detached'});await waitText('Impossible de vérifier les relances.');assert.equal(await persistent.count(),0);assert.doesNotMatch(await visible.innerText(),/Brouillon conserve|Projet conserve/);pass('lost identity removes stored workspace');
 await noSecret();assert.equal((await state()).writes,0);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);pass('no writes to contact store, external requests or JS errors');
 console.log(checks+' account browser assertions passed');
 await ctx.close();
}finally{await browser?.close();await server?.close();await rm(dir,{recursive:true,force:true})}
