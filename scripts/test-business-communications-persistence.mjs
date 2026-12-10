import assert from 'node:assert/strict';
import {createCommunicationsPersistence as create} from '../src/lib/businessCommunicationsPersistence.mjs';
const owner='00000000-0000-4000-8000-000000000001',scope='00000000-0000-4000-8000-000000000011';
const contact='10000000-0000-4000-8000-000000000001',foreign='10000000-0000-4000-8000-000000000002',draftId='20000000-0000-4000-8000-000000000001',oppId='30000000-0000-4000-8000-000000000001';
let n=0;
function fixture(prefix){
 const state={actor:owner,enabled:true,calls:[],drafts:[],opps:[],recipients:[],history:[],reject:false};
 const query=(table)=>{
  let conditions=[],ids=null,range=null,limit=Infinity,mutation=null,mode='read';
  const data=()=>{
   if(state.reject)return {error:{code:'42501'},data:null};
   if(table.endsWith('_pilots'))return {data:{scope_id:scope,enabled:state.enabled},error:null};
   const bucket=table.endsWith('_drafts')?state.drafts:table.endsWith('_opportunities')?state.opps:table.endsWith('_draft_recipients')?state.recipients:state.history;
   const matches=row=>conditions.every(([k,v])=>row[k]===v)&&(!ids||ids[1].includes(row[ids[0]]));
   if(mode==='insert'){if(bucket.some(r=>r.id===mutation.id))return {error:{code:'23505'}};const r={...mutation,owner_id:owner,revision:1,reminder_done:false};bucket.push(r);return {data:r,error:null}}
   if(mode==='update'){const r=bucket.find(matches);if(!r)return {data:null,error:null};Object.assign(r,mutation,{revision:r.revision+1});return {data:{...r},error:null}}
   let rows=bucket.filter(matches).map(r=>({...r}));if(range)rows=rows.slice(range[0],range[1]+1);return {data:rows.slice(0,limit),error:null};
  };
  const q={select(){return q},eq(k,v){conditions.push([k,v]);return q},in(k,v){ids=[k,v];return q},order(){return q},limit(v){limit=v;return q},range(a,b){range=[a,b];return q},insert(v){mode='insert';mutation=v;return q},update(v){mode='update';mutation=v;state.calls.push({table,patch:v});return q},
   async maybeSingle(){const r=data();return {...r,data:Array.isArray(r.data)?r.data[0]??null:r.data}},async single(){return q.maybeSingle()},then(resolve,reject){return Promise.resolve(data()).then(resolve,reject)}};
  return q;
 };
 const client={auth:{getUser:async()=>({data:{user:{id:state.actor,is_anonymous:state.anonymous===true}},error:null})},from(name){state.calls.push(name);if(!name.startsWith(prefix+'_'))throw Error('wrong-brand');return query(name)},
 async rpc(name,args){state.calls.push({name,args});if(name!==prefix+'_communications_create_draft'||args.p_scope!==scope)return {error:{code:'42501'}};
 if(!state.drafts.some(r=>r.id===args.p_id)){state.drafts.push({id:args.p_id,scope_id:scope,owner_id:owner,title:args.p_title,body:args.p_body,channel:args.p_channel,purpose:args.p_purpose,reminder_date:args.p_reminder_date,reminder_done:false,revision:1});state.recipients.push(...args.p_contact_ids.map(c=>({draft_id:args.p_id,contact_id:c})))}
 return {data:args.p_id,error:null};}};
 return {client,state};
}
const draft={id:draftId,title:'Brouillon',body:'Fictif',channel:'email',purpose:'marketing',contactIds:[contact],reminderDate:'2099-12-01'};
async function reject(fn,re){await assert.rejects(fn,re);n++}
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
for(const [brand,prefix] of [['Dalil Tounes','dalil'],['Lienora France','lienora']]){
 const {client,state}=fixture(prefix);const args={client,brand,ownerId:owner,scopeId:scope};const disabled=create(args);
 await reject(()=>disabled.load(),/disabled/);eq(state.calls,[]);
 const store=create({...args,enabled:true});
 state.actor=foreign;await reject(()=>store.load(),/unauthorized/);eq(state.calls,[]);
 state.actor=owner;state.anonymous=true;await reject(()=>store.createDraft(draft),/unauthorized/);state.anonymous=false;
 state.enabled=false;await reject(()=>store.load(),/unavailable/);state.enabled=true;
 eq(await store.load(),{drafts:[],opportunities:[],history:[]});
 eq(await store.createDraft(draft),draftId);
 const fresh=create({...args,enabled:true});const loaded=await fresh.load();
 eq(loaded.drafts[0].contactIds,[contact]);eq(loaded.drafts[0].state,'draft');eq(loaded.drafts[0].sent,false);eq(loaded.drafts[0].permission,'unverified');
 await reject(()=>store.createDraft({...draft,channel:'sms'}),/invalid-channel/);
 await reject(()=>store.createDraft({...draft,contactIds:[contact,contact]}),/invalid-audience/);
 await reject(()=>store.createDraft({...draft,purpose:'request',contactIds:[contact,foreign]}),/invalid-audience/);
 eq(await store.updateDraft({id:draftId,revision:1,changes:{title:'Modifie'}}),{id:draftId,revision:2});
 await reject(()=>store.updateDraft({id:draftId,revision:1,changes:{title:'Perime'}}),/reload-required/);
 await reject(()=>store.updateDraft({id:draftId,revision:2,changes:{owner_id:foreign}}),/invalid-changes/);
 await reject(()=>store.updateDraft({id:draftId,revision:2,changes:{sent:true}}),/invalid-changes/);
 eq((await fresh.load()).drafts[0].title,'Modifie');
 const opp={id:oppId,contactId:contact,title:'Projet',stage:'quote',reminderDate:null};
 eq(await store.createOpportunity(opp),{id:oppId,revision:1});
 eq(await store.createOpportunity(opp),{id:oppId,revision:1});
 await reject(()=>store.createOpportunity({...opp,title:'Conflit'}),/unconfirmed/);
 eq(await store.updateOpportunity({id:oppId,revision:1,changes:{stage:'negotiation'}}),{id:oppId,revision:2});
 state.recipients=[];eq((await fresh.load()).drafts[0].incomplete,true);
 state.reject=true;await reject(()=>store.load(),/unavailable/);state.reject=false;
 eq(state.calls.some(c=>typeof c==='string'&&c.includes('consent_events')),false);
 eq(state.calls.some(c=>c?.name&&c.name!==prefix+'_communications_create_draft'),false);
}
assert.throws(()=>create({client:{},brand:'Lienora World',ownerId:owner,scopeId:scope}),/invalid-context/);n++;
console.log(n+' persistence adapter assertions passed');
