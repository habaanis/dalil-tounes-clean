import {runHostedWorkerCapabilityDatabase} from './test-business-communications-worker-capability-db.mjs';
import {runHostedRegistrationDatabase} from './test-business-communications-hosted-registration-db.mjs';
import {runPilotRuntime} from './test-business-communications-pilot-runtime.mjs';
import {runCommunicationsRequestLimits} from './test-business-communications-request-limits-db.mjs';
import {runCampaignPublicationDatabase} from './test-business-communications-publication-db.mjs';
import {runOrderResultsDatabase} from './test-business-communications-order-results-db.mjs';
import {runReminderOptinDatabase} from './test-business-communications-reminder-optin-db.mjs';
import {runDailyReminderDatabase} from './test-business-communications-reminders-db.mjs';
// True local Supabase Auth + PostgREST + existing candidate RLS. No hosted credentials.
import assert from 'node:assert/strict';
import {createHmac,randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {runCampaignLinksDatabase} from './test-business-communications-campaign-db.mjs';
import {createProfessionalSessionGate} from '../docs/business-communications/recette-autorisations/server/professionalSessionGate.mjs';
import {createCommunicationsPersistence} from '../src/lib/businessCommunicationsPersistence.mjs';
const {PGHOST,PGDATABASE,COMMUNICATIONS_FIXTURE_BRAND:brand,COMMUNICATIONS_FIXTURE_JWT_SECRET:secret}=process.env;
assert.equal(PGHOST,'127.0.0.1');assert.equal(PGDATABASE,'communications_auth_test');assert.match(secret??'',/^[a-f0-9]{64}$/);assert.ok(['Dalil Tounes','Lienora France'].includes(brand));
const authOrigin='http://127.0.0.1:9999',restOrigin='http://127.0.0.1:3100',origin='http://127.0.0.1:3210';
const prefix=brand==='Dalil Tounes'?'dalil':'lienora',accessTable=prefix==='dalil'?'professional_profile_access':'lienora_client_access',scopeColumn=prefix==='dalil'?'entreprise_id':'profile_id';
const scope='00000000-0000-4000-8000-000000000011',otherScope='00000000-0000-4000-8000-000000000022',contact='10000000-0000-4000-8000-000000000001';
const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
function fixtureToken(role){const h=b64({alg:'HS256',typ:'JWT'}),p=b64({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+600});return h+'.'+p+'.'+createHmac('sha256',secret).update(h+'.'+p).digest('base64url')}
const anonKey=fixtureToken('anon'),serviceKey=fixtureToken('service_role');
const localFetch=(input,init)=>{
 const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url,u=new URL(raw);
 if(u.origin!==origin)throw Error('non-fixture network blocked');
 if(u.pathname.startsWith('/auth/v1/')){u.pathname=u.pathname.slice('/auth/v1'.length);return fetch(authOrigin+u.pathname+u.search,init)}
 if(u.pathname.startsWith('/rest/v1/')){u.pathname=u.pathname.slice('/rest/v1'.length);return fetch(restOrigin+u.pathname+u.search,init)}
 throw Error('unexpected fixture route');
};
const sdk=(key=anonKey,token)=>createClient(origin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch,...(token?{headers:{Authorization:'Bearer '+token}}:{})}});
const sql=q=>execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8'}).trim();
const uuid=v=>{assert.match(v,/^[a-f0-9-]{36}$/);return "'"+v+"'"};
const checked=async p=>{const r=await p;if(r.error)throw Error('fixture request failed: '+(r.error.code||r.error.message));return r.data};
const admin=sdk(serviceKey,serviceKey);
async function user(tag,sc){
 const email=tag+'@example.com',password=randomBytes(24).toString('base64url')+'!aA9';
 const a=await checked(admin.auth.admin.createUser({email,password,email_confirm:true}));const id=a.user.id;
 sql('insert into public.'+accessTable+'(user_id,'+scopeColumn+') values('+uuid(id)+','+uuid(sc)+')');
 const client=sdk();
 const data=await checked(client.auth.signInWithPassword({email,password}));
 assert.equal(data.user.id,id);assert.ok(data.session.access_token);return {client,id,email,password,token:data.session.access_token,refresh:data.session.refresh_token};
}
const a=await user('owner',scope),b=await user('peer',scope),c=await user('other',otherScope);
const store=(u,sc=scope,ownerId=u.id)=>createCommunicationsPersistence({client:u.client,brand,ownerId,scopeId:sc,enabled:true});
const gate=createProfessionalSessionGate({brand,issuer:authOrigin,getUser:async token=>sdk().auth.getUser(token),readSession:async({sessionId,userId})=>{
 // psql is the private fixture reader only. No raw tokens are logged.
 const row=sql('select id::text from auth.sessions where id='+uuid(sessionId)+' and user_id='+uuid(userId)+' and (not_after is null or not_after>now())');
 return row===sessionId?{id:row,userId,active:true}:null;
},readAccess:async({ownerId,scopeId,accessToken})=>{
 const client=sdk(anonKey,accessToken);
 const [rights,connect,pilot]=await Promise.all([
 client.from(accessTable).select('user_id,'+scopeColumn).eq('user_id',ownerId).eq(scopeColumn,scopeId).maybeSingle(),
 client.from(prefix+'_business_connect_pilots').select('scope_id,enabled').eq('scope_id',scopeId).maybeSingle(),
 client.from(prefix+'_communications_pilots').select('scope_id,enabled').eq('scope_id',scopeId).maybeSingle()]);
 if(rights.error||connect.error||pilot.error||rights.data?.user_id!==ownerId||rights.data?.[scopeColumn]!==scopeId||connect.data?.scope_id!==scopeId||pilot.data?.scope_id!==scopeId)return null;
 return {brand,ownerId,scopeId,enabled:pilot.data.enabled,connectEnabled:connect.data.enabled};
}});
let n=0;const check=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
const verify=(u,sc=scope)=>gate({authorization:'Bearer '+u.token,scopeId:sc});
const first=await verify(a);check(first?.ownerId===a.id&&first.scopeId===scope&&first.sessionVerified===true,'real Auth session and owner gate');
const invalid=await sdk().auth.signInWithPassword({email:a.email,password:'Wrong-fixture-password-9!'});
check(!!invalid.error,'wrong password rejected by real Auth');
check(await gate({authorization:'Bearer not-a-token',scopeId:scope})===null,'malformed token denied');
const bad=a.token.split('.');bad[2]=(bad[2][0]==='A'?'B':'A')+bad[2].slice(1);
check(await verify({...a,token:bad.join('.')})===null,'tampered token rejected by Auth');
check(await verify(c)===null&&(await verify(c,otherScope))?.ownerId===c.id,'actual scope access enforced');
check((await verify(b))?.ownerId===b.id,'separate user same business authenticated');
const d={id:randomUUID(),contactIds:[contact],title:'Brouillon Auth fictif',body:'Aucun envoi.',channel:'email',purpose:'marketing',reminderDate:null};
await store(a).createDraft(d);check((await store(a).load()).drafts.some(x=>x.id===d.id),'real login creates and reads own draft');
check((await store(b).load()).drafts.length===0,'real second login cannot read private draft');
await assert.rejects(()=>store(c).load());check(true,'real other business denied');
await assert.rejects(()=>store(b,scope,a.id).load(),/unauthorized/);check(true,'forged owner id rejected');
const refreshClient=sdk();const renewed=await checked(refreshClient.auth.refreshSession({refresh_token:a.refresh}));
check(renewed.user.id===a.id&&(await verify({...a,token:renewed.session.access_token}))?.ownerId===a.id,'real session refresh preserves verified identity');
check((await store({...a,client:refreshClient}).load()).drafts.some(x=>x.id===d.id),'new client with refreshed session restores draft');
await checked(refreshClient.auth.updateUser({data:{owner_id:b.id,scope_id:otherScope,role:'service_role'}}));
const token=(await checked(refreshClient.auth.getSession())).session.access_token;
check((await verify({...a,token}))?.ownerId===a.id&&await verify({...a,token},otherScope)===null,'editable metadata cannot change owner or business');
const anon=sdk();const anonLogin=await checked(anon.auth.signInAnonymously());
sql('insert into public.'+accessTable+'(user_id,'+scopeColumn+') values('+uuid(anonLogin.user.id)+','+uuid(scope)+')');
check(anonLogin.user.is_anonymous===true&&await verify({token:anonLogin.session.access_token})===null,'actual anonymous Auth user rejected even with fixture ACL');
await assert.rejects(()=>store({client:anon,id:anonLogin.user.id}).load(),/unauthorized/);check(true,'anonymous session cannot load repository');
sql('update public.'+prefix+'_communications_pilots set enabled=false where scope_id='+uuid(scope));
try{check(await verify({...a,token})===null,'server pilot suspension blocks valid session');await assert.rejects(()=>store({...a,client:refreshClient}).load());check(true,'suspension blocks repository')}finally{sql('update public.'+prefix+'_communications_pilots set enabled=true where scope_id='+uuid(scope))}
check((await verify({...a,token}))?.ownerId===a.id,'explicit pilot resume restores gate');
sql('delete from public.'+accessTable+' where user_id='+uuid(b.id)+' and '+scopeColumn+'='+uuid(scope));
check(await verify(b)===null,'live removal of professional access blocks session');
await checked(refreshClient.auth.signOut({scope:'global'}));
check(await verify({...a,token})===null,'signed-out session rejected by server gate despite previously issued JWT');
const oldRefresh=await sdk().auth.refreshSession({refresh_token:renewed.session.refresh_token});
check(!!oldRefresh.error,'revoked refresh token cannot create new session');
const again=sdk();const signed=await checked(again.auth.signInWithPassword({email:a.email,password:a.password}));
check((await verify({...a,token:signed.session.access_token}))?.ownerId===a.id&&(await store({...a,client:again}).load()).drafts.some(x=>x.id===d.id),'explicit new login restores own stored work');
console.log(n+' real Auth session assertions passed');

await runCampaignLinksDatabase({brand,scope,owner:{id:a.id,token:signed.session.access_token},peer:b,other:c,gate,sql});

await runDailyReminderDatabase({brand,scope,owner:{id:a.id,token:signed.session.access_token},store:store({...a,client:again}),sql});

await runReminderOptinDatabase({brand,scope,owner:{id:a.id,token:signed.session.access_token},other:c,gate,sql});

await runOrderResultsDatabase({brand,scope,otherScope,owner:{id:a.id,token:signed.session.access_token},other:c,gate,sql});

await runCampaignPublicationDatabase({brand,scope:otherScope,owner:c,third:{id:a.id,token:signed.session.access_token},gate,sql});

await runCommunicationsRequestLimits({brand,sql});

await runPilotRuntime({brand,scope,otherScope,owner:{id:a.id,token:signed.session.access_token,client:again},other:c,gate,sql,serviceClient:sdk(serviceKey),anonClient:sdk()});

await runHostedRegistrationDatabase({brand,scope,otherScope,owner:{id:a.id,token:signed.session.access_token},gate,sql});

runHostedWorkerCapabilityDatabase({brand,scope,sql});

// New bridges only on the already-running disposable Auth/REST database; the candidate is not a production migration.
const {runHostedCampaignManualDatabase}=await import('./test-business-communications-hosted-campaign-manual-db.mjs');
await runHostedCampaignManualDatabase({brand,scope:otherScope,otherScope:scope,owner:c,other:{id:a.id,token:signed.session.access_token,client:again},sql,serviceClient:sdk(serviceKey),anonClient:sdk()});
