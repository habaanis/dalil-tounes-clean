import {verifyApproval,parseInput,type Ports} from './essentialAdminPreflight.ts';
import {initialState,type State} from './essentialPublicationFlow.ts';
import {EssentialPostgresStore,type ServiceRpc} from './essentialPostgresStore.ts';
import {createPorts} from './essentialAdminHttp.ts';
export interface ReservePorts extends Ports { reserve(state:State):Promise<boolean>; }
export function reservationPorts(anon:string,service:string,airtable:string,f:typeof fetch=fetch):ReservePorts {
 const p=createPorts(anon,service,airtable,f);
 const rpc:ServiceRpc={async rpc(name,args){
  // Only reservation is reachable from this endpoint; no worker or outbox call.
  if(name!=='dalil_essential_reserve')throw Error('rpc_denied');
  const r=await f('https://kmvjegbtroksjqaqliyv.supabase.co/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(args),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok){
   let code='unknown';try{const body:unknown=await r.json();if(body&&typeof body==='object'&&'code' in body&&typeof body.code==='string'&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(body.code))code=body.code;}catch{/* status alone is sufficient */}
   console.warn('[essential-reserve-diag] rpc_http_failure',r.status,code);return {data:null,error:true};
  }return {data:await r.json(),error:null};
 }};
 const store=new EssentialPostgresStore(rpc);
 return {...p,reserve:s=>store.reserve(s)};
}
const origin='https://dalil-tounes.com';
export function reserveHandler(p:ReservePorts,enabled:boolean){return async(req:Request):Promise<Response>=>{
 const o=req.headers.get('Origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(o===origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 const fail=(status:number,reason:string)=>{if(status>=500)console.warn('[essential-reserve-diag] refusal',status,reason);return reply(status,{ok:false,reason});};
 if(o!==origin)return fail(403,'origin_denied');
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return fail(405,'method_denied');
 const token=req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];if(!token)return fail(401,'authentication_required');
 if(enabled!==true)return fail(503,'reservation_disabled');
 let input:unknown;
 try{const raw=await req.text();if(raw.length>8192)return fail(413,'body_too_large');input=JSON.parse(raw);if(!parseInput(input))return fail(400,'invalid_review')}catch{return fail(400,'invalid_request')}
 const r=await verifyApproval(token,input,p);if(!r.ok)return fail(r.status,r.reason);
 console.info('[essential-reserve-diag] verification_passed');
 // The SQL function locks and checks the current source, administrator and duplicates.
 // It persists a reservation only; it never creates an enterprise or sends a message.
 try{
  if(await p.reserve(initialState(r.approval))!==true)return fail(409,'reservation_conflict_or_already_recorded');
  return reply(201,{ok:true,reserved:true,requestId:r.approval.requestId,phase:'approved',published:false,notificationSent:false});
 }catch{console.warn('[essential-reserve-diag] reservation_rpc_outcome_unknown');return fail(503,'reservation_outcome_unknown')}
}};
