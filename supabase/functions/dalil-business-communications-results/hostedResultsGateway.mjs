// Authenticated aggregate-only route. No individual customer data, no send, no registrar credential.
import {createProfessionalSessionGate} from './professionalSessionGate.mjs';
import {createOrderResults} from './orderResults.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const prefixes={'Dalil Tounes':'dalil','Lienora France':'lienora'};
async function body(req){
 const max=1024,h=req.headers.get('content-length');
 if(h!==null&&(!/^\d+$/.test(h)||Number(h)>max)||!req.body)throw Error('size');
 const reader=req.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('size');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(n);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function createHostedResultsGateway({brand,scopeId,issuer,origins,getUser,rpc,enabled=false,clock}){
 if(!Object.hasOwn(prefixes,brand)||!uuid(scopeId)||!Array.isArray(origins)||!origins.length||origins.some(x=>{try{return new URL(x).origin!==x||new URL(x).protocol!=='https:';}catch{return true;}})||typeof rpc!=='function')throw Error('invalid-context');
 const prefix=prefixes[brand],trusted=new Set(origins);
 const call=async(name,args)=>{const r=await rpc(prefix+'_communications_'+name,args);if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('rpc-unavailable');return r.data;};
 const gate=createProfessionalSessionGate({brand,issuer,getUser,clock,
  readSession:async({sessionId,userId})=>await call('reminder_session',{p_scope:scopeId,p_owner:userId,p_session:sessionId})===true?{id:sessionId,userId,active:true}:null,
  readAccess:async({ownerId,scopeId:requested})=>requested===scopeId&&await call('reminder_access',{p_scope:scopeId,p_owner:ownerId})===true?{brand,scopeId,ownerId,enabled:true,connectEnabled:true}:null});
 const args=c=>({p_scope:scopeId,p_owner:c.ownerId,p_session:c.sessionId});
 return async req=>{
  const origin=req.headers.get('origin')??'',headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
  if(!trusted.has(origin))return reply(403,{error:'unavailable'});
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST'||new URL(req.url).search)return reply(405,{error:'invalid'});
  if(enabled!==true)return reply(503,{error:'unavailable'});
  const authorization=req.headers.get('authorization')??'';
  if(authorization.length>10000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return reply(401,{error:'unauthorized'});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'invalid'});
  let input;try{input=await body(req);}catch{return reply(400,{error:'invalid'});}
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||input.operation!=='read'||input.scopeId!==scopeId)return reply(400,{error:'invalid'});
  try{
   const c=await gate({authorization,scopeId});if(!c)return reply(403,{error:'unavailable'});
   const read=createOrderResults({brand,verifySession:async i=>i.authorization===authorization&&i.scopeId===scopeId?c:null,allowRequest:async()=>await call('reminder_rate',args(c))===true,
    repository:{read:async ctx=>{
     const v=await call('boutique_results',args(ctx));
     if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='completedOrders,orders,quotes')throw Error('unconfirmed');
     return v;
    }}});
   const data=await read(input,{authorization,origin});
   return data?.status==='ready'?reply(200,{data}):reply(403,{error:'unavailable'});
  }catch{return reply(503,{error:'unavailable'});}
 };
}
