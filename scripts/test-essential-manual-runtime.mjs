// Run with Node >=22: --experimental-strip-types --experimental-test-module-mocks.
// Real runtime, release policy and scheduler; downstream worker and IO ports mocked.
import assert from 'node:assert/strict';
import {mock} from 'node:test';
const base=new URL('../supabase/functions/_shared/essential-workflow/',import.meta.url);
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const secret='local-test-only-not-a-real-credential';
const key=role=>'fixture.'+Buffer.from(JSON.stringify({role,ref:'kmvjegbtroksjqaqliyv'})).toString('base64url')+'.fixture';
const config={enabled:true,automationVerified:true,directoryUiVerified:true,emailEnabled:false,secret,serviceKey:key('service_role'),anonKey:key('anon'),airtableToken:'pat.fixture',resendKey:'',manualPilotId:a};
let calls=[],selected=[a],email=null,live=true,scan={markers:[],conflicts:[]},leaseId=a,sourceId=a,sourceVersion='v1',workerResult='advanced',ports;
const lease=()=>({token:'fixture-lease',state:{approval:{requestId:leaseId,sourceVersion:'v1'},version:0,airtableId:null}});
class Airtable {constructor(){calls.push('airtable_construct')}async inspect(){calls.push('airtable_inspect');return scan}}
class Directory {constructor(){calls.push('directory_construct')}}
mock.module(new URL('essentialAirtableHttp.ts',base).href,{namedExports:{EssentialAirtableHttp:Airtable}});
mock.module(new URL('essentialDirectoryHttp.ts',base).href,{namedExports:{EssentialDirectoryHttp:Directory}});
mock.module(new URL('essentialDirectorySearch.ts',base).href,{namedExports:{proveDirectorySearch:async()=>false}});
mock.module(new URL('essentialIntegratedWorker.ts',base).href,{namedExports:{runIntegratedStep:async(id,p)=>{calls.push('worker:'+id);ports=p;const auth=await p.readAuthority(lease());if(!auth.adminStillAuthorized||!auth.duplicateClear||!auth.automationSafe)return 'review';return workerResult;}}});
const {createEssentialRuntime}=await import(new URL('essentialRuntime.ts',base).href);
const offline=async(url,options)=>{
 const u=new URL(url);assert.equal(u.origin,'https://kmvjegbtroksjqaqliyv.supabase.co');
 const rpc=u.pathname.split('/').at(-1);calls.push(rpc);
 assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,'Bearer '+config.serviceKey);
 const args=JSON.parse(options.body);let result;
 switch(rpc){
  case 'dalil_essential_due':assert.deepEqual(args,{p_limit:1});result=selected;break;
  case 'dalil_essential_read_authority':result={source:{id:sourceId,snapshotVersion:sourceVersion,nom_entreprise:'Fixture',submission_lang:'fr'},email};break;
  case 'dalil_essential_live_lease':result=live;break;
  case 'dalil_essential_attention_counts':result={closurePending:0,expiredLease:0,review:0};break;
  default:throw Error('unexpected RPC '+rpc);
 }
 return Response.json(result);
};
let n=0;const eq=(x,y)=>{assert.deepEqual(x,y);n++};
const reset=()=>{calls=[];selected=[a];email=null;live=true;scan={markers:[],conflicts:[]};leaseId=a;sourceId=a;sourceVersion='v1';workerResult='advanced';ports=undefined;};
const request=(opts={})=>new Request('https://fixture.invalid/tick'+(opts.query??''),{method:opts.method??'POST',headers:{'x-essential-cron-secret':opts.secret??secret,...opts.headers},...(opts.body===undefined?{}:{body:opts.body,duplex:'half'})});
const run=async(c=config,opts={})=>{const r=await createEssentialRuntime(c,offline)(request(opts));return {status:r.status,data:await r.json()}};
const disabled=async(c)=>{reset();eq(await run(c),{status:200,data:{status:'disabled'}});eq(calls,[])};
for(const c of [{enabled:false},{automationVerified:false},{directoryUiVerified:false},{manualPilotId:undefined},{manualPilotId:'invalid'},{emailEnabled:true,resendKey:'fixture'},{airtableToken:''},{anonKey:'bad'},{serviceKey:config.anonKey}])await disabled({...config,...c});
reset();eq((await run(config,{secret:'invalid'})).status,401);eq(calls,[]);
reset();eq((await run(config,{method:'GET'})).status,405);eq(calls,[]);
reset();eq((await run(config,{query:'?id='+b})).status,400);eq(calls,[]);
reset();eq((await run(config,{body:'{}',headers:{'content-type':'application/json'}})).status,400);eq(calls,[]);
reset();selected=[b];eq((await run()).status,503);eq(calls,['dalil_essential_due']);
reset();selected=[a,b];eq((await run()).status,503);eq(calls,['dalil_essential_due']);
reset();selected=[];eq((await run()).data.selected,0);eq(calls,['dalil_essential_due','dalil_essential_attention_counts']);
reset();eq((await run()).data.counts,{advanced:1});eq(ports.emailEnabled,false);eq(ports.enabled,true);eq(calls,['dalil_essential_due','airtable_construct','directory_construct','worker:'+a,'dalil_essential_read_authority','airtable_inspect','dalil_essential_live_lease','dalil_essential_attention_counts']);
reset();email='fixture@example.invalid';eq((await run()).status,503);eq(calls.includes('airtable_inspect'),false);eq(ports.emailEnabled,false);
reset();leaseId=b;sourceId=b;eq((await run()).status,503);eq(calls.includes('airtable_inspect'),false);
reset();sourceVersion='changed';eq((await run()).status,503);eq(calls.includes('airtable_inspect'),false);
reset();live=false;eq((await run()).data.counts,{review:1});eq(ports.emailEnabled,false);
reset();scan.conflicts=[{id:'conflict'}];eq((await run()).data.counts,{review:1});
reset();email='fixture@example.invalid';const auto={...config,emailEnabled:true,resendKey:'fixture',manualPilotId:undefined};eq((await run(auto)).data.counts,{advanced:1});eq(ports.emailEnabled,true);
reset();selected=[b];leaseId=b;sourceId=b;eq((await run(auto)).data.counts,{advanced:1});eq(ports.emailEnabled,true);
reset();const empty=new ReadableStream({start(c){c.close()}});eq((await run(config,{body:empty})).data.counts,{advanced:1});eq(ports.emailEnabled,false);
reset();const nonempty=new ReadableStream({start(c){c.enqueue(new Uint8Array([1]));c.close()}});eq((await run(config,{body:nonempty})).status,400);eq(calls,[]);
reset();eq((await run(config,{headers:{'content-length':'1'}})).status,400);eq(calls,[]);
reset();const zeros=new ReadableStream({start(c){for(let i=0;i<9;i++)c.enqueue(new Uint8Array());c.close()}});eq((await run(config,{body:zeros})).status,400);eq(calls,[]);
reset();let cancelled=false;const stalled=new ReadableStream({cancel(){cancelled=true}});eq((await run(config,{body:stalled})).status,400);eq(cancelled,true);eq(calls,[]);
reset();const broken=new ReadableStream({start(c){c.error(Error('fixture'))}});eq((await run(config,{body:broken})).status,400);eq(calls,[]);
reset();eq((await run(config,{body:'{}',secret:'invalid'})).status,401);eq(calls,[]);
reset();const emptyDisabled=new ReadableStream({start(c){c.close()}});eq(await run({...config,enabled:false},{body:emptyDisabled}),{status:200,data:{status:'disabled'}});eq(calls,[]);
console.log(`Runtime and scheduler: ${n}/${n} assertions passed; downstream worker and all IO mocked.`);
