import assert from 'node:assert/strict';
import {createCommunicationsSiteProxy,createCommunicationsEdgeBridge,markets} from './hostedCommunicationsTransport.mjs';
let count=0;
const ok=(v,label)=>{assert.ok(v,label);count++;};
for(const [brand,m] of Object.entries(markets)){
 const professional=m.origins.at(-1),token='Bearer aaa.bbb.ccc',seen=[],network=[];
 const handle=async r=>{seen.push({url:r.url,method:r.method,headers:Object.fromEntries(r.headers),body:await r.text()});const p=new URL(r.url).pathname;
  if(p==='/consentement')return new Response('<!doctype html><h1>Fixture</h1>',{headers:{'Content-Type':'text/html','Set-Cookie':'should-not-leak=1'}});
  if(p.endsWith('style.css'))return new Response('body {}',{headers:{'Content-Type':'text/css'}});
  if(p.endsWith('client.js'))return new Response('void 0',{headers:{'Content-Type':'application/javascript'}});
  if(p.startsWith('/c/'))return new Response(null,{status:302,headers:{Location:m.redirectOrigin+'/fixture'}});
  return Response.json({data:{status:'ready'}});
 };
 const edge=createCommunicationsEdgeBridge({brand,handle,enabled:true});
 const fetchImpl=async (url,options)=>{network.push({url,options});return edge(new Request(url,options));};
 const proxy=createCommunicationsSiteProxy({brand,enabled:true,fetchImpl});
 const post=(path='/api/communications/campaigns',origin=professional,override={},body='{"operation":"list"}')=>new Request(origin+path,{method:'POST',headers:{origin,authorization:token,'content-type':'application/json','sec-fetch-site':'same-origin',cookie:'no-forward=1','x-forwarded-host':'evil.invalid',...override},body});
 const bridgeCall=(p,override={},url=m.edge)=>edge(new Request(url,{method:'POST',headers:{'content-type':'application/json',authorization:token,...override},body:JSON.stringify(p)}));
 let r=await proxy(post());ok(r.status===200&&(await r.json()).data.status==='ready','professional response');
 ok(network[0].url===m.edge&&network[0].options.redirect==='error'&&network[0].options.credentials==='omit','fixed destination, no redirect or cookie');
 ok(seen[0].headers.authorization===token&&!seen[0].headers.cookie&&!seen[0].headers['x-forwarded-host'],'only explicit auth forwarded');
 ok(seen[0].url===professional+'/api/communications/campaigns','original canonical origin restored');
 r=await proxy(post('/api/communications/manual'));ok(r.status===200,'manual route');
 for(const origin of m.origins)ok((await proxy(post('/api/communications/campaigns',origin))).status===200,'allowed professional origin');
 let old=network.length;
 for(const req of [post('/api/communications/results'),post('/api/communications/worker'),post('/api/communications/campaigns?next=x'),post('/api/communications/campaigns','https://foreign.invalid'),new Request(m.origin+'/c/bad'),new Request(m.origin+'/c/Abc12345Efgh?x=1'),new Request(professional+'/consentement'),new Request(m.origin+'/consentement?lang=fr&token=bad'),new Request(m.origin+'/consentement/client.js?x=1')])ok((await proxy(req)).status===404,'route not allowed');
 ok(network.length===old,'invalid paths never reach backend');
 for(const h of [{origin:'https://foreign.invalid'},{'sec-fetch-site':'cross-site'},{'content-type':'text/plain'}])ok((await proxy(post(undefined,professional,h))).status===403,'invalid origin/body denied');
 ok((await proxy(post(undefined,professional,{authorization:'invalid'}))).status===401,'invalid bearer denied');
 ok((await proxy(post(undefined,professional,{},'x'.repeat(8193)))).status===503,'oversize denied');
 ok(network.length===old,'invalid requests not forwarded');
 r=await proxy(new Request(m.origin+'/c/Abc12345Efgh',{headers:{authorization:token,cookie:'x=y'}}));ok(r.status===302&&r.headers.get('location')===m.redirectOrigin+'/fixture','public redirect');
 ok(!seen.at(-1).headers.authorization&&!seen.at(-1).headers.cookie,'public headers stripped');
 r=await proxy(new Request(m.origin+'/consentement?lang=fr'));ok(r.status===200&&r.headers.get('content-type').startsWith('text/html')&&(await r.text()).includes('Fixture'),'HTML reconstructed from JSON envelope');
 ok(!r.headers.has('set-cookie')&&r.headers.get('cache-control').includes('no-store')&&r.headers.get('content-security-policy').includes("frame-ancestors 'none'"),'fixed privacy headers');
 for(const [path,type] of [['style.css','text/css'],['client.js','application/javascript']]){r=await proxy(new Request(m.origin+'/consentement/'+path));ok(r.status===200&&r.headers.get('content-type').startsWith(type),'asset type');}
 r=await proxy(post('/consentement/action',m.origin,{},'{"operation":"inspect"}'));ok(r.status===200&&!seen.at(-1).headers.authorization,'recipient action independent of professional bearer');
 old=network.length;ok((await proxy(post('/consentement/action',m.origin,{},'a'.repeat(2049)))).status===503&&network.length===old,'recipient body bounded');
 const valid={url:professional+'/api/communications/campaigns',method:'POST',origin:professional,body:'{}'};
 old=seen.length;
 ok((await bridgeCall({...valid,origin:'https://foreign.invalid'})).status===400,'direct forged origin denied');
 ok((await bridgeCall({...valid,url:'https://foreign.invalid/api/communications/campaigns'})).status===404,'direct foreign domain denied');
 ok((await bridgeCall({...valid,url:professional+'/api/communications/worker'})).status===404,'direct worker denied');
 ok((await bridgeCall({...valid,body:'x'.repeat(8193)})).status===400,'direct oversized body denied');
 ok((await bridgeCall({...valid,extra:true})).status===400,'direct extra field denied');
 ok((await bridgeCall(valid,{authorization:'invalid'})).status===401,'direct missing auth denied');
 ok((await bridgeCall(valid,{},m.edge+'/unexpected')).status===404,'unexpected edge path denied');
 ok(seen.length===old,'invalid direct requests do not reach engine');
 const disabled=createCommunicationsSiteProxy({brand,fetchImpl});old=network.length;ok((await disabled(post())).status===503&&network.length===old,'disabled site no backend call');
 const eDisabled=createCommunicationsEdgeBridge({brand,handle});old=seen.length;ok((await eDisabled(new Request(m.edge,{method:'POST',headers:{'content-type':'application/json',authorization:token},body:JSON.stringify(valid)}))).status===503&&seen.length===old,'disabled Edge no engine call');
 const malicious=(p)=>createCommunicationsSiteProxy({brand,enabled:true,fetchImpl:async()=>Response.json(p)});
 for(const p of [{status:302,type:'',body:'',location:'https://evil.invalid/'},{status:302,type:'',body:'',location:m.redirectOrigin+'/foo#secret'},{status:200,type:'text/html',body:'<script>evil()</script>',location:null},{status:200,type:'application/json',body:'not-json',location:null},{status:200,type:'application/json',body:'[]',location:null},{status:200,type:'application/json',body:'x'.repeat(262145),location:null}])ok((await malicious(p)(new Request(m.origin+'/c/Abc12345Efgh'))).status===503,'malformed/foreign upstream response denied');
 ok((await malicious({status:302,type:'',body:'',location:m.redirectOrigin+'/fixture'})(post())).status===503,'redirect not allowed from professional route');
 const thrown=createCommunicationsSiteProxy({brand,enabled:true,fetchImpl:async()=>{throw Error('SECRET');}});r=await thrown(post());ok(r.status===503&&!(await r.text()).includes('SECRET'),'upstream error redacted');
 const badEdge=createCommunicationsEdgeBridge({brand,handle:async()=>new Response(null,{status:302,headers:{Location:'https://evil.invalid/'}}),enabled:true});
 r=await badEdge(new Request(m.edge,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:m.origin+'/c/Abc12345Efgh',method:'GET',origin:null,body:''})}));ok(r.status===503,'edge rejects foreign redirect');

 if(brand==='Dalil Tounes'){
  const originalInfo=console.info;let diagnostic=null;
  console.info=(event,details)=>{if(event==='communications_site_route_diagnostic')diagnostic=details;};
  try{
   const rejected=await proxy(new Request(m.origin+'/consentement?lang=fr&private_value=never-log-this'));
   ok(rejected.status===404&&diagnostic?.result==='rejected','diagnostic records rejected route');
   ok(diagnostic?.route==='consent-page'&&diagnostic?.originAllowed===true&&diagnostic?.canonicalOrigin===true,'diagnostic records only route facts');
   ok(!JSON.stringify(diagnostic).includes('never-log-this')&&diagnostic?.queryKeys.includes('other'),'diagnostic excludes query values');
  }finally{console.info=originalInfo;}
 }
 console.log(brand+': '+count+' cumulative hosting transport assertions passed');
}
console.log(count+' hosting transport assertions passed (no network, no production data)');
