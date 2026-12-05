// Hosting adapter shared by the Supabase Edge entry and the disposable HTTP tests.
// The actual actor is verified by handlePilotAction, never supplied by a browser.
// No business data or credentials are logged. Deny by default.
import {handlePilotAction} from './opportunites-commerciales-gateway.mjs';
const MAX_BYTES=16384;
const allowedHeaders=new Set(['authorization','apikey','content-type','x-client-info','x-application-name','x-supabase-api-version']);
const encoder=new TextEncoder();
const safeOrigin=value=>{
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password;}catch{return false;}
};
export function createOpportunityHttpHandler({enabled=false,origins=[],auth,db}={}){
 const trusted=new Set(origins.filter(safeOrigin));
 return async req=>{
  const origin=req.headers.get('origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  if(origin&&trusted.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const reply=(status,code,data)=>new Response(JSON.stringify(data===undefined?{code}:{code,data}),{status,headers});
  // No wildcard, no implicit preview wildcard and no untrusted origin.
  if(!origin||!trusted.has(origin))return reply(403,'origin_forbidden');
  if(req.method==='OPTIONS'){
   const method=req.headers.get('access-control-request-method');
   const fields=(req.headers.get('access-control-request-headers')||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
   if(method!=='POST'||fields.some(x=>!allowedHeaders.has(x)))return reply(403,'origin_forbidden');
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':[...allowedHeaders].join(', '),'Access-Control-Max-Age':'600'}});
  }
  if(req.method!=='POST')return reply(405,'method_not_allowed');
  if(enabled!==true||!auth||!db)return reply(503,'pilot_disabled');
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(415,'invalid_input');
  const length=req.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))return reply(413,'body_too_large');
  if(!req.body)return reply(400,'invalid_input');
  let body;
  try{
   const reader=req.body.getReader(),chunks=[];let total=0;
   for(;;){
    const {value,done}=await reader.read();if(done)break;
    total+=value.byteLength;
    if(total>MAX_BYTES){await reader.cancel();return reply(413,'body_too_large');}
    chunks.push(value);
   }
   const bytes=new Uint8Array(total);let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(encoder.encode(JSON.stringify(body)).byteLength>MAX_BYTES)return reply(413,'body_too_large');
  }catch{return reply(400,'invalid_input');}
  const result=await handlePilotAction({auth,db},req.headers.get('authorization'),body);
  return reply(result.status,result.body.code,result.body.data);
 };
}
