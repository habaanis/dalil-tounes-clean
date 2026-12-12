// Real Auth/PostgREST fixture, adapter + existing email engine. No hosted endpoints.
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {createHostedRecipientEmail} from '../docs/business-communications/recette-autorisations/server/hostedRecipientEmail.mjs';
import {createProfessionalSessionGate} from '../docs/business-communications/recette-autorisations/server/professionalSessionGate.mjs';
const jwt=process.env.COMMUNICATIONS_FIXTURE_JWT_SECRET;
assert.match(jwt??'',/^[a-f0-9]{64}$/);assert.ok(Object.values(networkInterfaces()).flat().every(i=>i.internal),'No external interfaces');
const brand='Dalil Tounes',scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af',foreign='00000000-0000-4000-8000-000000000022',contact='10000000-0000-4000-8000-000000000001',otherContact='10000000-0000-4000-8000-000000000003',email='one@example.invalid';
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(role){const h=b64({alg:'HS256',typ:'JWT'}),p=b64({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+600});return h+'.'+p+'.'+createHmac('sha256',jwt).update(h+'.'+p).digest('base64url');}
const service=token('service_role'),anon=token('anon'),nativeFetch=globalThis.fetch;
globalThis.fetch=async()=>{throw Error('external network forbidden');};
async function request(port,path,{method='POST',bearer=anon,body}={}){
 assert.ok([9999,3100].includes(port)&&path.startsWith('/')&&!path.startsWith('//'));
 const r=await nativeFetch('http://127.0.0.1:'+port+path,{method,headers:{authorization:'Bearer '+bearer,apikey:anon,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(6000)});
 const raw=await r.text();let data=null;try{data=JSON.parse(raw);}catch{}
 return {data:r.ok?data:null,error:r.ok?null:{status:r.status,code:data?.code}};
}
const prefix='dalil_communications_';
const rpc=(name,args,bearer=service)=>{assert.match(name,/^(?:dalil_communications_(?:email_(?:contact|issue|invite_read|start|challenge|confirm)|recipient_rate|withdraw_consent)|fixture_email_(?:seed|counts|access|session|suspend|expire))$/);return request(3100,'/rpc/'+name,{body:args,bearer});};
let n=0;const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label);};
async function user(tag,sc){
 const address=tag+'@example.invalid',password=randomBytes(24).toString('base64url')+'!aA9';
 const a=await request(9999,'/admin/users',{bearer:service,body:{email:address,password,email_confirm:true}});
 assert.equal(a.error,null);const id=a.data.id??a.data.user?.id;
 const login=await request(9999,'/token?grant_type=password',{body:{email:address,password}});assert.equal(login.error,null);
 const accessToken=login.data.access_token,claims=JSON.parse(Buffer.from(accessToken.split('.')[1],'base64url'));
 assert.equal(claims.sub,id);assert.match(claims.session_id,/^[a-f0-9-]{36}$/);
 const seed=await rpc('fixture_email_seed',{p_user:id,p_scope:sc});assert.equal(seed.error,null);assert.equal(seed.data,true);
 return {id,accessToken,session:claims.session_id,issuer:claims.iss};
}
const owner=await user('owner',scope),other=await user('other',foreign);
const identity={p_scope:scope,p_owner:owner.id,p_session:owner.session,p_contact:contact};
const serviceRead=await rpc(prefix+'email_contact',identity);
ok(!serviceRead.error&&serviceRead.data?.email===email,'service JWT reaches exact contact RPC');
const invalid={p_scope:scope,p_invitation:'0'.repeat(64),p_key:'1'.repeat(64),p_email:email};
const calls=[['contact',identity],['issue',{...identity,p_invitation:invalid.p_invitation,p_key:invalid.p_key,p_email:email}],['invite_read',invalid],['start',{...invalid,p_contact:contact,p_notice:'communications-marketing-v1',p_confirm:'2'.repeat(64),p_withdraw:'3'.repeat(64)}],['challenge',{p_scope:scope,p_confirm:'2'.repeat(64)}],['confirm',{p_scope:scope,p_contact:contact,p_email:email,p_confirm:'2'.repeat(64),p_key:invalid.p_key,p_notice:'communications-marketing-v1',p_explicit:true}]];
for(const [name,args] of calls)for(const [kind,bearer] of [['anonymous',anon],['owner',owner.accessToken],['other',other.accessToken]]){const r=await rpc(prefix+'email_'+name,args,bearer);ok(!!r.error,'REST '+kind+' denied '+name);}
ok((await rpc(prefix+'email_contact',{...identity,p_session:randomUUID()})).data===null,'real Auth session required');
const gate=createProfessionalSessionGate({brand,issuer:owner.issuer,getUser:async t=>{const r=await request(9999,'/user',{method:'GET',bearer:t});return {data:{user:r.data},error:r.error}},readSession:async({sessionId,userId})=>{const r=await rpc('fixture_email_session',{p_scope:scope,p_owner:userId,p_session:sessionId});return r.data===true?{id:sessionId,userId,active:true}:null},readAccess:async({ownerId,scopeId})=>{const r=await rpc('fixture_email_access',{p_scope:scopeId,p_owner:ownerId});return r.data===true?{brand,scopeId,ownerId,enabled:true,connectEnabled:true}:null}});
const ctx=await gate({authorization:'Bearer '+owner.accessToken,scopeId:scope});
ok(ctx?.sessionVerified===true,'real Auth user and private session verified by existing gate');
ok(await gate({authorization:'Bearer '+other.accessToken,scopeId:scope})===null,'foreign professional denied');
const secret=randomBytes(32),invitationSecret=randomBytes(32),sent=[];
const delivery={mode:'pilot',ready:true,send:async x=>{sent.push(x);return {status:'provider-accepted'}}};
const config={rpc,secret,invitationSecret,delivery};
const engine=createHostedRecipientEmail({...config,enabled:true}),closed=createHostedRecipientEmail({...config,enabled:false});
ok((await closed.issue(ctx,{contactId:contact,language:'fr'})).status==='unavailable','disabled adapter cannot issue');
ok((await engine.issue(ctx,{contactId:otherContact,language:'fr'})).status==='unavailable','foreign contact cannot receive invitation');
const invitation=await engine.issue(ctx,{contactId:contact,language:'fr'});
ok(invitation.status==='invitation-ready'&&invitation.sent===false&&invitation.deliveryVerified===false&&invitation.url.startsWith('https://dalil-tounes.com/consentement?lang=fr#invite.'),'TN invitation without send');
const code=invitation.url.split('#invite.')[1];
assert.match(code,/^[A-Za-z0-9_-]{43}$/);
const counts=async()=>{const r=await rpc('fixture_email_counts',{});assert.equal(r.error,null);return r.data};
ok((await counts()).events===0&&sent.length===0,'invitation is not consent or delivery');
await engine.request({invitation:code,email:'wrong@example.invalid',language:'fr'});
ok(sent.length===0,'wrong recipient cannot request');
await Promise.all([engine.request({invitation:code,email,language:'fr'}),engine.request({invitation:code,email,language:'fr'})]);
ok(sent.length===1&&(await counts()).challenges===1&&(await counts()).events===0,'concurrent request creates one challenge and one mock send');
const {confirmationToken,withdrawalToken}=sent[0],digest=(action,value)=>createHmac('sha256',secret).update(JSON.stringify(['consent-token-v1',brand,action,value])).digest('hex');
ok(confirmationToken!==withdrawalToken,'separate confirmation and withdrawal tokens');
ok((await engine.describe({action:'confirm',digest:digest('confirm',confirmationToken)}))?.businessName==='Entreprise fictive A','adapter reads challenge via real REST');
ok((await engine.act({method:'POST',action:'confirm',value:confirmationToken,explicit:false})).status==='unconfirmed','explicit confirmation required');
ok((await engine.act({method:'POST',action:'confirm',value:confirmationToken,explicit:true})).status==='confirmed'&&(await counts()).allowed===1,'real REST explicit confirmation');
ok((await engine.act({method:'POST',action:'confirm',value:confirmationToken,explicit:true})).status==='unconfirmed','confirmation replay denied');
assert.equal((await rpc('fixture_email_suspend',{p_scope:scope})).data,true);
ok((await rpc(prefix+'withdraw_consent',{p_scope:scope,p_digest:digest('withdraw',withdrawalToken)})).data===true&&(await counts()).revoked===1,'existing REST withdrawal after suspension');
ok((await engine.issue(ctx,{contactId:contact,language:'fr'})).status==='unavailable','stale authenticated context cannot issue after suspension');
ok((await counts()).events===2&&sent.length===1,'only expected evidence and mock email');
console.log(n+' Auth REST adapter assertions passed (real local Auth/PostgREST; provider simulated)');
