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
