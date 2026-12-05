import assert from 'node:assert/strict';
import {contactContext,loadCommunicationsContactContext} from '../src/lib/businessCommunicationsContacts.mjs';
function suite(equal,throws){
  const source={available:true,writable:true,contacts:[
    {id:"1",name:"Exemple",kind:"prospect",company:"Demo",phone:"+33123456789",email:"a@example.test",note:"private",followUp:"2026-12-05",preferences:{email:{status:"allowed"}}},
    {id:"2",name:"Demain",kind:"client",followUp:"2026-12-06"},
    {id:"3",name:"Doublon",followUp:"2026-12-04"},
    {id:"3",name:"Doublon 2",followUp:"2026-12-04"}
  ],incoming:[{id:"pending",email:"pending@example.test"}]};
  const run=data=>contactContext({data,scope:"A",today:"2026-12-05"});
  equal(run(source).contacts.map(c=>c.id),["1","2"],"ambiguous ids excluded");
  equal(run(source).actions.map(a=>a.id),["1"],"due contact only");
  equal(run(source).marketingReady,false,"no inferred consent");
  equal(Object.keys(run(source).contacts[0]),["id","name","company","kind","followUp"],"minimal fields");
  equal(run({...source,writable:false}).actions,[],"paused pilot");
  equal(run({...source,available:false}).contacts,[],"denied pilot");
  equal(run({...source,available:false}).available,false,"denied state");
  equal(run(null).contacts,[],"missing context");
  throws(()=>run({...source,contacts:null}),"unconfirmed contacts");
}
let n=0;
suite((a,b,l)=>{assert.deepEqual(a,b,l);n++},(f,l)=>{assert.throws(f,undefined,l);n++});
const calls=[];
function client(userId,prefix,enabled=true){
  return {
    auth:{getUser:async()=>({data:{user:{id:userId,is_anonymous:false}},error:null})},
    from(table){
      calls.push(table);
      let where=[], cursor=null;
      const q={
        select(){return q},
        eq(k,v){where.push([k,v]);return q},
        order(){return q},
        limit(){return q},
        gt(k,v){cursor=v;return q},
        async maybeSingle(){assert.equal(table,prefix+'_business_connect_pilots');assert.deepEqual(where,[['scope_id','A']]);return {data:{enabled},error:null}},
        then(resolve){
          assert.deepEqual(where,[['scope_id','A']]);
          const data=table===prefix+'_business_connect_contacts'&&!cursor?[{id:'a',name:'Demo',company:'',phone:'+33123456789',email:'a@example.test',kind:'prospect',note:'private',follow_up:'2026-12-05'}]:[];
          return Promise.resolve({data,error:null}).then(resolve);
        }
      };
      return q;
    }
  };
}
for(const [brand,prefix] of [['Dalil Tounes','dalil'],['Lienora France','lienora']]){
  calls.length=0;
  const args={client:client('owner',prefix),brand,ownerId:'owner',scopeId:'A',instant:'2026-12-05T12:00:00Z'};
  const ctx=await loadCommunicationsContactContext(args);
  assert.deepEqual(ctx.actions.map(a=>a.id),['a']);n++;
  assert.equal(ctx.marketingReady,false);n++;
  assert.ok(calls.every(t=>t.startsWith(prefix+'_business_connect_')));n++;
  await assert.rejects(()=>loadCommunicationsContactContext({...args,ownerId:'other'}),/unauthorized/);n++;
  assert.deepEqual((await loadCommunicationsContactContext({...args,client:client('owner',prefix,false)})).actions,[]);n++;
}
await assert.rejects(()=>loadCommunicationsContactContext({brand:'Lienora World'}),/unauthorized/);n++;
console.log(n+' contact adapter assertions passed');
