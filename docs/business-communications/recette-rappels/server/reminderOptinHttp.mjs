// Private HTTP candidate. Only a configured isolated environment may enable it.
// Reuses the bounded body parser from the existing Agenda gateway; no logging of JWT or device keys.
import {smallBody} from '../../../business-agenda/pilot-gateway-handler.mjs';
function allowedOrigin(v,loopback){
 if(typeof v!=='string')return false;
 try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||(loopback===true&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)));}catch{return false;}
}
export function createReminderOptinHttp({enabled,origins,manage,allowLoopback=false}){
 if(!Array.isArray(origins)||origins.length===0||origins.some(x=>!allowedOrigin(x,allowLoopback))||typeof manage!=='function')throw Error('invalid-context');
 const trusted=new Set(origins);
 return async req=>{
  const origin=req.headers.get('origin')??'';
  const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  if(trusted.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'});
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
  if(!trusted.has(origin))return reply(403,{error:'unavailable'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'invalid'});
  if(enabled!==true)return reply(503,{error:'unavailable'});
  if(new URL(req.url).search)return reply(400,{error:'invalid'});
  const authorization=req.headers.get('authorization')??'';
  if(authorization.length>10000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return reply(401,{error:'unauthorized'});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'invalid'});
  let input;
  try{input=await smallBody(req);}catch{return reply(400,{error:'invalid'});}
  try{
   const result=await manage(input,{authorization,origin});
   if(!result||!['ready','saved'].includes(result.status)||Object.keys(result).length!==2||typeof result.enabled!=='boolean')return reply(403,{error:'unavailable'});
   return reply(200,{data:{status:result.status,enabled:result.enabled}});
  }catch{return reply(503,{error:'unavailable'});}
 };
}
