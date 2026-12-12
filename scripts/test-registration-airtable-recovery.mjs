import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import ts from 'typescript';

// No network, no real credentials, no production data. Transpile exact source.
const id='7e601d4c-d502-4034-8692-5e4abce7310a';
const token='9d601d4c-d502-4034-8692-5e4abce7310a';
const rec='rec12345678901234';
const secret='synthetic-retry-secret-1234567890-abcdefgh';
const now=Date.now();
const env={AIRTABLE_TOKEN:'fake-airtable',AIRTABLE_BASE_ID:'fake-base',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service',DALIL_REGISTRATION_AIRTABLE_RETRY_SECRET:secret,DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED:'true'};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
let passed=0;
const test=async(name,fn)=>{await fn();passed++;console.log('PASS',name);};
function load(path,db,fetcher,override={}){
  const exports={};let handler;
  const source=readFileSync(path,'utf8');
  const compiled=ts.transpileModule(source,{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,strict:true}});
  assert.equal(compiled.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const sandbox={exports,module:{exports},require:name=>{
    if(name.startsWith('jsr:'))return {};
    if(name.startsWith('npm:@supabase/'))return {createClient:()=>db};
    if(name.includes('airtableSuggestion'))return {buildAirtableFields:r=>({'Notes internes':`ID Supabase: ${r.id}`})};
    throw Error('unexpected import '+name);
  },Deno:{env:{get:n=>({...env,...override})[n]},serve:h=>{handler=h;}},fetch:fetcher,crypto:webcrypto,TextEncoder,AbortController,AbortSignal,URL,URLSearchParams,Request,Response,Date,setTimeout,clearTimeout,console:{log(){},error(){}}};
  vm.runInNewContext(compiled.outputText,sandbox,{filename:path});
  return {handler,exports};
}
const syncPath='supabase/functions/sync-suggestion-to-airtable/index.ts';
const workerPath='supabase/functions/dalil-registration-airtable-retry-worker/index.ts';
const helperPath='supabase/functions/_shared/companyRegistrationDelivery.ts';
const noFetch=()=>{throw Error('unexpected external fetch');};
function sync({job={status:'running',lease_token:token,lease_expires_at:new Date(now+120000).toISOString()},lookup={records:[]},lookupStatus=200,create={records:[{id:rec}]},createStatus=200,record={id,synced_to_airtable:false,airtable_record_id:null},dbError=false,conflict=false,throws=false}={}){
  const calls=[],updates=[];
  const db={from:table=>{const chain={select(){return chain;},eq(){return chain;},or(){return chain;},update(value){updates.push(value);return chain;},maybeSingle:async()=>table==='dalil_registration_integration_jobs'?{data:job,error:dbError?{}:null}:{data:conflict?null:{id},error:null},single:async()=>({data:record,error:null})};return chain;}};
  const fetcher=async(url,opt)=>{calls.push({url,opt});if(throws)throw Error('timeout');return opt.method==='POST'?response(create,createStatus):response(lookup,lookupStatus);};
  const {handler}=load(syncPath,db,fetcher);
  const run=async(body={id,delivery_token:token},auth='fake-service')=>{const r=await handler(new Request('https://synthetic.invalid/sync',{method:'POST',headers:{authorization:'Bearer '+auth},body:JSON.stringify(body)}));return {status:r.status,...await r.json()};};
  return {calls,updates,run};
}
await test('durable initial delivery creates one record and links original ID',async()=>{const x=sync();assert.equal((await x.run()).airtable_record_id,rec);assert.equal(x.calls.length,2);assert.equal(x.updates.length,1);assert.equal(x.updates[0].airtable_record_id,rec);});
await test('background requires server credential',async()=>{const x=sync();assert.equal((await x.run({id,delivery_token:token,background_retry:true},'bad')).status,403);assert.equal(x.calls.length,0);});
await test('initial durable call requires lease',async()=>{const x=sync();assert.equal((await x.run({id})).status,403);assert.equal(x.calls.length,0);});
await test('wrong lease cannot send',async()=>{const x=sync();assert.equal((await x.run({id,delivery_token:id})).status,409);assert.equal(x.calls.length,0);});
await test('expired lease cannot send',async()=>{const x=sync({job:{status:'running',lease_token:token,lease_expires_at:new Date(now-1).toISOString()}});assert.equal((await x.run()).status,409);assert.equal(x.calls.length,0);});
await test('background does not use a historical row',async()=>{const x=sync({job:null});assert.equal((await x.run({id,delivery_token:token,background_retry:true})).status,409);assert.equal(x.calls.length,0);});
await test('legacy original path remains available',async()=>{const x=sync({job:null});assert.equal((await x.run({id})).status,200);});
await test('database lookup failure blocks all Airtable requests',async()=>{const x=sync({dbError:true});assert.equal((await x.run()).status,503);assert.equal(x.calls.length,0);});
await test('already linked skips Airtable',async()=>{const x=sync({record:{id,synced_to_airtable:true,airtable_record_id:rec}});assert.equal((await x.run()).skipped,true);assert.equal(x.calls.length,0);});
await test('existing Airtable marker reused even with appended notes',async()=>{const x=sync({lookup:{records:[{id:rec}]}});assert.equal((await x.run()).skipped,true);assert.equal(x.calls.length,1);assert.ok(decodeURIComponent(x.calls[0].url).includes('FIND("ID Supabase: '+id+'", {Notes internes})'));});
for(const [name,lookup] of [['ambiguous',{records:[{id:rec},{id:'recABCDEFGHIJKLMN'}]}],['invalid',{}],['paginated',{records:[],offset:'more'}],['invalid record',{records:[{id:'bad'}]}]])await test(name+' lookup never creates',async()=>{const x=sync({lookup});assert.equal((await x.run()).status,502);assert.equal(x.calls.length,1);assert.equal(x.updates.length,0);});
await test('provider 502 never creates after failed search',async()=>{const x=sync({lookupStatus:502});assert.equal((await x.run()).status,502);assert.equal(x.calls.length,1);});
await test('timeout never creates after failed search',async()=>{const x=sync({throws:true});assert.equal((await x.run()).status,502);assert.equal(x.calls.length,1);});
await test('invalid create result never linked',async()=>{const x=sync({create:{records:[{id:'bad'}]}});assert.equal((await x.run()).status,502);assert.equal(x.updates.length,0);});
await test('link conflict does not claim success',async()=>{const x=sync({lookup:{records:[{id:rec}]},conflict:true});assert.equal((await x.run()).status,500);assert.equal(x.calls.length,1);});
await test('partially linked record is not recreated',async()=>{const x=sync({record:{id,synced_to_airtable:false,airtable_record_id:rec}});assert.equal((await x.run()).status,409);assert.equal(x.calls.length,1);assert.equal(x.updates.length,0);});
await test('background valid lease permits recovery',async()=>{const x=sync({lookup:{records:[{id:rec}]}});assert.equal((await x.run({id,delivery_token:token,background_retry:true})).status,200);assert.equal(x.calls.length,1);});
const {exports:worker,handler:scheduled}=load(workerPath,null,noFetch);
const j=(n,status,age,lease=null)=>({suggestion_id:id,status,attempts:n,updated_at:new Date(now-age*60000).toISOString(),first_attempt_at:new Date(now-12000000).toISOString(),lease_expires_at:lease});
for(const [n,minutes] of [[0,5],[1,5],[2,15],[3,30],[4,60]]) await test('retry '+n+' respects backoff boundary',()=>{const status=n?'failed':'pending';assert.equal(worker.eligible(j(n,status,minutes),now),true);assert.equal(worker.eligible(j(n,status,minutes-0.01),now),false);});
await test('completed and exhausted jobs excluded',()=>{assert.equal(worker.eligible(j(1,'ok',120),now),false);assert.equal(worker.eligible(j(5,'failed',120),now),false);});
await test('active lease excluded and expired lease recoverable',()=>{assert.equal(worker.eligible(j(1,'running',10,new Date(now+60000).toISOString()),now),false);assert.equal(worker.eligible(j(1,'running',10,new Date(now-60000).toISOString()),now),true);});
await test('scheduler secret rejected before database access',async()=>{const r=await scheduled(new Request('https://synthetic.invalid',{method:'POST',headers:{'x-dalil-registration-retry-secret':'wrong'}}));assert.equal(r.status,401);});
await test('disabled worker does not contact database',async()=>{const {handler}=load(workerPath,null,noFetch,{DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED:'false'});const r=await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{'x-dalil-registration-retry-secret':secret}}));assert.equal((await r.json()).enabled,false);});
await test('delivery helper propagates the actual lease token',async()=>{const calls=[];const db={rpc:async(name,args)=>{if(name==='dalil_registration_claim_delivery')return {data:args.p_channel==='airtable'?{token,payload:{id},attempts:1}:null};if(name==='dalil_registration_finish_delivery'){assert.equal(args.p_token,token);assert.equal(args.p_status,'ok');}return {data:{airtable:{status:'ok'}}};}};const {exports}=load(helperPath,db,async(url,opt)=>{calls.push(JSON.parse(opt.body));assert.ok(url.endsWith('/sync-suggestion-to-airtable'));return response({success:true,airtable_record_id:rec});});await exports.deliverRegistrationIntegrations(db,'https://synthetic.invalid','fake-service',id);assert.deepEqual(calls,[{id,delivery_token:token}]);});
console.log(`TOTAL ${passed}/${passed} local synthetic tests passed`);
