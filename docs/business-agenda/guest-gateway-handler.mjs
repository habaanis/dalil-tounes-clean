// An invitation is an unguessable, revocable one-booking capability, not a user account.
import {pilotTokenHash,smallBody,validatePilotInput} from './pilot-gateway-handler.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^[0-9a-f]{64}$/;
const keys={read:['op','id','token'],slots:['op','id','token','date'],create:['op','id','token','startAt','urgent','name','phone','subject','acknowledged'],action:['op','id','token','action']};
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function validGuestInput(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||!Object.hasOwn(keys,b.op)||Object.keys(b).length!==keys[b.op].length||!keys[b.op].every(k=>Object.hasOwn(b,k)))return false;
 if(typeof b.id!=='string'||!uuid.test(b.id)||typeof b.token!=='string'||!token.test(b.token))return false;
 if(b.op==='slots')return validatePilotInput({op:'slots',date:b.date});
 if(b.op==='create')return validatePilotInput({op:'create',id:b.id,token:b.token,startAt:b.startAt,urgent:b.urgent})&&validText(b.name,100)&&validText(b.subject,120)&&typeof b.phone==='string'&&/^[+]?[0-9]{8,15}$/.test(b.phone)&&b.phone!=='00000000'&&b.acknowledged===true;
 if(b.op==='action')return ['confirm','cancel'].includes(b.action);
 return true;
}
export function createAgendaGuestHandler({enabled,origin,dispatch}){
 return async req=>{
 const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(req.headers.get('origin')!==origin)return reply(403,{error:'unavailable'});
 Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'invalid'});
 if(!enabled)return reply(503,{error:'unavailable'});
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'invalid'});
 let input;
 try{input=await smallBody(req);}catch{return reply(400,{error:'invalid'});}
 if(!validGuestInput(input))return reply(400,{error:'invalid'});
 const {token,...rest}=input;
 try{
  const {data,error}=await dispatch({...rest,id:rest.id.toLowerCase(),hash:await pilotTokenHash(token)});
  if(error){const c=error.code;return reply(c==='42501'?403:c==='23505'||c==='23P01'?409:typeof c==='string'&&c.startsWith('22')?400:503,{error:c==='23505'||c==='23P01'?'conflict':typeof c==='string'&&c.startsWith('22')?'invalid':'unavailable'});}
  return reply(200,{data});
 }catch{return reply(503,{error:'unavailable'});}
 };
}
