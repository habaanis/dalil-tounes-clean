import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4197';
const languages=["fr","ar","en","it","ru"];
const official="https://dalil-tounes.com";
const wiring={"src/pages/BusinessQr.tsx":"<PlatformLegalLinks language={language} color={paletteTheme.muted} />","src/components/BusinessShowcaseLienoraDetail.tsx":"!embeddedPreview && isClientAppMode && <PlatformLegalLinks","src/pages/CompanyDashboard.tsx":"clientAppMode && <div className=\"mx-auto max-w-xl pb-6\"><PlatformLegalLinks"};
let server,browser,dir;
try{
 for(const [path,needle] of Object.entries(wiring))assert.ok((await readFile(path,'utf8')).includes(needle),path+' legal links placement missing');
 dir=await mkdtemp('scripts/legal-links-fixture-');
 await writeFile(dir+'/index.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>');
 await writeFile(dir+'/main.jsx', `import React from 'react';
import {createRoot} from 'react-dom/client';
import LegalLinks from '../../src/components/PlatformLegalLinks';
const lang=new URLSearchParams(location.search).get('lang');
createRoot(document.getElementById('root')).render(<LegalLinks language={lang}/>);
`);
 server=await createServer({configFile:false,envFile:false,plugins:[react()],server:{host:'127.0.0.1',port:4197,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:360,height:800},{width:1280,height:800}]){
  const ctx=await browser.newContext({viewport,serviceWorkers:'block'});
  // All external navigations are intercepted; verify the exact link without sending data.
  await ctx.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin&&['GET','HEAD'].includes(route.request().method()))return route.continue();
   if(url.origin===official&&['/politique-confidentialite','/mentions-legales'].includes(url.pathname))return route.fulfill({status:200,contentType:'text/html',body:'<h1>Local link fixture</h1>'});
   return route.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const lang of languages){
   await page.goto(origin+'/'+dir+'/index.html?lang='+lang);
   const nav=page.locator('[data-platform-legal-links]');await nav.waitFor({state:'visible'});
   assert.equal(await nav.getAttribute('dir'),lang==='ar'?'rtl':'ltr');
   assert.equal(await nav.getByRole('link').count(),2);
   for(const [index,path] of ['/politique-confidentialite','/mentions-legales'].entries()){
    const link=nav.getByRole('link').nth(index);
    const expected=official+path+'?lang='+lang;
    assert.equal(await link.getAttribute('href'),expected);
    assert.equal(await link.getAttribute('target'),'_blank');
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
    assert.ok((await link.innerText()).trim().length>0);
    const [popup]=await Promise.all([ctx.waitForEvent('page'),link.click()]);
    await popup.waitForURL(expected);
    assert.equal(await popup.evaluate(()=>window.opener),null);
    assert.ok(page.url().includes('lang='+lang));
    await popup.close();
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
 }
 console.log('PASS legal links actual component: localized labels, both exact official URLs, safe new tab, original app preserved, mobile/desktop; placement checks '+Object.keys(wiring).length);
}finally{await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true});}
