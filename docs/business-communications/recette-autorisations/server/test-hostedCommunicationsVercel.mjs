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
console.log(count+' Vercel rewrite adapter assertions passed');
