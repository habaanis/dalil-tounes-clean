// Real loopback HTTP, real fixture Auth/SQL. No external push provider or live deployment.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPilotRuntime} from '../docs/business-communications/recette-autorisations/server/pilotRuntime.mjs';
export async function runPilotRuntime({brand,scope,otherScope,owner,other,gate,sql}){
 const dt=brand==='Dalil Tounes',prefix=dt?'dalil':'lienora',schema=prefix+'_communications_internal',registrar=prefix+'_reminder_registrar',agenda=dt?'business_agenda_private':'lienora_agenda_private',scopeColumn=dt?'entreprise_id':'profile_id',origin=dt?'https://dalil-tounes.com':'https://lienora.fr',browser='http://127.0.0.1:3210';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const call=(role,name,args)=>{
  assert.match(name,/^[a-z_]+$/);
  const out=sql('set role '+role+'; select '+schema+'.'+name+'('+args.map(lit).join(',')+');').split('\n').at(-1);
  if(!out)return null;if(out==='t'||out==='f')return out==='t';
  if(out.startsWith('{')||out.startsWith('['))return JSON.parse(out);return out;
 };
 const service=async(name,args)=>call('service_role',name,args),register=async(name,args)=>call(registrar,name,args);
 let n=0,sends=0,rotateOnRead=false;
 const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const options={brand,scopeId:otherScope,apiOrigin:origin,origins:[browser],verifySession:gate,queryService:service,queryRegistrar:register,allowLoopback:true};
 const disabled=createPilotRuntime(options);
 ok((await disabled.handle(new Request(origin+'/api/communications/results',{method:'POST',headers:{Origin:browser}}))).status===503&&(await disabled.runReminders()).selected===0,'composed runtime defaults disabled');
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
 try{
  ok((await post('results',{operation:'read',scopeId:otherScope},other,'https://foreign.example.test')).status===403,'actual HTTP denies foreign origin');
  ok((await post('results',{operation:'read',scopeId:otherScope},owner)).status===403&&(await post('results',{operation:'read',scopeId:scope},other)).status===403,'actual Auth denies wrong owner and non-pilot scope');
  const results=await data(post('results',{operation:'read',scopeId:otherScope}));
  ok(results.quotes===0&&results.orders===1&&results.completedOrders===1&&!Object.hasOwn(results,'ownerId'),'actual HTTP reaches verified boutique SQL aggregates');
  const created=await data(post('campaigns',{operation:'create',scopeId:otherScope,targetId:'showcase',label:'Pilot runtime fixture'}));
  ok(created.status==='created'&&created.link.url===origin+'/c/'+created.link.code,'actual HTTP creates verified own-brand link');
  const redir=await fetch(base+'/c/'+created.link.code,{redirect:'manual'});
  ok(redir.status===302&&redir.headers.get('location')===(dt?'https://app.dalil-tounes.com/vitrine-fictive/cv?skip-opening=1':origin+'/vitrine-fictive'),'actual HTTP redirect uses published snapshot');
  const list=await data(post('campaigns',{operation:'list',scopeId:otherScope}));
  ok(list.links.some(x=>x.code===created.link.code&&x.redirectCount===1)&&!JSON.stringify(list).includes(other.id),'verified list returns aggregate count and not owner id');
  await data(post('campaigns',{operation:'revoke',scopeId:otherScope,code:created.link.code}));
  ok((await fetch(base+'/c/'+created.link.code,{redirect:'manual'})).status===404,'actual HTTP revoked link cannot redirect');
  const deviceId=randomUUID(),endpoint='https://fcm.googleapis.com/fcm/send/fixture-'+deviceId,key='A'.repeat(87),secret='B'.repeat(22),session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
  // Isolate this fixture's devices from earlier test scenarios, not production.
  sql('update '+schema+'.reminder_optins set enabled=false where scope_id='+lit(scope)+';');
  const contact='10000000-0000-4000-8000-000000000001';
  sql('update public.'+prefix+'_business_connect_contacts set follow_up=current_date-1 where id='+lit(contact)+';');
  const insertDevice=(id,url)=>sql('insert into '+agenda+'.agenda_push_devices(id,'+scopeColumn+',user_id,endpoint,p256dh,auth) values('+[id,scope,owner.id,url,key,secret].map(lit).join(',')+');');
  insertDevice(deviceId,endpoint);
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
  ok((await data(post('reminders',{...req,operation:'status'},owner))).enabled===false,'HTTP registration does not imply consent');
  ok((await data(post('reminders',{...req,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},owner))).enabled===true,'HTTP consent reaches distinct registrar role');
  const tick=await active.runReminders();
  ok(tick.selected===1&&tick.accepted===1&&sends===1,'bounded worker reads due device, reserves and calls simulated provider once');
  ok((await active.runReminders()).selected===0&&sends===1,'new worker tick does not duplicate daily claim');
  ok((await post('reminders',{...req,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},other)).status===403,'another owner cannot enable reminders');
  ok((await data(post('reminders',{...req,operation:'set',enabled:false,noticeVersion:'communications-reminders-v1'},owner))).enabled===false,'withdrawal confirmed over actual HTTP');
  const device2=randomUUID(),endpoint2='https://fcm.googleapis.com/fcm/send/fixture-'+device2;insertDevice(device2,endpoint2);
  await data(post('reminders',{...req,endpoint:endpoint2,operation:'set',enabled:true,noticeVersion:'communications-reminders-v1'},owner));
  rotateOnRead=true;const stale=await active.runReminders();
  ok(stale.selected===1&&stale.blocked===1&&sends===1,'subscription rotation between read and reservation stops stale send');
  ok((await fetch(base+'/api/communications/worker',{method:'POST'})).status===404,'worker not exposed through browser HTTP');
  sql('update public.'+prefix+'_business_connect_contacts set follow_up=null where id='+lit(contact)+';');
  const deny=(role,q)=>{try{sql('set role '+role+'; '+q);return false}catch{return true}};
  ok(deny('authenticated','select '+schema+'.pilot_due_reminders('+lit(scope)+',5);')&&deny('service_role','select '+schema+'.set_reminder_optin('+[scope,owner.id,session,endpoint,key,secret,true,'communications-reminders-v1'].map(lit).join(',')+');'),'no browser scheduler and no worker self-consent');
 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log(n+' composed pilot runtime assertions passed');
}
