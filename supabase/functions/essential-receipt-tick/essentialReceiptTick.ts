import { runReceiptStep, type ReceiptResult } from './essentialReceiptWorker.ts';
import type { ServiceRpc } from './essentialPostgresStore.ts';
const endpoint='https://kmvjegbtroksjqaqliyv.supabase.co/rest/v1/rpc/';
const permitted=new Set(['dalil_essential_claim_receipt','dalil_essential_finish_receipt']);
export function receiptRpc(key:string,fetcher:typeof fetch=fetch):ServiceRpc {
 return {async rpc(name,args){
  if(!permitted.has(name)||!key.trim())return {data:null,error:true};
  try{const r=await fetcher(endpoint+name,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(args),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)return {data:null,error:true};return {data:await r.json(),error:null};}catch{return {data:null,error:true};}
 }};
}
async function matches(a:string,b:string){if(a.length<32||a.length>256||a.length!==b.length)return false;const enc=new TextEncoder();const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;}
export function receiptTick(config:{enabled:boolean;secret:string;resendKey:string;service:ServiceRpc;fetcher?:typeof fetch}){
 return async(req:Request):Promise<Response>=>{
  const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(req.method!=='POST')return reply({error:'method'},405);
  if(!await matches(config.secret,req.headers.get('x-essential-receipt-secret')??''))return reply({error:'unauthorized'},401);
  if(new URL(req.url).search)return reply({error:'invalid_request'},400);
  // No caller-supplied recipient, dossier, or claim. The database selects the job.
  if(req.body!==null)return reply({error:'body_not_allowed'},400);
  if(config.enabled!==true)return reply({status:'disabled'});
  if(!config.resendKey.trim())return reply({error:'provider_unconfigured'},503);
  const status:ReceiptResult=await runReceiptStep(config.service,true,config.resendKey,config.fetcher);
  return reply({status},status==='unconfirmed'?503:200);
 };
}
