// Client for the local Auth/REST recipe only. No service key or persistent token.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=s=>typeof s==='string'&&uuid.test(s);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const jwt=s=>typeof s==='string'&&s.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s);
export function createSupabaseDraftRecipeClient({origin,getSession,scope,fetcher=globalThis.fetch}){
 if(!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)||typeof getSession!=='function'||typeof fetcher!=='function'||!['fr','tn'].includes(scope?.brand)||!id(scope?.ownerId)||!(scope.brand==='fr'?id(scope.profileId):typeof scope.profileId==='string'&&/^[a-zA-Z0-9._:-]{1,180}$/.test(scope.profileId)))throw Error('Local recipe configuration required');
 const expected=Object.freeze({brand:scope.brand,ownerId:scope.ownerId,profileId:scope.profileId});const currency=scope.brand==='fr'?'EUR':'TND';
 const same=s=>s?.brand===expected.brand&&s?.ownerId===expected.ownerId&&s?.profileId===expected.profileId;
 const fail=()=>{throw Error('UNCONFIRMED_RESPONSE')};
 const draft=d=>obj(d)&&same(d)&&id(d.id)&&id(d.contactId)&&(d.sourceRequestId===null||id(d.sourceRequestId))&&d.currency===currency&&d.status==='draft'&&d.environment==='simulation'&&d.canIssue===false&&d.canTransmit===false&&Number.isInteger(d.revision)&&d.revision>=1&&typeof d.title==='string'&&Number.isSafeInteger(d.expiresAt)&&Array.isArray(d.lines)&&typeof d.discountPercent==='string'&&Number.isSafeInteger(d.amounts?.netMinor)&&d.amounts.netMinor>=0;
 async function call(action,input){
  const token=await getSession();if(!jwt(token))throw Error('SESSION_REQUIRED');
  const res=await fetcher(origin+'/api/recette/devis',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({profileId:expected.profileId,action,input}),cache:'no-store',credentials:'omit',redirect:'error'});
  let body;try{body=await res.json();}catch{fail();}
  if(await getSession()!==token)throw Error('SESSION_CHANGED');
  if(!res.ok||body?.ok!==true)throw Error(typeof body?.error==='string'&&/^[A-Z_]{1,40}$/.test(body.error)?body.error:'UNCONFIRMED_RESPONSE');
  if(body.environment!=='simulation'||!same(body.scope)||body.action!==action)fail();
  const data=body.result;
  if(action==='sources'){
   if(!obj(data)||data.currency!==currency||!Array.isArray(data.contacts)||!Array.isArray(data.requests)||data.contacts.some(c=>!id(c.id)||typeof c.label!=='string'||typeof c.company!=='string')||data.requests.some(r=>!id(r.id)||r.currency!==currency||typeof r.title!=='string'||typeof r.quantity!=='string')||![true,false,null].includes(data.complete))fail();
   return {...data,scope:expected};
  }
  if(['history','list'].includes(action)){
   if(!Array.isArray(data)||data.some(d=>!draft(d)||(action==='history'?d.id!==input.draftId:d.contactId!==input.contactId)))fail();
  }else if(!draft(data)||(action==='read'||action==='edit')&&data.id!==input.draftId||action==='create'&&(data.contactId!==input.selection.contactId||data.sourceRequestId!==input.selection.requestId))fail();
  return data;
 }
 return Object.freeze({newOperationId:()=>globalThis.crypto.randomUUID(),sources:()=>call('sources',{}),create:p=>call('create',p),edit:p=>call('edit',p),read:draftId=>call('read',{draftId}),history:draftId=>call('history',{draftId}),list:contactId=>call('list',{contactId})});
}
