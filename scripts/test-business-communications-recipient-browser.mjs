// Only called by the disposable DB lifecycle fixture. No hosted route.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {createRecipientConsentHandler} from '../docs/business-communications/recette-autorisations/server/recipientConsentHandler.mjs';
export async function runRecipientConsentBrowser({brand,secret,flow,describe,issue,fixtureId,eventCount,preview}){
 const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
 let handle,origin,n=0,allow=true;
 const server=createServer(async(req,res)=>{
  try{
   const request=new Request(origin+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})});
   const r=await handle(request,{fixture:true});
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(500);res.end('fixture error')}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 handle=createRecipientConsentHandler({origin,brand,secret,lifecycle:flow,describe,allowRequest:async c=>allow&&c?.fixture===true});
 const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const baseline=eventCount(),issued=await issue(fixtureId,'email');
 assert.equal(issued.status,'challenge-created');
 const {confirmationToken,withdrawalToken}=issued.internalDeliveryOnly;
 const link=(action,value,lang='fr')=>origin+'/consentement?lang='+lang+'#'+action+'.'+value;
 const post=(body,requestOrigin=origin)=>fetch(origin+'/consentement/action',{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 let browser;
 try{
  const get=await fetch(origin+'/consentement?lang=fr');
  ok(get.status===200&&get.headers.get('cache-control').includes('no-store')&&get.headers.get('referrer-policy')==='no-referrer'&&get.headers.get('x-robots-tag').includes('noindex')&&get.headers.get('content-security-policy').includes("frame-ancestors 'none'"),'recipient page privacy headers');
  ok(eventCount()===baseline,'GET does not write consent');
  const payload={operation:'inspect',action:'confirm',value:confirmationToken};
  ok((await post(payload,'https://foreign.example.test')).status===403,'foreign origin denied');
  ok((await post({...payload,contactId:fixtureId})).status===400,'extra browser identity fields denied');
  ok((await post({...payload,value:'x'.repeat(43)})).status===400,'unknown capability denied');
  allow=false;ok((await post(payload)).status===429,'rate limiter must approve request');allow=true;
  const inspected=await (await post(payload)).json();
  ok(inspected.status==='ready'&&Object.keys(inspected).sort().join(',')==='businessName,channel,noticeVersion,receipt,status'&&eventCount()===baseline,'inspection contains only safe display data and no proof');
  ok((await post({...payload,operation:'apply',explicit:false,receipt:inspected.receipt})).status===400,'unchecked confirmation denied by HTTP handler');
  ok((await post({...payload,operation:'apply',explicit:true,receipt:'0'.repeat(64)})).status===400,'forged view receipt denied');
  browser=await chromium.launch({executablePath:process.env.BS_CHROME,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  const external=[],errors=[],requests=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){external.push(u.origin);return route.abort()}return route.continue()});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.goto(link('confirm',confirmationToken));
  const btn=page.getByRole('button',{name:'Confirmer mon autorisation',exact:true});await btn.waitFor();
  ok(await page.locator('#business').innerText()==='Entreprise fictive de recette'&&await page.locator('#channel').innerText()==='E-mail','mobile confirmation identifies business and channel');
  ok(await btn.isDisabled()&&!(await page.locator('#accept').isChecked())&&eventCount()===baseline,'consent checkbox never preselected');
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'mobile layout has no horizontal overflow');
  ok(!page.url().includes(confirmationToken)&&await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0&&document.cookie===''),'capability removed from address and not persisted');
  await page.getByRole('link',{name:'العربية',exact:true}).click();
  const ar=page.getByRole('button',{name:'تأكيد موافقتي',exact:true});await ar.waitFor();
  ok(await page.locator('html').getAttribute('dir')==='rtl'&&await ar.isDisabled(),'Arabic RTL and unchecked confirmation');
  await page.getByRole('link',{name:'EN',exact:true}).click();
  const en=page.getByRole('button',{name:'Confirm my permission',exact:true});await en.waitFor();
  ok(await page.locator('html').getAttribute('lang')==='en'&&eventCount()===baseline,'English switch preserves choice without granting');
  await page.locator('#accept').check();await en.click();await page.getByText('Your permission has been recorded.',{exact:true}).waitFor();
  ok(eventCount()===baseline+1&&preview(fixtureId).status==='preview-ready'&&!preview(fixtureId).sent,'browser confirmation persists real SQL evidence and enables preview only');
  await page.goto(link('confirm',confirmationToken));await page.getByText('Ce lien ne permet pas de confirmer votre choix.',{exact:false}).waitFor();
  ok(eventCount()===baseline+1,'used confirmation link does not grant again');
  await page.setViewportSize({width:1280,height:800});await page.goto(link('withdraw',withdrawalToken));
  await page.waitForFunction(()=>location.hash==='');
  const withdraw=page.getByRole('button',{name:'Me désabonner',exact:true});await withdraw.waitFor();
  ok(await withdraw.isEnabled()&&!(await page.locator('#accept-row').isVisible()),'unsubscribe needs no checkbox or account');
  await withdraw.click();await page.getByText('Votre désabonnement est enregistré.',{exact:true}).waitFor();
  ok(eventCount()===baseline+2&&preview(fixtureId).status==='blocked','browser withdrawal stores denial and blocks preview');
  await page.goto(link('withdraw',withdrawalToken));await withdraw.waitFor();await withdraw.click();await page.getByText('Votre désabonnement est enregistré.',{exact:true}).waitFor();
  ok(eventCount()===baseline+2,'repeated browser unsubscribe is idempotent');
  const beforeCode=eventCount(),actionCalls=()=>requests.filter(u=>u===origin+'/consentement/action').length,opened=actionCalls();
  await page.goto(origin+'/consentement');
  if(brand==='Dalil Tounes'){
   // The new email-code entry replaces the old link-only error on an empty URL.
   // Merely visiting the page must never request a code, inspect a token or grant consent.
   const entry=page.locator('#code-entry'),code=page.locator('#consent-code'),checkCode=page.locator('#check-code');
   await entry.waitFor({state:'visible'});
   ok(await entry.isVisible()&&!(await page.locator('#email-request').count())&&actionCalls()===opened&&eventCount()===beforeCode,'empty URL opens code entry without invitation, HTTP action or proof');
   await code.fill('not-a-code');await checkCode.click();await page.getByText('Ce lien ne permet pas de confirmer votre choix.',{exact:false}).waitFor();
   ok(await code.inputValue()===''&&actionCalls()===opened&&eventCount()===beforeCode&&!(await page.locator('#choice').isVisible()),'invalid manual code fails closed without network or evidence');
   await code.fill('withdraw.'+withdrawalToken);await checkCode.click();await withdraw.waitFor();
   ok(await code.inputValue()===''&&eventCount()===beforeCode&&!(await page.locator('#accept-row').isVisible()),'manual withdrawal code inspects without granting or storing another event');
   await withdraw.click();await page.getByText('Votre désabonnement est enregistré.',{exact:true}).waitFor();
   ok(eventCount()===beforeCode&&preview(fixtureId).status==='blocked','manual repeated withdrawal is idempotent and stays blocked');
  }else await page.getByText('Ce lien ne permet pas de confirmer votre choix.',{exact:false}).waitFor();
  ok(!(await page.locator('#choice').isVisible())&&eventCount()===beforeCode,'missing token fails closed');
  ok(external.length===0&&errors.length===0&&!requests.some(u=>u.includes(confirmationToken)||u.includes(withdrawalToken)),'no external traffic, URL token leakage or script error');
  await context.close();
  console.log(n+' recipient browser and HTTP assertions passed');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
}
