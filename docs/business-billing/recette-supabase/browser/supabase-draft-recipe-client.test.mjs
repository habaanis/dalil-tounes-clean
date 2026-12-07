import test from 'node:test';import assert from 'node:assert/strict';import {createSupabaseDraftRecipeClient} from './supabase-draft-recipe-client.mjs';
const uuid=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
function fixture(brand='fr'){
 const scope={brand,ownerId:uuid(1),profileId:brand==='fr'?uuid(2):'tn-scope'};const currency=brand==='fr'?'EUR':'TND';const draft={...scope,currency,id:uuid(3),contactId:uuid(4),sourceRequestId:uuid(5),revision:1,status:'draft',environment:'simulation',canIssue:false,canTransmit:false,title:'Buffet',expiresAt:Date.now()+10000,lines:[],discountPercent:'0',amounts:{netMinor:100}};
 const state={token:'aaa.bbb.ccc',calls:[],result:draft,override:{},status:200};
 const client=createSupabaseDraftRecipeClient({origin:'http://127.0.0.1:3210',scope,getSession:()=>state.token,fetcher:async(url,init)=>{state.calls.push({url,init,body:JSON.parse(init.body)});return new Response(JSON.stringify({ok:true,environment:'simulation',scope,action:state.calls.at(-1).body.action,result:state.result,...state.override}),{status:state.status});}});
 return {scope,currency,draft,state,client};
}
test('requires isolated origin',()=>assert.throws(()=>createSupabaseDraftRecipeClient({origin:'https://example.com',getSession:()=>'',scope:{brand:'fr',ownerId:uuid(1),profileId:uuid(2)}})));
test('France request uses explicit scope and bearer',async()=>{const f=fixture();assert.deepEqual(await f.client.read(f.draft.id),f.draft);assert.equal(f.state.calls[0].init.headers.Authorization,'Bearer aaa.bbb.ccc');assert.deepEqual(f.state.calls[0].body,{profileId:f.scope.profileId,action:'read',input:{draftId:f.draft.id}});assert.equal(f.state.calls[0].init.cache,'no-store');});
test('Tunisia textual scope works',async()=>{const f=fixture('tn');assert.equal((await f.client.read(f.draft.id)).currency,'TND');});
test('new id is UUID not fixture prefix',()=>{const f=fixture();assert.match(f.client.newOperationId(),/^[a-f0-9-]{36}$/);assert.notEqual(f.client.newOperationId(),f.client.newOperationId());});
test('no token no network',async()=>{const f=fixture();f.state.token=null;await assert.rejects(f.client.read(f.draft.id),/SESSION_REQUIRED/);assert.equal(f.state.calls.length,0);});
test('wrong envelope scope rejected',async()=>{const f=fixture();f.state.override.scope={...f.scope,ownerId:uuid(8)};await assert.rejects(f.client.read(f.draft.id),/UNCONFIRMED_RESPONSE/);});
test('wrong draft owner rejected',async()=>{const f=fixture();f.state.result={...f.draft,ownerId:uuid(8)};await assert.rejects(f.client.read(f.draft.id),/UNCONFIRMED_RESPONSE/);});
test('wrong draft id rejected',async()=>{const f=fixture();await assert.rejects(f.client.read(uuid(9)),/UNCONFIRMED_RESPONSE/);});
test('wrong currency rejected',async()=>{const f=fixture();f.state.result={...f.draft,currency:'TND'};await assert.rejects(f.client.read(f.draft.id),/UNCONFIRMED_RESPONSE/);});
test('fiscal ability rejected',async()=>{const f=fixture();f.state.result={...f.draft,canIssue:true};await assert.rejects(f.client.read(f.draft.id),/UNCONFIRMED_RESPONSE/);});
test('wrong list contact rejected',async()=>{const f=fixture();f.state.result=[f.draft];await assert.rejects(f.client.list(uuid(9)),/UNCONFIRMED_RESPONSE/);});
test('wrong history id rejected',async()=>{const f=fixture();f.state.result=[f.draft];await assert.rejects(f.client.history(uuid(9)),/UNCONFIRMED_RESPONSE/);});
test('source response contains exact scope and incomplete flag',async()=>{const f=fixture();f.state.result={currency:f.currency,contacts:[{id:f.draft.contactId,label:'Client fictif',company:''}],requests:[{id:f.draft.sourceRequestId,title:'Buffet',quantity:'2',currency:f.currency}],complete:false};assert.deepEqual((await f.client.sources()).scope,f.scope);assert.equal((await f.client.sources()).complete,false);});
test('session change during reply refused',async()=>{const f=fixture();let calls=0;const c=createSupabaseDraftRecipeClient({origin:'http://127.0.0.1:3210',scope:f.scope,getSession:()=>++calls===1?'aaa.bbb.ccc':'ddd.eee.fff',fetcher:async()=>new Response(JSON.stringify({ok:true,environment:'simulation',scope:f.scope,action:'read',result:f.draft}))});await assert.rejects(c.read(f.draft.id),/SESSION_CHANGED/);});
test('create response must match selected contact and request',async()=>{const f=fixture();await assert.rejects(f.client.create({selection:{contactId:uuid(8),requestId:f.draft.sourceRequestId,confirmed:true},fields:{},operationId:uuid(6)}),/UNCONFIRMED_RESPONSE/);});
