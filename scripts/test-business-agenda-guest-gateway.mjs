import assert from 'node:assert/strict';
import {createAgendaGuestHandler,validGuestInput} from '../docs/business-agenda/guest-gateway-handler.mjs';
import {pilotTokenHash,validatePilotInput} from '../docs/business-agenda/pilot-gateway-handler.mjs';
const origin='https://guest.fixture.test',id='11111111-1111-4111-8111-111111111111',token='a'.repeat(64),base={id,token};
let calls=[];
const handler=createAgendaGuestHandler({enabled:true,origin,dispatch:async input=>{calls.push(input);return {data:{booked:false},error:null};}});
const call=(body,over={})=>handler(new Request('https://api.fixture.test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),...over}));
assert.equal((await handler(new Request('https://api.fixture.test',{method:'OPTIONS',headers:{Origin:origin}}))).status,204);
assert.equal((await call({op:'read',...base})).status,200);
assert.deepEqual(calls,[{op:'read',id,hash:await pilotTokenHash(token)}]);
assert.equal((await call({op:'read',...base},{headers:{Origin:'https://outside.fixture.test','Content-Type':'application/json'}})).status,403);
for(const body of [{op:'read',...base,scopeId:'other'},{op:'read',...base,actorId:id},{op:'read',...base,token:'a'},{op:'slots',...base,date:'2027-02-31'},{op:'action',...base,action:'accept'},{op:'owner_action',...base},{op:'create',...base,startAt:'2027-01-02T10:00:00Z',urgent:false,name:'Fixture',phone:'00000000',subject:'Fixture',acknowledged:true},{op:'create',...base,startAt:'2027-01-02T10:00:00Z',urgent:false,name:'Fixture',phone:'0600000000',subject:'Fixture',acknowledged:false}]){
 assert.equal((await call(body)).status,400);
}
assert.equal(calls.length,1);
const create={op:'create',...base,startAt:'2027-01-02T10:00:00Z',urgent:false,name:'Fixture',phone:'0600000000',subject:'Fixture',acknowledged:true};
assert.ok(validGuestInput(create));assert.equal((await call(create)).status,200);assert.equal(calls[1].token,undefined);assert.equal(calls[1].hash,await pilotTokenHash(token));
for(const op of ['guest_invite','guest_invites','guest_revoke'])assert.equal(validatePilotInput(op==='guest_invite'?{op,...base}:op==='guest_revoke'?{op,id}:{op}),true);
assert.equal(validatePilotInput({op:'guest_invite',...base,scopeId:'other'}),false);
assert.equal((await call({op:'read',...base},{headers:{Origin:origin,'Content-Type':'application/json','Content-Length':'9000'}})).status,400);
console.log('PASS guest gateway origin, strict capabilities, privacy acknowledgement, action separation, size, hash-only SQL, owner invitation validation');
