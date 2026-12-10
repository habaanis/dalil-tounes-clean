// Real Auth/SQL fixture, after existing regression tests. No hosted credentials or provider.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createPilotSqlQueries} from '../docs/business-communications/recette-autorisations/server/pilotSqlAdapter.mjs';
import {createReminderOptin} from '../docs/business-communications/recette-rappels/server/reminderOptin.mjs';
export async function runHostedRegistrationDatabase({brand,scope,otherScope,owner,gate,sql}){
 assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'communications_auth_test');
 const dt=brand==='Dalil Tounes',prefix=dt?'dalil':'lienora',schema=prefix+'_communications_internal',role=prefix+'_hosted_reminder_registrar',agenda=dt?'business_agenda_private':'lienora_agenda_private',col=dt?'entreprise_id':'profile_id';
 sql(readFileSync(new URL('../docs/business-communications/recette-rappels/35-hosted-device-optin.sql',import.meta.url),'utf8'));
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const raw=(r,name,args)=>sql('set role '+r+'; select '+schema+'.'+name+'('+args.map(lit).join(',')+');').split('\n').at(-1);
 const result=v=>!v?null:v==='t'||v==='f'?v==='t':v.startsWith('{')||v.startsWith('[')?JSON.parse(v):v;
 const invoke=(r,name,args)=>result(raw(r,name,args));
 const deny=(r,q)=>{try{sql('set role '+r+'; '+q);return false}catch{return true}};
 const pool=r=>({connect:async()=>({query:async(statement,values)=>{
  if(['begin','commit','rollback',"set local statement_timeout = '5000ms'"].includes(statement))return {rows:[]};
  if(statement==='select current_user::text as role, current_database() as database')return {rows:[JSON.parse(sql("set role "+r+"; select json_build_object('role',current_user,'database',current_database());").split('\n').at(-1))]};
  assert.match(statement,new RegExp('^select '+schema+'\\.[a-z_]+\\(\\$1::'));
  const v=sql('set role '+r+'; prepare hosted_registration_fixture as '+statement+'; execute hosted_registration_fixture('+values.map(lit).join(',')+');').split('\n').at(-1);
  return {rows:[{value:result(v)}]};
 },release:()=>{}})});
 const servicePool=pool('service_role'),registrarPool=pool(role),queries=createPilotSqlQueries({brand,scopeId:scope,database:'communications_auth_test',servicePool,registrarPool,hostedRegistration:true});
 const session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
 const id=randomUUID(),endpoint='https://fcm.googleapis.com/fcm/send/fixture-'+id,key='A'.repeat(87),auth='B'.repeat(22),notice='communications-reminders-v1';
 const args=[scope,owner.id,session,endpoint,key,auth];
 sql('insert into '+agenda+'.agenda_push_devices(id,'+col+',user_id,endpoint,p256dh,auth) values('+[id,scope,owner.id,endpoint,key,auth].map(lit).join(',')+')');
 let n=0;const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const issue=(on=true,overrides=args)=>queries.queryService('issue_reminder_registration_proof',[...overrides,on,notice]);
 const consume=(proof,sc=scope)=>invoke(role,'consume_reminder_registration_proof',[sc,proof]);
 const confirm=(proof,on=true,overrides=args)=>queries.queryService('confirm_reminder_registration',[...overrides,on,proof]);
 const status=()=>queries.queryRegistrar('reminder_optin_status',args);
 const eligible=()=>invoke('service_role','reminder_device_allowed',[scope,owner.id,id]);
 const authCtx={authorization:'Bearer '+owner.token},base={scopeId:scope,endpoint,p256dh:key,auth};
 const manage=createReminderOptin({brand,verifySession:gate,allowRequest:async()=>true,repository:{set:(i,on,v)=>queries.queryRegistrar('set_reminder_optin',[i.scopeId,i.ownerId,i.sessionId,i.endpoint,i.p256dh,i.auth,on,v]),status:i=>queries.queryRegistrar('reminder_optin_status',[i.scopeId,i.ownerId,i.sessionId,i.endpoint,i.p256dh,i.auth])}});
 const set=on=>manage({operation:'set',...base,enabled:on,noticeVersion:notice},authCtx);
 ok(sql("select not has_schema_privilege("+lit(role)+",'auth','usage') and not has_schema_privilege("+lit(role)+","+lit(agenda)+",'usage') and not pg_has_role('service_role',"+lit(role)+",'MEMBER') and not pg_has_role('authenticated',"+lit(role)+",'MEMBER')").endsWith('t'),'hosted registrar cannot access managed Auth or Agenda and is not inherited');
 ok(await status()===false&&!eligible(),'registered device alone grants no permission');
 ok(await issue(true,[...args.slice(0,2),randomUUID(),...args.slice(3)])===null,'unknown live Auth session cannot issue proof');
 ok(await issue(true,[...args.slice(0,5),'C'.repeat(22)])===null,'exact subscription keys required for proof');
 const proof=await issue();
 ok(typeof proof==='string'&&proof.length===36,'server issues bounded proof only for exact verified binding');
 ok(deny('service_role','select '+schema+'.consume_reminder_registration_proof('+[scope,proof].map(lit).join(',')+');')&&deny(role,'select '+schema+'.issue_reminder_registration_proof('+[...args,true,notice].map(lit).join(',')+');'),'service cannot consume and registrar cannot issue proof');
 ok(deny('authenticated','select * from '+schema+'.registration_proofs;')&&deny(role,'select * from '+schema+'.registration_confirmations;'),'proof and confirmation storage separated');
 ok(consume(proof,otherScope)===false&&consume(proof)===true&&consume(proof)===false,'scope-bound proof consumed exactly once');
 ok(!eligible()&&await status()===false,'pending registration cannot dispatch before second live check');
 ok(await confirm(randomUUID())===false&&await confirm(proof)===true&&eligible()&&await status()===true,'second live validation confirms exactly the consumed proof');
 ok(deny(role,'update '+schema+'.reminder_optins set enabled=false where device_id='+lit(id)),'direct registrar writes without a matching fresh proof denied');
 const old=await issue(),newer=await issue(false);
 ok(old!==newer&&consume(old)===false&&consume(newer)===true&&!eligible(),'newer proof supersedes older authorization; withdrawal is immediate');
 ok(await confirm(newer,false)===true&&await status()===false&&await confirm(proof)===false,'withdrawal readback and old confirmation replay denied');
 const expired=await issue();
 sql('update '+schema+'.registration_proofs set issued_at=statement_timestamp()-interval \'60 seconds\',expires_at=statement_timestamp()-interval \'30 seconds\' where proof_id='+lit(expired));
 ok(consume(expired)===false,'expired proof cannot be consumed');
 const pending=await issue();
 ok(consume(pending)===true&&!eligible(),'pending consent still cannot dispatch');
 const before=sql('select coalesce(not_after::text,\'NULL\') from auth.sessions where id='+lit(session));
 sql('update auth.sessions set not_after=clock_timestamp()-interval \'1 minute\' where id='+lit(session));
 try{ok(await confirm(pending)===false&&!eligible()&&await status()===false,'expired session between phases prevents confirmation and delivery')}
 finally{sql('update auth.sessions set not_after='+(before==='NULL'?'null':lit(before))+' where id='+lit(session))}
 ok((await set(true)).status==='saved'&&await status()===true&&eligible(),'actual Auth gate and distinct parameterized pools complete hosted opt-in');
 sql('update '+agenda+'.agenda_push_devices set auth='+lit('D'.repeat(22))+' where id='+lit(id));
 ok(!eligible()&&await status()===false&&(await set(true)).status==='blocked','key rotation blocks delivery and stale browser registration');
 sql('update '+agenda+'.agenda_push_devices set auth='+lit(auth)+' where id='+lit(id));
 ok((await set(false)).status==='saved'&&await status()===false&&!eligible(),'actual Auth gate records withdrawal with no provider call');
 ok(deny('service_role','update '+schema+'.reminder_optins set enabled=true where device_id='+lit(id))&&deny(role,'select * from '+schema+'.reminder_daily_claims;'),'transport still cannot grant consent; registrar cannot claim notifications');

 // The real service-only RPC surface is installed on the disposable Auth database, with a fixture scope.
 sql(readFileSync(new URL('../docs/business-communications/recette-rappels/55-hosted-reminder-http.sql',import.meta.url),'utf8').replaceAll('36f84b99-2c37-47d1-91ba-4c35cda8c1af',scope));
 const api=(r,name,a)=>result(sql('set role '+r+'; select public.'+prefix+'_communications_reminder_'+name+'('+a.map(lit).join(',')+');').split('\n').at(-1));
 ok(api('service_role','session',[scope,owner.id,session])===true&&api('service_role','session',[otherScope,owner.id,session])===false,'HTTP session RPC binds exact pilot and real Auth');
 ok(deny('anon','select public.'+prefix+'_communications_reminder_session('+[scope,owner.id,session].map(lit).join(',')+');')&&deny('authenticated','select public.'+prefix+'_communications_reminder_status('+args.map(lit).join(',')+');'),'HTTP RPC unavailable to browser roles');
 ok(deny(role,'select public.'+prefix+'_communications_reminder_issue('+[...args,true,notice].map(lit).join(',')+');'),'registrar cannot issue through HTTP RPC');
 const webProof=api('service_role','issue',[...args,true,notice]);
 ok(typeof webProof==='string'&&consume(webProof)===true&&!eligible(),'HTTP proof still requires separate registrar and confirmation');
 ok(api('service_role','confirm',[...args,true,webProof])===true&&api('service_role','status',args)===true,'HTTP RPC second confirmation and readback');
 const webRevoke=api('service_role','issue',[...args,false,notice]);
 ok(consume(webRevoke)===true&&api('service_role','confirm',[...args,false,webRevoke])===true&&api('service_role','status',args)===false&&!eligible(),'HTTP RPC withdrawal denies subsequent delivery');
 console.log(n+' hosted restricted-Auth registration assertions passed');
}
