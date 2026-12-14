import assert from 'node:assert/strict';
import {probeHandler} from './probe.mjs';
const host='https://abcdefghijklmnopqrst.supabase.co';
const env={SUPABASE_URL:host,SUPABASE_ANON_KEY:'synthetic-anon',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',AIRTABLE_BASE_ID:'appABCDEFGHIJKLMN',AIRTABLE_TOKEN:'synthetic-airtable',RESEND_API_KEY:'synthetic-resend',DALIL_ESSENTIAL_CRON_SECRET:'a'.repeat(64),DALIL_ESSENTIAL_RECEIPT_SECRET:'b'.repeat(64),DALIL_ESSENTIAL_RESERVATION_ENABLED:'true\n',DALIL_ESSENTIAL_PUBLICATION_ENABLED:'false',DALIL_ESSENTIAL_AUTOMATIONS_VERIFIED:'false',DALIL_ESSENTIAL_DIRECTORY_UI_VERIFIED:'false',DALIL_ESSENTIAL_EMAIL_ENABLED:'false',DALIL_ESSENTIAL_RECEIPT_ENABLED:'true\n'};
const user={id:'00000000-0000-4000-8000-000000000001'};
const origin='https://dalil-tounes.com';
let count=0;
const check=(x,label)=>{assert.ok(x,label);count++};
const eq=(a,b,label)=>{assert.deepEqual(a,b,label);count++};
function fixture(opts={}){
 const calls=[];let authCount=0;let adminCount=0;
 const fn=async (input,init)=>{
  const url=new URL(input);calls.push({path:url.pathname,host:url.host,method:init.method,headers:init.headers,query:url.searchParams,body:init.body});
  if(url.host===new URL(host).host&&url.pathname==='/auth/v1/user'){authCount++;return Response.json(opts.auth===false?{}:user)}
  if(url.host===new URL(host).host&&url.pathname==='/rest/v1/rpc/dalil_registration_is_admin'){adminCount++;return Response.json(opts.admin!==false&&!(opts.revoke&&adminCount>1))}
  if(url.host===new URL(host).host&&url.pathname==='/rest/v1/rpc/dalil_essential_attention_counts'){if(opts.dbFail)return Response.json({}, {status:503});return Response.json(opts.badCounts?{review:-1}:{closurePending:0,expiredLease:0,review:0})}
  if(url.host==='api.airtable.com'){if(opts.airFail)throw Error('synthetic-secret-error');return Response.json({records:opts.badAir?[{},{}]:[{id:'synthetic-private-record',fields:{marker:'synthetic-private-value'}}]})}
  throw Error('unexpected network request');
 };
 const run=probeHandler({...env,...opts.env},fn);
 return {calls,run,counts:()=>({authCount,adminCount})};
}
const req=(opts={})=>new Request(host+'/functions/v1/admin-essential-readiness'+(opts.query||''),{method:opts.method||'POST',headers:{...(opts.origin===null?{}:{Origin:opts.origin||origin}),...(opts.token===false?{}:{Authorization:'Bearer synthetic-user-token'})},...(opts.body===undefined?{}:{body:opts.body})});
let f=fixture(),r=await f.run(req({origin:'https://example.invalid'}));eq(r.status,403,'foreign origin');eq(f.calls.length,0,'no call foreign origin');
f=fixture();r=await f.run(req({origin:null}));eq(r.status,403,'missing origin');eq(f.calls.length,0,'no call missing origin');
f=fixture();r=await f.run(req({method:'OPTIONS',token:false}));eq(r.status,204,'preflight');eq(f.calls.length,0,'no call preflight');
f=fixture();r=await f.run(req({method:'GET'}));eq(r.status,405,'method');eq(f.calls.length,0,'no call GET');
f=fixture();r=await f.run(req({query:'?requestId=fixture'}));eq(r.status,400,'query');eq(f.calls.length,0,'no query access');
f=fixture();r=await f.run(req({body:'{}'}));eq(r.status,400,'payload');eq(f.calls.length,0,'no body access');
f=fixture();r=await f.run(req({token:false}));eq(r.status,403,'no token');eq(f.calls.length,0,'no provider access');
f=fixture({auth:false});r=await f.run(req());eq(r.status,403,'invalid user');eq(f.calls.length,1,'no admin or privileged calls');
f=fixture({admin:false});r=await f.run(req());eq(r.status,403,'not admin');eq(f.calls.length,2,'no privileged calls');
f=fixture({revoke:true});r=await f.run(req());eq(r.status,403,'revoked admin');eq(await r.json(),{ok:false,error:'admin_required'},'no diagnostic leakage after revoke');
f=fixture();r=await f.run(req());eq(r.status,200,'admin');const body=await r.json();eq(body.readOnly,true,'read-only marker');eq(body.transport,{database:'confirmed',airtable:'confirmed',resend:'not_tested',vaultMatch:'not_tested',workerInvocation:'not_tested'},'honest diagnostic scope');eq(body.flags.DALIL_ESSENTIAL_RESERVATION_ENABLED,'enabled','actual reservation parser');eq(body.flags.DALIL_ESSENTIAL_RECEIPT_ENABLED,'invalid','strict receipt parser');eq(body.flags.DALIL_ESSENTIAL_PUBLICATION_ENABLED,'disabled','publication off');eq(f.counts(),{authCount:2,adminCount:2},'authority rechecked');check(f.calls.every(c=>c.method==='GET'||['/rest/v1/rpc/dalil_registration_is_admin','/rest/v1/rpc/dalil_essential_attention_counts'].includes(c.path)),'only read RPCs and GET');check(!f.calls.some(c=>c.host==='api.resend.com'),'never contacts Resend');check(!JSON.stringify(body).includes('synthetic-'),'no credentials or private record in output');const air=f.calls.find(c=>c.host==='api.airtable.com');eq(air.query.get('maxRecords'),'1','bounded Airtable');eq(air.query.getAll('fields[]').length,1,'single field');eq(r.headers.get('Cache-Control'),'no-store','no cache');
f=fixture({dbFail:true,airFail:true});r=await f.run(req());const bad=await r.json();eq(bad.transport.database,'unconfirmed','db failure');eq(bad.transport.airtable,'unconfirmed','air failure');check(!JSON.stringify(bad).includes('synthetic-secret-error'),'sanitized exception');
f=fixture({badCounts:true,badAir:true});r=await f.run(req());const malformed=await r.json();eq(malformed.transport.database,'unconfirmed','invalid counts');eq(malformed.transport.airtable,'unconfirmed','invalid response');
f=fixture({env:{AIRTABLE_TOKEN:'',SUPABASE_SERVICE_ROLE_KEY:'synthetic-anon',RESEND_API_KEY:'',DALIL_ESSENTIAL_RECEIPT_SECRET:''}});r=await f.run(req());const missing=await r.json();eq(missing.config.service,false,'swapped keys');eq(missing.config.airtable,false,'missing token');eq(missing.config.resend,false,'no resend key');eq(missing.config.receiptSecret,false,'missing receipt secret');eq(f.calls.length,4,'no privileged requests if config invalid');
f=fixture({env:{SUPABASE_URL:'https://example.invalid'}});r=await f.run(req());eq(r.status,403,'foreign config');eq(f.calls.length,0,'no foreign API calls');
console.log(`FIN RECETTE DIAGNOSTIC ESSENTIEL ${count}/${count}`);
