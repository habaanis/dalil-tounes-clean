// Real loopback HTTP, real fixture Auth/SQL. No external push provider or live deployment.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID,randomBytes} from 'node:crypto';
import {destinationKey} from '../docs/business-communications/recette-autorisations/server/individualPreparation.mjs';
import {consentTokenHash} from '../docs/business-communications/recette-autorisations/server/consentLifecycle.mjs';
import {createPilotRuntime} from '../docs/business-communications/recette-autorisations/server/pilotRuntime.mjs';
import {createReminderBatch} from '../docs/business-communications/recette-rappels/server/reminderBatch.mjs';
import {createHostedReminderHandler,createHostedReminderQuery} from '../docs/business-communications/recette-rappels/server/hostedReminderGateway.mjs';
import {createPilotSqlQueries} from '../docs/business-communications/recette-autorisations/server/pilotSqlAdapter.mjs';
import {createCommunicationsPilotClient} from '../src/lib/businessCommunicationsPilotClient.mjs';
import {readOrderResults} from '../src/lib/businessCommunicationsOrderResults.mjs';
import {readReminderPermission,saveReminderPermission} from '../src/lib/businessCommunicationsReminderClient.mjs';
export async function runPilotRuntime({brand,scope,otherScope,owner,other,gate,sql,serviceClient,anonClient}){
 const dt=brand==='Dalil Tounes',prefix=dt?'dalil':'lienora',schema=prefix+'_communications_internal',registrar=prefix+'_reminder_registrar',agenda=dt?'business_agenda_private':'lienora_agenda_private',scopeColumn=dt?'entreprise_id':'profile_id',origin=dt?'https://dalil-tounes.com':'https://lienora.fr',browser='http://127.0.0.1:3210';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const call=(role,name,args)=>{
  assert.match(name,/^[a-z_]+$/);
  const out=sql('set role '+role+'; select '+schema+'.'+name+'('+args.map(lit).join(',')+');').split('\n').at(-1);
  if(!out)return null;if(out==='t'||out==='f')return out==='t';
  if(out.startsWith('{')||out.startsWith('['))return JSON.parse(out);return out;
 };
 // Fixture pool bridge: execute the exact parameterized statement via PostgreSQL PREPARE/EXECUTE.
 // No production driver dependency, credentials or shell construction from a browser.
 const pool=role=>({connect:async()=>({query:async(statement,values)=>{
  if(['begin','commit','rollback',"set local statement_timeout = '5000ms'"].includes(statement))return {rows:[]};
  if(statement==='select current_user::text as role, current_database() as database')return {rows:[JSON.parse(sql("set role "+role+"; select json_build_object('role',current_user,'database',current_database());").split('\n').at(-1))]};
  assert.match(statement,new RegExp('^select '+schema+'\\.[a-z_]+\\(\\$1::'));
  assert.ok(Array.isArray(values));
  const args=values.map(lit).join(',');
  const out=sql('set role '+role+'; prepare communications_pilot_fixture as '+statement+'; execute communications_pilot_fixture('+args+');').split('\n').at(-1);
  const value=!out?null:out==='t'||out==='f'?out==='t':out.startsWith('{')||out.startsWith('[')?JSON.parse(out):out;
  return {rows:[{value}]};
 },release:()=>{}})});
 const servicePool=pool('service_role'),registrarPool=pool(registrar);
 const queriesFor=sc=>createPilotSqlQueries({brand,scopeId:sc,database:'communications_auth_test',servicePool,registrarPool});
 let queries=queriesFor(otherScope);
 const service=(name,args)=>queries.queryService(name,args),register=(name,args)=>queries.queryRegistrar(name,args);
 let n=0,sends=0,rotateOnRead=false;
 const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const options={brand,scopeId:otherScope,apiOrigin:origin,origins:[browser],verifySession:gate,queryService:service,queryRegistrar:register,allowLoopback:true};
 const disabled=createPilotRuntime(options);
 ok((await disabled.handle(new Request(origin+'/api/communications/results',{method:'POST',headers:{Origin:browser}}))).status===503&&(await disabled.runReminders()).selected===0,'composed runtime defaults disabled');
 await assert.rejects(()=>service('set_reminder_optin',[]));await assert.rejects(()=>register('read_boutique_results',[]));ok(true,'fixed SQL adapter rejects cross-role operations');
 await assert.rejects(()=>service('pilot_campaign_find',[scope,'AAAAAAAAAAAA']));await assert.rejects(()=>service('pilot_campaign_find; select 1',[otherScope,'AAAAAAAAAAAA']));ok(true,'fixed SQL adapter rejects other scope and arbitrary function name');
 const bad=createPilotSqlQueries({brand,scopeId:otherScope,database:'wrong_database',servicePool,registrarPool});
 await assert.rejects(()=>bad.queryService('pilot_campaign_find',[otherScope,'AAAAAAAAAAAA']));ok(true,'SQL adapter rejects wrong database before statement');
 const pub=createPilotRuntime({...options,enabled:true});
 sql('truncate '+schema+'.request_limits;');
 let active=pub;
 const server=createServer(async(req,res)=>{
  try{
   const chunks=[];let bytes=0;
   for await(const chunk of req){bytes+=chunk.length;if(bytes>8192){res.writeHead(413);res.end();return;}chunks.push(chunk);}
   const url=new URL(req.url,origin);
   if(url.origin!==origin){res.writeHead(400);res.end();return;}
   const method=req.method||'GET',body=['GET','HEAD'].includes(method)?undefined:Buffer.concat(chunks);
   const answer=await active.handle(new Request(url,{method,headers:req.headers,body}));
   res.writeHead(answer.status,Object.fromEntries(answer.headers));res.end(Buffer.from(await answer.arrayBuffer()));
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,input,u=other,from=browser)=>fetch(base+'/api/communications/'+path,{method:'POST',headers:{Origin:from,'Content-Type':'application/json',Authorization:'Bearer '+u.token},body:JSON.stringify(input)});
 const data=async p=>{const res=await p;assert.equal(res.status,200);return (await res.json()).data;};
 let requests=0;
 const transportFetch=(url,init)=>{requests++;const headers=new Headers(init.headers);headers.set('Origin',browser);assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');return fetch(url,{...init,headers});};
 const clientFor=(u,sc,overrides={})=>createCommunicationsPilotClient({brand,scopeId:sc,ownerId:u.id,apiOrigin:base,browserOrigin:base,getClient:()=>u.client,enabled:true,allowLoopback:true,fetchImpl:transportFetch,...overrides});
 try{
  ok((await post('results',{operation:'read',scopeId:otherScope},other,'https://foreign.example.test')).status===403,'actual HTTP denies foreign origin');
  ok((await post('results',{operation:'read',scopeId:otherScope},owner)).status===403&&(await post('results',{operation:'read',scopeId:scope},other)).status===403,'actual Auth denies wrong owner and non-pilot scope');
  const browserClient=clientFor(other,otherScope);
  const results=await readOrderResults({brand,scopeId:otherScope,command:browserClient.orderResultsCommand});
  ok(results.quotes===0&&results.orders===1&&results.completedOrders===1&&!Object.hasOwn(results,'ownerId'),'actual HTTP reaches verified boutique SQL aggregates');
  const before=requests;await assert.rejects(()=>clientFor(other,otherScope,{enabled:false}).orderResultsCommand({operation:'read',scopeId:otherScope}));await assert.rejects(()=>browserClient.orderResultsCommand({operation:'read',scopeId:scope}));await assert.rejects(()=>clientFor(other,otherScope,{ownerId:owner.id}).orderResultsCommand({operation:'read',scopeId:otherScope}));assert.throws(()=>clientFor(other,otherScope,{apiOrigin:'https://foreign.example.test'}));ok(requests===before,'disabled, wrong owner, scope and origin prevented before network');
  const created=await browserClient.campaignCommand({operation:'create',scopeId:otherScope,targetId:'showcase',label:'Pilot runtime fixture'});
  ok(created.status==='created'&&created.link.url===origin+'/c/'+created.link.code,'actual HTTP creates verified own-brand link');
  const redir=await fetch(base+'/c/'+created.link.code,{redirect:'manual'});
  ok(redir.status===302&&redir.headers.get('location')===(dt?'https://app.dalil-tounes.com/vitrine-fictive/cv?skip-opening=1':origin+'/vitrine-fictive'),'actual HTTP redirect uses published snapshot');
  const list=await browserClient.campaignCommand({operation:'list',scopeId:otherScope});
  ok(list.links.some(x=>x.code===created.link.code&&x.redirectCount===1)&&!JSON.stringify(list).includes(other.id),'verified list returns aggregate count and not owner id');
  await browserClient.campaignCommand({operation:'revoke',scopeId:otherScope,code:created.link.code});
  ok((await fetch(base+'/c/'+created.link.code,{redirect:'manual'})).status===404,'actual HTTP revoked link cannot redirect');
  const deviceId=randomUUID(),endpoint='https://fcm.googleapis.com/fcm/send/fixture-'+deviceId,key='A'.repeat(87),secret='B'.repeat(22),session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
  // Isolate this fixture's devices from earlier test scenarios, not production.
  sql('update '+schema+'.reminder_optins set enabled=false where scope_id='+lit(scope)+';');
  const contact='10000000-0000-4000-8000-000000000001';
  sql('update public.'+prefix+'_business_connect_contacts set follow_up=current_date-1 where id='+lit(contact)+';');
  const insertDevice=(id,url)=>sql('insert into '+agenda+'.agenda_push_devices(id,'+scopeColumn+',user_id,endpoint,p256dh,auth) values('+[id,scope,owner.id,url,key,secret].map(lit).join(',')+');');
  insertDevice(deviceId,endpoint);
  queries=queriesFor(scope);
  const workerQuery=async(name,args)=>{
   const value=await service(name,args);
   if(name==='read_reminder_device'&&rotateOnRead&&value){
    const changed='C'.repeat(22);sql('update '+agenda+'.agenda_push_devices set auth='+lit(changed)+' where id='+lit(value.deviceId)+';');
    assert.equal(await register('set_reminder_optin',[scope,owner.id,session,value.endpoint,key,changed,true,'communications-reminders-v1']),true);
   }
   return value;
  };
  active=createPilotRuntime({...options,scopeId:scope,enabled:true,workerEnabled:true,queryService:workerQuery,send:async payload=>{assert.equal(payload.subscription.endpoint,endpoint);assert.ok(!JSON.stringify(payload.notification).includes(contact));sends++;}});
  const req={scopeId:scope,endpoint,p256dh:key,auth:secret};
  const ownerTransport=clientFor(owner,scope),permission={scopeId:scope,command:ownerTransport.reminderCommand,readSubscription:async()=>({endpoint,p256dh:key,auth:secret})};
  ok(await readReminderPermission(permission)===false,'HTTP registration does not imply consent');
  ok(await saveReminderPermission({...permission,enabled:true})===true,'HTTP consent reaches distinct registrar role with browser readback');
  // Schedule is tested on this real SQL/Auth fixture, with the same worker and simulated provider.
  const window={enabled:true,start:'08:00',end:'10:00',clock:()=>Date.parse('2026-12-07T07:30:00Z')};
  ok((await disabled.reminderSchedule(window).tick()).status==='disabled','schedule cannot override disabled runtime');
  ok((await active.reminderSchedule({...window,clock:()=>Date.parse('2026-12-07T06:59:59Z')}).tick()).status==='outside-window'&&sends===0,'scheduler outside Tunis window does not dispatch');
  const scheduled=active.reminderSchedule(window);
  const tick=await scheduled.tick();
  ok(tick.status==='ran'&&tick.totals.selected===1&&tick.totals.accepted===1&&sends===1,'scheduled worker reads due device, reserves and calls simulated provider once');
  const again=await scheduled.tick();
  ok(again.status==='ran'&&again.totals.selected===0&&sends===1,'new scheduler tick does not duplicate daily claim');
  ok((await post('reminders',{...req,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},other)).status===403,'another owner cannot enable reminders');
  ok(await saveReminderPermission({...permission,enabled:false})===false,'withdrawal confirmed over actual HTTP');
  // Hosted private HTTP handler on the existing real REST/Auth/SQL fixture, provider simulated.
  const workerName=prefix+'_communications_worker_due',rpcInput={p_scope:scope,p_limit:5};
  ok(!!(await owner.client.rpc(workerName,rpcInput)).error&&!!(await anonClient.rpc(workerName,rpcInput)).error,'hosted worker RPC denied to professional and anonymous browser roles');
  const hostDevice=randomUUID(),hostEndpoint='https://fcm.googleapis.com/fcm/send/fixture-'+hostDevice;
  let hostedSends=0;const hostToken=randomBytes(32).toString('hex');
  const hostedQuery=createHostedReminderQuery({brand,scopeId:scope,rpc:(name,args)=>serviceClient.rpc(name,args)});
  const hostedBatch=createReminderBatch({brand,scopeId:scope,enabled:true,queryService:hostedQuery,send:async payload=>{assert.equal(payload.subscription.endpoint,hostEndpoint);assert.ok(!JSON.stringify(payload.notification).includes(contact));hostedSends++;}});
  const hosted=createHostedReminderHandler({...window,workerEnabled:true,scheduleEnabled:true,token:hostToken,runReminders:hostedBatch});
  const hostReq=(credential=hostToken)=>new Request('https://fixture.invalid/functions/v1/private-worker',{method:'POST',headers:{'content-type':'application/json','x-communications-worker-token':credential},body:'{}'});
  ok((await hosted(hostReq('b'.repeat(64)))).status===403&&hostedSends===0,'hosted entry requires dedicated worker credential');
  const idle=await hosted(hostReq());const idleReport=await idle.json();
  ok(idle.status===200&&idleReport.totals.selected===0&&hostedSends===0,'hosted worker preserves existing local daily claim');
  insertDevice(hostDevice,hostEndpoint);
  await data(post('reminders',{...req,endpoint:hostEndpoint,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},owner));
  const delivered=await hosted(hostReq());const deliveredReport=await delivered.json();
  ok(delivered.status===200&&deliveredReport.totals.accepted===1&&hostedSends===1,'hosted entry reaches real private RPC and sends once to simulated provider');
  const replay=await hosted(hostReq());const replayReport=await replay.json();
  ok(replay.status===200&&replayReport.totals.selected===0&&hostedSends===1,'hosted replay does not duplicate daily claim');
  await data(post('reminders',{...req,endpoint:hostEndpoint,operation:'set',enabled:false,noticeVersion:'communications-reminders-v1'},owner));
  const device2=randomUUID(),endpoint2='https://fcm.googleapis.com/fcm/send/fixture-'+device2;insertDevice(device2,endpoint2);
  await data(post('reminders',{...req,endpoint:endpoint2,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},owner));
  rotateOnRead=true;const stale=await active.runReminders();
  ok(stale.selected===1&&stale.blocked===1&&sends===1,'subscription rotation between read and reservation stops stale send');
  ok((await fetch(base+'/api/communications/worker',{method:'POST'})).status===404,'worker not exposed through browser HTTP');
  sql('update public.'+prefix+'_business_connect_contacts set follow_up=null where id='+lit(contact)+';');
  // Trusted consent fixtures only. There is deliberately no route for positive-consent acquisition.
  const consentSecret=randomBytes(32),withdrawalSecret=randomBytes(32),noticeVersion='communications-fixture-v1';
  const manualConfig={recipientEnabled:true,manualEnabled:true,recipientRouteVerified:true,secret:consentSecret,withdrawalSecret,noticeVersion};
  const manualOptions={...options,scopeId:scope,enabled:true,manualConfig};
  active=createPilotRuntime(manualOptions);
  const manual=ownerTransport.prepareManual;
  const recipient=async payload=>fetch(base+'/consentement/action',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const contactId=randomUUID(),email='manual-recipient@fictional.test',phone='+21600000000';
  sql('insert into public.dalil_business_connect_contacts(id,scope_id,name,email,phone) values('+[contactId,scope,'Fictif recette manuelle',email,phone].map(lit).join(',')+');');
  sql('insert into public.entreprise(id,nom) values('+[scope,'Entreprise fictive de recette'].map(lit).join(',')+') on conflict(id) do update set nom=excluded.nom;');
  const page=await fetch(base+'/consentement?lang=fr');ok(page.status===200&&(await page.text()).includes('Vos préférences de communication')&&page.headers.get('cache-control')?.includes('no-store'),'real HTTP serves withdrawal screen');
  const closed=createPilotRuntime({...manualOptions,manualConfig:{...manualConfig,recipientRouteVerified:false}});
  ok((await closed.handle(new Request(origin+'/api/communications/manual',{method:'POST',headers:{Origin:browser}}))).status===404,'manual composer route absent until recipient route verified');
  for(const channel of ['email','whatsapp']){
   const draftId=randomUUID(),coordinate=channel==='email'?email:phone;
   const created=await owner.client.rpc(prefix+'_communications_create_draft',{p_id:draftId,p_scope:scope,p_title:'Offre fictive',p_body:'Message fictif sans envoi.',p_channel:channel,p_purpose:'marketing',p_contact_ids:[contactId]});
   assert.equal(created.error,null,'fixture draft creation failed');
   const request={operation:'inspect',draftId,revision:1,language:'fr'};
   await assert.rejects(()=>manual(request));ok(true,'manual '+channel+' blocked before stored consent');
   const confirmToken=randomBytes(32).toString('base64url'),withdrawToken=randomBytes(32).toString('base64url');
   const key=destinationKey({secret:consentSecret,brand,scope,channel,coordinate}),confirmHash=consentTokenHash(consentSecret,brand,'confirm',confirmToken),withdrawHash=consentTokenHash(consentSecret,brand,'withdraw',withdrawToken);
   // Direct private fixture calls stand in for a trusted recipient flow, not a real user consent.
   assert.equal(call('service_role','start_consent_challenge',[scope,contactId,channel,key,noticeVersion,confirmHash,withdrawHash]),true);
   assert.equal(call('service_role','confirm_consent_challenge',[confirmHash,key,noticeVersion,true]),true);
   const preview=await manual(request);
   ok(preview.status==='ready'&&preview.sent===false&&preview.deliveryVerified===false&&preview.body.includes('/consentement?lang=fr#withdraw.')&&!JSON.stringify(preview).includes(key),'stored proof authorizes private '+channel+' preview');
   const open=await manual({...request,operation:'open',explicit:true,receipt:preview.receipt});
   ok(open.status==='composer-ready'&&open.sent===false&&open.deliveryVerified===false&&open.url.startsWith(channel==='email'?'mailto:':'https://wa.me/'),'manual '+channel+' composer only, no send');
   ok((await post('manual',{...request,scopeId:scope},other)).status===403,'other owner cannot inspect '+channel+' draft');
   const token=preview.body.split('#withdraw.')[1];
   const inspect={operation:'inspect',action:'withdraw',value:token};
   const confirmation=await recipient(inspect);assert.equal(confirmation.status,200);const receipt=await confirmation.json();
   ok(receipt.status==='ready'&&receipt.channel===channel&&receipt.businessName==='Entreprise fictive de recette'&&!JSON.stringify(receipt).includes(key),'recipient sees only withdrawal descriptor for '+channel);
   const before=await recipient({operation:'inspect',action:'confirm',value:confirmToken});
   ok(before.status===400,'no public acquisition route for '+channel);
   // Withdrawal must survive the professional module or pilot being disabled.
   active=createPilotRuntime({...manualOptions,enabled:false,manualConfig:{...manualConfig,manualEnabled:false}});
   sql('update public.dalil_communications_pilots set enabled=false where scope_id='+lit(scope)+';');
   try{
    const withdrawn=await recipient({...inspect,operation:'apply',explicit:true,receipt:receipt.receipt});
    assert.equal(withdrawn.status,200);ok((await withdrawn.json()).status==='withdrawn','explicit '+channel+' withdrawal works even when pilot paused');
   }finally{sql('update public.dalil_communications_pilots set enabled=true where scope_id='+lit(scope)+';');active=createPilotRuntime(manualOptions);}
   await assert.rejects(()=>manual({...request,operation:'open',explicit:true,receipt:preview.receipt}));ok(true,'previous '+channel+' preview rejected after withdrawal');
  }
  const deny=(role,q)=>{try{sql('set role '+role+'; '+q);return false}catch{return true}};
  ok(deny('authenticated','select '+schema+'.pilot_due_reminders('+lit(scope)+',5);')&&deny('service_role','select '+schema+'.set_reminder_optin('+[scope,owner.id,session,endpoint,key,secret,true,'communications-reminders-v1'].map(lit).join(',')+');'),'no browser scheduler and no worker self-consent');
  ok(deny('authenticated','select '+schema+'.pilot_manual_base('+[scope,owner.id,session,randomUUID()].map(lit).join(',')+');')&&deny('anon','select * from '+schema+'.consent_challenges;'),'private evidence and draft reader inaccessible to browser roles');
 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log(n+' composed pilot runtime assertions passed');
}
