// Genuine Auth and PostgREST HTTP with the exact deployed release SQL and gateway.
// All services are loopback-only on a disposable GitHub runner. Transport is captured,
// not sent to any device. Never connects to the hosted production database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {createOpportunityHttpHandler} from './opportunites-commerciales-http.mjs';
import {dispatchOpportunityPush} from './opportunites-commerciales-push-worker.mjs';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF_NAME!=='recette/opportunites-validation-finale-20261205')throw Error('isolated_ci_only');
const AUTH='http://127.0.0.1:19999', REST='http://127.0.0.1:13000';
const ORIGIN='https://recipe.example.invalid';
const scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
const endpoint='https://fcm.googleapis.com/fcm/send/fixture-release-never-send';
const secret=process.env.RECIPE_JWT_SECRET;
assert.match(secret??'',/^[a-f0-9]{96}$/);
const base64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const message=base64({alg:'HS256',typ:'JWT'})+'.'+base64({role:'service_role',exp:Math.floor(Date.now()/1000)+600});
const serviceToken=message+'.'+createHmac('sha256',secret).update(message).digest('base64url');
async function http(url,{method='GET',token,body,origin}={}){
 const res=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...(origin?{origin}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:res.status,json:await res.json().catch(()=>null)};
}
async function account(label){
 const email=label+'@example.invalid',password=randomBytes(24).toString('base64url');
 assert.equal((await http(AUTH+'/signup',{method:'POST',body:{email,password}})).status,200,'fixture signup');
 const login=await http(AUTH+'/token?grant_type=password',{method:'POST',body:{email,password}});
 assert.equal(login.status,200,'fixture login');
 const token=login.json.access_token;
 const user=await http(AUTH+'/user',{token});
 assert.equal(user.status,200);assert.equal(user.json.is_anonymous,false);
 return {id:user.json.id,token};
}
function psql(sql,vars={}){
 const args=['exec','-i','dalil-release-db','psql','-X','-qAt','-U','postgres','-d','dalil_opportunities_release_recipe','-v','ON_ERROR_STOP=1'];
 for(const [k,v] of Object.entries(vars)){assert.match(k,/^[a-z]+$/);args.push('-v',k+'='+v);}
 try{return execFileSync('docker',args,{input:sql+'\n',encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();}
 catch{throw Error('fixture_sql_failed');}
}
async function rpc(name,args,token=serviceToken){
 const result=await http(REST+'/rpc/'+name,{method:'POST',token,body:args});
 if(result.status!==200){const e=Error(result.json?.message??'rpc_failed');e.code=result.json?.code;throw e;}
 return result.json;
}
const auth={getUser:async token=>{const x=await http(AUTH+'/user',{token});return x.status===200?{data:{user:x.json}}:{error:'authentication_required'};}};
const db={query:async(_sql,params,action)=>({rows:await rpc('dalil_opportunities_release_dispatch',{p_action:action,p_args:params})})};
const handler=createOpportunityHttpHandler({enabled:true,origins:[ORIGIN],auth,db});
test('final release: real login, HTTP gateway, PostgREST, approval, one delivery, contacts, credit, refund, consent',async()=>{
 assert.equal(psql('select current_database();'),'dalil_opportunities_release_recipe');
 const admin=await account('final-admin'), pro=await account('final-pro'), outsider=await account('final-outsider');
 psql("insert into public.admins(id) values(:'admin'::uuid); insert into public.professional_profile_access(user_id,entreprise_id) values(:'admin'::uuid,:'scope'),(:'pro'::uuid,:'scope');",{admin:admin.id,pro:pro.id,scope});
 const server=createServer(async(req,res)=>{
  try{
   const chunks=[];for await(const c of req)chunks.push(c);
   const request=new Request('http://127.0.0.1/edge',{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
   const result=await handler(request);res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500);res.end('fixture_http_failure');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/edge';
 const call=async(user,body,status=200,code='ok',origin=ORIGIN)=>{
  const result=await http(url,{method:'POST',token:user?.token,body,origin});
  assert.equal(result.status,status,body.action+' HTTP status');
  assert.equal(result.json?.code,code,body.action+' code');
  return result.json.data;
 };
 try{
  assert.deepEqual(await call(pro,{action:'release_status',scope_id:scope}),{enabled:false,enrolled:false});
  await call(outsider,{action:'admin_snapshot'},403,'forbidden');
  await call(null,{action:'admin_snapshot'},401,'authentication_required');
  await call(admin,{action:'admin_snapshot'},403,'origin_forbidden','https://foreign.example.invalid');
  const denied=await http(REST+'/rpc/dalil_opportunities_release_dispatch',{method:'POST',token:pro.token,body:{p_action:'release_status',p_args:[pro.id,scope]}});
  assert.ok([401,403,404].includes(denied.status),'browser must not call privileged RPC');
  psql("update dalil_opportunities_pilot.settings set enabled=true where singleton; update dalil_opportunities_pilot.push_settings set enabled=true where singleton;");
  await call(pro,{action:'enroll',scope_id:scope,consent:true},403,'forbidden');
  assert.equal(await call(admin,{action:'enroll',scope_id:scope,consent:true}),'enrolled');
  const subscribe={action:'push_subscribe',scope_id:scope,endpoint,p256dh:'A'.repeat(87),auth:'B'.repeat(22),language:'fr',consent:true};
  await call(pro,{...subscribe,consent:false},400,'consent_required');
  assert.equal(await call(pro,subscribe),'subscribed');
  const rid=await call(admin,{action:'submit',source:'phone',requester_kind:'individual',title:'Demande finale fictive',description:'Données de recette uniquement',category:'Traiteur',governorate:'Sousse',city:'Sousse',urgency:'normal',deadline:new Date(Date.now()+7*86400000).toISOString().slice(0,10),budget_min:100,budget_max:200,name:'FIXTURE FINAL',company:'',phone:'+21600000009',whatsapp:'',email:'fixture@example.invalid',consent:true});
  assert.match(rid,/^[a-f0-9-]{36}$/);
  assert.equal((await call(pro,{action:'notifications',scope_id:scope})).length,0);
  assert.equal(await call(admin,{action:'approve',request_id:rid,scope_ids:[scope]}),'approved');
  const notices=await call(pro,{action:'notifications',scope_id:scope});
  assert.equal(notices.length,1);assert.equal(notices[0].request_id,rid);
  assert.equal(notices[0].phone,undefined);
  const sent=[];
  const worker=()=>dispatchOpportunityPush({enabled:true,rpc:async(name,args)=>(await rpc('dalil_opportunities_worker_dispatch',{p_action:name,p_args:args}))[0].result,send:async payload=>sent.push(payload)});
  assert.equal((await worker()).sent,1);assert.equal((await worker()).sent,0);
  assert.equal(sent.length,1);assert.doesNotMatch(JSON.stringify(sent[0].notification),/FIXTURE FINAL|00000009|fixture@example.invalid/);
  assert.equal(await call(pro,{action:'balance',scope_id:scope}),5);
  const row=(await call(pro,{action:'list',scope_id:scope}))[0];
  assert.equal(row.unlock_status,'locked');assert.equal(row.phone,undefined);
  await call(outsider,{action:'unlock',request_id:rid,scope_id:scope},403,'forbidden');
  assert.equal(await call(pro,{action:'unlock',request_id:rid,scope_id:scope}),'unlocked');
  assert.equal(await call(pro,{action:'unlock',request_id:rid,scope_id:scope}),'already_unlocked');
  assert.equal(await call(pro,{action:'balance',scope_id:scope}),4);
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope' and kind='prospect';",{scope}),'1');
  assert.equal(await call(pro,{action:'report',request_id:rid,scope_id:scope,reason:'invalid_contact'}),'reported');
  const snapshot=await call(admin,{action:'admin_snapshot'});
  const report=snapshot.reports.find(x=>x.request_id===rid);
  assert.ok(report);assert.equal(report.phone,undefined);
  assert.equal(await call(admin,{action:'decide_report',report_id:report.id,verified:true,reason:'invalid_contact',verification_note:'Fixture vérifiée'}),'refunded');
  assert.equal(await call(pro,{action:'balance',scope_id:scope}),5);
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope';",{scope}),'0');
  assert.equal(await call(pro,{action:'push_unsubscribe',scope_id:scope,endpoint}),'unsubscribed');
  assert.equal(await call(pro,{action:'push_status',scope_id:scope,endpoint}),false);
  assert.equal(await call(admin,{action:'close_request',request_id:rid,withdraw_consent:true}),'withdrawn');
  assert.equal((await call(pro,{action:'notifications',scope_id:scope})).length,0);
  assert.equal((await worker()).sent,0);
  console.log('PASS: authenticated real HTTP + PostgREST + exact release SQL; approval/alert/contact/debit/refund/consent. No real send.');
 }finally{await new Promise(resolve=>server.close(resolve));}
});
