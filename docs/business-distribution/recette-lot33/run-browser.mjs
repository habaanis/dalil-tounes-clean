// Run actual browser against an isolated static build. No real credentials or external network.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,join,sep} from 'node:path';
const staticDir=resolve('dist-distribution-tn-lot33-preview');
const entry='/docs/business-distribution/recette-lot33/preview-referral-map.html';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'");
 try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/favicon.ico'){res.writeHead(204).end();return;}
 const path=resolve(staticDir,'.'+decodeURIComponent(u.pathname));if(!path.startsWith(staticDir+sep)){res.writeHead(404).end();return;}
 const data=await readFile(path);res.setHeader('Content-Type',types[extname(path)]??'application/octet-stream');res.end(data);
 }catch{res.writeHead(404).end();}
});
let chrome,ws,dir;const candidates=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].filter(Boolean);
let binary;for(const p of candidates){try{await access(p);binary=p;break;}catch{}}
assert(binary,'Chrome introuvable; utiliser CHROME_BIN avec le navigateur installe');
try{
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 const origin='http://127.0.0.1:'+server.address().port;
 dir=await mkdtemp(join(tmpdir(),'distribution-tn33-browser-'));
 chrome=spawn(binary,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
 let port;for(let i=0;i<100;i++){try{port=Number((await readFile(join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}await pause(100);}
 assert(port,'Chrome debug port unavailable');
 const pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());const page=pages.find(p=>p.type==='page');assert(page);
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let id=0;const pending=new Map();
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(p)m.error?p.reject(Error('CDP error')):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown'){errors.push('browser exception');}else if(m.method==='Network.requestWillBeSent'&&!m.params.request.url.startsWith(origin+'/')&&!/^(data:|about:)/.test(m.params.request.url)){errors.push('non-loopback page request');}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;const timeout=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout '+method));},15000);pending.set(n,{resolve:v=>{clearTimeout(timeout);resolve(v)},reject:e=>{clearTimeout(timeout);reject(e)}});ws.send(JSON.stringify({id:n,method,params}));});
 await call('Runtime.enable');await call('Network.enable');await call('Page.enable');await call('Emulation.setFocusEmulationEnabled',{enabled:true});await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await call('Page.navigate',{url:origin+entry});
 let result;for(let i=0;i<480;i++){await pause(250);const r=await call('Runtime.evaluate',{expression:"JSON.stringify({result:document.body?.dataset.result,checks:document.body?.dataset.checks,width:document.documentElement?.scrollWidth})",returnByValue:true});try{result=JSON.parse(r.result.value??'{}')}catch{continue}if(result.result)break;}
 assert.equal(result?.result,'PASS 27',JSON.stringify(result));assert.deepEqual(errors,[]);assert(result.width<=392,'mobile overflow');
 console.log('PASS 27/27 browser fixture assertions + no external page requests, no JS exceptions, mobile width');console.log(result.checks);
}finally{try{ws?.close()}catch{};chrome?.kill();await new Promise(ok=>server.close(ok));if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});}
