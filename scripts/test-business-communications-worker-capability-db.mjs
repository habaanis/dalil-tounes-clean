// Disposable DB only: no HTTP extension calls or customer data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export function runHostedWorkerCapabilityDatabase({brand,scope,sql}){
 assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'communications_auth_test');
 const prefix=brand==='Dalil Tounes'?'dalil':'lienora',schema=prefix+'_communications_internal',role=prefix+'_hosted_reminder_registrar';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 assert.equal(sql("select to_regnamespace('net') is null"),'t');
 sql("create schema net; create table net.http_request_queue(headers jsonb); grant usage on schema net to public; grant select on net.http_request_queue to public;");
 const candidate=readFileSync(new URL('../docs/business-communications/recette-rappels/50-hosted-worker-capability.sql',import.meta.url),'utf8').replaceAll('36f84b99-2c37-47d1-91ba-4c35cda8c1af',scope);
 sql(candidate);
 let n=0;const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const run=(r,q)=>sql('set role '+r+'; '+q).split('\n').at(-1);
 const deny=(r,q)=>{try{run(r,q);return false}catch{return true}};
 const token='a'.repeat(64),consume=t=>run('service_role','select public.'+prefix+'_communications_worker_consume('+lit(t)+');');
 const install=(t,age='75 seconds')=>sql("insert into "+schema+".hosted_worker_capability(singleton,token_hash,expires_at) values(true,encode(sha256(convert_to("+lit(t)+",'UTF8')),'hex'),clock_timestamp()+interval "+lit(age)+") on conflict(singleton) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,consumed_at=null;");
 ok(sql('select not '+schema+'.hosted_reminder_queue_private()')==='t','readable pg_net fixture queue blocks credential transport');
 ok(sql('select '+schema+'.hosted_reminder_schedule_tick()')==='','blocked scheduler cannot enqueue request');
 ok(sql('select '+schema+'.issue_hosted_reminder_capability()')==='','disabled scheduler cannot issue credential');
 install(token);
 ok(consume(token)==='','disabled worker denies even a matching fixture capability');
 sql('update '+schema+'.hosted_reminder_control set enabled=true,worker_enabled=true,schedule_enabled=true where singleton');
 ok(deny('anon','select public.'+prefix+'_communications_worker_consume('+lit(token)+');')&&deny('authenticated','select public.'+prefix+'_communications_worker_consume('+lit(token)+');'),'browser roles cannot consume scheduler credentials');
 ok(deny('service_role','select '+schema+'.issue_hosted_reminder_capability();')&&deny(role,'select * from '+schema+'.hosted_worker_capability;'),'worker cannot issue and registrar cannot inspect capability');
 ok(consume('b'.repeat(64))==='','wrong capability cannot consume pending authorization');
 const first=JSON.parse(consume(token));
 ok(first.scopeId===scope&&first.start==='08:00'&&first.end==='10:00'&&Object.keys(first).length===3,'valid capability consumed once with server-side fixed scope and time');
 ok(consume(token)==='','capability replay denied');
 install(token,'-1 second');ok(consume(token)==='','expired capability denied');
 install(token);sql('update '+schema+'.hosted_reminder_control set schedule_enabled=false where singleton');ok(consume(token)==='','schedule suspension immediately denies pending capability');
 sql('update '+schema+'.hosted_reminder_control set enabled=false,worker_enabled=false where singleton');
 ok(sql('select count(*) from net.http_request_queue')==='0','no external request or raw capability entered shared queue');
 console.log(n+' hosted worker capability SQL assertions passed');
}
