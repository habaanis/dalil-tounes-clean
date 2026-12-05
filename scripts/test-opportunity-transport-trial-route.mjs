import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesOpportunityTrial,opportunityTrialHost,opportunityTrialPath} from '../src/lib/opportunityTransportTrial.ts';
test('private test route is available only on its exact preview origin and with both flags',()=>{
 assert.ok(matchesOpportunityTrial(opportunityTrialHost,opportunityTrialPath,'true','true'));
 for(const host of ['app.dalil-tounes.com','appli.dalil-tounes.com','dalil-tounes.com',opportunityTrialHost+'.example.invalid','other.vercel.app']){
  assert.equal(matchesOpportunityTrial(host,opportunityTrialPath,'true','true'),false);
 }
 for(const path of ['/dashboard/entreprise','/other/compte',opportunityTrialPath+'/']){
  assert.equal(matchesOpportunityTrial(opportunityTrialHost,path,'true','true'),false);
 }
 assert.equal(matchesOpportunityTrial(opportunityTrialHost,opportunityTrialPath,'false','true'),false);
 assert.equal(matchesOpportunityTrial(opportunityTrialHost,opportunityTrialPath,'true',undefined),false);
 const cfg=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 const rewrite=cfg.rewrites.find(r=>r.source===opportunityTrialPath);
 assert.equal(rewrite.destination,'/index.html');
 assert.deepEqual(rewrite.has,[{type:'host',value:opportunityTrialHost.replaceAll('.','\\.')}]);
 const headers=cfg.headers.find(r=>r.source===opportunityTrialPath);
 assert.ok(headers.headers.some(h=>h.key==='X-Robots-Tag'&&h.value==='noindex, nofollow'));
});
