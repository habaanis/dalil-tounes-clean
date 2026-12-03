import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
import {createAgendaPilotHandler} from '../docs/business-agenda/pilot-gateway-handler.mjs';
// Two loopback origins exercise Chromium's real CORS enforcement, no external traffic.
const origin='http://127.0.0.1:4179',endpoint='http://127.0.0.1:4180';
const actor='11111111-1111-4111-8111-111111111111';
let calls=0,preflights=0;
const handler=createAgendaPilotHandler({enabled:true,origins:[origin],verifyUser:async token=>token==='a'.repeat(30)?{id:actor,is_anonymous:false}:null,dispatch:async(id,input)=>{assert.equal(id,actor);assert.deepEqual(input,{op:'status'});calls++;return {data:{available:true}}}});
const site=createServer((_req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><html><body>Browser CORS fixture</body></html>');});
const api=createServer(async(req,res)=>{
 try{
  if(req.method==='OPTIONS')preflights++;
  const chunks=[];for await(const c of req)chunks.push(c);
  const r=await handler(new Request(endpoint+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
  const headers=Object.fromEntries(r.headers);
  if(req.method==='OPTIONS'&&req.url.includes('legacy=1'))headers['access-control-allow-headers']=headers['access-control-allow-headers'].replace(', x-application-name','');
  res.writeHead(r.status,headers);res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end();}
});
const listen=(server,port)=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
let browser;
try{
 await listen(site,4179);await listen(api,4180);
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox','--disable-background-networking']});
 const page=await browser.newPage();
 // Do not install Playwright request interception: it can suppress the actual preflight.
 // Both fixture pages serve only loopback URLs and contain no external resources.
 await page.goto(origin);
 const run=(token,legacy=false)=>page.evaluate(async({endpoint,token,legacy})=>{
  const r=await fetch(endpoint+'/functions/v1/dalil-business-agenda-pilot'+(legacy?'?legacy=1':''),{method:'POST',headers:{authorization:'Bearer '+token,apikey:'fixture','content-type':'application/json','x-client-info':'supabase-js-web/fixture','x-application-name':'dalil-tounes'},body:JSON.stringify({op:'status'})});
  return {status:r.status,payload:await r.json()};
 },{endpoint,token,legacy});
 await assert.rejects(run('a'.repeat(30),true));assert.equal(calls,0);assert.ok(preflights>0);
 const count=preflights;
 assert.deepEqual(await run('a'.repeat(30)),{status:200,payload:{data:{available:true}}});
 assert.ok(preflights>count);assert.equal(calls,1);
 assert.equal((await run('b'.repeat(30))).status,401);assert.equal(calls,1);
 console.log('PASS actual Chromium CORS preflight with production application header; verified session only');
}finally{await browser?.close();site.close();api.close();}
