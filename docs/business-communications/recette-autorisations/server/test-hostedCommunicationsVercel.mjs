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
// Vercel's rewrite compiler appends the unused has.host and source code captures.
// This models the compiled URL shape on both the retained source and the destination.
const generatedHost='&host=dalil-tounes.com',shortCode='Abc12345Efgh';
for(const lang of ['fr','en','ar'])for(const path of ['/consentement','/api/communications-public']){
 const r=await get(path+'?__comm_route=page&lang='+lang+generatedHost);
 ok(r.status===200&&seen.at(-1).url===origin+'/consentement?lang='+lang&&!r.headers.has('x-dalil-route-diagnostic'),'host capture stripped, canonical language preserved');
}
for(const [path,route,type] of [['/consentement','page','text/html'],['/consentement/style.css','style','text/css'],['/consentement/client.js','script','application/javascript']])for(const entry of [path,'/api/communications-public']){
 const r=await get(entry+'?__comm_route='+route+generatedHost);
 ok(r.status===200&&r.headers.get('content-type')===type+'; charset=utf-8'&&seen.at(-1).url===origin+path,'host capture stripped for static resources');
}
for(const path of ['/c/'+shortCode,'/api/communications-public']){
 const r=await get(path+'?__comm_route=link&__comm_code='+shortCode+'&code='+shortCode+generatedHost);
 ok(r.status===302&&seen.at(-1).url===origin+'/c/'+shortCode&&r.headers.get('location')==='https://app.dalil-tounes.com/fixture','matching link captures stripped, restricted redirect preserved');
 const action=await handler(new Request(origin+(path.startsWith('/c/')?'/consentement/action':path)+'?__comm_route=action'+generatedHost,{method:'POST',headers:{origin,'content-type':'application/json'},body}));
 ok(action.status===200&&seen.at(-1).url===origin+'/consentement/action'&&seen.at(-1).body===body,'action body preserved, host capture stripped');
}
old=seen.length;
for(const path of [
 '/consentement?__comm_route=page&host=evil.invalid',
 '/consentement?__comm_route=page&host=https%3A%2F%2Fdalil-tounes.com',
 '/consentement?__comm_route=page&host=dalil-tounes.com.evil.invalid',
 '/consentement?__comm_route=page&host=DALIL-TOUNES.COM',
 '/consentement?__comm_route=page&host=',
 '/consentement?__comm_route=page&host=dalil-tounes.com&host=dalil-tounes.com',
 '/consentement?__comm_route=page&host=dalil-tounes.com&%68ost=dalil-tounes.com',
 '/consentement?__comm_route=page'+generatedHost+'&token=fixture',
 '/consentement?__comm_route=page'+generatedHost+'&code='+shortCode,
 '/consentement?__comm_route=page'+generatedHost+'&lang=fr&lang=en',
 '/consentement?__comm_route=page'+generatedHost+'&__comm_route=page',
 '/consentement?host=dalil-tounes.com',
 '/api/communications-public?host=dalil-tounes.com',
 '/consentement/style.css?__comm_route=script'+generatedHost,
 '/consentement/style.css?__comm_route=style'+generatedHost+'&lang=fr',
 '/consentement/client.js?__comm_route=script'+generatedHost+'&host=evil.invalid',
 '/c/'+shortCode+'?__comm_route=link&__comm_code='+shortCode+'&code=Zbc12345Efgh'+generatedHost,
 '/c/'+shortCode+'?__comm_route=link&code='+shortCode+generatedHost,
 '/c/'+shortCode+'?__comm_route=link&__comm_code=Zbc12345Efgh&code=Zbc12345Efgh'+generatedHost,
 '/api/communications-public?__comm_route=link&__comm_code='+shortCode+'&code='+shortCode+'&code='+shortCode+generatedHost,
 '/api/communications-public?__comm_route=link&__comm_code=bad&code=bad'+generatedHost,
 '/api/communications-public?__comm_route=link&__comm_code='+shortCode+'&code='+shortCode+'&host=evil.invalid',
 '/other?__comm_route=page'+generatedHost,
 '/api/communications/manual?__comm_route=page'+generatedHost,
 '/consentement/action?__comm_route=action'+generatedHost
]){
 const r=await get(path);
 ok(r.status===404&&await r.text()==='Lien indisponible / Link unavailable'&&!r.headers.has('x-dalil-route-diagnostic'),'invalid capture rejected without diagnostic');
}
for(const badOrigin of ['https://app.dalil-tounes.com','https://appli.dalil-tounes.com','https://evil.invalid','http://dalil-tounes.com','https://dalil-tounes.com:8443'])ok((await handler(new Request(badOrigin+'/consentement?__comm_route=page'+generatedHost))).status===404,'host field is never origin authority');
for(const headers of [{origin:'https://evil.invalid','content-type':'application/json'},{origin,'content-type':'application/json','sec-fetch-site':'cross-site'},{origin,'content-type':'text/plain'}])ok((await handler(new Request(origin+'/consentement/action?__comm_route=action'+generatedHost,{method:'POST',headers,body}))).status===403,'generated host does not bypass POST checks');
ok((await handler(new Request(origin+'/consentement?__comm_route=page'+generatedHost,{method:'POST',headers:{origin,'content-type':'application/json'},body}))).status===404,'wrong method still denied');
ok((await handler(new Request(origin+'/consentement/style.css?__comm_route=style'+generatedHost,{method:'HEAD'}))).status===404,'HEAD still denied');

const nonstandardPort=await handler(new Request('https://dalil-tounes.com:8443/consentement?__comm_route=page'+generatedHost));
ok(nonstandardPort.status===404,'non-standard URL port cannot use canonical Host fallback');

ok(old===seen.length,'all invalid capture and method requests refused before forwarding');
const closed=createVercelPublicCommunicationsProxy({enabled:false,fetchImpl:async()=>{throw Error('disabled proxy must not forward');}});
const disabled=await closed(new Request(origin+'/consentement?__comm_route=page'+generatedHost));
ok(disabled.status===503&&!disabled.headers.has('x-dalil-route-diagnostic'),'disabled proxy remains closed');

// Vercel may execute the rewritten function with its deployment URL while preserving
// the actual custom domain in the platform-provided Host header.
const internalOrigin='https://dalil-tounes-clean-preview.vercel.app';
const trustedHost={'host':'dalil-tounes.com','x-forwarded-host':'dalil-tounes.com'};
let internal=await handler(new Request(internalOrigin+'/api/communications-public?__comm_route=page&lang=fr&host=dalil-tounes.com',{headers:trustedHost}));
ok(internal.status===200&&seen.at(-1).url===origin+'/consentement?lang=fr','deployment URL canonicalized from verified Host header');
internal=await handler(new Request(internalOrigin+'/consentement?lang=fr',{headers:trustedHost}));
ok(internal.status===200&&seen.at(-1).url===origin+'/consentement?lang=fr','source path canonicalized from verified Host header');
internal=await handler(new Request(internalOrigin+'/api/communications-public?__comm_route=action&host=dalil-tounes.com',{method:'POST',headers:{...trustedHost,origin,'content-type':'application/json'},body}));
ok(internal.status===200&&seen.at(-1).url===origin+'/consentement/action'&&seen.at(-1).body===body,'deployment URL preserves recipient POST and exact body');
old=seen.length;
for(const headers of [
 {'host':'evil.invalid','x-forwarded-host':'evil.invalid'},
 {'host':'dalil-tounes.com','x-forwarded-host':'evil.invalid'},
 {}
]){
 const denied=await handler(new Request(internalOrigin+'/api/communications-public?__comm_route=page&lang=fr&host=dalil-tounes.com',{headers}));
 ok(denied.status===404,'deployment URL rejects absent or mismatched platform host');
}
ok(seen.length===old,'invalid deployment hosts never call upstream');


const originalWarn=console.warn;let diagnostic=null;
console.warn=(event,details)=>{if(event==='dalil_communications_adapter_reject')diagnostic=details;};
try{
 const denied=await handler(new Request(origin+'/consentement?lang=fr&private_value=never-log-this',{headers:{host:'evil.invalid'}}));
 ok(denied.status===404&&diagnostic?.reason==='host','adapter diagnostic records host rejection');
 ok(diagnostic?.route==='consent-page'&&diagnostic?.protocolHttps===true&&diagnostic?.requestHostCanonical===false,'adapter diagnostic contains bounded route facts');
 ok(JSON.stringify(diagnostic).includes('private_value')&&!JSON.stringify(diagnostic).includes('never-log-this')&&!JSON.stringify(diagnostic).includes('evil.invalid'),'adapter diagnostic exposes bounded parameter names but never values or raw hosts');
 diagnostic=null;
 const forwarded=await handler(new Request(origin+'/consentement?lang=fr',{headers:{host:'dalil-tounes.com','x-forwarded-host':'evil.invalid'}}));
 ok(forwarded.status===404&&diagnostic?.reason==='forwarded-host','adapter diagnostic distinguishes forwarded host rejection');
 diagnostic=null;
 const insecure=await handler(new Request('http://dalil-tounes.com/consentement?lang=fr'));
 ok(insecure.status===404&&diagnostic?.reason==='protocol','adapter diagnostic distinguishes protocol rejection');
}finally{console.warn=originalWarn;}

console.log(count+' Vercel rewrite adapter assertions passed');
