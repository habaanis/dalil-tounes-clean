import {endpointAllowed} from './push-worker.mjs';
// Closed pilot gateway: no public customer, real contact data, payment or sending.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[0-9a-f]{64}$/;
const time=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const keys={
 status:['op'],settings:['op'],configure:['op','enabled','duration','week'],slots:['op','date'],list:['op'],
 create:['op','id','startAt','urgent','token'],owner_action:['op','id','action'],
 customer_read:['op','id','token'],customer_action:['op','id','token','action'],
 owner_notices:['op'],customer_notices:['op','id','token'],
 guest_invite:['op','id','token'],guest_invites:['op'],guest_revoke:['op','id'],
 push_config:['op'],push_status:['op','endpoint'],push_unsubscribe:['op','endpoint'],push_subscribe:['op','endpoint','p256dh','auth']
};
function validDay(d){
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!=='breakFrom,breakTo,from,open,to'||typeof d.open!=='boolean')return false;
 if(!time.test(d.from)||!time.test(d.to)||d.from>=d.to)return false;
 return d.breakFrom===''&&d.breakTo===''||time.test(d.breakFrom)&&time.test(d.breakTo)&&d.from<=d.breakFrom&&d.breakFrom<d.breakTo&&d.breakTo<=d.to;
}
function dateOnly(v){
 return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
}
export function validatePilotInput(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.op!=='string'||!Object.hasOwn(keys,body.op))return false;
 const allowed=keys[body.op];
 if(Object.keys(body).length!==allowed.length||!allowed.every(k=>Object.hasOwn(body,k)))return false;
 if(allowed.includes('id')&&(typeof body.id!=='string'||!uuid.test(body.id)))return false;
 if(allowed.includes('token')&&(typeof body.token!=='string'||!tokenPattern.test(body.token)))return false;
 if(allowed.includes('endpoint')&&(!endpointAllowed(body.endpoint)||!/^https:\/\/[^/]+\/[^\s#]+$/.test(body.endpoint)))return false;
 if(body.op==='push_subscribe')return typeof body.p256dh==='string'&&/^[A-Za-z0-9_-]{87}$/.test(body.p256dh)&&typeof body.auth==='string'&&/^[A-Za-z0-9_-]{22}$/.test(body.auth);
 if(body.op==='configure')return typeof body.enabled==='boolean'&&[30,60,90,120].includes(body.duration)&&Array.isArray(body.week)&&body.week.length===7&&body.week.every(validDay);
 if(body.op==='slots')return dateOnly(body.date);
 if(body.op==='create')return typeof body.urgent==='boolean'&&typeof body.startAt==='string'&&body.startAt.length<=35&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(body.startAt)&&Number.isFinite(Date.parse(body.startAt));
 if(body.op==='owner_action')return ['accept','refuse','cancel','complete'].includes(body.action);
 if(body.op==='customer_action')return ['confirm','cancel'].includes(body.action);
 return true;
}
export async function pilotTokenHash(token){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function smallBody(req){
 const max=8192, header=req.headers.get('content-length');
 if(header!==null&&(!/^\d+$/.test(header)||Number(header)>max))throw Error('size');
 if(!req.body)throw Error('body');
 const reader=req.body.getReader(), chunks=[];
 let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('size');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function createAgendaPilotHandler({enabled,origins,verifyUser,dispatch}){
 const trusted=new Set(origins);
 return async req=>{
   const origin=req.headers.get('origin')??'';
   const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin','X-Content-Type-Options':'nosniff'};
   if(trusted.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'});
   const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
   if(!trusted.has(origin))return reply(403,{error:'unavailable'});
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(req.method!=='POST')return reply(405,{error:'invalid'});
   if(!enabled)return reply(503,{error:'unavailable'});
   const auth=req.headers.get('authorization')??'';
   if(!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(auth))return reply(401,{error:'unauthorized'});
   if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'invalid'});
   let actor;
   try{actor=await verifyUser(auth.slice(7));}catch{return reply(401,{error:'unauthorized'});}
   if(!actor||!uuid.test(actor.id)||actor.is_anonymous===true)return reply(401,{error:'unauthorized'});
   let input;
   try{input=await smallBody(req);}catch{return reply(400,{error:'invalid'});}
   if(!validatePilotInput(input))return reply(400,{error:'invalid'});
   // Hash the capability here, not in the browser or logs. Never pass the clear token to SQL.
   if(Object.hasOwn(input,'token')){const {token,...rest}=input;input={...rest,hash:await pilotTokenHash(token)};}
   try{
     const {data,error}=await dispatch(actor.id,input);
     if(error){const code=error.code;return reply(code==='42501'?403:code==='23P01'||code==='23505'?409:typeof code==='string'&&code.startsWith('22')?400:503,{error:code==='23P01'||code==='23505'?'conflict':code==='42501'?'unavailable':typeof code==='string'&&code.startsWith('22')?'invalid':'unavailable'});}
     return reply(200,{data});
   }catch{return reply(503,{error:'unavailable'});}
 };
}
