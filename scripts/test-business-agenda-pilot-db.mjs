import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createAgendaPilotHandler} from '../docs/business-agenda/pilot-gateway-handler.mjs';
import {makePilotCapability} from '../src/lib/businessAgendaPilot.mjs';
// No remote DB, no production credentials. The fixture creates the test-only pilot.
assert.equal(process.env.PGHOST,'127.0.0.1');
assert.equal(process.env.PGDATABASE,'agenda_fixture');
const actor='11111111-1111-4111-8111-111111111111', outsider='22222222-2222-4222-8222-222222222222';
const origin='https://app.dalil-tounes.com', tokens={a:'a'.repeat(30),b:'b'.repeat(30),outside:'c'.repeat(30)};
const deps={enabled:true,origins:[origin],verifyUser:async token=>token===tokens.a||token===tokens.b?{id:actor,is_anonymous:false}:token===tokens.outside?{id:outsider,is_anonymous:false}:null,
 dispatch:async(a,b)=>{
  const out=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-v','actor='+a,'-v','payload='+JSON.stringify(b)],{
    input:"SET ROLE service_role;\nSELECT public.dalil_agenda_pilot_dispatch(:'actor'::uuid, :'payload'::jsonb);\n",encoding:'utf8',timeout:15000
  });
  if(out.status!==0)return {error:{code:out.stderr?.match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1]??'unavailable'}};
  return {data:JSON.parse(out.stdout.trim())};
 }};
let handler=createAgendaPilotHandler(deps);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const call=async (device,body,expected=200)=>{
 const r=await handler(new Request(origin+'/fixture',{method:'POST',headers:{origin,authorization:'Bearer '+tokens[device],'content-type':'application/json'},body:JSON.stringify(body)}));
 const payload=await r.json();eq(r.status,expected);return payload.data;
};
const cap=makePilotCapability(), now=new Date(Date.now()+6*86400000);
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
eq((await call('a',{op:'status'})).available,true);await call('outside',{op:'status'},403);
const slots=await call('a',{op:'slots',date});assert.ok(slots.length>0);n++;
const create={op:'create',...cap,startAt:slots[0].startAt,urgent:false};
eq((await call('a',create)).id,cap.id);
eq((await call('a',create)).id,cap.id);
let list=await call('b',{op:'list'});eq(list.filter(x=>x.id===cap.id).length,1);eq(list.find(x=>x.id===cap.id).status,'requested');
eq((await call('b',{op:'owner_notices'})).filter(n=>n.appointmentId===cap.id&&n.kind==='requested').length,1);
eq((await call('a',{op:'customer_notices',...cap})).length,0);
await call('outside',{op:'owner_notices'},403);
await call('outside',{op:'owner_action',id:cap.id,action:'accept'},403);
eq((await call('b',{op:'owner_action',id:cap.id,action:'accept'})).status,'offered');
await call('a',{op:'customer_read',id:cap.id,token:'0'.repeat(64)},403);
eq((await call('a',{op:'customer_read',...cap})).status,'offered');
await call('a',{op:'customer_notices',id:cap.id,token:'0'.repeat(64)},403);
eq((await call('a',{op:'customer_notices',...cap})).map(n=>n.kind),['offered']);
eq((await call('a',{op:'customer_action',...cap,action:'confirm'})).status,'confirmed');
handler=createAgendaPilotHandler(deps); // Independent gateway instance / new session.
list=await call('b',{op:'list'});eq(list.find(x=>x.id===cap.id).status,'confirmed');
eq((await call('a',{op:'customer_read',...cap})).status,'confirmed');
eq((await call('b',{op:'owner_notices'})).filter(n=>n.appointmentId===cap.id&&n.kind==='confirmed').length,1);
const ownNotices=await call('a',{op:'customer_notices',...cap});eq(ownNotices.every(n=>n.appointmentId===cap.id),true);eq(ownNotices.filter(n=>n.kind==='confirmed').length,1);
eq((await call('a',{op:'customer_action',...cap,action:'cancel'})).status,'cancelled_customer');
eq((await call('b',{op:'owner_notices'})).filter(n=>n.appointmentId===cap.id&&n.kind==='cancelled_customer').length,1);
console.log('Business Agenda HTTP + disposable database: '+n+' two-session checks passed');
