// Actual deployable gateway, fictional identity, no network or credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHostedOptinGateway} from '../supabase/functions/dalil-business-communications-reminders/hostedOptinGateway.mjs';
const brand="Dalil Tounes",scopeId="36f84b99-2c37-47d1-91ba-4c35cda8c1af",issuer='https://fixture.invalid/auth/v1',origin="https://app.dalil-tounes.com";
const owner='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',proof='33333333-3333-4333-8333-333333333333';
const token='e30.'+Buffer.from(JSON.stringify({sub:owner,session_id:session,iss:issuer,aud:'authenticated',role:'authenticated',is_anonymous:false,exp:2000000000})).toString('base64url')+'.fixture';
const base={scopeId,endpoint:'https://fcm.googleapis.com/fcm/send/fictional',p256dh:'A'.repeat(87),auth:'B'.repeat(22)};
let calls=[],authorized=true,live=true,allowed=true,rate=true,issued=true,consumed=true,confirmed=true,current=false,pending=false;
const getUser=async t=>{calls.push('auth');return authorized&&t===token?{data:{user:{id:owner,is_anonymous:false,role:'authenticated'}}}:{error:true}};
const rpc=async(name,args)=>{
 const op=name.slice('dalil_communications_reminder_'.length);assert.equal(name,'dalil_communications_reminder_'+op);assert.equal(args.p_scope,scopeId);assert.equal(args.p_owner,owner);
 calls.push(op);
 if(op==='session'){assert.equal(args.p_session,session);return {data:live};}
 if(op==='access')return {data:allowed};
 if(op==='rate')return {data:rate};
 if(op==='issue'){assert.equal(args.p_endpoint,base.endpoint);assert.equal(args.p_notice,'communications-reminders-v1');pending=args.p_enabled;return {data:issued?proof:null};}
 if(op==='confirm'){assert.equal(args.p_proof,proof);if(confirmed)current=pending;return {data:confirmed};}
 if(op==='status')return {data:current};
 throw Error('unexpected RPC');
};
const consume=async(s,q)=>{assert.equal(s,scopeId);assert.equal(q,proof);calls.push('consume');return consumed;};
const make=enabled=>createHostedOptinGateway({brand,scopeId,issuer,origins:[origin],getUser,rpc,consume,enabled,clock:()=>1790000000000});
const handle=make(true);
const req=(body,headers={},method='POST',query='')=>new Request(issuer+'/fixture'+query,{method,headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const run=async(body,headers,method,query,h=handle)=>{calls=[];return h(req(body,headers,method,query));};
const set=enabled=>({...base,operation:'set',enabled,noticeVersion:'communications-reminders-v1'});
let count=0;const ok=(v,label)=>{assert.ok(v,label);count++;console.log('PASS '+label)};
ok((await run(set(true),{Origin:'https://other.invalid'})).status===403&&calls.length===0,'origin denied before auth');
ok((await run(set(true),{},'GET')).status===405&&calls.length===0,'GET cannot change consent');
ok((await run(set(true),{},'POST','?x=1')).status===400&&calls.length===0,'query parameters denied');
ok((await run(set(true),{},'POST','',make(false))).status===503&&calls.length===0,'release disabled');
ok((await run({...set(true),ownerId:owner})).status===403&&calls.length===0,'caller-selected identity denied');
ok((await run({...set(true),scopeId:proof})).status===403&&!calls.includes('issue'),'wrong scope denied');
authorized=false;ok((await run(set(true))).status===403&&calls.join(',')==='auth','unverified user denied before quota');authorized=true;
live=false;ok((await run(set(true))).status===403&&calls.join(',')==='auth,session','dead session denied');live=true;
allowed=false;ok((await run(set(true))).status===403&&!calls.includes('rate'),'wrong owner denied');allowed=true;
rate=false;ok((await run(set(true))).status===403&&!calls.includes('issue'),'rate denial before proof');rate=true;
issued=false;ok((await run(set(true))).status===403&&!calls.includes('consume'),'no proof means no registrar call');issued=true;
consumed=false;ok((await run(set(true))).status===403&&!calls.includes('confirm'),'registrar refusal blocks confirmation');consumed=true;
confirmed=false;ok((await run(set(true))).status===403&&!calls.includes('status'),'failed second check cannot report consent');confirmed=true;
let r=await run(set(true));ok(r.status===200&&(await r.json()).data.enabled===true&&calls.join(',')==='auth,session,access,rate,issue,consume,confirm,status','complete exact proof sequence');
r=await run({...base,operation:'status'});ok(r.status===200&&(await r.json()).data.enabled===true&&!calls.includes('consume'),'status is read-only');
r=await run(set(false));ok(r.status===200&&(await r.json()).data.enabled===false,'explicit withdrawal and readback');
console.log(count+' hosted professional reminder HTTP assertions passed');
