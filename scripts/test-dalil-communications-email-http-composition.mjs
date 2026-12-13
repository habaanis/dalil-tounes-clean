// Candidate-only composition; no database, provider or external network.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
const root=new URL('../supabase/functions/dalil-business-communications-links/runtime/docs/business-communications/recette-autorisations/server/',import.meta.url);
const {createHostedCampaignManualRuntime}=await import(new URL('hostedCampaignManualRuntime.mjs',root));
const {hostedCommunicationsBrands}=await import(new URL('hostedCommunicationsHttp.mjs',root));
const {createCommunicationsEdgeBridge,createCommunicationsSiteProxy,markets}=await import(new URL('hostedCommunicationsTransport.mjs',root));
const brand='Dalil Tounes', {scopeId,issuer,origin}=hostedCommunicationsBrands[brand],market=markets[brand];
const owner='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',contact='33333333-3333-4333-8333-333333333333',email='fixture@example.invalid',noticeVersion='communications-marketing-v1';
const jwt='e30.'+Buffer.from(JSON.stringify({sub:owner,iss:issuer,aud:'authenticated',role:'authenticated',is_anonymous:false,session_id:session,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
const secret=Buffer.alloc(32,1),withdrawalSecret=Buffer.alloc(32,2),invitationSecret=Buffer.alloc(32,3);
let calls=0,active=true,invite=null,challenge=null,confirmed=false,withdrawn=false,delivered=[],count=0;
const ok=(v,label)=>{assert.ok(v,label);count++;console.log('PASS '+label)};
const rpc=async(name,a)=>{calls++;assert.equal(a.p_scope,scopeId);let data=null;const n=name.replace(/^dalil_communications_/,'');switch(n){
 case 'reminder_session': data=a.p_owner===owner&&a.p_session===session;break;
 case 'reminder_access': data=active&&a.p_owner===owner;break;
 case 'recipient_rate':data=true;break;
 case 'email_contact':data=active&&a.p_owner===owner&&a.p_session===session&&a.p_contact===contact?{brand,scopeId,id:contact,email}:null;break;
 case 'email_issue':data=active&&!invite&&a.p_contact===contact&&a.p_email===email;if(data)invite={...a,used:false};break;
 case 'email_invite_read':data=active&&invite&&!invite.used&&a.p_invitation===invite.p_invitation&&a.p_key===invite.p_key&&a.p_email===email?{brand,scopeId,id:contact,email}:null;break;
 case 'email_start':data=active&&invite&&!invite.used&&a.p_invitation===invite.p_invitation&&a.p_key===invite.p_key&&a.p_contact===contact&&a.p_email===email;if(data){invite.used=true;challenge=a;}break;
 case 'email_challenge':data=active&&challenge&&!confirmed&&!withdrawn&&a.p_confirm===challenge.p_confirm?{scopeId,contactId:contact,channel:'email',email,destinationKey:challenge.p_key,confirmHash:challenge.p_confirm,noticeVersion,businessName:'Fixture A',available:true}:null;break;
 case 'email_confirm':data=active&&challenge&&!confirmed&&!withdrawn&&a.p_confirm===challenge.p_confirm&&a.p_explicit===true;if(data)confirmed=true;break;
 case 'withdraw_descriptor':data=challenge&&a.p_digest===challenge.p_withdraw?{businessName:'Fixture A',channel:'email',noticeVersion,available:true}:null;break;
 case 'withdraw_consent':data=challenge&&a.p_digest===challenge.p_withdraw&&!withdrawn;if(data)withdrawn=true;break;
 default:throw Error('unexpected RPC '+n);
 }return {data,error:null}};
const delivery={mode:'pilot',ready:true,send:async x=>{delivered.push(x);return {status:'provider-accepted'}}};
const config={enabled:true,invitationSecret,delivery};
const make=(o={})=>{const runtime=createHostedCampaignManualRuntime({brand,scopeId,rpc,getUser:async t=>t===jwt?{data:{user:{id:owner,role:'authenticated',is_anonymous:false}},error:null}:{error:'fixture'},recipientEnabled:true,recipientRouteVerified:true,manualEnabled:false,recipientIntakeVerified:false,manualConfig:{secret,withdrawalSecret,noticeVersion},emailConfig:config,...o});const bridge=createCommunicationsEdgeBridge({brand,handle:runtime,enabled:true});return createCommunicationsSiteProxy({brand,enabled:true,fetchImpl:async(url,init)=>{assert.equal(url,market.edge);return bridge(new Request(url,init))}})};
const h=make(),closed=make({emailConfig:undefined}),unverified=make({recipientRouteVerified:false}),sameSecret=make({emailConfig:{...config,invitationSecret:secret}});
const post=async(path,body,handler=h,from=origin,auth='Bearer '+jwt)=>{const r=await handler(new Request(origin+path,{method:'POST',headers:{origin:from,authorization:auth,'content-type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()}};
const issue=(handler=h,extra={})=>post('/api/communications/manual',{operation:'invite',scopeId,contactId:contact,language:'fr',...extra},handler);
const rec=(body,handler=h)=>post('/consentement/action',body,handler);
const nativeFetch=globalThis.fetch;globalThis.fetch=async()=>{throw Error('external network forbidden')};
try{
 for(const [label,handler] of [['disabled',closed],['unverified',unverified],['secret reuse',sameSecret]]){const before=calls;ok((await issue(handler)).status===503&&calls===before,label+' invitation denied before RPC')}
 for(const lang of ['fr','en','ar']){const r=await h(new Request(origin+'/consentement?lang='+lang));const html=await r.text();ok(r.status===200&&html.includes('id="email-request"')&&html.includes('id="code-entry"')&&html.includes('lang="'+lang+'"'),lang+' recipient assets');}
 const closedPage=await closed(new Request(origin+'/consentement'));const html=await closedPage.text();ok(!html.includes('id="email-request"')&&html.includes('id="code-entry"'),'withdrawal code entry survives intake closure');
 ok((await post('/api/communications/manual',{operation:'inspect',scopeId,draftId:contact,revision:1,language:'fr'})).status===503,'manual marketing remains closed');
 ok((await issue(h,{email})).status===400,'browser cannot set recipient coordinate');
 ok((await post('/api/communications/manual',{operation:'invite',scopeId,contactId:contact,language:'fr'},h,'https://example.invalid')).status===403,'foreign origin denied');
 const issued=await issue();const value=issued.data?.data?.url?.split('#invite.')[1];ok(issued.status===200&&/^[A-Za-z0-9_-]{43}$/.test(value??'')&&issued.data.data.sent===false,'invite no send');
 ok(delivered.length===0&&challenge===null&&!confirmed,'no evidence on issue');
 const ask=(address=email,handler=h)=>rec({operation:'request-email',invitation:value,email:address,language:'fr'},handler);
 ok((await ask(email,closed)).status===503,'request closed');
 ok((await ask('wrong@example.invalid')).status===200&&delivered.length===0,'wrong address neutral');
 ok((await ask()).status===200&&delivered.length===1&&challenge!==null&&!confirmed,'one simulated verification');
 ok((await ask()).status===200&&delivered.length===1,'invite replay denied');
 const {confirmationToken,withdrawalToken}=delivered[0];ok(confirmationToken!==withdrawalToken,'separate secrets');
 let r=await rec({operation:'inspect',action:'confirm',value:confirmationToken});ok(r.status===200&&r.data.businessName==='Fixture A'&&!confirmed,'inspect does not grant consent');
 const receipt=r.data.receipt;
 ok((await rec({operation:'apply',action:'confirm',value:confirmationToken,explicit:false,receipt})).status===400&&!confirmed,'explicit confirmation required');
 ok((await rec({operation:'apply',action:'confirm',value:confirmationToken,explicit:true,receipt:'0'.repeat(64)})).status===400&&!confirmed,'invalid receipt');
 ok((await rec({operation:'apply',action:'confirm',value:confirmationToken,explicit:true,receipt})).data.status==='confirmed'&&confirmed,'confirmation through composition');
 active=false;
 ok((await issue()).status===403,'suspended professional denied');
 r=await rec({operation:'inspect',action:'withdraw',value:withdrawalToken},closed);ok(r.status===200&&!withdrawn,'withdraw inspect after suspension and provider off');
 ok((await rec({operation:'apply',action:'withdraw',value:withdrawalToken,explicit:true,receipt:r.data.receipt},closed)).data.status==='withdrawn'&&withdrawn,'withdraw through independent route');
 ok(delivered.length===1,'no commercial delivery');
 const entry=readFileSync(new URL('../supabase/functions/dalil-business-communications-links/index.ts',import.meta.url),'utf8');
 ok(entry.includes('const mode=selectDalilPilotMode(flag);')&&entry.includes('if(mode.email)')&&entry.includes('campaignsEnabled:false,recipientEnabled:true,manualEnabled:false,recipientRouteVerified:true,recipientIntakeVerified:false'),'dedicated pilot mode and forced commercial holds; startup matrix in separate test');
 console.log(count+' Dalil email HTTP composition assertions passed (Auth/RPC/provider simulated; no network)');
}finally{globalThis.fetch=nativeFetch;}
