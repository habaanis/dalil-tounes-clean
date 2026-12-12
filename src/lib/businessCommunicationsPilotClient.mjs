// Candidate same-brand HTTP transport. No credentials in configuration, no automatic sends.
const origins={'Dalil Tounes':['https://dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com'],'Lienora France':['https://lienora.fr','https://app.lienora.fr']};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fields={
 campaigns:{list:['operation','scopeId'],create:['operation','scopeId','targetId','label'],revoke:['operation','scopeId','code']},
 reminders:{status:['operation','scopeId','endpoint','p256dh','auth'],set:['operation','scopeId','endpoint','p256dh','auth','enabled','noticeVersion']},
 results:{read:['operation','scopeId']},
 manual:{invite:['operation','scopeId','contactId','language'],inspect:['operation','scopeId','draftId','revision','language'],open:['operation','scopeId','draftId','revision','language','receipt','explicit']}
};
export function createCommunicationsPilotClient({brand,scopeId,ownerId,apiOrigin,browserOrigin,getClient,enabled=false,allowLoopback=false,fetchImpl=globalThis.fetch}){
 if(!Object.hasOwn(origins,brand)||!uuid(scopeId)||!uuid(ownerId)||typeof getClient!=='function'||typeof fetchImpl!=='function')throw Error('invalid-context');
 const allowed=value=>{
  try{const u=new URL(value);return u.origin===value&&(origins[brand].includes(value)||allowLoopback===true&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));}catch{return false;}
 };
 if(!allowed(apiOrigin)||!allowed(browserOrigin)||apiOrigin!==browserOrigin)throw Error('invalid-origin');
 function command(kind){return async request=>{
  if(enabled!==true||!request||typeof request!=='object'||Array.isArray(request)||request.scopeId!==scopeId||!Object.hasOwn(fields[kind],request.operation))throw Error('unavailable');
  const expected=fields[kind][request.operation];
  if(Object.keys(request).length!==expected.length||expected.some(k=>!Object.hasOwn(request,k)))throw Error('invalid-request');
  const body=JSON.stringify(request);if(new TextEncoder().encode(body).length>8192)throw Error('invalid-request');
  const client=await getClient(),session=await client.auth.getSession(),token=session.data?.session?.access_token;
  if(session.error||typeof token!=='string'||token.length>10000||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))throw Error('unauthorized');
  const verified=await client.auth.getUser(token),user=verified.data?.user;
  if(verified.error||user?.id!==ownerId||user.is_anonymous!==false||user.role!=='authenticated')throw Error('unauthorized');
  const response=await fetchImpl(apiOrigin+'/api/communications/'+kind,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
  if(!response.ok||response.redirected||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw Error('unavailable');
  const value=await response.json();
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||!Object.hasOwn(value,'data'))throw Error('unconfirmed');
  return value.data;
 };}
 const manual=command('manual');
 const prepareManual=request=>{if(!request||typeof request!=='object'||Array.isArray(request)||Object.hasOwn(request,'scopeId'))return Promise.reject(Error('invalid-request'));return manual({...request,scopeId});};
 const issueEmailInvitation=async request=>{
  if(brand!=='Dalil Tounes'||!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).length!==2||!uuid(request.contactId)||!['fr','en','ar'].includes(request.language))throw Error('invalid-request');
  const r=await manual({operation:'invite',scopeId,contactId:request.contactId,language:request.language});
  const base='https://dalil-tounes.com/consentement?lang='+request.language+'#invite.';
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==4||r.status!=='invitation-ready'||r.sent!==false||r.deliveryVerified!==false||typeof r.url!=='string'||!r.url.startsWith(base)||!/^[A-Za-z0-9_-]{43}$/.test(r.url.slice(base.length)))throw Error('unconfirmed');
  return Object.freeze({status:'invitation-ready',url:r.url,sent:false,deliveryVerified:false});
 };
 return Object.freeze({campaignCommand:command('campaigns'),reminderCommand:command('reminders'),orderResultsCommand:command('results'),prepareManual,issueEmailInvitation});
}
