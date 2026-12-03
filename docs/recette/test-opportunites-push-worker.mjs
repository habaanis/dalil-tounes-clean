import test from 'node:test';
import assert from 'node:assert/strict';
import {endpointAllowed,buildOpportunityPush,outcomeFor,dispatchOpportunityPush} from './opportunites-commerciales-push-worker.mjs';
const id='00000000-0000-0000-0000-000000000001';
const claim='00000000-0000-0000-0000-000000000002';
const fixture={id,endpoint:'https://fcm.googleapis.com/fcm/send/fixture',p256dh:'A'.repeat(87),auth:'B'.repeat(22),language:'fr',phone:'do not expose',email:'do not expose',title:'private',url:'https://other.invalid'};
function harness({item=fixture,error=null,ack=true,always=false}={}){
 const calls=[],sent=[];let count=0;
 const rpc=async(name,args)=>{calls.push({name,args});if(name==='push_tick')return 1;if(name==='push_claim')return always||count++===0?{id,claim}:null;if(name==='push_prepare')return item;if(name==='push_ack')return ack;throw Error('unexpected');};
 const send=async payload=>{sent.push(payload);if(error)throw error;};
 return {calls,sent,rpc,send};
}
test('only approved HTTPS push providers accepted',()=>{assert.equal(endpointAllowed(fixture.endpoint),true);for(const ep of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.invalid/a','https://fcm.googleapis.com@evil.invalid/a','https://127.0.0.1/a','https://fcm.googleapis.com:444/a','https://fcm.googleapis.com/a#secret'])assert.equal(endpointAllowed(ep),false);});
test('generic localized notification never includes contact or arbitrary URL',()=>{for(const language of ['fr','ar','en','it','ru']){const payload=buildOpportunityPush({...fixture,language});assert.ok(payload);assert.equal(payload.notification.url,'/dashboard/entreprise');assert.equal(payload.notification.tag,'dalil-opportunity-'+id);assert.doesNotMatch(JSON.stringify(payload.notification),/do not expose|private|other.invalid/);assert.equal(payload.options.TTL,120);}assert.equal(buildOpportunityPush({...fixture,language:'unknown'}),null);assert.equal(buildOpportunityPush({...fixture,auth:'x'}),null);});
test('disabled worker never queries or sends',async()=>{const h=harness();const x=await dispatchOpportunityPush({...h,enabled:false});assert.equal(x.sent,0);assert.equal(h.calls.length,0);});
test('revalidates immediately before transport and acknowledges success',async()=>{const h=harness();const x=await dispatchOpportunityPush({...h,enabled:true});assert.equal(x.sent,1);assert.equal(h.sent.length,1);assert.deepEqual(h.calls.map(x=>x.name),['push_tick','push_claim','push_prepare','push_ack','push_claim']);assert.deepEqual(h.calls[3].args,[id,claim,'sent']);});
test('withdrawn or read invitation is skipped without transport',async()=>{const h=harness({item:null});const x=await dispatchOpportunityPush({...h,enabled:true});assert.equal(x.skipped,1);assert.equal(h.sent.length,0);assert.deepEqual(h.calls[3].args,[id,claim,'skipped']);});
test('expired device, rate limit and ambiguous errors classified',async()=>{for(const [error,expected] of [[{statusCode:410},'gone'],[{statusCode:429},'rate_limited'],[{statusCode:403},'failed'],[new Error('timeout'),'unknown']]){assert.equal(outcomeFor(error),expected);const h=harness({error});const x=await dispatchOpportunityPush({...h,enabled:true});assert.equal(x[expected],1);assert.deepEqual(h.calls[3].args,[id,claim,expected]);}});
test('lost acknowledgement stops the run and limit is five',async()=>{const h=harness({ack:false,always:true});const x=await dispatchOpportunityPush({...h,enabled:true,max:99});assert.equal(x.unacknowledged,1);assert.equal(h.sent.length,1);const many=harness({always:true});await dispatchOpportunityPush({...many,enabled:true,max:99});assert.equal(many.sent.length,5);});
