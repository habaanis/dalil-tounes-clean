// Real repository modules, in-process HTTP composition only. No external traffic or data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDalilRecipientRouteProof} from '../supabase/functions/dalil-business-communications-links/recipientRouteProof.mjs';
import {createRecipientConsentHandler} from '../supabase/functions/dalil-business-communications-links/runtime/docs/business-communications/recette-autorisations/server/recipientConsentHandler.mjs';
import {createCommunicationsEdgeBridge,markets} from '../supabase/functions/dalil-business-communications-links/runtime/docs/business-communications/recette-autorisations/server/hostedCommunicationsTransport.mjs';
import {createVercelPublicCommunicationsProxy} from '../docs/business-communications/recette-autorisations/server/hostedCommunicationsVercel.mjs';
const brand='Dalil Tounes',origin=markets[brand].origin,edge=markets[brand].edge;
let checks=0,reads=0,mutations=0,rate=0,forwarded=0;
const pass=label=>{checks++;console.log('PASS '+label)};
const recipient=createRecipientConsentHandler({brand,origin,secret:Buffer.alloc(32,1),
 lifecycle:{act:async()=>{mutations++;throw Error('forbidden mutation')}},
 describe:async()=>{reads++;throw Error('forbidden read')},
 allowRequest:async()=>{rate++;return false}});
const proof=createDalilRecipientRouteProof({recipient});
const bridge=createCommunicationsEdgeBridge({brand,handle:proof,enabled:true});
const fetchImpl=async(url,init)=>{
 assert.equal(url,edge);assert.equal(init.method,'POST');
 assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
 forwarded++;return bridge(new Request(url,init));
};
const proxy=createVercelPublicCommunicationsProxy({enabled:true,fetchImpl});
const locked=createVercelPublicCommunicationsProxy({enabled:false,fetchImpl});
const checkHeaders=r=>{
 assert.match(r.headers.get('cache-control')||'',/no-store/);
 assert.equal(r.headers.get('referrer-policy'),'no-referrer');
 assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.match(r.headers.get('x-robots-tag')||'',/noindex/);
 assert.match(r.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
 assert.equal(r.headers.get('set-cookie'),null);
 assert.equal(r.headers.get('location'),null);
};
for(const lang of ['fr','en','ar']){
 const direct=await proxy(new Request(origin+'/consentement?lang='+lang));
 const rewrite=await proxy(new Request(origin+'/api/communications-public?__comm_route=page&lang='+lang));
 assert.equal(direct.status,200);assert.equal(rewrite.status,200);checkHeaders(direct);checkHeaders(rewrite);
 const html=await direct.text();assert.equal(await rewrite.text(),html);
 assert.match(html,new RegExp('<html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'"'));
 assert.match(html,/Dalil Tounes/);assert.match(html,/id="submit" type="button" disabled/);
 assert.match(html,/src="\/consentement\/client.js"/);pass('real handler '+lang+' through direct and rewritten paths');
}
for(const [path,route,type] of [['style.css','style','text/css'],['client.js','script','application/javascript']]){
 const a=await proxy(new Request(origin+'/consentement/'+path));
 const b=await proxy(new Request(origin+'/api/communications-public?__comm_route='+route));
 assert.equal(a.status,200);assert.equal(b.status,200);checkHeaders(a);checkHeaders(b);
 assert.ok(a.headers.get('content-type').startsWith(type));const body=await a.text();assert.ok(body.length>100);assert.equal(await b.text(),body);pass('real '+path+' direct and rewritten');
}
let before=forwarded;
assert.equal((await locked(new Request(origin+'/consentement'))).status,503);assert.equal(forwarded,before);pass('proxy disabled by default');
for(const url of [
 origin+'/api/communications-public?__comm_route=page&lang=fr&lang=en',
 origin+'/api/communications-public?__comm_route=page&next=https%3A%2F%2Fexample.test',
 origin+'/api/communications-public?__comm_route=style&lang=fr',
 origin+'/api/communications-public?__comm_route=unknown',
 'https://app.dalil-tounes.com/consentement',
 'https://appli.dalil-tounes.com/consentement',
 'https://lienora.fr/consentement',
 origin+'/consentement?lang=it',
 origin+'/consentement?token=fixture',
 origin+'/consentement/client.js?fixture=1'
]){
 before=forwarded;assert.equal((await proxy(new Request(url))).status,404);assert.equal(forwarded,before);pass('rejected before forwarding '+new URL(url).pathname);
}
const post=(url,body,headers={})=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
for(const action of ['confirm','withdraw']){
 for(const operation of ['inspect','apply']){
  const body={action,operation,value:'A'.repeat(43),...(operation==='apply'?{explicit:true,receipt:'0'.repeat(64)}:{})};
  for(const path of ['/consentement/action','/api/communications-public?__comm_route=action']){
   const r=await proxy(post(origin+path,body));assert.equal(r.status,503);checkHeaders(r);pass('blocked '+action+' '+operation+' '+path);
  }
 }
}
before=forwarded;
assert.equal((await proxy(post(origin+'/consentement/action',{action:'withdraw'},{origin:'https://example.test'}))).status,403);
assert.equal(forwarded,before);pass('cross-origin POST blocked');
const link=await proxy(new Request(origin+'/c/FixtureCode1'));assert.equal(link.status,503);pass('campaign link blocked during proof');
for(const pathname of ['/api/communications/campaigns','/api/communications/manual']){
 const req=new Request(edge,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer a.b.c'},body:JSON.stringify({url:origin+pathname,method:'POST',origin,body:'{}'})});
 const res=await bridge(req);assert.equal(res.status,200);assert.equal((await res.json()).status,503);pass('direct Edge professional envelope denied '+pathname);
}
assert.deepEqual({reads,mutations,rate},{reads:0,mutations:0,rate:0});pass('no access to data, mutation or rate limiter');
const index=await readFile(new URL('../supabase/functions/dalil-business-communications-links/index.ts',import.meta.url),'utf8');
assert.match(index,/const hostedReleaseHold=true;/);
const branch=index.slice(index.indexOf('if(hostedReleaseHold&&mode.proof)'),index.indexOf('}else if(!hostedReleaseHold&&mode.recipient)'));
assert.match(branch,/createDalilRecipientRouteProof/);assert.match(branch,/describe:async\(\)=>null/);assert.match(branch,/allowRequest:async\(\)=>false/);assert.doesNotMatch(branch,/createClient\(|Deno\.env\.get\(|\.rpc\(/);pass('entrypoint proof branch does not instantiate privileged clients (static check)');
assert.match(index,/const hostedReleaseHold=true;/);assert.match(index,/const emailProviderReleaseHold=true;/);assert.match(index,/if\(!emailProviderReleaseHold&&mode\.email\)/);pass('candidate and provider delivery remain held pending separate release authorization');
console.log(checks+' composition assertions passed (real modules, in-process transport; no hosted verification)');
