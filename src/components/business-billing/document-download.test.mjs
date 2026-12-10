import test from 'node:test';import assert from 'node:assert/strict';import {buildDownload} from './document-download.mjs';
const s={brand:'fr',ownerId:'DEMO-owner',profileId:'DEMO-profile',authorized:true};const make=(id)=>({...s,id,contactId:'DEMO-contact',kind:'contact',format:'csv',date:'2026-12-08',bytes:3,originalRetained:true});const rows=[make('DEMO-a'),make('DEMO-b')],read=async()=>new Uint8Array([97,98,99]);
test('individual bytes retained',async()=>{let x=await buildDownload(s,rows,['DEMO-a'],read);assert.equal(x.name,'contact-DEMO-a.csv');assert.equal(await x.blob.text(),'abc')});
test('zip signature and entries',async()=>{let x=await buildDownload(s,rows,rows.map(r=>r.id),read);let b=await x.blob.arrayBuffer(),v=new DataView(b);assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint32(b.byteLength-22,true),0x06054b50);assert.equal(v.getUint16(b.byteLength-12,true),2);assert.equal(x.blob.type,'application/zip')});
test('foreign selection never read',async()=>{let calls=0;await assert.rejects(buildDownload(s,[{...rows[0],ownerId:'DEMO-other'}],['DEMO-a'],async()=>{calls++;return read()}));assert.equal(calls,0)});
test('size mismatch rejected',async()=>assert.rejects(buildDownload(s,rows,['DEMO-a'],async()=>new Uint8Array(4))));
test('duplicate selection rejected',async()=>assert.rejects(buildDownload(s,rows,['DEMO-a','DEMO-a'],read)));
test('reader failure rejects whole export',async()=>assert.rejects(buildDownload(s,rows,['DEMO-a','DEMO-b'],async id=>{if(id==='DEMO-b')throw Error('failed');return read()})));
test('unauthorized scope refused',async()=>assert.rejects(buildDownload({...s,authorized:false},rows,['DEMO-a'],read)));
