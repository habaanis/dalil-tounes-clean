import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4189',api=origin+'/fixture';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',token='a'.repeat(64),ts='2027-01-02T10:00:00Z';
const calls=[];
let booking=null,transportFails=false,revoked=false,server,browser;
const html=(await readFile('public/agenda-client.html','utf8')).replace(/connect-src https:\/\/[^;]+;/,'connect-src '+origin+';');
const js=(await readFile('public/agenda-client.mjs','utf8')).replace(/^const MARKET=.*;\n/,'const MARKET='+JSON.stringify({origin,endpoint:api,zone:'Europe/Paris'})+';\n');
const css=await readFile('public/agenda-client.css','utf8');
try{
 server=createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  if(req.url==='/fixture'&&req.method==='POST'){
   let body='';for await(const chunk of req)body+=chunk;
   const b=JSON.parse(body);calls.push(b);
   if(b.id!==id||b.token!==token||revoked)return reply(403,{error:'unavailable'});
   if(b.op==='read')return reply(200,{data:booking?{booked:true,appointment:booking,notices:[]}:{booked:false}});
   if(b.op==='slots')return reply(200,{data:[{startAt:ts,endAt:'2027-01-02T11:00:00Z',time:'11:00'}]});
   if(b.op==='create'){
    booking={reservation_id:id,subject:b.subject,starts_at:ts,ends_at:'2027-01-02T11:00:00Z',status:'requested',deadline:null};
    if(transportFails){transportFails=false;return reply(503,{error:'unavailable'});}
   }
   if(b.op==='action')booking.status=b.action==='confirm'?'confirmed':'cancelled_customer';
   return reply(200,{data:{booked:true,appointment:booking,notices:[]}});
  }
  if(req.url==='/agenda-client.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html);}
  if(req.url==='/agenda-client.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(js);}
  if(req.url==='/agenda-client.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(css);}
  res.writeHead(404);res.end();
 });
 await new Promise(resolve=>server.listen(4189,'127.0.0.1',resolve));
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});let outside=0;
 await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();outside++;return r.abort();});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const wait=loc=>loc.waitFor({state:'visible',timeout:15000});
 const link=origin+'/agenda-client.html#'+id+'.'+token;
 await page.goto(origin+'/agenda-client.html');await wait(page.getByText('Ce lien est indisponible ou expiré.',{exact:false}));assert.equal(calls.length,0);
 const privacyNotice=page.locator('#privacy-notice');
 await wait(privacyNotice);assert.equal(await privacyNotice.getAttribute('href'),'https://dalil-tounes.com/politique-confidentialite');
 assert.equal(await privacyNotice.getAttribute('target'),'_blank');assert.equal(await privacyNotice.getAttribute('rel'),'noopener noreferrer');
 assert.equal(await privacyNotice.textContent(),'Politique de confidentialité');
 await page.locator('#language').selectOption('en');assert.equal(await privacyNotice.textContent(),'Privacy policy');
 await page.locator('#language').selectOption('ar');assert.equal(await privacyNotice.textContent(),'سياسة الخصوصية');
 await page.locator('#language').selectOption('fr');
 await page.goto(link);await wait(page.getByRole('button',{name:'Voir les créneaux',exact:true}));
 await page.getByRole('button',{name:'Voir les créneaux',exact:true}).click();
 await page.locator('#slot').selectOption(ts);
 await page.locator('#name').fill('Client fictif');await page.locator('#phone').fill('06 00 00 00 00');await page.locator('#subject').fill('Essai de réservation');
 await page.locator('#ack').check();transportFails=true;
 await page.locator('#submit').click();
 await wait(page.locator('#retry'));await page.locator('#retry').click();
 await wait(page.getByRole('heading',{name:'Demande reçue',exact:true}));
 const submissions=calls.filter(b=>b.op==='create');assert.equal(submissions.length,2);assert.deepEqual(submissions[0],submissions[1]);
 assert.equal(submissions[0].phone,'0600000000');assert.equal(submissions[0].acknowledged,true);
 assert.equal(await page.locator('#name').inputValue(),'');
 booking.status='offered';await page.getByRole('button',{name:'Actualiser mon rendez-vous'}).click();await wait(page.getByRole('heading',{name:'Accepté, à confirmer'}));
 await page.getByRole('button',{name:'Confirmer',exact:true}).click();await wait(page.getByRole('heading',{name:'Confirmé',exact:true}));
 await page.reload();await wait(page.getByRole('heading',{name:'Confirmé',exact:true}));
 await page.locator('#language').selectOption('ar');assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await page.locator('#language').selectOption('fr');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Annuler le rendez-vous'}).click();await wait(page.getByRole('heading',{name:'Annulé par le client'}));
 revoked=true;await page.reload();await wait(page.getByText('Ce lien est indisponible ou expiré.',{exact:false}));assert.equal(await page.locator('#request').isVisible(),false);
 assert.deepEqual(errors,[]);assert.equal(outside,0);
 console.log('PASS guest mobile page: no account, private link, retry same request, normalized phone, two-party confirmation, tracking reload, RTL, cancellation, revoked link and no external traffic');
}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
