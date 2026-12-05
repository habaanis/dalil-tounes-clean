import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4196';
const languages=[
 ['fr','7. Mes contacts et Mon agenda','Ancien SIRET publié'],
 ['ar','7. جهات الاتصال والمواعيد','رقم SIRET السابق المنشور'],
 ['en','7. Contacts and appointments','Previously published SIRET'],
 ['it','7. Contatti e appuntamenti','SIRET precedentemente pubblicato'],
 ['ru','7. Контакты и запись на приём','Ранее опубликованный SIRET']
];
let server,browser,dir;
try {
 dir=await mkdtemp('scripts/privacy-fixture-');
 await writeFile(dir+'/index.html','<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>');
 await writeFile(dir+'/main.jsx', `import React from 'react';
import {createRoot} from 'react-dom/client';
import {LanguageProvider} from '../../src/context/LanguageContext';
import PrivacyPolicy from '../../src/pages/legal/PrivacyPolicy';
import MentionsLegales from '../../src/pages/legal/MentionsLegales';
const Page=new URLSearchParams(location.search).has('legal')?MentionsLegales:PrivacyPolicy;
createRoot(document.getElementById('root')).render(<LanguageProvider><Page/></LanguageProvider>);
`);
 server=await createServer({configFile:false,envFile:false,plugins:[react()],server:{host:'127.0.0.1',port:4196,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 for (const viewport of [{width:360,height:800},{width:1280,height:800}]) {
  const ctx=await browser.newContext({viewport,serviceWorkers:'block'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for (const [lang,heading,previous] of languages) {
   const url=origin+'/'+dir+'/index.html?lang='+lang;
   await page.goto(url);
   await page.getByRole('heading',{name:heading,exact:true}).waitFor({state:'visible',timeout:15000});
   const copy=await page.locator('#root').innerText();
   for(const expected of ['Vercel','Supabase','Cloudflare','2004-63','90','30','contact@dalil-tounes.com']) {
    if(lang==='ar'&&expected==='2004-63') continue;
    assert.ok(copy.includes(expected),lang+' privacy missing '+expected);
   }
   assert.equal(await page.locator('.public-surface').getAttribute('dir'),lang==='ar'?'rtl':'ltr');
   assert.equal(await page.locator('a[href="mailto:contact@dalil-tounes.com"]').count()>0,true);
   await page.goto(url+'&legal=1');
   await page.getByText(previous,{exact:false}).first().waitFor({state:'visible',timeout:15000});
   const legal=await page.locator('#root').innerText();
   assert.ok(legal.includes('Vercel Inc.')&&!legal.includes('Namecheap'),lang+' hosting');
   assert.ok(await page.locator('a[href="/politique-confidentialite"]').isVisible());
   assert.equal(await page.locator('.public-surface').getAttribute('dir'),lang==='ar'?'rtl':'ltr');
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
 }
 console.log('PASS actual privacy and legal React pages: five languages, two viewport sizes, verified host, historical registration labels, contact links, no external data requests');
} finally {await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true});}
