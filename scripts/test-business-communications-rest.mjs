// Real PostgREST + real locked supabase-js client; fixture-only auth identity.
// The JWT is verified by PostgREST, not by a hosted Supabase Auth service.
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {createCommunicationsPersistence} from '../src/lib/businessCommunicationsPersistence.mjs';
import {persistWorkspaceCommand,confirmPersistedCommand} from '../src/lib/businessCommunicationsPersistentWorkspace.mjs';

const origin=process.env.COMMUNICATIONS_REST_URL,brand=process.env.COMMUNICATIONS_FIXTURE_BRAND;
const secret=process.env.COMMUNICATIONS_FIXTURE_JWT_SECRET;
assert.equal(origin,'http://127.0.0.1:3100');assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'communications_test');
assert.match(secret??'',/^[a-f0-9]{64}$/);assert.ok(['Dalil Tounes','Lienora France'].includes(brand));
const prefix=brand==='Dalil Tounes'?'dalil':'lienora',table=s=>prefix+'_communications_'+s;
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',sameBusiness='00000000-0000-4000-8000-000000000003';
const scope='00000000-0000-4000-8000-000000000011',otherScope='00000000-0000-4000-8000-000000000022';
const first='10000000-0000-4000-8000-000000000001',second='10000000-0000-4000-8000-000000000002',foreign='10000000-0000-4000-8000-000000000003';
let checks=0;
const pass=label=>{checks++;console.log('PASS '+label)};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
function token(actor,role='authenticated',anonymous=false){
 const h=enc({alg:'HS256',typ:'JWT'}),p=enc({sub:actor,role,is_anonymous:anonymous,exp:Math.floor(Date.now()/1000)+600});
 return h+'.'+p+'.'+createHmac('sha256',secret).update(h+'.'+p).digest('base64url');
}
const sdkFor=(jwt)=>{
 const localFetch=(input,init)=>{
  const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url;
  const u=new URL(raw);
  if(u.origin!==origin||!u.pathname.startsWith('/rest/v1/'))throw Error('non-fixture request blocked');
  u.pathname=u.pathname.slice('/rest/v1'.length);
  return fetch(u,init);
 };
 return createClient(origin,jwt,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch,headers:{Authorization:'Bearer '+jwt}}});
};
const storeFor=(actor,scopeId,anonymous=false,jwt=token(actor,'authenticated',anonymous))=>{
 const sdk=sdkFor(jwt);
 // Only the Auth user read is stubbed. All table/RPC traffic uses real Supabase JS and PostgREST.
 const client={auth:{getUser:async()=>({data:{user:{id:actor,is_anonymous:anonymous}},error:null})},from:sdk.from.bind(sdk),rpc:sdk.rpc.bind(sdk)};
 return {sdk,store:createCommunicationsPersistence({client,brand,ownerId:actor,scopeId,enabled:true})};
};
const ownerCtx=storeFor(owner,scope),store=ownerCtx.store,sdk=ownerCtx.sdk;
const fresh=()=>storeFor(owner,scope).store;
const sql=q=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-At','-c',q],{encoding:'utf8'}).trim();
const success=async p=>{const r=await p;if(r.error)throw Error('REST failed: '+r.error.code+' '+r.error.message);return r.data};
const denied=async(p)=>{const r=await p;assert.ok(r.error,'expected REST denial');return r.error};
const newDraft=(overrides={})=>({id:randomUUID(),contactIds:[first],title:'Brouillon fictif REST',body:'Texte fictif sans destinataire réel',channel:'email',purpose:'marketing',reminderDate:null,...overrides});
assert.deepEqual(await store.load(),{drafts:[],opportunities:[],history:[]});pass('empty private REST repository');
const draft=newDraft({contactIds:[first,second]});
assert.equal(await store.createDraft(draft),draft.id);
const initial=await fresh().load();assert.equal(initial.drafts[0].id,draft.id);assert.deepEqual([...initial.drafts[0].contactIds].sort(),[first,second]);assert.equal(initial.history[0].event,'draft-created');assert.equal(initial.drafts[0].sent,false);assert.equal(initial.drafts[0].permission,'unverified');pass('actual REST save and fresh client reload');
assert.equal(await store.createDraft({...draft,contactIds:[second,first]}),draft.id);assert.equal((await fresh().load()).history.length,1);pass('idempotent retry preserves one history event');
await assert.rejects(()=>store.createDraft({...draft,title:'Conflit'}));pass('conflicting retry denied');
const bad=newDraft({contactIds:[first,foreign]});await assert.rejects(()=>store.createDraft(bad));assert.ok(!(await fresh().load()).drafts.some(x=>x.id===bad.id));pass('cross-business recipient rejects whole transaction');
await assert.rejects(()=>store.createDraft(newDraft({purpose:'request',contactIds:[first,second]})));pass('multi-recipient request blocked');
const opp={id:randomUUID(),contactId:first,title:'Affaire fictive',stage:'quote',reminderDate:'2099-12-30'};
assert.equal((await store.createOpportunity(opp)).revision,1);
const prior=await fresh().load(),command={type:'stage',eventId:randomUUID(),id:opp.id,stage:'negotiation'};
const instant='2026-12-05T12:00:00Z',contacts=[{id:first,kind:'prospect'},{id:second,kind:'client'}],workspaceScope='fixture-workspace';
await persistWorkspaceCommand({store,snapshot:prior,scope:workspaceScope,contacts,brand,instant,command});
const after=await fresh().load();confirmPersistedCommand({previous:prior,fresh:after,scope:workspaceScope,contacts,brand,instant,command});
assert.equal(after.opportunities[0].stage,'negotiation');assert.equal(after.opportunities[0].revision,2);pass('real repository and existing workspace command agree on reloaded revision');
await assert.rejects(()=>store.updateOpportunity({id:opp.id,revision:1,changes:{stage:'lost'}}),/reload-required/);pass('stale version rejected over REST');
const updates=await Promise.allSettled([store.updateOpportunity({id:opp.id,revision:2,changes:{stage:'meeting'}}),fresh().updateOpportunity({id:opp.id,revision:2,changes:{stage:'interested'}})]);
assert.equal(updates.filter(x=>x.status==='fulfilled').length,1);assert.equal(updates.filter(x=>x.status==='rejected').length,1);assert.equal((await fresh().load()).opportunities[0].revision,3);pass('two simultaneous writes cannot overwrite same revision');
const simultaneous=newDraft();const both=await Promise.all([store.createDraft(simultaneous),fresh().createDraft(simultaneous)]);assert.deepEqual(both,[simultaneous.id,simultaneous.id]);assert.equal((await fresh().load()).history.filter(x=>x.draft_id===simultaneous.id).length,1);pass('concurrent identical RPC retries create one draft and one event');
const groupIds=sql("select md5('fictional-contact-'||i)::uuid from generate_series(1,51) i").split('\n');
assert.equal(groupIds.length,51);
const group=newDraft({contactIds:groupIds.slice(0,49)});await store.createDraft(group);
const insertContact=contact_id=>sdk.from(table('draft_recipients')).insert({draft_id:group.id,contact_id});
const race=await Promise.all([insertContact(groupIds[49]),insertContact(groupIds[50])]);
assert.equal(race.filter(x=>!x.error).length,1);assert.equal(race.filter(x=>x.error).length,1);
assert.equal((await fresh().load()).drafts.find(x=>x.id===group.id).contactIds.length,50);pass('concurrent recipient additions cannot exceed fifty');
const secondOwner=storeFor(sameBusiness,scope);
assert.deepEqual(await secondOwner.store.load(),{drafts:[],opportunities:[],history:[]});pass('another account within same business sees no private workspace');
const outsider=storeFor(other,otherScope);
assert.deepEqual(await outsider.store.load(),{drafts:[],opportunities:[],history:[]});pass('another business sees no private workspace');
assert.deepEqual(await success(outsider.sdk.from(table('drafts')).select('id').eq('id',draft.id)),[]);pass('direct REST filter cannot read foreign draft');
assert.deepEqual(await success(outsider.sdk.from(table('drafts')).update({title:'Intrusion'}).eq('id',draft.id).select('id')),[]);assert.equal((await fresh().load()).drafts.find(x=>x.id===draft.id).title,draft.title);pass('direct foreign update changes nothing');
await denied(sdk.from(table('history')).insert({draft_id:draft.id,event:'draft-created',revision:1}));pass('forged history blocked at REST boundary');
await denied(sdk.from(table('drafts')).update({owner_id:sameBusiness}).eq('id',draft.id));pass('owner reassignment blocked at REST boundary');
await denied(sdk.schema(prefix+'_communications_internal').from('consent_events').select('*'));pass('private consent schema not exposed');
await denied(sdkFor(token(owner,'anon')).from(table('drafts')).select('id'));pass('public role cannot read drafts');
await assert.rejects(()=>storeFor(owner,scope,true).store.load(),/unauthorized/);assert.deepEqual(await success(sdkFor(token(owner,'authenticated',true)).from(table('drafts')).select('id')),[]);pass('anonymous sign-in rejected by adapter and RLS');
const tampered=token(owner).split('.');tampered[2]='x'+tampered[2].slice(1);if(tampered[2]===token(owner).split('.')[2])tampered[2]='y'+tampered[2].slice(1);
await denied(sdkFor(tampered.join('.')).from(table('drafts')).select('id'));pass('invalid JWT signature denied by PostgREST');
sql("update public."+table('pilots')+" set enabled=false where scope_id='"+scope+"'");
try{await assert.rejects(()=>fresh().load(),/unavailable/);assert.deepEqual(await success(sdk.from(table('drafts')).select('id')),[]);pass('server pilot suspension hides all drafts');}finally{sql("update public."+table('pilots')+" set enabled=true where scope_id='"+scope+"'")}
assert.ok((await fresh().load()).drafts.some(x=>x.id===draft.id));pass('explicit resume restores stored workspace');
console.log(checks+' real REST assertions passed');
