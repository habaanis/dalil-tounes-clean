import assert from 'node:assert/strict';
import {createVercelPublicCommunicationsProxy} from './hostedCommunicationsVercel.mjs';
let count=0;const ok=(v,label)=>{assert.ok(v,label);count++;};
const origin='https://dalil-tounes.com',seen=[];
const handler=createVercelPublicCommunicationsProxy({enabled:true,fetchImpl:async(url,opt)=>{const p=JSON.parse(opt.body);seen.push(p);const path=new URL(p.url).pathname;if(path.startsWith('/c/'))return Response.json({status:302,type:'',body:'',location:'https://app.dalil-tounes.com/fixture'});return Response.json({status:200,type:path.endsWith('style.css')?'text/css':path.endsWith('client.js')?'application/javascript':path.endsWith('action')?'application/json':'text/html',body:path.endsWith('action')?'{}':'fixture',location:null});}});
const get=path=>handler(new Request(origin+path));
for(const [query,target,status] of [['__comm_route=link&__comm_code=Abc12345Efgh','/c/Abc12345Efgh',302],['__comm_route=page&lang=ar','/consentement?lang=ar',200],['__comm_route=style','/consentement/style.css',200],['__comm_route=script','/consentement/client.js',200]]){const r=await get('/api/communications-public?'+query);ok(r.status===status&&seen.at(-1).url===origin+target,'rewritten route exact');}
const body='{"operation":"inspect"}',r=await handler(new Request(origin+'/api/communications-public?__comm_route=action',{method:'POST',headers:{origin,'content-type':'application/json'},body}));ok(r.status===200&&seen.at(-1).url===origin+'/consentement/action'&&seen.at(-1).body===body,'rewritten POST body preserved');
ok((await get('/c/Abc12345Efgh')).status===302,'original link URL accepted');ok((await get('/consentement?lang=fr')).status===200,'original recipient URL accepted');
let old=seen.length;
for(const path of ['/api/communications-public?__comm_route=link&__comm_code=bad','/api/communications-public?__comm_route=link&__comm_code=Abc12345Efgh&token=bad','/api/communications-public?__comm_route=page&lang=xx','/api/communications-public?__comm_route=page&lang=fr&lang=en','/api/communications-public?__comm_route=page&__comm_route=action','/api/communications-public?__comm_route=worker','/api/communications-public?__comm_route=style&path=https://evil.invalid','/api/communications/campaigns','/other'])ok((await get(path)).status===404,'bad alias denied');
ok((await handler(new Request('https://app.dalil-tounes.com/api/communications-public?__comm_route=page'))).status===404,'public only canonical host');
ok(old===seen.length,'bad aliases never call upstream');
// Regression: the host may retain the source path and append rewrite fields.
for(const lang of ['fr','en','ar']){
 const r=await get('/consentement?lang='+lang+'&__comm_route=page');
 ok(r.status===200&&seen.at(-1).url===origin+'/consentement?lang='+lang,'source path with matching page marker');
}
for(const [path,route,status] of [['/consentement','page',200],['/consentement/style.css','style',200],['/consentement/client.js','script',200],['/c/Abc12345Efgh','link&__comm_code=Abc12345Efgh',302]]){
 const r=await get(path+'?__comm_route='+route);
 ok(r.status===status&&seen.at(-1).url===origin+path,'source path canonicalized without rewrite fields');
}
const mixed=await handler(new Request(origin+'/consentement/action?__comm_route=action',{method:'POST',headers:{origin,'content-type':'application/json'},body}));
ok(mixed.status===200&&seen.at(-1).url===origin+'/consentement/action'&&seen.at(-1).body===body,'source path POST preserves body and strips marker');
old=seen.length;
for(const path of ['/consentement?__comm_route=style','/consentement/style.css?__comm_route=script','/consentement?__comm_route=page&__comm_route=page','/consentement?__comm_route=page&lang=fr&lang=en','/consentement?__comm_route=page&lang=xx','/consentement?__comm_route=page&token=bad','/consentement?__comm_route=page&__comm_code=Abc12345Efgh','/consentement/style.css?__comm_route=style&lang=fr','/c/Abc12345Efgh?__comm_route=link&__comm_code=Zbc12345Efgh','/c/Abc12345Efgh?__comm_route=link','/consentement?__comm_code=Abc12345Efgh','/other?__comm_route=page','/api/communications/manual?__comm_route=page','/consentement/action?__comm_route=action'])ok((await get(path)).status===404,'conflicting or invalid source route rejected');
ok((await handler(new Request('https://app.dalil-tounes.com/consentement?__comm_route=page'))).status===404,'source path still requires canonical host');
for(const headers of [{origin:'https://evil.invalid','content-type':'application/json'},{origin,'content-type':'application/json','sec-fetch-site':'cross-site'}])ok((await handler(new Request(origin+'/consentement/action?__comm_route=action',{method:'POST',headers,body}))).status===403,'source path does not bypass origin checks');
ok(seen.length===old,'all conflicting source paths blocked before forwarding');
// Temporary neutral GET diagnostics. Fixed categories only; no sensitive inputs.
let diagnosticCalls=0;
const diagnosticHandler=createVercelPublicCommunicationsProxy({enabled:true,routeDiagnostics:true,fetchImpl:async()=>{diagnosticCalls++;return Response.json({status:200,type:'text/html',body:'fixture',location:null});}});
for(const [url,expected] of [
 ['/api/communications-public','alias:missing-marker'],
 ['/api/communications-public?lang=fr','alias:missing-marker'],
 ['/api/communications-public?__comm_route=unrecognized','alias:invalid-marker'],
 ['/api/communications-public?__comm_route=page&private-fixture=synthetic-secret','alias:extra-query'],
 ['/api/communications-public?__comm_route=page&lang=fr&lang=en','alias:duplicate-query'],
 ['/api/communications-public?__comm_route=page&lang=invalid','alias:invalid-language'],
 ['/consentement/style.css?__comm_route=page','style:route-path-mismatch'],
 ['https://app.dalil-tounes.com/consentement?__comm_route=page','page:origin-host'],
 ['http://dalil-tounes.com/consentement?__comm_route=page','page:origin-scheme'],
 ['https://dalil-tounes.com:8443/consentement?__comm_route=page','page:origin-port'],
 ['/other','other:unexpected-path'],
 ['/api/communications-public?__comm_route=link&__comm_code=bad',null],
 ['/c/Abc12345Efgh?__comm_route=link&__comm_code=wrong',null],
 ['/api/communications-public?__comm_route=page&__comm_code=synthetic-secret',null],
 ['/consentement?invalid=synthetic-secret',null]
]){
 const response=await diagnosticHandler(new Request(url.startsWith('/')?origin+url:url));
 ok(response.status===404&&response.headers.get('x-dalil-route-diagnostic')===expected&&await response.text()==='Lien indisponible / Link unavailable'&&response.headers.get('cache-control')?.includes('no-store'),'diagnostic rejection remains closed');
}
const diagnosticPost=await diagnosticHandler(new Request(origin+'/api/communications-public?__comm_route=action&unexpected=yes',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'}));
ok(diagnosticPost.status===404&&!diagnosticPost.headers.has('x-dalil-route-diagnostic'),'no diagnostics for POST');
ok(diagnosticCalls===0,'diagnostics never forward rejected requests');
const diagnosticPage=await diagnosticHandler(new Request(origin+'/consentement?lang=en&__comm_route=page'));
ok(diagnosticPage.status===200&&!diagnosticPage.headers.has('x-dalil-route-diagnostic')&&diagnosticCalls===1,'normal page unchanged');
const quiet=createVercelPublicCommunicationsProxy({enabled:true,fetchImpl:async()=>{throw Error('unexpected forwarding');}});
ok(!(await quiet(new Request(origin+'/api/communications-public'))).headers.has('x-dalil-route-diagnostic'),'diagnostics off by default');
console.log(count+' Vercel rewrite adapter assertions passed');
