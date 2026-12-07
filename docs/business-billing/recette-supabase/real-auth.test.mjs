// Real disposable GoTrue + PostgREST + PostgreSQL. All users and keys are fixtures.
import assert from 'node:assert/strict';
import { createHmac,randomUUID,randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createSupabaseDraftRecipeGateway } from './supabase-draft-gateway.mjs';
const {PGHOST,PGDATABASE,PGUSER,BILLING_FIXTURE_MODE:mode,BILLING_FIXTURE_JWT_SECRET:secret}=process.env;
assert.equal(PGHOST,'127.0.0.1');assert.equal(PGDATABASE,'billing_auth_test');assert.equal(PGUSER,'postgres');assert.match(secret??'',/^[a-f0-9]{64}$/);assert.ok(['tn','eur'].includes(mode));
const brand=mode==='tn'?'tn':'fr',prefix=mode==='tn'?'dalil':'sample',currency=mode==='tn'?'TND':'EUR',scale=mode==='tn'?1000:100;
const access=mode==='tn'?'professional_profile_access':'sample_profile_access',scopeColumn=mode==='tn'?'entreprise_id':'profile_id';
const scope='30000000-0000-4000-8000-000000000001',otherScope='30000000-0000-4000-8000-000000000002',contact='40000000-0000-4000-8000-000000000001',otherContact='40000000-0000-4000-8000-000000000002',requestId='50000000-0000-4000-8000-000000000001';
const authOrigin='http://127.0.0.1:9999',restOrigin='http://127.0.0.1:3100',origin='http://127.0.0.1:3210';
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
function fixtureToken(role){const h=encode({alg:'HS256',typ:'JWT'}),p=encode({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+600});return h+'.'+p+'.'+createHmac('sha256',secret).update(h+'.'+p).digest('base64url')}
const anonKey=fixtureToken('anon'),serviceKey=fixtureToken('service_role');
const sql=q=>execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8'}).trim();
const lit=v=>{assert.match(v,/^[a-f0-9-]{36}$/);return "'"+v+"'"};
const http=(base,path,{method='POST',token=anonKey,body}={})=>fetch(base+path,{method,headers:{apikey:anonKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error'});
async function read(r,label){assert.ok(r.ok,label+' HTTP '+r.status);return r.json()}
async function signIn(email,password){return read(await http(authOrigin,'/token?grant_type=password',{body:{email,password}}),'sign in')}
async function user(tag,sc){
 const email=tag+'@example.com',password=randomBytes(24).toString('base64url')+'!aA9';
 const a=await read(await http(authOrigin,'/admin/users',{token:serviceKey,body:{email,password,email_confirm:true}}),'create fixture user');
 assert.match(a.id,/^[a-f0-9-]{36}$/);sql(`INSERT INTO public.${access}(user_id,${scopeColumn}) VALUES(${lit(a.id)},${lit(sc)})`);
 const s=await signIn(email,password);assert.equal(s.user.id,a.id);return {id:a.id,email,password,token:s.access_token,refresh:s.refresh_token};
}
const fetcher=async(input,init)=>{
 const u=new URL(input);assert.equal(u.origin,origin);if(u.pathname==='/auth/v1/user')return fetch(authOrigin+'/user',init);
 if(u.pathname==='/rest/v1/rpc/'+(brand==='tn'?'dalil':'lienora')+'_billing_draft_recipe')return fetch(restOrigin+'/rpc/'+prefix+'_billing_draft_recipe',init);
 throw Error('unexpected fixture route');
};
const gateway=createSupabaseDraftRecipeGateway({brand,localUrl:origin,anonKey,serviceKey,enabled:true,fetcher,allowedOrigin:origin});
async function call(u,action,input={},profileId=scope){const r=await gateway(new Request(origin+'/drafts',{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json',Origin:origin},body:JSON.stringify({profileId,action,input})}));return {status:r.status,...await r.json()}}
let count=0;function check(ok,label){assert.ok(ok,label);count++;console.log('PASS AUTH '+label)}
const a=await user('owner',scope),b=await user('peer',scope),c=await user('other',otherScope);
check((await call(a,'sources')).status===403,'default pilot closed');
sql(`INSERT INTO ${prefix}_billing_recipe_private.pilots VALUES(${lit(scope)},true),(${lit(otherScope)},true)`);
const src=await call(a,'sources');check(src.status===200&&src.result.currency===currency&&src.result.contacts.length===1&&src.result.requests.length===1,'real authenticated sources');
check((await call(c,'sources',{},scope)).status===403&&(await call(c,'sources',{},otherScope)).status===200,'other business refused');
check((await call(b,'sources')).status===200,'separate authorized user');
const wrong=await http(authOrigin,'/token?grant_type=password',{body:{email:a.email,password:'Wrong-fixture-password-9!'}});check(!wrong.ok,'wrong password rejected');
check((await call({token:'not-a-token'},'sources')).status===401,'invalid JWT rejected');
const bad=a.token.split('.');bad[2]=(bad[2][0]==='A'?'B':'A')+bad[2].slice(1);check((await call({token:bad.join('.')},'sources')).status===401,'tampered JWT rejected');
const f={title:'Buffet',expiresAt:Date.now()+86400000,discountPercent:'10',lines:[{description:'Buffet',quantity:'2',unitPrice:'12.50'}]};
const create={selection:{contactId:contact,requestId,confirmed:true},fields:f,operationId:randomUUID()};
check((await call(a,'create',{...create,selection:{...create.selection,contactId:otherContact}})).status===422,'contact outside scope refused');
const made=await call(a,'create',create);assert.equal(made.status,200);const d=made.result;check(d.status==='draft'&&d.canIssue===false&&d.canTransmit===false&&d.amounts.netMinor===22.5*scale,'real RPC saves exact draft');
check((await call(a,'create',create)).result.id===d.id,'idempotent retry');
check((await call(a,'create',{...create,operationId:randomUUID()})).status===409,'duplicate request refused');
check((await call(b,'read',{draftId:d.id})).status===404,'same business peer cannot read private draft');
check((await call(c,'read',{draftId:d.id},otherScope)).status===404,'other business cannot read private draft');
const edit={draftId:d.id,expectedRevision:1,fields:{...f,discountPercent:'20'},operationId:randomUUID()};const updated=await call(a,'edit',edit);check(updated.status===200&&updated.result.revision===2&&updated.result.amounts.netMinor===20*scale,'real edit and revision');
check((await call(a,'edit',{...edit,operationId:randomUUID()})).status===409,'stale revision refused');
check((await call(a,'history',{draftId:d.id})).result.length===2,'immutable history restored');
check((await call(a,'list',{contactId:contact})).result[0].id===d.id,'history by contact');
const direct=await http(restOrigin,'/rpc/'+prefix+'_billing_draft_recipe',{token:a.token,body:{p_actor:a.id,p_session:JSON.parse(Buffer.from(a.token.split('.')[1],'base64url')).session_id,p_scope:scope,p_action:'sources',p_input:{}}});check(!direct.ok,'browser token cannot directly invoke service-only RPC');
const renewed=await read(await http(authOrigin,'/token?grant_type=refresh_token',{body:{refresh_token:a.refresh}}),'refresh');a.token=renewed.access_token;a.refresh=renewed.refresh_token;check((await call(a,'read',{draftId:d.id})).result.revision===2,'refresh restores saved work');
const anon=await read(await http(authOrigin,'/signup',{body:{data:{role:'service_role'}}}),'anonymous fixture signup');check(anon.user.is_anonymous===true,'real anonymous session created');sql(`INSERT INTO public.${access}(user_id,${scopeColumn}) VALUES(${lit(anon.user.id)},${lit(scope)})`);check((await call({token:anon.access_token},'sources')).status===401,'anonymous identity refused even with scope grant');
sql(`UPDATE ${prefix}_billing_recipe_private.pilots SET enabled=false WHERE scope_id=${lit(scope)}`);check((await call(a,'read',{draftId:d.id})).status===403,'suspension immediately enforced');sql(`UPDATE ${prefix}_billing_recipe_private.pilots SET enabled=true WHERE scope_id=${lit(scope)}`);
sql(`DELETE FROM public.${access} WHERE user_id=${lit(b.id)} AND ${scopeColumn}=${lit(scope)}`);check((await call(b,'sources')).status===403,'live access revocation');
const old=a.token;const out=await http(authOrigin,'/logout?scope=global',{token:old});check(out.ok,'real Auth global signout');check([401,403].includes((await call({token:old},'read',{draftId:d.id})).status),'revoked session rejected even with unexpired JWT');
const again=await signIn(a.email,a.password);check((await call({token:again.access_token},'read',{draftId:d.id})).result.revision===2,'new login restores draft');
check((await call({token:again.access_token},'issue',{})).status===400,'fiscal action blocked');
console.log(count+' real Auth + REST assertions passed for '+mode);
