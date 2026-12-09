import assert from 'node:assert/strict';
import {governorates} from '../../../src/components/business-distribution/regionalGeometry.tn.mjs';
import {project,coverage,regionalPaths} from '../../../src/components/business-distribution/regional-map-tn.mjs';
assert.equal(governorates.length,24);assert.equal(new Set(governorates.map(g=>g.code)).size,24);
for(const g of governorates){assert(/^TN-\d\d$/.test(g.code));assert(g.fr&&/[\u0600-\u06ff]/.test(g.ar));assert(g.polygons.every(p=>p.length&&p.every(r=>r.length>=4&&r.every(c=>c.length===2&&c.every(Number.isFinite)&&c[0]>=7&&c[0]<=12&&c[1]>=30&&c[1]<=38)&&JSON.stringify(r[0])===JSON.stringify(r.at(-1)))));}
for(const [n,x,y,v] of [["Tunis",10.1815,36.8065,true],["Sousse",10.63699,35.8256,true],["Sfax",10.7603,34.7406,true],["Kairouan",10.0963,35.6781,true],["Tozeur",8.1335,33.9197,true],["Tataouine",10.4518,32.9297,true],["Paris",2.35,48.86,false],["Alger",3.05,36.75,false],["Sea",11.6,36.7,false]])assert.equal(coverage(x,y),v,n);
assert.equal(coverage(NaN,35),false);assert.equal(regionalPaths().length,24);assert(regionalPaths().every(r=>/^M[-.\d\sLMZ]+$/.test(r.path)));assert(Math.abs(project(10,35).x-8.2)<1e-10);assert.equal(project(10,35).y,-35);
console.log('TN map geometry and coverage PASS');
