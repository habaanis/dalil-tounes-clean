import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePilotAction } from './opportunites-commerciales-gateway.mjs';
const actor='00000000-0000-0000-0000-000000000001';
const rid='00000000-0000-0000-0000-000000000002';
const fixture=(user={id:actor,is_anonymous:false},output={rows:[{result:'unlocked'}]})=>{
 const calls=[];
 return {calls,auth:{getUser:async token=>token==='valid'?{data:{user}}:{error:'invalid'}},db:{query:async(sql,params)=>{calls.push({sql,params});if(output instanceof Error)throw output;return output;}}};
};
const invoke=(f,body,header='Bearer valid')=>handlePilotAction(f,header,body);
test('valid session derives actor from Auth only',async()=>{const f=fixture();const x=await invoke(f,{action:'unlock',request_id:rid,scope_id:'demo-1'});assert.equal(x.status,200);assert.deepEqual(f.calls[0].params,[actor,rid,'demo-1']);assert.ok(f.calls[0].sql.includes('$1::uuid'));});
test('missing and invalid tokens never reach SQL',async()=>{const f=fixture();assert.equal((await invoke(f,{action:'balance',scope_id:'demo-1'},'')).status,401);assert.equal((await invoke(f,{action:'balance',scope_id:'demo-1'},'Bearer bad')).status,401);assert.equal(f.calls.length,0);});
test('anonymous sessions and missing anonymous flag fail closed',async()=>{for(const user of [{id:actor,is_anonymous:true},{id:actor},null]){const f=fixture(user);assert.equal((await invoke(f,{action:'balance',scope_id:'demo-1'})).status,401);assert.equal(f.calls.length,0);}});
test('actor spoofing and unknown fields are rejected',async()=>{const f=fixture();for(const extra of [{actor:rid},{user_id:rid},{credits:50}])assert.equal((await invoke(f,{action:'unlock',request_id:rid,scope_id:'demo-1',...extra})).status,400);assert.equal(f.calls.length,0);});
test('invalid request ID, unknown action and excess invites are rejected',async()=>{const f=fixture();for(const body of [{action:'unlock',request_id:'invalid',scope_id:'demo-1'},{action:'constructor'},{action:'approve',request_id:rid,scope_ids:Array(11).fill('demo-1')}])assert.equal((await invoke(f,body)).status,400);assert.equal(f.calls.length,0);});
test('scope is a bound parameter, never interpolated into SQL',async()=>{const f=fixture();const suspicious="x'); select 1;--";assert.equal((await invoke(f,{action:'unlock',request_id:rid,scope_id:suspicious})).status,200);assert.equal(f.calls[0].params[2],suspicious);assert.equal(f.calls[0].sql.includes(suspicious),false);});
test('professional list never forwards contact columns',async()=>{const f=fixture(undefined,{rows:[{request_id:rid,title:'Demo',phone:'secret',email:'secret',private_contacts:{name:'secret'}}]});const x=await invoke(f,{action:'list',scope_id:'demo-1'});assert.equal(x.status,200);assert.equal(x.body.data[0].phone,undefined);assert.equal(x.body.data[0].email,undefined);assert.equal(x.body.data[0].private_contacts,undefined);});
test('known database denial is stable and unexpected errors are masked',async()=>{const denied=fixture(undefined,new Error('forbidden'));assert.equal((await invoke(denied,{action:'unlock',request_id:rid,scope_id:'demo-1'})).status,403);const secret=fixture(undefined,new Error('PII secret stack SQL'));const x=await invoke(secret,{action:'unlock',request_id:rid,scope_id:'demo-1'});assert.deepEqual(x,{status:500,body:{code:'internal_error'}});});
test('refund verification must be boolean and uses separate admin operation',async()=>{const f=fixture(undefined,{rows:[{result:'refunded'}]});assert.equal((await invoke(f,{action:'decide_report',report_id:rid,verified:'true',reason:'invalid_contact',verification_note:'Test'})).status,400);assert.equal((await invoke(f,{action:'decide_report',report_id:rid,verified:true,reason:'invalid_contact',verification_note:'Test'})).status,200);assert.deepEqual(f.calls[0].params,[actor,rid,true,'invalid_contact','Test']);});
test('no top-up or real payment action exposed',async()=>{const f=fixture();for(const action of ['recharge','payment','credit','refund'])assert.equal((await invoke(f,{action,scope_id:'demo-1'})).status,400);assert.equal(f.calls.length,0);});

test('notification list is account scoped, contains only non-private metadata and never contacts',async()=>{const f=fixture(undefined,{rows:[{request_id:rid,category:'Coiffure',governorate:'Mahdia',city:'Mahdia',urgency:'normal',invited_at:'2026-12-03T10:00:00Z',read_at:null,expires_at:'2026-12-10T10:00:00Z',phone:'secret',email:'secret',description:'private',contact_name:'secret'}]});const x=await invoke(f,{action:'notifications',scope_id:'demo-1'});assert.equal(x.status,200);assert.deepEqual(f.calls[0].params,[actor,'demo-1']);assert.equal(x.body.data[0].category,'Coiffure');assert.equal(x.body.data[0].read_at,null);for(const field of ['phone','email','description','contact_name'])assert.equal(x.body.data[0][field],undefined);});
test('mark read uses authenticated actor, request ID and own scope; no credit field allowed',async()=>{const f=fixture(undefined,{rows:[{result:'read'}]});const x=await invoke(f,{action:'mark_notification_read',request_id:rid,scope_id:'demo-1'});assert.equal(x.status,200);assert.equal(x.body.data,'read');assert.deepEqual(f.calls[0].params,[actor,rid,'demo-1']);assert.equal((await invoke(f,{action:'mark_notification_read',request_id:rid,scope_id:'demo-1',credits:1})).status,400);});

test('push consent uses authenticated scope and refuses unknown devices or implicit permission',async()=>{
 const endpoint='https://fcm.googleapis.com/fcm/send/fixture';
 const input={action:'push_subscribe',scope_id:'demo-1',endpoint,p256dh:'A'.repeat(87),auth:'B'.repeat(22),language:'ar',consent:true};
 const f=fixture(undefined,{rows:[{result:'subscribed'}]});
 const result=await invoke(f,input);
 assert.equal(result.status,200);assert.deepEqual(f.calls[0].params,[actor,'demo-1',endpoint,input.p256dh,input.auth,'ar',true]);
 for(const invalid of [{...input,consent:undefined},{...input,endpoint:'https://evil.invalid/a'},{...input,p256dh:'short'},{...input,actor:rid}])assert.equal((await invoke(f,invalid)).status,400);
 assert.equal(f.calls.length,1);
});
test('push status exposes only boolean and unsubscribe is separate from other services',async()=>{
 const endpoint='https://fcm.googleapis.com/fcm/send/fixture';
 const f=fixture(undefined,{rows:[{result:false}]});assert.equal((await invoke(f,{action:'push_status',scope_id:'demo-1',endpoint})).body.data,false);
 assert.deepEqual(f.calls[0].params,[actor,'demo-1',endpoint]);
 const u=fixture(undefined,{rows:[{result:'unsubscribed'}]});assert.equal((await invoke(u,{action:'push_unsubscribe',scope_id:'demo-1',endpoint})).body.data,'unsubscribed');
 assert.equal((await invoke(u,{action:'push_ack',request_id:rid,scope_id:'demo-1'})).status,400);
 const d=fixture(undefined,new Error('push_disabled'));assert.equal((await invoke(d,{action:'push_status',scope_id:'demo-1',endpoint})).status,503);
});

test('push config returns only the public key for the authenticated professional',async()=>{const f=fixture(undefined,{rows:[{result:{enabled:true,publicKey:'A'.repeat(87),privateKey:'secret'}}]});const x=await invoke(f,{action:'push_config',scope_id:'demo-1'});assert.equal(x.status,200);assert.deepEqual(x.body.data,{enabled:true,publicKey:'A'.repeat(87)});assert.deepEqual(f.calls[0].params,[actor,'demo-1']);});

test('release status and admin snapshot return only explicitly allowed fields',async()=>{
 const status=fixture(undefined,{rows:[{result:{enabled:false,enrolled:false,secret:'never'}}]});
 assert.deepEqual((await invoke(status,{action:'release_status',scope_id:'demo-1'})).body.data,{enabled:false,enrolled:false});
 const admin=fixture(undefined,{rows:[{result:{enabled:true,enrolled:true,scope_id:'demo-1',requests:[{id:rid,title:'Fixture',phone:'secret'}],reports:[{id:rid,reason:'invalid_contact',verification_note:'secret'}],privateKey:'secret'}}]});
 const result=await invoke(admin,{action:'admin_snapshot'});
 assert.equal(result.status,200);assert.deepEqual(admin.calls[0].params,[actor]);assert.equal(result.body.data.requests[0].phone,undefined);assert.equal(result.body.data.reports[0].verification_note,undefined);assert.equal(result.body.data.privateKey,undefined);
 assert.equal((await invoke(admin,{action:'admin_snapshot',actor:rid})).status,400);
});
