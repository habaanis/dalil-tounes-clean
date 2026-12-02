// Real browser + actual Supabase JS + local PostgREST + disposable PostgreSQL.
// Auth identity lookup and Turnstile verification alone are test doubles.
// Never uses a production URL, project, secret or customer record.
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createPublicConnectHandler} from '../docs/business-connect/public-gateway.mjs';

const kind=process.env.BC_FIXTURE_BRAND;
const port=process.env.PGPORT||'';
if(!['dalil','france'].includes(kind)||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='business_connect_test'||process.env.PGUSER!=='postgres'||process.env.PGPASSWORD!=='local-fixture-only'||!/^\d{1,5}$/.test(port))throw Error('Refusing to run outside disposable fixture');
const prefix=kind==='france'?'lienora':'dalil';
const brand=kind==='france'?'Lienora France':'Dalil Tounes';
const profileTable=kind==='france'?'business_profiles':'entreprise';
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',C='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ownerA='11111111-1111-4111-8111-111111111111',ownerB='22222222-2222-4222-8222-222222222222';
const api='http://127.0.0.1:4175', app='http://127.0.0.1:4174', fake='https://bc-fixture.supabase.co',origin='https://bc-browser.example.test';
const name='bc-fixture-postgrest-'+process.pid;
const secret=randomBytes(32).toString('hex');
const jwt=(role,sub)=>{
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const payload=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role,sub,is_anonymous:false,exp:Math.floor(Date.now()/1000)+3600});
  return payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');
};
const service=jwt('service_role'), tokenA=jwt('authenticated',ownerA),tokenB=jwt('authenticated',ownerB);
let checks=0;
const pass=(label)=>{checks++;console.log('PASS '+label);};
const db=async(path,token=service,options={})=>{
  const response=await fetch(api+'/'+path,{...options,headers:{Authorization:'Bearer '+token,'content-type':'application/json',...(options.headers||{})}});
  if(!response.ok)throw Error('Fixture REST '+response.status+' '+path.split('?')[0]);
  return response.status===204?null:response.json();
};
const table=suffix=>prefix+'_business_connect_'+suffix;
const query=(suffix,scope,fields='*')=>table(suffix)+'?scope_id=eq.'+scope+'&select='+fields;
const used=new Set();
let posts=[],dropFirst=true;
const handler=createPublicConnectHandler({
  enabled:true,sitekey:'fixture-only',allowedOrigins:[origin],
  available:async scope=>{
    if(![A,B,C].includes(scope))return false;
    const profiles=await db(profileTable+'?id=eq.'+scope+'&select=id');
    const pilots=await db(query('pilots',scope,'enabled,qr_enabled'));
    return profiles.length===1&&pilots[0]?.enabled===true&&pilots[0]?.qr_enabled===true;
  },
  verify:async token=>{
    const parts=token.split(':');
    if(parts.length!==3||parts[0]!=='fixture'||used.has(token)||![A,B,C].includes(parts[1]))return {success:false};
    used.add(token);
    return {success:true,hostname:'bc-browser.example.test',action:'business_connect',cdata:parts[1],challenge_ts:new Date().toISOString()};
  },
  receive:async row=>await db('rpc/'+prefix+'_bc_receive',service,{method:'POST',body:JSON.stringify({
    p_scope:row.scopeId,p_request:row.requestId,p_name:row.name,p_company:row.company,p_phone:row.phone,p_email:row.email,p_agreed:row.agreed,p_notice:row.notice
  })})
});
let server,browser,started=false;
const timeout={timeout:20000};
const goto=async(page)=>page.goto(app+'/scripts/fixtures/business-connect/index.html',{waitUntil:'domcontentloaded',timeout:30000});
const wait=async loc=>loc.waitFor({state:'visible',...timeout});
const headersFor=(req,response)=>({
  ...Object.fromEntries([...response.headers].filter(([key])=>['content-type','content-range','range-unit','preference-applied','location','cache-control'].includes(key))),
  'access-control-allow-origin':app,'access-control-allow-headers':req.headers()['access-control-request-headers']||'authorization,apikey,content-type,prefer,x-client-info,range',
  'access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-expose-headers':'content-range,range-unit,preference-applied,location'
});
try{
  execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-f','scripts/test-business-connect-browser-fixture.sql'],{stdio:'inherit',timeout:30000});
  execFileSync('docker',['run','--rm','-d','--network','host','--name',name,
    '-e','PGRST_DB_URI=postgresql://bc_fixture_authenticator:local-fixture-only@127.0.0.1:'+port+'/business_connect_test',
    '-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e','PGRST_JWT_SECRET='+secret,
    '-e','PGRST_SERVER_HOST=127.0.0.1','-e','PGRST_SERVER_PORT=4175',
    'postgrest/postgrest:v12.2.3'],{stdio:'ignore',timeout:180000});
  started=true;
  let ready=false;
  for(let i=0;i<60;i++){
    try{if((await db(query('pilots',A,'enabled')))[0]?.enabled){ready=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  assert.ok(ready,'PostgREST local fixture not ready');pass('actual REST API on disposable database');
  Object.assign(process.env,{VITE_BC_FIXTURE:'true',VITE_BUSINESS_CONNECT_PUBLIC:'true',VITE_BUSINESS_CONNECT_PILOT:'true',VITE_BUSINESS_CONNECT_TURNSTILE_SITE_KEY:'fixture-only',VITE_SUPABASE_URL:fake,VITE_SUPABASE_PUBLISHABLE_KEY:'fixture-public-key',VITE_SUPABASE_ANON_KEY:'fixture-public-key'});
  const {createServer}=await import('vite');
  const {default:react}=await import('@vitejs/plugin-react');
  server=await createServer({configFile:false,envFile:false,define:Object.fromEntries(Object.entries({VITE_BC_FIXTURE:'true',VITE_BUSINESS_CONNECT_PUBLIC:'true',VITE_BUSINESS_CONNECT_PILOT:'true',VITE_BUSINESS_CONNECT_TURNSTILE_SITE_KEY:'fixture-only',VITE_SUPABASE_URL:fake,VITE_SUPABASE_PUBLISHABLE_KEY:'fixture-public-key',VITE_SUPABASE_ANON_KEY:'fixture-public-key'}).map(([key,value])=>['import.meta.env.'+key,JSON.stringify(value)])),plugins:[react()],esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:4174,strictPort:true,hmr:false}});
  await server.listen();
  const {chromium}=await import('playwright');
  if(!process.env.BC_CHROME)throw Error('Missing local Chrome executable');
  browser=await chromium.launch({executablePath:process.env.BC_CHROME,headless:true,args:['--no-sandbox']});
  const contexts=[];
  async function session(mode,scopeId,ownerId,token,desktop=false){
    const context=await browser.newContext({viewport:{width:desktop?1280:360,height:desktop?900:800},acceptDownloads:true});
    contexts.push(context);
    await context.addInitScript(data=>{
      window.__BC_FIXTURE__=data;
      const widgets=new Map();
      const challenge=options=>options.callback('fixture:'+options.cData+':'+crypto.randomUUID());
      window.turnstile={
        render:(_host,options)=>{const id=crypto.randomUUID();widgets.set(id,options);queueMicrotask(()=>challenge(options));return id;},
        reset:id=>{const options=widgets.get(id);if(options)queueMicrotask(()=>challenge(options));},
        remove:id=>widgets.delete(id)
      };
    },{mode,scopeId,ownerId,token,brand});
    // Browser may contact only loopback Vite and synthetic fixture origin.
    await context.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin===app)return route.continue();
      if(u.origin!==fake)return route.abort();
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':app,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'}});
      let response;
      if(u.pathname==='/functions/v1/'+prefix+'-business-connect-submit'){
        const request=new Request(req.url(),{method:req.method(),headers:{origin,'content-type':req.headers()['content-type']||'application/json'},...(req.method()==='POST'?{body:req.postDataBuffer()}: {})});
        response=await handler(request);
        console.log('fixture gateway',req.method(),response.status);
        if(req.method()==='POST'){
          posts.push(req.postDataJSON());
          if(dropFirst&&response.ok){dropFirst=false;await response.arrayBuffer();return route.abort('failed');}
        }
      }else if(u.pathname.startsWith('/rest/v1/')){
        const h=Object.fromEntries(Object.entries(req.headers()).filter(([key])=>['authorization','content-type','accept','prefer','range','range-unit','accept-profile','content-profile'].includes(key)));
        response=await fetch(api+u.pathname.slice('/rest/v1'.length)+u.search,{method:req.method(),headers:h,...(['POST','PATCH','DELETE'].includes(req.method())&&req.postDataBuffer()?{body:req.postDataBuffer()}: {})});
      }else return route.abort();
      return route.fulfill({status:response.status,headers:headersFor(req,response),body:Buffer.from(await response.arrayBuffer())});
    });
    const page=await context.newPage();
    page.on('dialog',dialog=>void dialog.accept());
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.log('fixture browser error:',error.message);});
    page.on('console',message=>{if(message.type()==='error')console.log('fixture console error:',message.text().slice(0,400));});
    page.on('response',response=>{if(response.status()>=400)console.log('fixture HTTP error:',response.status(),new URL(response.url()).pathname);});
    await goto(page);
    return {page,context,errors};
  }
  const firstVisitor=await session('visitor',A);
  const visitor=firstVisitor.page;
  await visitor.setViewportSize({width:360,height:420});
  const share=visitor.getByRole('button',{name:'Transmettre mes coordonnées',exact:true});
  await wait(share);
  await share.click();
  const shareDialog=visitor.getByRole('dialog',{name:'Transmettre mes coordonnées',exact:true});
  await wait(shareDialog);
  const mobileSize=await shareDialog.evaluate(el=>({height:el.clientHeight,scrollHeight:el.scrollHeight,width:el.getBoundingClientRect().width,viewport:innerWidth,visibleHeight:window.visualViewport?.height??innerHeight}));
  assert.ok(mobileSize.width<=mobileSize.viewport&&mobileSize.height<=mobileSize.visibleHeight,'public share exceeds mobile viewport');
  assert.ok(mobileSize.scrollHeight>mobileSize.height,'small viewport must allow form scrolling');
  await shareDialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  assert.ok(await shareDialog.evaluate(el=>el.scrollTop>0),'public share cannot scroll');
  pass('mobile share dialog scrolls within reduced viewport');
  await visitor.getByLabel('Nom et prénom',{exact:true}).fill('Visiteur E2E fictif');
  await visitor.getByLabel('E-mail',{exact:true}).fill('visitor-e2e@example.test');
  const send=visitor.getByRole('button',{name:'Envoyer mes coordonnées',exact:true});
  assert.equal(await send.isDisabled(),true);
  await visitor.locator('.bc-public input[type=checkbox]').check();
  await send.scrollIntoViewIfNeeded();
  assert.ok(await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=(window.visualViewport?.height??innerHeight)+1;}),'submit is unreachable');
  await send.click();
  await wait(visitor.getByText('Envoi non confirmé. Veuillez réessayer.',{exact:true}));
  assert.equal((await db(query('inbox',A))).length,1);pass('real write survives lost response');
  await send.click();
  await wait(visitor.getByText('Coordonnées transmises. Le professionnel pourra vous recontacter.',{exact:true}));
  assert.equal(posts.length,2);assert.equal(posts[0].submissionId,posts[1].submissionId);assert.notEqual(posts[0].challenge,posts[1].challenge);
  assert.equal((await db(query('inbox',A))).length,1);pass('fresh challenge retry without duplicate');
  assert.equal((await db(query('contacts',A))).length,0);pass('visitor is not added before professional approval');
  await shareDialog.getByRole('button',{name:'Fermer',exact:true}).click();
  assert.equal(await shareDialog.count(),0);pass('mobile share dialog closes');

  const other=await session('owner',A,ownerB,tokenB);
  await wait(other.page.getByText('Business Connect n’est pas encore activé pour cet établissement.',{exact:true}));
  assert.deepEqual(await db(query('inbox',A),tokenB),[]);
  assert.deepEqual(await db(query('contacts',A),tokenB),[]);
  pass('other owner denied on real REST and UI');
  const inactive=await session('visitor',C);
  await inactive.page.waitForTimeout(1000);
  assert.equal(await inactive.page.locator('.bc-public').count(),0);pass('inactive pilot has no public form');

  const owner=await session('owner',A,ownerA,tokenA);
  const page=owner.page;
  await wait(page.locator('.bc-inbox summary'));
  await page.locator('.bc-inbox summary').click();
  await wait(page.locator('.bc-inbox').getByText('Visiteur E2E fictif',{exact:true}));
  await page.getByRole('button',{name:'Ajouter comme prospect',exact:true}).click();
  const contact=page.locator('.bc-preview .bc-contact-row').filter({hasText:'Visiteur E2E fictif'});
  await wait(contact);
  assert.equal((await db(query('inbox',A))).length,0);
  const accepted=(await db(query('contacts',A)))[0];
  assert.equal(accepted.kind,'prospect');
  const proof=(await db(query('origins',A)))[0];
  assert.equal(proof.contact_id,accepted.id);assert.equal(proof.request_id,posts[0].submissionId);assert.equal(proof.notice_version,'bc-recontact-v1');
  pass('owner accepts into real contact with minimal provenance');
  const scan=page.getByRole('button',{name:'Scanner un QR code',exact:true});
  await scan.click();
  const scanPanel=page.getByRole('article',{name:'Scanner un QR code',exact:true});
  const pasted=scanPanel.getByLabel('Coller le contenu du QR ou un lien');
  const reviewScan=scanPanel.getByRole('button',{name:'Vérifier et ajouter',exact:true});
  await pasted.fill('javascript:alert(1)');
  await reviewScan.click();
  await wait(page.getByText('QR non reconnu. Utilisez une vCard ou un lien Internet.',{exact:true}));
  await pasted.fill('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Commercial Test\r\nORG:Entreprise Test\r\nTEL;TYPE=CELL:+33600000000\r\nEMAIL:visitor-e2e@example.test\r\nEND:VCARD');
  await reviewScan.click();
  const scannedForm=page.getByRole('form',{name:'Ajouter un contact',exact:true});
  await wait(scannedForm);
  assert.equal(await scannedForm.getByLabel('Nom et prénom',{exact:true}).inputValue(),'Commercial Test');
  assert.equal(await scannedForm.getByLabel('Entreprise',{exact:true}).inputValue(),'Entreprise Test');
  assert.equal(await scannedForm.getByLabel('Téléphone',{exact:true}).inputValue(),'+33600000000');
  assert.equal(await scannedForm.getByLabel('E-mail',{exact:true}).inputValue(),'visitor-e2e@example.test');
  assert.equal((await db(query('contacts',A))).length,1,'scan must not save automatically');
  await scannedForm.getByRole('button',{name:'Enregistrer',exact:true}).click();
  await wait(scannedForm.getByText('Ce numéro ou cet e-mail est déjà utilisé dans votre carnet. Vérifiez le contact existant.',{exact:true}));
  await scannedForm.getByRole('button',{name:'Annuler',exact:true}).click();
  await scan.click();
  await pasted.fill('https://example.test/contact');
  await reviewScan.click();
  await wait(scannedForm);
  assert.equal(await scannedForm.getByLabel('Notes privées',{exact:true}).inputValue(),'https://example.test/contact');
  assert.equal((await db(query('contacts',A))).length,1);
  await scannedForm.getByRole('button',{name:'Annuler',exact:true}).click();
  pass('QR vCard prefill, unsafe scheme rejected, link stays private, explicit confirmation and duplicate check');


  // Independent browser session: no storage copied from the preceding device.
  const second=await session('owner',A,ownerA,tokenA,true);
  await wait(second.page.locator('.bc-preview .bc-contact-row').filter({hasText:'Visiteur E2E fictif'}));
  pass('contact persists in a second browser session');
  await page.locator('.bc-tools summary').click();
  await page.getByRole('button',{name:'Importer CSV',exact:true}).click();
  const csv=['Nom et prénom;E-mail;Notes privées',...Array.from({length:11},(_,i)=>'Client E2E '+i+';import-'+i+'@example.test;PRIVATE_FIXTURE_NOTE'),'Doublon;visitor-e2e@example.test;'];
  await page.locator('.bc-preview input[type=file]').setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from(csv.join('\n'))});
  await wait(page.getByText(/Doublons ignorés : 1/));
  await page.getByRole('button',{name:'Importer les contacts sélectionnés (11)',exact:true}).click();
  await wait(page.getByText('12 contact(s)',{exact:true}));
  assert.equal((await db(query('contacts',A))).length,12);
  assert.equal(await page.locator('.bc-preview .bc-contact-row').count(),10);
  await page.getByRole('button',{name:'Suivant',exact:true}).click();
  assert.equal(await page.locator('.bc-preview .bc-contact-row').count(),2);
  pass('CSV import saved, duplicate ignored, 10 contacts per page');
  await page.getByRole('searchbox').fill('Visiteur E2E');
  await wait(contact);
  assert.equal(await page.locator('.bc-preview .bc-contact-row').count(),1);
  const downloadWait=page.waitForEvent('download');
  await page.getByRole('button',{name:'Vers mon téléphone (.vcf)',exact:true}).click();
  const download=await downloadWait;
  const vcf=await readFile(await download.path(),'utf8');
  assert.ok(vcf.includes('visitor-e2e@example.test')&&vcf.includes('import-10@example.test'));
  assert.ok(!vcf.includes('PRIVATE_FIXTURE_NOTE'));
  pass('real vCard file exports full contact list without private notes');
  const size=await page.locator('.bc-account').evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(size.width<=size.viewport&&size.scroll<=size.viewport+2,'horizontal mobile overflow');
  const languageSelect=page.locator('.bc-preview select').filter({has:page.locator('option[value="ar"]')});
  assert.equal(await languageSelect.count(),1);
  await languageSelect.selectOption('ar');
  await wait(page.locator('.bc-preview[dir="rtl"]'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'RTL overflow');
  await languageSelect.selectOption('fr');
  await wait(page.locator('.bc-preview[dir="ltr"][lang="fr"]'));
  pass('compact mobile layout and RTL');
  await contact.getByRole('button',{name:'Supprimer',exact:true}).click();
  await contact.waitFor({state:'detached',...timeout});
  assert.equal((await db(query('origins',A))).length,0);
  assert.ok(!(await db(query('contacts',A))).some(row=>row.id===accepted.id));
  assert.equal((await db(query('contacts',B))).length,1);
  pass('contact deletion erases provenance and preserves other owner');
  for(const s of [firstVisitor,owner,second,other,inactive])assert.deepEqual(s.errors,[]);
  for(const context of contexts)await context.close();
  console.log('Business Connect browser/REST/PostgreSQL: '+checks+' integrated checks passed; Auth and Turnstile simulated, no production requests.');
}finally{
  if(browser)await browser.close();
  if(server)await server.close();
  if(started)try{execFileSync('docker',['rm','-f',name],{stdio:'ignore',timeout:15000});}catch{}
}
