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
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end();}
});
const listen=(server,port)=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
let browser;
try{
 await listen(site,4179);await listen(api,4180);
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 await page.route('**/*',route=>[origin,endpoint].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
 await page.goto(origin);
 const run=(token)=>page.evaluate(async({endpoint,token})=>{
  const r=await fetch(endpoint+'/functions/v1/dalil-business-agenda-pilot',{method:'POST',headers:{authorization:'Bearer '+token,apikey:'fixture','content-type':'application/json','x-client-info':'supabase-js-web/fixture','x-application-name':'dalil-tounes'},body:JSON.stringify({op:'status'})});
  return {status:r.status,payload:await r.json()};
 },{endpoint,token});
 assert.deepEqual(await run('a'.repeat(30)),{status:200,payload:{data:{available:true}}});
 assert.ok(preflights>0);assert.equal(calls,1);
 assert.equal((await run('b'.repeat(30))).status,401);assert.equal(calls,1);
 console.log('PASS actual Chromium CORS preflight with production application header; verified session only');
}finally{await browser?.close();site.close();api.close();}
