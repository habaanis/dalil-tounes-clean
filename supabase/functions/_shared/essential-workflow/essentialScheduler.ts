// Server-only scheduler composition. No Deno.serve, cron, or production activation.
import type {ServiceRpc} from './essentialPostgresStore.ts';
import type {Lease} from './essentialWorker.ts';
import type {IntegratedResult} from './essentialIntegratedWorker.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const outcomes=new Set(['idle','advanced','review','lease_lost','closed','closure_review']);
export type SchedulerPorts={enabled:boolean;secret:string;service:ServiceRpc;step:(id:string)=>Promise<IntegratedResult>};
async function call(p:ServiceRpc,name:string,args:Record<string,unknown>){const r=await p.rpc(name,args);if(r.error)throw Error('rpc_failed');return r.data;}
export async function assertLiveLease(service:ServiceRpc,l:Lease):Promise<boolean>{return await call(service,'dalil_essential_live_lease',{p_request_id:l.state.approval.requestId,p_token:l.token,p_version:l.state.version})===true;}
async function authorized(expected:string,actual:string){if(expected.length<32||expected.length>256||actual.length!==expected.length)return false;const enc=new TextEncoder();const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(expected)));const b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(actual)));let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
// Some gateways represent a zero-byte POST as a readable stream. Inspect only
// a bounded number of chunks after authentication; never accept a payload.
async function emptyBody(req:Request):Promise<boolean>{
 const length=req.headers.get('content-length');
 if(length!==null&&length!=='0')return false;
 if(req.body===null)return true;
 let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  reader=req.body.getReader();const stream=reader;
  const read=async()=>{for(let i=0;i<8;i++){const {done,value}=await stream.read();if(done)return true;if(!(value instanceof Uint8Array)||value.byteLength!==0)return false;}return false;};
  return await Promise.race([read(),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),1500);})])===true;
 }catch{return false;}finally{clearTimeout(timer);if(reader)void reader.cancel().catch(()=>{});}
}
export async function handleEssentialTick(req:Request,p:SchedulerPorts):Promise<Response>{
 if(req.method!=='POST')return json({error:'method'},405);
 if(!await authorized(p.secret,req.headers.get('x-essential-cron-secret')??''))return json({error:'unauthorized'},401);
 if(!await emptyBody(req))return json({error:'body_not_allowed'},400);
 if(p.enabled!==true)return json({status:'disabled'});
 // No request payload or query parameter can supply IDs or authorization evidence.
 if(new URL(req.url).search||req.headers.has('content-type')&&req.headers.get('content-type')!=='application/json')return json({error:'invalid_request'},400);
 try{
 const raw=await call(p.service,'dalil_essential_due',{p_limit:1});
 if(!Array.isArray(raw)||raw.length>1||raw.some(id=>typeof id!=='string'||!uuid.test(id)))throw Error('invalid_selection');
 const counts:Record<string,number>={};
 for(const id of raw){const result=await p.step(id);if(!outcomes.has(result))throw Error('invalid_worker_result');counts[result]=(counts[result]??0)+1;}
 const attention=await call(p.service,'dalil_essential_attention_counts',{});
 if(!attention||typeof attention!=='object'||Array.isArray(attention)||Object.keys(attention).sort().join(',')!=='closurePending,expiredLease,review'||Object.values(attention).some(n=>typeof n!=='number'||!Number.isSafeInteger(n)||n<0))throw Error('invalid_attention');
 return json({status:'ok',selected:raw.length,counts,attention});
 }catch{return json({error:'tick_unconfirmed'},503);}
}
