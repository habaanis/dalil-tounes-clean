import test from 'node:test';import assert from 'node:assert/strict';import {createPaymentPanel} from './payment-panel-model.mjs';import {exportPaymentRows} from './payment-document-export.mjs';
const setup=(brand='fr')=>{const c='DEMO-client-1',m=createPaymentPanel(brand,[{id:c},{id:'DEMO-other'}]);const row=m.create(c,'120','2026-12-30','2026-12-08');return {c,m,row,brand};};
test('export one actual CSV',async()=>{const {c,row,brand}=setup();const f=await exportPaymentRows(brand,c,[row]);assert.match(f.name,/\.csv$/);assert.match(await f.blob.text(),/YES;EUR;2;.*;12000;/);});
test('export several actual ZIP',async()=>{const {c,m,row,brand}=setup();const f=await exportPaymentRows(brand,c,[row,m.create(c,'20','2026-12-30','2026-12-08')]);assert.equal(f.blob.type,'application/zip');assert.equal(new DataView(await f.blob.arrayBuffer()).getUint32(0,true),0x04034b50);});
test('foreign contact refused',async()=>{const {row,brand}=setup();await assert.rejects(exportPaymentRows(brand,'DEMO-other',[row]));});
test('real fiscal flag refused',async()=>{const {row,brand,c}=setup();await assert.rejects(exportPaymentRows(brand,c,[{...row,canTransmit:true}]));});
test('TND scale preserved',async()=>{const {row,brand,c}=setup('tn');const f=await exportPaymentRows(brand,c,[row]);assert.match(await f.blob.text(),/YES;TND;3;.*;120000;/);});
