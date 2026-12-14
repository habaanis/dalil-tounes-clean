import assert from 'node:assert/strict';
import {createNodeAdapter} from '../server/loyalty/node-adapter.mjs';
const env={DALIL_LOYALTY_ENABLED:'true',DALIL_LOYALTY_PROJECT_URL:'https://kmvjegbtroksjqaqliyv.supabase.co',DALIL_LOYALTY_PUBLISHABLE_KEY:'sb_publishable_fake',DALIL_LOYALTY_SECRET_KEY:'sb_secret_fake'};
let upstreamCalls=0; const adapter=createNodeAdapter(env,async()=>{upstreamCalls++;throw Error('network disabled in test');});
const body=JSON.stringify({business:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',list:'cards',card:null,after:null});
async function req(origin,method='POST',host=new URL(origin).host,authorization){return adapter({method,url:'/api/loyalty/page',body,headers:{origin,host,'content-type':'application/json',...(authorization?{authorization}:{})}})}
for(const origin of ['https://app.dalil-tounes.com','https://dalil-tounes.com'])assert.equal((await req(origin)).status,401,origin);
assert.equal((await req('https://app.dalil-tounes.com','POST','evil.example')).status,403);
assert.equal((await req('https://evil.appli.dalil-tounes.com')).status,403);
assert.equal((await req('https://app.dalil-tounes.com','GET')).status,405);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_ENABLED:'false'})({method:'POST',url:'/api/loyalty/page',body,headers:{origin:'https://app.dalil-tounes.com',host:'app.dalil-tounes.com','content-type':'application/json'}})).status,404);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_SECRET_KEY:''})({method:'POST',url:'/api/loyalty/page',body,headers:{origin:'https://app.dalil-tounes.com',host:'app.dalil-tounes.com','content-type':'application/json'}})).status,503);

const origin='https://app.dalil-tounes.com', path='/api/loyalty/page', tpl='/api/loyalty/[operation]';
const cases=[
 [path,undefined,401],[path,{},401],[path,{operation:'page'},401],
 [path+'?operation=page',undefined,401],[path+'?operation=page',{operation:'page'},401],
 [tpl,{operation:'page'},401],[tpl+'?operation=page',{operation:'page'},401],
 ['/api/loyalty/%5Boperation%5D?operation=page',{operation:'page'},401],
 [origin+path,{operation:'page'},401],[origin+tpl+'?operation=page',{operation:'page'},401],
 [path+'?operation=issue',undefined,404],[path,{operation:'issue'},404],
 [path+'?operation=page',{operation:'issue'},404],[tpl+'?operation=issue',{operation:'page'},404],
 [path+'?operation=page&operation=page',{operation:['page','page']},404],
 [path+'?x=1',undefined,404],[path,{operation:'page',x:'1'},404],
 [path,{operation:['page']},404],[path,{operation:'unknown'},404],
 [tpl,undefined,404],[tpl+'?operation=page',undefined,404],
 ['/api/loyalty/nope',undefined,404],['https://evil.example'+path,undefined,404],
 [path+'#extra',undefined,404],[path+'/',undefined,404],['/api/loyalty/../loyalty/page',undefined,404],
 [path+'\n',undefined,404],[path,{operation:'page\n'},404],
 [path+'?operation=%70age',{operation:'page'},404],[path,null,404]
];
const dynamic={method:'POST',url:tpl+'?operation=page',query:{operation:'page'},body,headers:{origin,host:new URL(origin).host,'content-type':'application/json'}};
for(const [url,query,expected] of cases){
 assert.equal((await adapter({...dynamic,url,query})).status,expected,JSON.stringify([url,query]));
}
assert.equal((await adapter({...dynamic,body:'{}'})).status,400);
assert.equal((await adapter({...dynamic,body:JSON.stringify({...JSON.parse(body),business:'00000000-0000-4000-8000-000000000001'})})).status,403);
assert.equal((await adapter({...dynamic,method:'GET'})).status,405);
assert.equal((await adapter({...dynamic,headers:{...dynamic.headers,'content-type':'text/plain'}})).status,400);
assert.equal((await adapter({...dynamic,headers:{...dynamic.headers,host:'evil.example'}})).status,403);
assert.equal((await adapter({...dynamic,body:'x'.repeat(4097)})).status,413);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_ENABLED:'false'})(dynamic)).status,404);
assert.equal((await createNodeAdapter({...env,DALIL_LOYALTY_SECRET_KEY:''})(dynamic)).status,503);
assert.equal((await req('https://appli.dalil-tounes.com')).status,403);
assert.equal(upstreamCalls,0); console.log('Dalil site gateway: '+(8+cases.length+8)+' targeted checks passed; no upstream calls');
