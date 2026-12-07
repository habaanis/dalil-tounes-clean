import test from 'node:test';
import assert from 'node:assert/strict';
import {previewAllowed,createPreviewSession} from './billing-preview-session.mjs';
const gate={flag:'true',existingOwnerVerified:true,individualAccount:true,correctPilot:true,allowedMarket:true};
test('all five preview guards required',()=>assert.equal(previewAllowed(gate),true));
for(const key of Object.keys(gate))test(`guard rejects missing ${key}`,()=>assert.equal(previewAllowed({...gate,[key]:undefined}),false));
test('flag false cannot enable preview',()=>assert.equal(previewAllowed({...gate,flag:'false'}),false));
test('other market rejected',()=>assert.throws(()=>createPreviewSession('ae')));
const fields=(s,brand='fr',extra={})=>({contactId:s.contacts[0].id,fromRequest:true,confirmed:true,lines:[{description:'EX-01',quantity:'30',unitPrice:brand==='fr'?'15':'45'},{description:'EX-02',quantity:'1',unitPrice:brand==='fr'?'50':'100'}],discountPercent:'10',...extra});
for(const brand of ['fr','tn']){
  test(`${brand} end-to-end reuse of quote, response, order and invoice engines`,async()=>{const s=createPreviewSession(brand,()=>1000);let q=await s.create(fields(s,brand));assert.equal(q.amounts.netMinor,brand==='fr'?45000:1305000);q=s.prepare(q.id);q=s.respond(q.id,'accepted',true);let {order,draft}=s.convert(q.id);assert.equal(draft.canIssue,false);assert.equal(draft.canTransmit,false);assert.equal(s.convert(q.id).order.id,order.id);let p=s.plan(q.id,brand==='fr'?'100':'300');assert.equal(p.allocatedMinor+p.balanceMinor,p.netMinor);assert.equal(s.history(q.contactId).length,1);});
  test(`${brand} cannot create real identifier`,async()=>{const s=createPreviewSession(brand);await assert.rejects(s.create(fields(s,brand,{contactId:'real-client'})));});
  test(`${brand} must select contact explicitly`,async()=>{const s=createPreviewSession(brand);await assert.rejects(s.create(fields(s,brand,{confirmed:false})));});
  test(`${brand} cannot issue twice from same request`,async()=>{const s=createPreviewSession(brand);await s.create(fields(s,brand));await assert.rejects(s.create(fields(s,brand)));});
  test(`${brand} rejected response cannot convert`,async()=>{const s=createPreviewSession(brand);let q=await s.create(fields(s,brand));s.prepare(q.id);s.respond(q.id,'refused',true);assert.throws(()=>s.convert(q.id));});
  test(`${brand} explicit simulated response required`,async()=>{const s=createPreviewSession(brand);let q=await s.create(fields(s,brand));s.prepare(q.id);assert.throws(()=>s.respond(q.id,'accepted',false));});
  test(`${brand} deposit cannot exceed quoted net`,async()=>{const s=createPreviewSession(brand);let q=await s.create(fields(s,brand));s.prepare(q.id);s.respond(q.id,'accepted',true);s.convert(q.id);assert.throws(()=>s.plan(q.id,'100000'));});
  test(`${brand} reset session discards old quote`,async()=>{const s=createPreviewSession(brand);let q=await s.create(fields(s,brand));const fresh=createPreviewSession(brand);assert.equal(fresh.history(q.contactId).length,0);assert.throws(()=>fresh.prepare(q.id));});
  test(`${brand} quote without initial request allowed`,async()=>{const s=createPreviewSession(brand);const q=await s.create(fields(s,brand,{fromRequest:false}));assert.equal(q.status,'draft');});
  test(`${brand} cannot silently change request quantity`,async()=>{const s=createPreviewSession(brand);await assert.rejects(s.create(fields(s,brand,{lines:[{description:'EX-01',quantity:'31',unitPrice:'15'}]})));});
}
