// Recipe-only server adapter. Not a deployed Edge Function. No real key or URL is embedded.
// Local Supabase only; an explicitly approved separate hosted recipe adapter is a future step.
import { calculateQuoteLines } from './billing-draft.mjs';
const actions=new Set(['sources','create','edit','read','history','list']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==='string'&&uuid.test(v);
const validProfile=(brand,s)=>brand==='fr'?id(s):typeof s==='string'&&s.length>0&&s.length<=180&&/^[a-zA-Z0-9._:-]+$/.test(s);
const fail=(status,code)=>{throw Object.assign(Error(code),{status,code});};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
function parseToken(token){try{if(token.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;const p=token.split('.')[1];return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(p.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(p.length/4)*4,'=')),c=>c.charCodeAt(0))));}catch{return null;}}
function validate(action,p,currency){
 if(action==='sources'){if(!exact(p,[]))fail(400,'INVALID_REQUEST');return;}
 if(action==='create'){if(!exact(p,['selection','fields','operationId'])||!exact(p.selection,['contactId','requestId','confirmed'])||!id(p.selection.contactId)||!(p.selection.requestId===null||id(p.selection.requestId))||p.selection.confirmed!==true||!id(p.operationId))fail(400,'INVALID_REQUEST');}
 else if(action==='edit'){if(!exact(p,['draftId','expectedRevision','fields','operationId'])||!id(p.draftId)||!id(p.operationId)||!Number.isInteger(p.expectedRevision)||p.expectedRevision<1||p.expectedRevision>999)fail(400,'INVALID_REQUEST');}
 else if(action==='read'||action==='history'){if(!exact(p,['draftId'])||!id(p.draftId))fail(400,'INVALID_REQUEST');return;}
 else if(action==='list'){if(!exact(p,['contactId'])||!id(p.contactId))fail(400,'INVALID_REQUEST');return;}
 else fail(400,'INVALID_REQUEST');
 const f=p.fields;
 if(!exact(f,['title','expiresAt','lines','discountPercent'])||typeof f.title!=='string'||!f.title.trim()||f.title.length>180||/[\u0000-\u001f\u007f]/.test(f.title)||!Number.isSafeInteger(f.expiresAt)||typeof f.discountPercent!=='string'||!Array.isArray(f.lines)||f.lines.some(l=>!exact(l,['description','quantity','unitPrice'])||typeof l.description!=='string'||!l.description.trim()||l.description.length>180||/[\u0000-\u001f\u007f]/.test(l.description)||typeof l.quantity!=='string'||typeof l.unitPrice!=='string'))fail(400,'INVALID_REQUEST');
 try{calculateQuoteLines(f.lines,f.discountPercent,currency);}catch{fail(422,'INVALID_DRAFT');}
}
async function readBody(req){if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')fail(415,'UNSUPPORTED_MEDIA_TYPE');if(req.headers.get('content-encoding')&&!/^identity$/i.test(req.headers.get('content-encoding')))fail(415,'UNSUPPORTED_MEDIA_TYPE');const length=req.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>32768))fail(413,'BODY_TOO_LARGE');const reader=req.body?.getReader();if(!reader)fail(400,'INVALID_REQUEST');const parts=[];let total=0;try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>32768){await reader.cancel();fail(413,'BODY_TOO_LARGE');}parts.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(total);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail(400,'INVALID_REQUEST');}}
export function createSupabaseDraftRecipeGateway({brand,localUrl,anonKey,serviceKey,enabled=false,fetcher=globalThis.fetch,clock=()=>Date.now(),allowedOrigin}={}){
 if(!['fr','tn'].includes(brand)||typeof localUrl!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(localUrl)||typeof anonKey!=='string'||!anonKey||typeof serviceKey!=='string'||!serviceKey||anonKey===serviceKey||typeof fetcher!=='function')throw Error('Local recipe configuration required');
 const prefix=brand==='fr'?'lienora':'dalil',currency=brand==='fr'?'EUR':'TND';
 async function verify(token){
  // Decode only to obtain a session identifier; trust it only after Auth verifies the same token.
  const claims=parseToken(token);if(!claims||!id(claims.sub)||!id(claims.session_id)||!Number.isSafeInteger(claims.exp)||claims.exp<=clock()/1000||claims.is_anonymous!==false)fail(401,'SESSION_REQUIRED');
  let response;try{response=await fetcher(localUrl+'/auth/v1/user',{method:'GET',headers:{apikey:anonKey,Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});}catch{fail(503,'UNAVAILABLE');}
  if(!response.ok)fail(response.status>=500?503:401,response.status>=500?'UNAVAILABLE':'SESSION_REQUIRED');
  let user;try{user=await response.json();}catch{fail(503,'UNAVAILABLE');}
  if(user?.id!==claims.sub||user.is_anonymous!==false)fail(401,'SESSION_REQUIRED');
  return {actor:claims.sub,session:claims.session_id};
 }
 async function dispatch(identity,profileId,action,input){
  let response;try{response=await fetcher(localUrl+'/rest/v1/rpc/'+prefix+'_billing_draft_recipe',{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_actor:identity.actor,p_session:identity.session,p_scope:profileId,p_action:action,p_input:input}),cache:'no-store',redirect:'error'});}catch{fail(503,'UNAVAILABLE');}
  let data;try{data=await response.json();}catch{fail(503,'UNAVAILABLE');}
  if(!response.ok){const map={'42501':[403,'ACCESS_DENIED'],'22023':[422,'INVALID_DRAFT'],'23505':[409,'CONFLICT'],'P0002':[404,'NOT_FOUND']};fail(...(map[data?.code]??[503,'UNAVAILABLE']));}
  if(data===null||data===undefined)fail(503,'UNAVAILABLE');
  if(action==='sources'){if(!obj(data)||data.currency!==currency||!Array.isArray(data.contacts)||!Array.isArray(data.requests))fail(503,'UNCONFIRMED_RESPONSE');}
  else {const rows=['history','list'].includes(action)?data:[data];if(!Array.isArray(rows)||rows.some(d=>!obj(d)||d.brand!==brand||d.currency!==currency||d.ownerId!==identity.actor||d.profileId!==profileId||d.status!=='draft'||d.environment!=='simulation'||d.canIssue!==false||d.canTransmit!==false))fail(503,'UNCONFIRMED_RESPONSE');}
  return data;
 }
 return async function handle(req){try{
  if(enabled!==true)fail(404,'NOT_FOUND');if(req.method!=='POST')fail(405,'METHOD_NOT_ALLOWED');const origin=req.headers.get('origin');if(origin&&origin!==allowedOrigin)fail(403,'ACCESS_DENIED');if(req.headers.get('sec-fetch-site')==='cross-site')fail(403,'ACCESS_DENIED');const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.get('authorization')??'')?.[1];if(!token)fail(401,'SESSION_REQUIRED');const body=await readBody(req);if(!exact(body,['profileId','action','input'])||!validProfile(brand,body.profileId)||!actions.has(body.action))fail(400,'INVALID_REQUEST');validate(body.action,body.input,currency);const before=await verify(token);const result=await dispatch(before,body.profileId,body.action,body.input);const after=await verify(token);if(before.actor!==after.actor||before.session!==after.session)fail(403,'ACCESS_DENIED');return json(200,{ok:true,environment:'simulation',scope:{brand,ownerId:before.actor,profileId:body.profileId},action:body.action,result});
 }catch(e){return json(Number.isInteger(e?.status)?e.status:503,{ok:false,error:typeof e?.code==='string'&&/^[A-Z_]{1,40}$/.test(e.code)?e.code:'UNAVAILABLE'});}};
}
