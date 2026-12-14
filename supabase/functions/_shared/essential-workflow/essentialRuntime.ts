import {EssentialAirtableHttp} from './essentialAirtableHttp.ts';
import {EssentialDirectoryHttp} from './essentialDirectoryHttp.ts';
import {runIntegratedStep} from './essentialIntegratedWorker.ts';
import {assertLiveLease,handleEssentialTick} from './essentialScheduler.ts';
import {proveDirectorySearch} from './essentialDirectorySearch.ts';
import {chooseEssentialReleaseMode,releasePermitsRequest,releasePermitsAuthority} from './essentialReleaseMode.ts';
import type {ServiceRpc} from './essentialPostgresStore.ts';
import type {Lease} from './essentialWorker.ts';
import type {Source} from './essentialApproval.ts';
const endpoint='https://kmvjegbtroksjqaqliyv.supabase.co/rest/v1/rpc/';
const permitted=new Set(['dalil_essential_due','dalil_essential_attention_counts','dalil_essential_live_lease','dalil_essential_read_authority','dalil_essential_claim','dalil_essential_complete','dalil_essential_claimed_notification','dalil_essential_materialize_draft','dalil_essential_publish_exact','dalil_essential_close_request']);
export type Config={enabled:boolean;automationVerified:boolean;directoryUiVerified:boolean;emailEnabled:boolean;secret:string;serviceKey:string;anonKey:string;airtableToken:string;resendKey:string;manualPilotId?:string};
export function workflowRpc(key:string,f:typeof fetch=fetch):ServiceRpc{return {async rpc(name,args){
 if(!key||!permitted.has(name))return {data:null,error:true};
 try{const r=await f(endpoint+name,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(args),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)return {data:null,error:true};return {data:await r.json(),error:null};}catch{return {data:null,error:true};}
}};}
// Fail closed before selecting a dossier if keys are absent, swapped, or for another project.
function validKey(key:string,role:string):boolean {
 try { const parts=key.split('.'); if(parts.length!==3||!parts.every(x=>/^[A-Za-z0-9_-]+$/.test(x)))return false;
 const claims=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
 return claims.role===role&&claims.ref==='kmvjegbtroksjqaqliyv'; } catch{return false;}
}
export function createEssentialRuntime(c:Config,f:typeof fetch=fetch){
 const service=workflowRpc(c.serviceKey,f);
 // No lease is taken until all release gates are satisfied; do not mark a dossier
 // review merely because the installation is not ready.
 const releaseMode=chooseEssentialReleaseMode(c.emailEnabled,c.resendKey,c.manualPilotId);
 const ready=c.enabled===true&&c.automationVerified===true&&c.directoryUiVerified===true&&releaseMode.kind!=='disabled'&&!!c.airtableToken.trim()&&c.anonKey!==c.serviceKey&&validKey(c.anonKey,'anon')&&validKey(c.serviceKey,'service_role');
 return async(req:Request)=>{
  if(req.body!==null)return Response.json({error:'body_not_allowed'},{status:400});
  return handleEssentialTick(req,{enabled:ready,secret:c.secret,service,step:async(id)=>{
   if(!releasePermitsRequest(releaseMode,id))throw Error('release_scope_mismatch');
   const airtable=new EssentialAirtableHttp(c.airtableToken,f),directory=new EssentialDirectoryHttp(c.serviceKey,c.anonKey,f);
   const authority=async(l:Lease)=>{
    const {data,error}=await service.rpc('dalil_essential_read_authority',{p_request_id:l.state.approval.requestId,p_token:l.token,p_version:l.state.version});
    if(error||!data||typeof data!=='object')throw Error('authority_unconfirmed');
    const a=data as {source:Source;email:string|null},s=a.source;
    if(!s||s.id!==l.state.approval.requestId||s.snapshotVersion!==l.state.approval.sourceVersion||typeof s.nom_entreprise!=='string'||typeof s.submission_lang!=='string'||(a.email!==null&&typeof a.email!=='string'))throw Error('authority_unconfirmed');
    if(l.state.approval.requestId!==id||!releasePermitsAuthority(releaseMode,id,a.email))throw Error('release_authority_changed');
    // Duplicate scans include historical and private Airtable rows. The live-lease
    // RPC independently checks Supabase conflicts and current administrative rights.
    const scan=await airtable.inspect(l.state.approval);
    const own=l.state.airtableId;
    const marker=scan.markers.length===1?scan.markers[0].id:null;
    const duplicateClear=scan.markers.length<=1&&(own?marker===own:scan.markers.length===0||!!marker)&&scan.conflicts.every(r=>r.id===(own??marker));
    const live=await assertLiveLease(service,l);
    return {source:s,adminStillAuthorized:live,duplicateClear,automationSafe:c.automationVerified,contact:{email:a.email,emailAuthorized:a.email!==null,whatsapp:null,whatsappAuthorized:false}};
   };
   return runIntegratedStep(id,{service,airtable,directory,readAuthority:authority,assertLiveAuthority:l=>assertLiveLease(service,l),observeDirectoryCard:s=>proveDirectorySearch(s,c.anonKey,c.directoryUiVerified,f),airtableToken:c.airtableToken,resendKey:c.resendKey,enabled:ready,emailEnabled:releaseMode.kind==='automatic'&&c.emailEnabled,fetcher:f});
  }});
 };
}
