import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,join,sep} from 'node:path';
const staticDir=resolve('dist-distribution-real-browser');
const entry='/docs/business-distribution/recette-lot12/browser/preview.html';
const pause=(ms)=>new Promise(r=>setTimeout(r,ms));
const authPaths=new Set(['/user','/token','/logout']);
const rpcNames=new Set(['access','read','command','trade_list','trade_read','trade_command','deposit_read','deposit_command','agency_read','agency_command','referral_read','referral_command','outlet_read','outlet_command','outlet_public']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
export async function runNativeBrowser(cfg){
 assert.equal(process.env.DISTRIBUTION_DISPOSABLE,'yes');assert.equal(process.env.PGHOST,'127.0.0.1');assert(['TN','FR'].includes(cfg.market));
 const requests={auth:0,rest:0,mutations:0,maps:0};const errors=[];
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'self'");
  res.setHeader('Referrer-Policy','no-referrer');
  try{
   const url=new URL(req.url,'http://127.0.0.1:3210');
   if(url.pathname==='/__fixture/config'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(cfg));return;}
   let upstream=null;
   if(url.pathname.startsWith('/auth/v1/')){
    const p=url.pathname.slice('/auth/v1'.length);if(!authPaths.has(p)){res.writeHead(404).end();return;}
    upstream='http://127.0.0.1:9999'+p+url.search;requests.auth++;
   }else if(url.pathname.startsWith('/rest/v1/rpc/')){
    const p=decodeURIComponent(url.pathname.slice('/rest/v1/rpc/'.length));
    const pre=cfg.market==='FR'?'lienora_distribution_':'dalil_distribution_';
    if(!p.startsWith(pre)||!rpcNames.has(p.slice(pre.length))){res.writeHead(404).end();return;}
    const name=cfg.market==='FR'?'sample_distribution_'+p.slice(pre.length):p;
    upstream='http://127.0.0.1:3100/rpc/'+name+url.search;requests.rest++;
    if(p.endsWith('_command'))requests.mutations++;
   }
   if(upstream){
    const h={};for(const k of ['authorization','apikey','content-type','accept','prefer','range'])if(req.headers[k])h[k]=req.headers[k];
    const chunks=[];for await(const ch of req)chunks.push(ch);
    const response=await fetch(upstream,{method:req.method,headers:h,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
    res.statusCode=response.status;const ct=response.headers.get('content-type');if(ct)res.setHeader('Content-Type',ct);
    let bytes=Buffer.from(await response.arrayBuffer());
    // Only the generic EUR fixture uses UUID as market code. Normalize that one top-level field.
    if(cfg.market==='FR'&&upstream.includes(':3100/')&&response.ok&&ct?.includes('json')){
     const x=JSON.parse(bytes.toString());if(x&&typeof x==='object'&&!Array.isArray(x)&&x.market==='UUID'){x.market='FR';bytes=Buffer.from(JSON.stringify(x));}
    }
    res.end(bytes);return;
   }
   if(url.pathname==='/__fixture/map'){
    if(url.searchParams.get('marker')!=='1.5,2.5'||url.searchParams.get('layer')!=='mapnik'||!url.searchParams.get('bbox')){errors.push('unexpected map projection');res.writeHead(400).end();return;}
    requests.maps++;res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><p>Map provider fixture only — no external request</p>');return;
   }
   if(url.pathname==='/favicon.ico'){res.writeHead(204).end();return;}
   const name=resolve(staticDir,'.'+decodeURIComponent(url.pathname));
   if(!name.startsWith(staticDir+sep)){res.writeHead(404).end();return;}
   const data=await readFile(name);res.setHeader('Content-Type',types[extname(name)]??'application/octet-stream');res.end(data);
  }catch{res.writeHead(502).end();}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(3210,'127.0.0.1',ok);});
 const dir=await mkdtemp(join(tmpdir(),'distribution-browser-'));let chrome,ws;
 try{
  chrome=spawn('google-chrome',['--headless','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
  let port;for(let i=0;i<100;i++){try{port=Number((await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}await pause(100);}
  assert(port,'Chrome debug port unavailable');
  const pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());const page=pages.find(p=>p.type==='page');assert(page);
  ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
  let id=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(p)m.error?p.reject(Error('CDP error')):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown'){errors.push('browser exception');}else if(m.method==='Network.requestWillBeSent'&&!m.params.request.url.startsWith('http://127.0.0.1:3210/')&&!/^(data:|about:)/.test(m.params.request.url)){errors.push('non-loopback request');}});
  const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  await call('Runtime.enable');await call('Network.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await call('Page.navigate',{url:'http://127.0.0.1:3210'+entry});
  let result;for(let i=0;i<480;i++){
   await pause(250);const r=await call('Runtime.evaluate',{expression:"JSON.stringify({result:document.body?.dataset.result,step:document.body?.dataset.step,checks:document.body?.dataset.checks,width:document.documentElement?.scrollWidth})",returnByValue:true});
   try{result=JSON.parse(r.result.value??'{}');}catch{continue;}if(result.result)break;
  }
  assert.equal(result?.result,'PASS','native browser failed at '+(result?.step??'timeout'));
  assert.deepEqual(errors,[],'browser errors or external requests');
  assert(result.width<=392,'mobile overflow');
  if(cfg.pilotOnly){assert(requests.auth>0&&requests.rest>2&&requests.mutations===0&&requests.maps===0,'unexpected first-pilot service calls');}else{assert(requests.auth>5&&requests.rest>10&&requests.mutations>=5,'insufficient real service calls');assert(requests.maps>=2,'embedded map fixture not requested');}
  const checks=JSON.parse(result.checks);assert(checks.length>=(cfg.pilotOnly?7:15));
  return {checks:[...checks,'no external requests or JS exceptions','mobile width','actual Auth and RPC traffic'],requests};
 }finally{try{ws?.close()}catch{};chrome?.kill();await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
