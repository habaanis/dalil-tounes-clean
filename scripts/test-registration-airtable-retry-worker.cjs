const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const ts = require('typescript');
const path = 'supabase/functions/dalil-registration-airtable-retry-worker/index.ts';
const source = fs.readFileSync(path,'utf8');
const compiled = ts.transpileModule(source,{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,strict:true}});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const exportsObj={};
vm.runInNewContext(compiled.outputText,{exports:exportsObj,module:{exports:exportsObj},require:n=>{assert.ok(n.startsWith('jsr:'));return {};},Deno:{serve(){}},crypto:webcrypto,TextEncoder,AbortSignal,URLSearchParams,Request,Response,Date,fetch:()=>{throw Error('real fetch forbidden')},console:{error(){}}});
const {eligible,dueFilter,sameSecret,makeHandler}=exportsObj;
const id='7e601d4c-d502-4034-8692-5e4abce7310a';
const rec='rec12345678901234';
const secret='synthetic-only-retry-secret-123456789012345';
const now=Date.parse('2026-01-01T12:00:00Z');
const iso=(n)=>new Date(n).toISOString();
const job=(over={})=>({suggestion_id:id,channel:'airtable',status:'failed',attempts:1,updated_at:iso(now-360000),first_attempt_at:iso(now-600000),lease_token:null,lease_expires_at:null,last_error:'airtable_rejected_502',...over});
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
let passed=0;
async function test(name,fn){await fn();console.log('PASS',name);passed++;}
function fixture(options={}){
  const env={DALIL_REGISTRATION_AIRTABLE_RETRY_SECRET:secret,DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED:'true',DALIL_REGISTRATION_AIRTABLE_RETRY_ALERTS_ENABLED:'true',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-only-key',RESEND_API_KEY:'fake-only-resend',...options.env};
  const rows=(options.rows??[job()]).map(r=>({...r}));
  const calls=[], deliveries=[], alerts=[];
  const expired=(r)=>r.status==='running'&&r.lease_expires_at!==null&&Date.parse(r.lease_expires_at)<=now;
  const summary=(r)=>({airtable:{status:r.status,attempts:r.attempts,last_error:r.last_error}});
  const fetcher=async(raw,opt={})=>{
    const u=new URL(raw);const method=opt.method??'GET';const params=u.searchParams;const data=opt.body?JSON.parse(opt.body):null;
    calls.push({url:raw,method,data});
    if(u.hostname==='api.resend.com'){
      assert.equal(u.pathname,'/emails');assert.equal(method,'POST');assert.equal(opt.headers.Authorization,'Bearer fake-only-resend');
      alerts.push({data,key:opt.headers['Idempotency-Key']});
      if(options.alertThrows)throw Error('simulated timeout');
      return response(options.alertBody??{id:'synthetic-provider-id'},options.alertStatus??200);
    }
    assert.equal(u.hostname,'synthetic.invalid');assert.equal(opt.headers.Authorization,'Bearer fake-only-key');
    if(u.pathname==='/functions/v1/sync-suggestion-to-airtable'){
      const r=rows.find(x=>x.suggestion_id===data.id&&x.channel==='airtable');assert.ok(r);assert.equal(r.status,'running');assert.equal(data.delivery_token,r.lease_token);assert.equal(data.background_retry,true);
      deliveries.push(data);
      if(options.deliveryThrows)throw Error('simulated timeout');
      return response(options.deliveryBody??{success:true,airtable_record_id:rec},options.deliveryStatus??200);
    }
    assert.ok(u.pathname.startsWith('/rest/v1/'));
    if(u.pathname.endsWith('/rpc/dalil_registration_refresh_delivery_status')){
      assert.equal(method,'POST');const r=rows.find(x=>x.suggestion_id===data.p_id&&x.channel==='airtable');assert.ok(r);
      if(options.refreshFail)return response({},500);
      if(expired(r)){Object.assign(r,{status:'failed',last_error:'delivery_interrupted',lease_token:null,lease_expires_at:null,updated_at:iso(now)});}
      return response(summary(r));
    }
    if(u.pathname.endsWith('/rpc/dalil_registration_finish_delivery')){
      assert.equal(method,'POST');assert.equal(data.p_channel,'airtable');const r=rows.find(x=>x.suggestion_id===data.p_id&&x.channel==='airtable');assert.ok(r);
      if(options.finishFail)return response({},500);
      if(r.status==='running'&&r.lease_token===data.p_token){Object.assign(r,{status:data.p_status,provider_id:data.p_provider_id,last_error:data.p_error,lease_token:null,lease_expires_at:null,updated_at:iso(now)});}
      return response(options.finishMismatch?{airtable:{status:'running',attempts:r.attempts}}:summary(r));
    }
    assert.ok(u.pathname.endsWith('/dalil_registration_integration_jobs'));assert.equal(params.get('channel'),'eq.airtable');
    if(method==='GET'){
      assert.equal(params.get('limit'),'3');
      if(options.listFail)return response({},500);
      if(options.invalidList)return response({});
      if(params.get('status')==='eq.running'){
        assert.equal(params.get('attempts'),'gte.5');return response(rows.filter(r=>r.channel==='airtable'&&r.attempts>=5&&expired(r)).slice(0,3));
      }
      if(params.get('status')==='eq.failed'){
        assert.equal(params.get('attempts'),'gte.5');assert.equal(params.get('or'),'(last_error.is.null,last_error.not.like.retry_alert_*)');
        return response(rows.filter(r=>r.channel==='airtable'&&r.status==='failed'&&r.attempts>=5&&!r.last_error?.startsWith('retry_alert_')).slice(0,3));
      }
      assert.equal(params.get('or'),dueFilter(now));
      return response(rows.filter(r=>r.channel==='airtable'&&eligible(r,now)).slice(0,3));
    }
    assert.equal(method,'PATCH');assert.equal(opt.headers.Prefer,'return=representation');
    const r=rows.find(x=>`eq.${x.suggestion_id}`===params.get('suggestion_id')&&x.channel==='airtable');
    if(!r)return response([]);
    for(const k of ['status','attempts','updated_at','last_error','lease_token','lease_expires_at']){
      const val=params.get(k);if(!val)continue;
      if(val==='is.null'&&r[k]!==null)return response([]);
      if(val.startsWith('eq.')&&String(r[k])!==val.slice(3))return response([]);
      if(val.startsWith('lte.')&&(!r[k]||Date.parse(r[k])>Date.parse(val.slice(4))))return response([]);
    }
    if(options.loseClaim&&data.status==='running')return response([]);
    if(options.loseAlertClaim&&data.last_error?.startsWith('retry_alert_claimed:'))return response([]);
    if(options.alertSaveFail&&data.last_error?.startsWith('retry_alert_sent:'))return response({},500);
    Object.assign(r,data);
    return response([{...r}]);
  };
  const handler=makeHandler(n=>env[n],fetcher,()=>now);
  const run=async(headers={},method='POST')=>{const r=await handler(new Request('https://synthetic.invalid/worker',{method,headers:{'x-dalil-registration-retry-secret':secret,...headers}}));return {http:r.status,...await r.json()};};
  return {rows,calls,deliveries,alerts,run};
}
(async()=>{
  for(const [n,m] of [[0,5],[1,5],[2,15],[3,30],[4,60]]) await test(`backoff ${n}: exact boundary and one ms before`,()=>{let r=job({attempts:n,status:n?'failed':'pending',updated_at:iso(now-m*60000)});assert.equal(eligible(r,now),true);assert.equal(eligible({...r,updated_at:iso(now-m*60000+1)},now),false);});
  for(const [label,over] of [['completed',{status:'ok'}],['exhausted',{attempts:5}],['invalid UUID',{suggestion_id:'bad'}],['invalid attempts',{attempts:1.2}],['invalid time',{updated_at:'bad'}],['running lease still active',{status:'running',lease_expires_at:iso(now+1)}],['running lease absent',{status:'running'}],['pending with attempts',{status:'pending'}],['failed without attempts',{attempts:0}]])await test(`ineligible: ${label}`,()=>assert.equal(eligible(job(over),now),false));
  await test('expired lease eligible',()=>assert.equal(eligible(job({status:'running',lease_expires_at:iso(now-1)}),now),true));
  await test('secret comparison equal and unequal',async()=>{assert.equal(await sameSecret(secret,secret),true);assert.equal(await sameSecret(secret,secret+'x'),false);assert.equal(await sameSecret('short','short'),false)});
  await test('wrong secret stops before any fetch',async()=>{const f=fixture();assert.equal((await f.run({'x-dalil-registration-retry-secret':'wrong'})).http,401);assert.equal(f.calls.length,0)});
  await test('browser origin denied',async()=>{const f=fixture();assert.equal((await f.run({origin:'https://synthetic.invalid'})).http,403);assert.equal(f.calls.length,0)});
  await test('GET denied',async()=>{const f=fixture();assert.equal((await f.run({},'GET')).http,405);assert.equal(f.calls.length,0)});
  await test('disabled worker has no fetch',async()=>{const f=fixture({env:{DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED:'false'}});assert.equal((await f.run()).enabled,false);assert.equal(f.calls.length,0)});
  await test('missing configuration has no fetch',async()=>{const f=fixture({env:{SUPABASE_SERVICE_ROLE_KEY:''}});assert.equal((await f.run()).http,503);assert.equal(f.calls.length,0)});
  await test('empty queue has no delivery',async()=>{const f=fixture({rows:[]});const r=await f.run();assert.equal(r.http,200);assert.equal(r.selected,0);assert.equal(f.deliveries.length+f.alerts.length,0)});
  await test('notification job never replayed',async()=>{const f=fixture({rows:[job({channel:'notification'})]});await f.run();assert.equal(f.deliveries.length+f.alerts.length,0);assert.equal(f.rows[0].attempts,1)});
  await test('one failed job recovered; next pass sends nothing',async()=>{const f=fixture();const r=await f.run();assert.equal(r.recovered,1);assert.equal(f.rows[0].status,'ok');assert.equal(f.rows[0].provider_id,rec);await f.run();assert.equal(f.deliveries.length,1);assert.equal(f.alerts.length,0)});
  await test('compare-and-swap loss does not deliver',async()=>{const f=fixture({loseClaim:true});const r=await f.run();assert.equal(r.skipped,1);assert.equal(f.deliveries.length,0)});
  await test('two concurrent passes deliver once',async()=>{const f=fixture();await Promise.all([f.run(),f.run()]);assert.equal(f.deliveries.length,1);assert.equal(f.rows[0].status,'ok')});
  await test('database list failure stops dispatch',async()=>{const f=fixture({listFail:true});assert.equal((await f.run()).http,503);assert.equal(f.deliveries.length+f.alerts.length,0)});
  await test('malformed job list rejected',async()=>{const f=fixture({invalidList:true});assert.equal((await f.run()).http,503);assert.equal(f.deliveries.length,0)});
  await test('refresh failure prevents delivery',async()=>{const f=fixture({refreshFail:true});assert.equal((await f.run()).http,503);assert.equal(f.deliveries.length,0)});
  await test('invalid provider success is failed',async()=>{const f=fixture({deliveryBody:{success:true,airtable_record_id:'invalid'}});const r=await f.run();assert.equal(r.failed,1);assert.equal(f.rows[0].status,'failed')});
  await test('502 failure stored without email before limit',async()=>{const f=fixture({deliveryStatus:502});assert.equal((await f.run()).failed,1);assert.equal(f.rows[0].last_error,'airtable_rejected_502');assert.equal(f.alerts.length,0)});
  await test('unknown delivery result remains retryable',async()=>{const f=fixture({deliveryThrows:true});assert.equal((await f.run()).failed,1);assert.equal(f.rows[0].last_error,'airtable_delivery_unconfirmed')});
  await test('finish error reported as unconfirmed',async()=>{const f=fixture({finishFail:true});const r=await f.run();assert.equal(r.http,503);assert.equal(r.unconfirmed,1);assert.equal(r.recovered,0)});
  await test('finish mismatch reported as unconfirmed',async()=>{const f=fixture({finishMismatch:true});const r=await f.run();assert.equal(r.http,503);assert.equal(r.unconfirmed,1)});
  const exhausted=()=>job({attempts:5,updated_at:iso(now-3600000),last_error:'retry_exhausted:airtable_rejected_502'});
  await test('last permitted attempt triggers one admin alert',async()=>{const f=fixture({rows:[job({attempts:4,updated_at:iso(now-3600000)})],deliveryStatus:502});const r=await f.run();assert.equal(r.exhausted,1);assert.equal(r.alertsSent,1);assert.equal(f.rows[0].attempts,5);assert.equal(f.alerts.length,1);await f.run();assert.equal(f.alerts.length,1);assert.equal(f.deliveries.length,1)});
  await test('exhausted job never dispatched again',async()=>{const f=fixture({rows:[exhausted()]});await f.run();assert.equal(f.deliveries.length,0);assert.equal(f.alerts.length,1);assert.ok(f.alerts[0].key.includes(id));assert.equal(f.alerts[0].data.to.length,2)});
  await test('disabled alerts never sent',async()=>{const f=fixture({rows:[exhausted()],env:{DALIL_REGISTRATION_AIRTABLE_RETRY_ALERTS_ENABLED:'false'}});await f.run();assert.equal(f.alerts.length,0)});
  await test('expired final lease handled without extra delivery',async()=>{const f=fixture({rows:[job({attempts:5,status:'running',lease_token:id,lease_expires_at:iso(now-1)})]});const r=await f.run();assert.equal(r.exhausted,1);assert.equal(f.deliveries.length,0);assert.equal(f.alerts.length,1)});
  await test('alert timeout marked unknown, not sent again',async()=>{const f=fixture({rows:[exhausted()],alertThrows:true});assert.equal((await f.run()).alertsUnconfirmed,1);assert.ok(f.rows[0].last_error.startsWith('retry_alert_unknown:'));await f.run();assert.equal(f.alerts.length,1)});
  await test('provider rejection marked rejected, not sent again',async()=>{const f=fixture({rows:[exhausted()],alertStatus:400});assert.equal((await f.run()).alertsUnconfirmed,1);assert.ok(f.rows[0].last_error.startsWith('retry_alert_rejected:'));await f.run();assert.equal(f.alerts.length,1)});
  await test('provider success without ID remains unknown',async()=>{const f=fixture({rows:[exhausted()],alertBody:{}});await f.run();assert.ok(f.rows[0].last_error.startsWith('retry_alert_unknown:'));await f.run();assert.equal(f.alerts.length,1)});
  await test('alert claim lost means no send',async()=>{const f=fixture({rows:[exhausted()],loseAlertClaim:true});await f.run();assert.equal(f.alerts.length,0)});
  await test('alert state save failure leaves durable claim; no blind resend',async()=>{const f=fixture({rows:[exhausted()],alertSaveFail:true});assert.equal((await f.run()).alertsUnconfirmed,1);assert.ok(f.rows[0].last_error.startsWith('retry_alert_claimed:'));await f.run();assert.equal(f.alerts.length,1)});
  await test('two concurrent alert passes send once',async()=>{const f=fixture({rows:[exhausted()]});await Promise.all([f.run(),f.run()]);assert.equal(f.alerts.length,1)});
  console.log(`TOTAL ${passed}/${passed} tests on exact worker; synthetic provider and database, no network`);
})().catch(err=>{console.error(err);process.exitCode=1;});
