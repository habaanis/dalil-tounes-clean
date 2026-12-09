import assert from 'node:assert/strict';
import {tnMoney} from '../../../src/components/business-distribution/distributionMoneyTN.mjs';
import {governorates} from '../../../src/components/business-distribution/regionalGeometry.tn.mjs';
import {readFileSync} from 'node:fs';
for(const locale of ['fr','ar'])for(const [minor,fraction] of [[0,'000'],[1,'001'],[1001,'001'],[12345,'345'],[100000000,'000'],[10000000000000,'000']])assert([','+fraction,'.'+fraction].some(v=>tnMoney(minor,locale).includes(v)));
for(const n of [-1,0.5,NaN,Infinity])assert.throws(()=>tnMoney(n,'fr'));
const data=JSON.parse(readFileSync(new URL('../../../public/open-data/distribution/tn-governorates.geojson',import.meta.url),'utf8'));
assert.equal(data.features.length,24);assert.equal(data.license,'ODbL-1.0');
for(let i=0;i<24;i++){assert.deepEqual(data.features[i].geometry.coordinates,governorates[i].polygons);assert.deepEqual(data.features[i].properties,{code:governorates[i].code,name_fr:governorates[i].fr,name_ar:governorates[i].ar});}
console.log('TN money and standalone ODbL data PASS');
