import assert from 'node:assert/strict';
import {callAgendaPilot,verifyAgendaPilot,businessAgendaPilotScopeId,makePilotCapability,parsePilotCapability} from '../src/lib/businessAgendaPilot.mjs';
let n=0,calls=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const owner='11111111-1111-4111-8111-111111111111';
const getClient=()=>({
 auth:{getSession:async()=>({data:{session:{access_token:'session-a'}},error:null}),getUser:async token=>({data:{user:{id:token==='session-a'?owner:'other'}},error:null})},
 functions:{invoke:async(name,options)=>{calls++;eq(name,'dalil-business-agenda-pilot');eq(options.headers.Authorization,'Bearer session-a');eq(options.body,{op:'status'});return {data:{data:{available:true}},error:null};}}
});
eq(await verifyAgendaPilot(getClient,owner,businessAgendaPilotScopeId,false),false);
eq(await verifyAgendaPilot(getClient,owner,'other',true),false);
eq(await verifyAgendaPilot(getClient,'other',businessAgendaPilotScopeId,true),false);
eq(calls,0);
eq(await verifyAgendaPilot(getClient,owner,businessAgendaPilotScopeId,true),true);
eq(calls,1);
const denied=()=>({...getClient(),functions:{invoke:async()=>({error:new Error('denied')})}});
eq(await verifyAgendaPilot(denied,owner,businessAgendaPilotScopeId,true),false);
await assert.rejects(callAgendaPilot(getClient,'other',businessAgendaPilotScopeId,{op:'status'}));n++;
const cap=makePilotCapability(),second=makePilotCapability();
eq(cap.token.length,64);eq(cap.id===second.id,false);eq(cap.token===second.token,false);
eq(parsePilotCapability(cap.id+'.'+cap.token),cap);
eq(parsePilotCapability(cap.id+'.short'),null);
console.log('Business Agenda pilot client: '+n+' checks passed');
