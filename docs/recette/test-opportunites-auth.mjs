// Integration test: real local Supabase Auth HTTP requests + actual PostgreSQL.
// No production network, no real users, no SDK mocks, no persistent infrastructure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createOpportunityHttpHandler } from './opportunites-commerciales-http.mjs';
import { dispatchOpportunityPush } from './opportunites-commerciales-push-worker.mjs';

const origin='http://127.0.0.1:19999';
const container='dalil-recipe-db';
const database='dalil_opportunities_recipe';
if(process.env.GITHUB_ACTIONS!=='true')throw new Error('isolated_ci_only');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const scopes=['recipe-auth-a','recipe-auth-b','recipe-auth-c'];

async function authRequest(path,{method='GET',token,body}={}){
  const res=await fetch(origin+path,{
    method,redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})
  });
  const json=await res.json().catch(()=>({}));
  return {status:res.status,json};
}
async function account(label){
  const email=label+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const signup=await authRequest('/signup',{method:'POST',body:{email,password}});
  assert.equal(signup.status,200,'fixture signup must succeed');
  const login=await authRequest('/token?grant_type=password',{method:'POST',body:{email,password}});
  assert.equal(login.status,200,'password login must succeed');
  const token=login.json.access_token;
  assert.ok(typeof token==='string'&&token.length>20,'missing signed token');
  const verified=await authRequest('/user',{token});
  assert.equal(verified.status,200,'real Auth verification must succeed');
  assert.ok(UUID.test(verified.json.id));
  assert.equal(verified.json.is_anonymous,false);
  const wrong=await authRequest('/token?grant_type=password',{method:'POST',body:{email,password:password+'bad'}});
  assert.ok(wrong.status>=400&&wrong.status<500,'wrong password accepted');
  return {id:verified.json.id,token};
}
function psql(sql,variables={},useServiceRole=true){
  // psql performs literal quoting using :'variable'. No value interpolated into SQL.
  // Container and database names are constants and cannot target production.
  const args=['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'];
  for(const [key,value] of Object.entries(variables)){
    if(!/^[a-z][a-z0-9]*$/.test(key)||typeof value!=='string')throw new Error('invalid_fixture_variable');
    args.push('-v',key+'='+value);
  }
  try{
    return execFileSync('docker',args,{input:(useServiceRole?'SET ROLE service_role;\n':'')+sql+'\n',encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
  }catch(error){
    const message=/ERROR:\s+([a-z_]+)\s*(?:\n|$)/.exec(String(error.stderr||''))?.[1];
    throw new Error(message||'fixture_database_error');
  }
}
function dbQuery(sql,params){
  // Only for the gateway's static SELECT statements in this disposable fixture.
  if(!/^select /i.test(sql)||sql.includes(';')||!sql.includes('dalil_opportunities_pilot.'))throw new Error('unexpected_fixture_query');
  const variables={};
  const literal=sql.replace(/\$(\d+)\b/g,(_match,index)=>{
    const value=params[Number(index)-1];
    if(value===null)return 'NULL';
    const name='p'+index;
    if(Array.isArray(value)){
      // The test only invites these exact synthetic scope IDs.
      if(value.some(item=>!scopes.includes(item)))throw new Error('unexpected_fixture_scope');
      variables[name]='{'+value.join(',')+'}';
    }else if(['string','number','boolean'].includes(typeof value))variables[name]=String(value);
    else throw new Error('invalid_fixture_parameter');
    return ":'"+name+"'";
  });
  const output=psql("select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from ("+literal+") r;",variables);
  return {rows:JSON.parse(output)};
}
const auth={getUser:async token=>{
  const result=await authRequest('/user',{token});
  return result.status===200?{data:{user:result.json},error:null}:{data:{user:null},error:'authentication_required'};
}};
const db={query:async(_sql,params,action)=>({rows:JSON.parse(psql("select public.dalil_opportunities_pilot_dispatch(:'action',:'args'::jsonb);",{action,args:JSON.stringify(params)}))})};
const testOrigin='https://recipe.example.invalid';
const handler=createOpportunityHttpHandler({enabled:true,origins:[testOrigin],auth,db});
const run=async(account,body)=>{
 const response=await handler(new Request('https://edge.example.invalid/functions/v1/dalil-opportunities-pilot',{method:'POST',headers:{origin:testOrigin,'content-type':'application/json',authorization:'Bearer '+account.token},body:JSON.stringify(body)}));
 return {status:response.status,body:await response.json()};
};
const expect=async(account,body,status,code='ok')=>{
  const result=await run(account,body);
  assert.equal(result.status,status,body.action+' response status');
  assert.equal(result.body.code,code,body.action+' response code');
  return result.body.data;
};

test('real Auth login, scope isolation, alert, unlock and contact book end to end',async()=>{
  assert.equal(psql('select current_database();',{},false),database);
  const admin=await account('recipe-admin');
  const a=await account('recipe-pro-a');
  const b=await account('recipe-pro-b');
  const c=await account('recipe-pro-c');
  // IDs come from the genuine Auth /user response, never from request bodies.
  psql("insert into public.admins(id) values(:'adminid'::uuid);",{adminid:admin.id},false);
  for(const [scope,user] of [[scopes[0],a],[scopes[1],b],[scopes[2],c]]){
    psql("insert into public.entreprise(id,approved,cv_business_status) values(:'scope',true,'published');\ninsert into public.dalil_business_connect_pilots(scope_id,enabled) values(:'scope',true);\ninsert into public.professional_profile_access(user_id,entreprise_id) values(:'userid'::uuid,:'scope');",{scope,userid:user.id},false);
    assert.equal(await expect(admin,{action:'enroll',scope_id:scope,consent:true},200),'enrolled');
  }
  // Only test devices and a fake transport; never send a real push.
  psql("update dalil_opportunities_pilot.push_settings set enabled=true where singleton;",{},false);
  const endpoint='https://fcm.googleapis.com/fcm/send/auth-recipe-fixture';
  const registration={action:'push_subscribe',scope_id:scopes[0],endpoint,p256dh:'A'.repeat(87),auth:'B'.repeat(22),language:'ar',consent:true};
  await expect(a,{...registration,consent:false},400,'consent_required');
  await expect(b,registration,403,'forbidden');
  assert.equal(await expect(a,registration,200),'subscribed');
  assert.equal(await expect(a,{action:'push_status',scope_id:scopes[0],endpoint},200),true);
  assert.equal(await expect(b,{action:'push_status',scope_id:scopes[1],endpoint},200),false);
  await expect(a,{action:'balance',scope_id:scopes[1]},403,'forbidden');
  await expect(a,{action:'enroll',scope_id:scopes[0],consent:true},403,'forbidden');
  await expect(a,{action:'balance',scope_id:scopes[0],actor:admin.id},400,'invalid_input');
  const [header,payload,signature]=a.token.split('.');
  assert.ok(header&&payload&&signature);
  const forged={token:header+'.'+payload+'.'+(signature[0]==='A'?'B':'A')+signature.slice(1)};
  await expect(forged,{action:'balance',scope_id:scopes[0]},401,'authentication_required');
  const anonymous=await authRequest('/signup',{method:'POST',body:{data:{}}});
  assert.equal(anonymous.status,200,'anonymous fixture signup');
  assert.ok(typeof anonymous.json.access_token==='string');
  await expect({token:anonymous.json.access_token},{action:'balance',scope_id:scopes[0]},401,'authentication_required');

  const rid=await expect(admin,{
    action:'submit',source:'phone',requester_kind:'individual',
    title:'Demande Auth fictive',description:'Démonstration sans données réelles',
    category:'Traiteur',governorate:'Sousse',city:'Sousse',urgency:'normal',
    deadline:new Date(Date.now()+7*86400000).toISOString().slice(0,10),
    budget_min:100,budget_max:200,name:'DEMO AUTH',company:'',
    phone:'+21600000003',whatsapp:'',email:'fixture@example.invalid',consent:true
  },200);
  assert.ok(UUID.test(rid));
  assert.equal((await expect(a,{action:'notifications',scope_id:scopes[0]},200)).length,0);
  assert.equal(await expect(admin,{action:'approve',request_id:rid,scope_ids:scopes.slice(0,2)},200),'approved');
  const alerts=await expect(a,{action:'notifications',scope_id:scopes[0]},200);
  assert.equal(alerts.length,1);assert.equal(alerts[0].request_id,rid);
  assert.equal(alerts[0].read_at,null);assert.equal(alerts[0].phone,undefined);
  assert.equal((await expect(c,{action:'notifications',scope_id:scopes[2]},200)).length,0);
  const statements={
    push_tick:'select dalil_opportunities_pilot.push_tick() as result',
    push_claim:'select dalil_opportunities_pilot.push_claim() as result',
    push_prepare:'select dalil_opportunities_pilot.push_prepare($1::uuid,$2::uuid) as result',
    push_ack:'select dalil_opportunities_pilot.push_ack($1::uuid,$2::uuid,$3::text) as result'
  };
  const deliveries=[];
  const rpc=async(name,args)=>{if(!Object.hasOwn(statements,name))throw Error('unexpected_worker_action');return JSON.parse(psql("select public.dalil_opportunities_worker_dispatch(:'action',:'args'::jsonb);",{action:name,args:JSON.stringify(args)}))[0].result;};
  const worker=()=>dispatchOpportunityPush({enabled:true,rpc,send:async payload=>deliveries.push(payload)});
  const delivered=await worker();
  assert.equal(delivered.sent,1);
  assert.equal(deliveries.length,1);
  assert.equal(deliveries[0].subscription.endpoint,endpoint);
  assert.equal(deliveries[0].notification.title,'فرصة مهنية جديدة');
  assert.equal(deliveries[0].notification.url,'/dashboard/entreprise');
  assert.doesNotMatch(JSON.stringify(deliveries[0].notification),/DEMO AUTH|fixture@example.invalid|00000003/);
  assert.equal((await worker()).sent,0,'same alert must not be sent twice');
  assert.equal(await expect(a,{action:'balance',scope_id:scopes[0]},200),5);
  await expect(b,{action:'mark_notification_read',request_id:rid,scope_id:scopes[0]},403,'forbidden');
  assert.equal(await expect(a,{action:'mark_notification_read',request_id:rid,scope_id:scopes[0]},200),'read');
  assert.equal(await expect(a,{action:'balance',scope_id:scopes[0]},200),5);
  assert.ok((await expect(a,{action:'notifications',scope_id:scopes[0]},200))[0].read_at);
  const before=await expect(a,{action:'list',scope_id:scopes[0]},200);
  assert.equal(before[0].unlock_status,'locked');
  assert.equal(before[0].phone,undefined);assert.equal(before[0].email,undefined);
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope';",{scope:scopes[0]},false),'0');
  await expect(c,{action:'unlock',request_id:rid,scope_id:scopes[2]},403,'ineligible');
  assert.equal(await expect(a,{action:'unlock',request_id:rid,scope_id:scopes[0]},200),'unlocked');
  assert.equal(await expect(a,{action:'unlock',request_id:rid,scope_id:scopes[0]},200),'already_unlocked');
  assert.equal(await expect(a,{action:'balance',scope_id:scopes[0]},200),4);
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope' and kind='prospect';",{scope:scopes[0]},false),'1');
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope';",{scope:scopes[1]},false),'0');
  await expect(b,{action:'report',request_id:rid,scope_id:scopes[1],reason:'no_reply'},409,'unavailable');
  assert.equal(await expect(a,{action:'report',request_id:rid,scope_id:scopes[0],reason:'quote_refused'},200),'reported');
  assert.equal(await expect(a,{action:'balance',scope_id:scopes[0]},200),4);
  assert.equal(await expect(admin,{action:'close_request',request_id:rid,withdraw_consent:true},200),'withdrawn');
  assert.equal((await expect(a,{action:'notifications',scope_id:scopes[0]},200)).length,0);
  await expect(b,{action:'unlock',request_id:rid,scope_id:scopes[1]},409,'unavailable');
  assert.equal(psql("select count(*) from public.dalil_business_connect_contacts where scope_id=:'scope';",{scope:scopes[0]},false),'0');
  assert.equal(await expect(a,{action:'push_unsubscribe',scope_id:scopes[0],endpoint},200),'unsubscribed');
  assert.equal(await expect(a,{action:'push_status',scope_id:scopes[0],endpoint},200),false);
  assert.equal((await worker()).sent,0);
});
