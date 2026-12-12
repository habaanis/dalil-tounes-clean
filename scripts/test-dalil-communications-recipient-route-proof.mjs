import assert from 'node:assert/strict';
import {createDalilRecipientRouteProof} from '../supabase/functions/dalil-business-communications-links/recipientRouteProof.mjs';
const origin='https://dalil-tounes.com';
let calls=0,mode='ok',count=0;
const proof=createDalilRecipientRouteProof({recipient:async req=>{
 calls++;
 if(mode==='throw')throw Error('fixture');
 const path=new URL(req.url).pathname;
 const type=path.endsWith('.css')?'text/css':path.endsWith('.js')?'application/javascript':'text/html';
 if(mode==='wrong-type')return new Response('fixture',{headers:{'content-type':'text/plain'}});
 if(mode==='redirect')return new Response(null,{status:302,headers:{location:origin}});
 if(mode==='cookie')return new Response('fixture',{headers:{'content-type':type,'set-cookie':'fixture=1'}});
 if(mode==='failure')return new Response('fixture',{status:500,headers:{'content-type':type}});
 if(mode==='location')return new Response('fixture',{headers:{'content-type':type,location:origin}});
 return new Response('fixture',{headers:{'content-type':type+'; charset=utf-8','cache-control':'no-store'}});
}});
for(const path of ['/consentement','/consentement?lang=fr','/consentement?lang=en','/consentement?lang=ar','/consentement/style.css','/consentement/client.js']){
 const before=calls,r=await proof(new Request(origin+path));assert.equal(r.status,200);assert.equal(calls,before+1);assert.equal(await r.text(),'fixture');count++;
}
for(const url of ['/consentement/action','/consentement?lang=fr&lang=en','/consentement?lang=it','/consentement?x=fr','/consentement?lang=fr&x=1','/consentement/style.css?lang=fr','/consentement/client.js?x=1','/consentement#confirm.fixture','/api/communications/manual','/api/communications/campaigns','/c/FixtureCode1','/consentement/','https://app.dalil-tounes.com/consentement','https://appli.dalil-tounes.com/consentement','https://lienora.fr/consentement','http://dalil-tounes.com/consentement']){
 const before=calls,r=await proof(new Request(url.startsWith('/')?origin+url:url));assert.equal(r.status,503);assert.equal(calls,before);count++;
}
for(const method of ['POST','PUT','DELETE','HEAD','OPTIONS']){
 const before=calls,r=await proof(new Request(origin+'/consentement',{method}));assert.equal(r.status,503);assert.equal(calls,before);count++;
}
for(mode of ['throw','wrong-type','redirect','cookie','failure','location']){
 const r=await proof(new Request(origin+'/consentement'));assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('location'),null);assert.equal(r.headers.get('cache-control'),'no-store');count++;
}
assert.throws(()=>createDalilRecipientRouteProof({recipient:null}),/invalid-context/);count++;
console.log(count+' route proof assertions passed (synthetic handler, no network or data)');
