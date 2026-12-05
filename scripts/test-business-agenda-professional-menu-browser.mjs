import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4181';
let dir,server,browser;
const auth=String.raw`
import {useSyncExternalStore} from 'react';
const owner={id:'11111111-1111-4111-8111-111111111111',email:'fixture@example.test'};
const visitor={id:'22222222-2222-4222-8222-222222222222',email:'visitor@example.test'};
let state={user:owner,loading:false,signOut:async()=>window.setFixtureUser('guest')};
const listeners=new Set();
export function useAuth(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>state);}
export function current(){return state;}
window.setFixtureUser=kind=>{state={...state,user:kind==='owner'?owner:kind==='visitor'?visitor:null};listeners.forEach(fn=>fn());};
`;
const backend=String.raw`
import {current} from './auth.js';
const owner='11111111-1111-4111-8111-111111111111',scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
window.fixtureReads=0;window.fixtureClaims=0;window.fixtureReadError=false;
const access=(id)=>{window.fixtureReads++;return {data:!window.fixtureReadError&&current().user?.id===id&&id===owner?[{entreprise_id:scope}]:[],error:window.fixtureReadError?Error('fixture unavailable'):null};};
export const supabase={
 auth:{getUser:async()=>({data:{user:current().user},error:null}),getSession:async()=>({data:{session:current().user?{access_token:'fixture'}:null},error:null})},
 from(table){if(table!=='professional_profile_access')throw Error('unexpected table');return {select(field){if(field!=='entreprise_id')throw Error('unexpected field');return {eq(key,id){if(key!=='user_id')throw Error('unscoped');return {limit:async()=>access(id),then:fn=>Promise.resolve(access(id)).then(fn)};}};}};},
 rpc:async(name)=>{if(name!=='dalil_claim_my_miniapps')throw Error('unexpected RPC');window.fixtureClaims++;return {data:{claimed:[],conflicts:0,requires_confirmation:false},error:null};},
 functions:{invoke:async(_name,{body})=>({data:{data:body.op==='status'?{available:true}:body.op==='settings'?{enabled:false,duration:60,week:[]}:body.op==='push_config'?{enabled:false}:[]},error:null})}
};
`;
const app=String.raw`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {useAuth} from './auth.js';
import PlatformAppShell from '../src/components/PlatformAppShell';
import CompanyDashboard from '../src/pages/CompanyDashboard';
function Fixture(){useAuth();return <MemoryRouter><PlatformAppShell><Routes><Route path="/" element={<h1>Accueil test</h1>}/><Route path="/dashboard/entreprise" element={<CompanyDashboard/>}/><Route path="/admin" element={<h1>Admin test</h1>}/></Routes></PlatformAppShell></MemoryRouter>}
createRoot(document.getElementById('root')).render(<Fixture/>);
`;
try{
 dir=await mkdtemp('.agenda-menu-');
 await writeFile(resolve(dir,'index.html'),'<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./app.jsx"></script></body></html>');
 await writeFile(resolve(dir,'app.jsx'),app);await writeFile(resolve(dir,'auth.js'),auth);await writeFile(resolve(dir,'backend.js'),backend);
 await writeFile(resolve(dir,'lang.js'),"export const useLanguage=()=>({language:'fr'});");
 await writeFile(resolve(dir,'admin.js'),"import {useAuth} from './auth.js';export const useVerifiedAdmin=()=>useAuth().user?.id==='11111111-1111-4111-8111-111111111111';");
 await writeFile(resolve(dir,'empty.jsx'),"export default function Empty(){return null} export const getPlatformHub=()=>null;");
 await writeFile(resolve(dir,'connect.jsx'),"export default function Empty(){return null} export const businessConnectPilotScopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af';export const useBusinessConnectPilot=()=>true;");
 await writeFile(resolve(dir,'services.jsx'),"export default function Empty(){return null} export const businessServicesPilotScopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af';");
 const aliases=[[/\/AuthContext$/,'auth.js'],[/\/LanguageContext$/,'lang.js'],[/\/supabaseClient$/,'backend.js'],[/\/useVerifiedAdmin$/,'admin.js'],[/\/(PlatformShareDialog|LanguageSelector|PlatformAppSectionHub|JobPostForm)$/,'empty.jsx'],[/\/BusinessConnectAccount$/,'connect.jsx'],[/\/BusinessServicesSettings$/,'services.jsx']];
 server=await createServer({configFile:false,envFile:false,define:{'import.meta.env.VITE_BUSINESS_AGENDA_PILOT':JSON.stringify('true')},plugins:[{name:'private-menu-fixture',enforce:'pre',resolveId(id){for(const [re,file] of aliases)if(re.test(id))return resolve(dir,file);}},react()],server:{host:'127.0.0.1',port:4181,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BS_CHROME,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let outside=0;await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method()))return r.continue();outside++;return r.abort();});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const wait=loc=>loc.waitFor({state:'visible',timeout:15000});
 const menu=()=>page.getByRole('button',{name:'Ouvrir le menu',exact:true}).click();
 const close=()=>page.getByRole('button',{name:'Fermer le menu',exact:true}).click();
 const link=page.getByRole('link',{name:'Mon compte professionnel',exact:true});
 await page.goto(origin+'/'+dir+'/index.html');await wait(page.getByRole('heading',{name:'Accueil test'}));
 assert.equal(await page.evaluate(()=>window.fixtureReads),0);
 await menu();await wait(link);await wait(page.getByRole('link',{name:'Espace administrateur',exact:true}));
 assert.equal(await page.evaluate(()=>window.fixtureClaims),0);console.log('PASS owner-admin menu uses existing verified access without automatically claiming or writing');
 await page.evaluate(()=>window.setFixtureUser('visitor'));await link.waitFor({state:'detached'});
 await page.waitForFunction(()=>window.fixtureReads>=2);
 assert.equal(await link.count(),0);console.log('PASS another signed-in user cannot see the previous professional menu');
 await close();await page.evaluate(()=>window.setFixtureUser('guest'));await menu();await wait(page.getByRole('link',{name:'Connexion',exact:true}));assert.equal(await link.count(),0);console.log('PASS anonymous menu unchanged');
 await close();await page.evaluate(()=>{window.fixtureReadError=true;window.setFixtureUser('owner');});await menu();
 const retry=page.getByRole('button',{name:'Réessayer mes accès professionnels',exact:true});await wait(retry);assert.equal(await link.count(),0);
 await page.evaluate(()=>window.fixtureReadError=false);await retry.click();await wait(link);console.log('PASS temporary access failure offers retry without granting access');
 await link.click();
 await wait(page.getByRole('heading',{name:'Tableau de bord Entreprise'}));
 const showcase=page.getByRole('link',{name:'Mes informations et ma vitrine',exact:true});await wait(showcase);
 assert.equal(await showcase.getAttribute('href'),'https://app.dalil-tounes.com/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte');
 await wait(page.getByRole('button',{name:'Mon agenda',exact:true}));await wait(page.getByRole('button',{name:'Mes contacts',exact:true}));
 assert.deepEqual(errors,[]);assert.equal(outside,0);console.log('PASS opening the actual dashboard from the PWA menu reveals the linked showcase, contacts and agenda');
}finally{await browser?.close();await server?.close();if(dir)await rm(dir,{recursive:true,force:true});}
