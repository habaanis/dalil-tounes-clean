import test from 'node:test';import assert from 'node:assert/strict';import {createPaymentPanel} from './payment-panel-model.mjs';
const day='2026-12-08', due='2026-12-07', a='DEMO-a',b='DEMO-b';
function fixture(brand='fr'){const p=createPaymentPanel(brand,[{id:a},{id:b}]);const r=p.create(a,'120',due,day);return {p,id:r.invoiceId};}
test('dashboard and reminder update after payment, credit and refund',()=>{const {p,id}=fixture();p.record(id,a,'payment','50',null,day);p.record(id,a,'credit','24',null,day);assert.equal(p.dashboard(day).balanceMinor,4600);p.record(id,a,'refund','10',p.payments(id)[0].id,day);assert.equal(p.reminders(day)[0].balanceMinor,5600);assert.equal(p.reminders(day)[0].canSend,false);});
test('contact isolation',()=>{const {p,id}=fixture();assert.throws(()=>p.record(id,b,'payment','1',null,day));assert.throws(()=>p.create('DEMO-unknown','1',due,day));assert.equal(p.history(b,day).length,0);});
test('TND precision',()=>{const {p,id}=fixture('tn');p.record(id,a,'payment','0.001',null,day);assert.equal(p.dashboard(day).balanceMinor,119999);});
test('invalid precision and excessive payment rejected',()=>{const {p,id}=fixture();assert.throws(()=>p.record(id,a,'payment','0.001',null,day));assert.throws(()=>p.record(id,a,'payment','121',null,day));assert.equal(p.dashboard(day).paidMinor,0);});
test('payment reference cannot be changed through returned list',()=>{const {p,id}=fixture();p.record(id,a,'payment','1',null,day);const list=p.payments(id);list[0].id='other';assert.notEqual(p.payments(id)[0].id,'other');});
