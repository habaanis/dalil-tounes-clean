// Isolated recipe only. Reuses the verified draft gateway. No delivery, signing or fiscal API.
import {planId,planRevision,validDeposits,calculateAllocation,validatePlan} from './billing-plan-contract.mjs';
import { createSupabaseDraftRecipeGateway } from './supabase-draft-gateway.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=v=>typeof v==='string'&&uuid.test(v);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,ks)=>obj(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const secret=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const tokenFormat=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const codeFormat=v=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v);
const revision=v=>Number.isSafeInteger(v)&&v>=1&&v<=1000;
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code});};
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
async function body(req){
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||(req.headers.get('content-encoding')&&!/^identity$/i.test(req.headers.get('content-encoding'))))fail(415,'INVALID_MEDIA');
 const size=req.headers.get('content-length');if(size&&(!/^\d+$/.test(size)||Number(size)>4096))fail(413,'TOO_LARGE');
 const r=req.body?.getReader();if(!r)fail(400,'INVALID_REQUEST');let total=0;const chunks=[];
 try{while(true){const {value,done}=await r.read();if(done)break;total+=value.length;if(total>4096){await r.cancel();fail(413,'TOO_LARGE');}chunks.push(value);}}finally{r.releaseLock();}
 const data=new Uint8Array(total);let off=0;for(const c of chunks){data.set(c,off);off+=c.length;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{fail(400,'INVALID_REQUEST');}
}
const proof=async(token,code)=>({tokenHash:await hash('billing-recipe-token:'+token),proofHash:await hash('billing-recipe-proof:'+token+':'+code)});
const summaryKeys=['shareId','revision','status','expiresAt','sharedAt','responseAt','environment','canIssue','canTransmit'];
const viewKeys=['title','lines','discountPercent','amounts','currency','revision','status','expiresAt','responseAt','environment','canIssue','canTransmit'];
const safe=x=>x.environment==='simulation'&&x.canIssue===false&&x.canTransmit===false&&revision(x.revision)&&Number.isSafeInteger(x.expiresAt);
function validateSummary(x){return exact(x,summaryKeys)&&safe(x)&&id(x.shareId)&&['prepared','shared','accepted','refused','revoked','superseded','expired'].includes(x.status);}
function validateView(x,currency){return exact(x,viewKeys)&&safe(x)&&x.currency===currency&&['shared','accepted','refused'].includes(x.status)&&typeof x.title==='string'&&x.title.length<=180&&typeof x.discountPercent==='string'&&Array.isArray(x.lines)&&x.lines.length<=100&&x.lines.every(l=>exact(l,['description','quantity','unitPrice'])&&typeof l.description==='string'&&typeof l.quantity==='string'&&typeof l.unitPrice==='string')&&exact(x.amounts,['lines','subtotalMinor','discountMinor','netMinor'])&&['subtotalMinor','discountMinor','netMinor'].every(k=>Number.isSafeInteger(x.amounts[k])&&x.amounts[k]>=0)&&Array.isArray(x.amounts.lines)&&x.amounts.lines.every(l=>exact(l,['description','quantity','unitPriceMinor','grossMinor'])&&typeof l.description==='string'&&typeof l.quantity==='string'&&Number.isSafeInteger(l.unitPriceMinor)&&Number.isSafeInteger(l.grossMinor));}
const orderKeys=['orderId','quoteId','quoteRevision','ownerId','profileId','brand','currency','contactId','sourceRequestId','netMinor','acceptedAt','confirmedAt','status','environment','boutiqueOrderId','officialNumber','paymentStatus','canIssue','canTransmit'];
function validateOrder(x,draft){
 return exact(x,orderKeys)&&id(x.orderId)&&x.quoteId===draft.id&&x.quoteRevision===draft.revision&&x.ownerId===draft.ownerId&&x.profileId===draft.profileId&&x.brand===draft.brand&&x.currency===draft.currency&&id(x.contactId)&&x.contactId===draft.contactId&&(x.sourceRequestId===null||id(x.sourceRequestId))&&x.sourceRequestId===draft.sourceRequestId&&Number.isSafeInteger(x.netMinor)&&x.netMinor>=0&&x.netMinor===draft.amounts?.netMinor&&Number.isSafeInteger(x.acceptedAt)&&x.acceptedAt>0&&Number.isSafeInteger(x.confirmedAt)&&x.confirmedAt>=x.acceptedAt&&x.status==='confirmed_in_recipe'&&x.environment==='simulation'&&x.boutiqueOrderId===null&&x.officialNumber===null&&x.paymentStatus==='not_requested'&&x.canIssue===false&&x.canTransmit===false;
}
export function createSupabaseShareRecipeGateway(options={}){
 const {brand,localUrl,serviceKey,enabled=false,fetcher=globalThis.fetch,allowedOrigin}=options;
 // Constructor enforces loopback Supabase and separate keys, even when disabled.
 const draftGateway=createSupabaseDraftRecipeGateway(options);
 const prefix=brand==='fr'?'lienora':'dalil',currency=brand==='fr'?'EUR':'TND';
 async function rpc(kind,args){
  let response,data;try{response=await fetcher(localUrl+'/rest/v1/rpc/'+prefix+'_billing_'+(['order','invoice_plan'].includes(kind)?kind:'share_'+kind)+'_recipe',{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error'});data=await response.json();}catch{fail(503,'UNAVAILABLE');}
  if(!response.ok){const m={'42501':[403,'ACCESS_DENIED'],'22023':[422,'INVALID_REQUEST'],'23505':[409,'CONFLICT'],'P0002':[404,'UNAVAILABLE_LINK']};fail(...(m[data?.code]??[503,'UNAVAILABLE']));}
  return data;
 }
 async function verified(req,p){
  const authorization=req.headers.get('authorization')??'';
  const response=await draftGateway(new Request(localUrl+'/draft-recipe',{method:'POST',headers:{'Content-Type':'application/json',authorization},body:JSON.stringify({profileId:p.profileId,action:'read',input:{draftId:p.draftId}})}));
  const envelope=await response.json();if(!response.ok||envelope.ok!==true)fail(response.status===200?503:response.status,envelope.error??'UNAVAILABLE');
  // The same JWT has just been checked by Auth and the draft RPC checked its live session.
  let claims;try{const b=authorization.slice(7).split('.')[1];claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(b.length/4)*4,'=')),c=>c.charCodeAt(0))));}catch{fail(401,'SESSION_REQUIRED');}
  if(!id(claims?.session_id)||envelope.scope?.ownerId!==claims.sub||envelope.scope?.brand!==brand||envelope.scope?.profileId!==p.profileId||envelope.result?.id!==p.draftId)fail(503,'UNAVAILABLE');
  return {actor:claims.sub,session:claims.session_id,draft:envelope.result};
 }
 return async function handle(req){try{
  if(enabled!==true)fail(404,'NOT_FOUND');if(req.method!=='POST')fail(405,'METHOD_NOT_ALLOWED');
  const origin=req.headers.get('origin');if((origin&&origin!==allowedOrigin)||req.headers.get('sec-fetch-site')==='cross-site')fail(403,'ACCESS_DENIED');
  const p=await body(req);let result;
  if(p?.kind==='owner'&&['plan_status','save_plan'].includes(p.action)){
   const save=p.action==='save_plan';const keys=['kind','action','profileId','draftId',...(save?['orderId','expectedPlanRevision','operationId','depositsMinor','confirmed']:[])];
   if(!exact(p,keys)||!id(p.draftId)||(save&&(!planId(p.orderId)||!planId(p.operationId)||!planRevision(p.expectedPlanRevision)||p.expectedPlanRevision===1000||!validDeposits(p.depositsMinor)||p.confirmed!==true)))fail(400,'INVALID_REQUEST');
   const identity=await verified(req,p);const args={p_actor:identity.actor,p_session:identity.session,p_scope:p.profileId};
   const order=await rpc('order',{...args,p_action:'read',p_input:{draftId:p.draftId}});
   if(order===null)fail(409,'CONFLICT');if(!validateOrder(order,identity.draft))fail(503,'UNAVAILABLE');
   if(save){if(order.orderId!==p.orderId)fail(409,'CONFLICT');try{calculateAllocation(order.netMinor,p.depositsMinor);}catch{fail(422,'INVALID_REQUEST');}}
   const input={draftId:p.draftId,...(save?{orderId:p.orderId,expectedPlanRevision:p.expectedPlanRevision,operationId:p.operationId,depositsMinor:p.depositsMinor,confirmed:true}:{})};
   result=await rpc('invoice_plan',{...args,p_action:save?'save':'read',p_input:input});
   if(!(result===null&&!save)&&!validatePlan(result,order,save?p:undefined))fail(503,'UNAVAILABLE');
   const after=await verified(req,p);if(after.actor!==identity.actor||after.session!==identity.session||!validateOrder(order,after.draft))fail(403,'ACCESS_DENIED');
   return reply(200,{ok:true,environment:'simulation',result});
  }
  if(p?.kind==='owner'&&['convert_order','order_status'].includes(p.action)){
   const convert=p.action==='convert_order';const keys=['kind','action','profileId','draftId',...(convert?['expectedRevision','confirmed']:[])];
   if(!exact(p,keys)||!id(p.draftId)||(convert&&(!revision(p.expectedRevision)||p.confirmed!==true)))fail(400,'INVALID_REQUEST');
   const identity=await verified(req,p);
   if(convert&&identity.draft.revision!==p.expectedRevision)fail(409,'CONFLICT');
   const input={draftId:p.draftId,...(convert?{expectedRevision:p.expectedRevision,confirmed:true}:{})};
   result=await rpc('order',{p_actor:identity.actor,p_session:identity.session,p_scope:p.profileId,p_action:convert?'convert':'read',p_input:input});
   if(!(result===null&&!convert)&&!validateOrder(result,identity.draft))fail(503,'UNAVAILABLE');
   const after=await verified(req,p);
   if(after.actor!==identity.actor||after.session!==identity.session||after.draft.revision!==identity.draft.revision)fail(403,'ACCESS_DENIED');
   if(result!==null&&!validateOrder(result,after.draft))fail(503,'UNAVAILABLE');
   return reply(200,{ok:true,environment:'simulation',result});
  }
  if(p?.kind==='owner'){
   const keys=['kind','action','profileId','draftId'];
   if(p.action==='prepare')keys.push('expectedRevision');else if(p.action==='mark_shared')keys.push('shareId','confirmed');else if(p.action==='revoke')keys.push('shareId');else if(p.action!=='status')fail(400,'INVALID_REQUEST');
   if(!exact(p,keys)||!id(p.draftId)||(p.action==='prepare'&&!revision(p.expectedRevision))||(['mark_shared','revoke'].includes(p.action)&&!id(p.shareId))||(p.action==='mark_shared'&&p.confirmed!==true))fail(400,'INVALID_REQUEST');
   const identity=await verified(req,p);const input={draftId:p.draftId};let access;
   if(p.action==='prepare'){const token=secret(32),code=secret(12);access={token,code};Object.assign(input,{expectedRevision:p.expectedRevision,...await proof(token,code)});}
   if(p.shareId)input.shareId=p.shareId;
   result=await rpc('owner',{p_actor:identity.actor,p_session:identity.session,p_scope:p.profileId,p_action:p.action,p_input:input});
   if(p.action==='status'?(!Array.isArray(result)||result.length>100||!result.every(validateSummary)):(!validateSummary(result)||(p.action==='prepare'&&result.status!=='prepared')))fail(503,'UNAVAILABLE');
   // Recheck authentication before returning a capability or private status.
   const after=await verified(req,p);if(after.actor!==identity.actor||after.session!==identity.session)fail(403,'ACCESS_DENIED');
   return reply(200,{ok:true,environment:'simulation',result,...(access?{access}: {})});
  }
  if(p?.kind==='recipient'){
   const keys=['kind','action','token','code'];if(p.action==='respond')keys.push('revision','decision','confirmed');else if(p.action!=='view')fail(400,'INVALID_REQUEST');
   if(!exact(p,keys)||!tokenFormat(p.token)||!codeFormat(p.code))fail(404,'UNAVAILABLE_LINK');
   const input=await proof(p.token,p.code);
   if(p.action==='respond'){if(!revision(p.revision)||!['accepted','refused'].includes(p.decision)||p.confirmed!==true)fail(400,'INVALID_REQUEST');Object.assign(input,{revision:p.revision,decision:p.decision,confirmed:true});}
   result=await rpc('recipient',{p_action:p.action,p_input:input});
   if(!validateView(result,currency)||(p.action==='respond'&&(result.status!==p.decision||result.revision!==p.revision)))fail(503,'UNAVAILABLE');
   return reply(200,{ok:true,environment:'simulation',result});
  }
  fail(400,'INVALID_REQUEST');
 }catch(e){return reply(Number.isInteger(e?.status)&&e.status>=400&&e.status<=599?e.status:503,{ok:false,error:typeof e?.code==='string'&&/^[A-Z_]{1,40}$/.test(e.code)?e.code:'UNAVAILABLE'});}};
}
