import assert from 'node:assert/strict';
import {createNodeAdapter} from '../server/loyalty/node-adapter.mjs';
const env={DALIL_LOYALTY_ENABLED:'true',DALIL_LOYALTY_PROJECT_URL:'https://kmvjegbtroksjqaqliyv.supabase.co',DALIL_LOYALTY_PUBLISHABLE_KEY:'sb_publishable_fake',DALIL_LOYALTY_SECRET_KEY:'sb_secret_fake'};
let upstreamCalls=0; const adapter=createNodeAdapter(env,async()=>{upstreamCalls++;throw Error('network disabled in test');});
const body=JSON.stringify({business:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',list:'cards',card:null,after:null});
async function req(origin,method='POST',host=new URL(origin).host,authorization){return adapter({method,url:'/api/loyalty/page',body,headers:{origin,host,'content-type':'application/json',...(authorization?{authorization}:{})}})}
for(const origin of ['https://appli.dalil-tounes.com','https://app.dalil-tounes.com','https://dalil-tounes.com'])assert.equal((await req(origin)).status,401,origin);
assert.equal((await req('https://appli.dalil-tounes.com','POST','evil.example')).status,403);
assert.equal((await req('https://evil.appli.dalil-tounes.com')).status,403);
assert.equal((await req('https://appli.dalil-tounes.com','GET')).status,405);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_ENABLED:'false'})({method:'POST',url:'/api/loyalty/page',body,headers:{origin:'https://appli.dalil-tounes.com',host:'appli.dalil-tounes.com','content-type':'application/json'}})).status,404);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_SECRET_KEY:''})({method:'POST',url:'/api/loyalty/page',body,headers:{origin:'https://appli.dalil-tounes.com',host:'appli.dalil-tounes.com','content-type':'application/json'}})).status,503);
assert.equal(upstreamCalls,0); console.log('Dalil PWA gateway: 8/8 targeted checks passed; no upstream calls');
