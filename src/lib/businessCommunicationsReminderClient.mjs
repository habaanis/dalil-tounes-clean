// Read and verify an existing subscription only. Never subscribe, request permission, or send.
const validScope=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160;
function subscription(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||typeof v.endpoint!=='string'||v.endpoint.length>=1600||!/^https:\/\//.test(v.endpoint)||!(/^[A-Za-z0-9_-]{87}$/.test(v.p256dh||''))||!(/^[A-Za-z0-9_-]{22}$/.test(v.auth||'')))throw Error('invalid-subscription');
 return {endpoint:v.endpoint,p256dh:v.p256dh,auth:v.auth};
}
const same=(a,b)=>a.endpoint===b.endpoint&&a.p256dh===b.p256dh&&a.auth===b.auth;
function checked(r,status){
 if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==2||r.status!==status||typeof r.enabled!=='boolean')throw Error('unconfirmed');
 return r.enabled;
}
export async function readReminderPermission({scopeId,command,readSubscription}){
 if(!validScope(scopeId)||typeof command!=='function'||typeof readSubscription!=='function')throw Error('unavailable');
 const raw=await readSubscription();
 if(raw===null)return null;
 const sub=subscription(raw);
 const enabled=checked(await command({operation:'status',scopeId,...sub}),'ready');
 const fresh=await readSubscription();
 if(fresh===null||!same(sub,subscription(fresh)))throw Error('subscription-changed');
 return enabled;
}
export async function saveReminderPermission({scopeId,command,readSubscription,enabled}){
 if(!validScope(scopeId)||typeof command!=='function'||typeof readSubscription!=='function'||typeof enabled!=='boolean')throw Error('unavailable');
 const sub=subscription(await readSubscription());
 const response=await command({operation:'set',scopeId,...sub,enabled,noticeVersion:'communications-reminders-v1'});
 if(checked(response,'saved')!==enabled)throw Error('unconfirmed');
 const fresh=await readSubscription();
 if(fresh===null||!same(sub,subscription(fresh)))throw Error('subscription-changed');
 if(checked(await command({operation:'status',scopeId,...sub}),'ready')!==enabled)throw Error('unconfirmed');
 const final=await readSubscription();
 if(final===null||!same(sub,subscription(final)))throw Error('subscription-changed');
 return enabled;
}

 // The real browser reader is used only when a verified gateway is supplied.
 // It never asks for permission, registers a service worker, creates or removes a subscription.
export async function readExistingReminderSubscription(env=globalThis){
 if(env.isSecureContext!==true||env.Notification?.permission!=='granted'||typeof env.navigator?.serviceWorker?.getRegistration!=='function'||typeof env.location?.href!=='string')return null;
 const reg=await env.navigator.serviceWorker.getRegistration();
 if(!reg?.active||typeof reg.pushManager?.getSubscription!=='function'||typeof reg.scope!=='string')return null;
 const here=new URL(env.location.href),scope=new URL(reg.scope);
 if(scope.origin!==here.origin||!here.pathname.startsWith(scope.pathname))return null;
 const sub=await reg.pushManager.getSubscription();
 if(!sub||typeof sub.toJSON!=='function')return null;
 const data=sub.toJSON();
 return subscription({endpoint:data.endpoint,p256dh:data.keys?.p256dh,auth:data.keys?.auth});
}
const functions={'Dalil Tounes':'dalil-business-communications-reminders','Lienora France':'lienora-business-communications-reminders'};
export function createReminderPermissionCommand({brand,scopeId,ownerId,getClient,enabled=false}){
 if(!Object.hasOwn(functions,brand)||!validScope(scopeId)||!validScope(ownerId)||typeof getClient!=='function')throw Error('invalid-context');
 return async request=>{
  if(enabled!==true||request?.scopeId!==scopeId||!['status','set'].includes(request.operation))throw Error('unavailable');
  const client=await getClient(),session=await client.auth.getSession(),token=session.data?.session?.access_token;
  if(session.error||typeof token!=='string'||!token)throw Error('unauthorized');
  const verified=await client.auth.getUser(token),user=verified.data?.user;
  if(verified.error||user?.id!==ownerId||user.is_anonymous!==false)throw Error('unauthorized');
  const result=await client.functions.invoke(functions[brand],{body:request,headers:{Authorization:'Bearer '+token}});
  if(result.error||!result.data||!Object.hasOwn(result.data,'data'))throw Error('unavailable');
  return result.data.data;
 };
}
