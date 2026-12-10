import {archiveCurrent} from './archive-worker.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const deny=()=>{throw Error('ARCHIVE_UNAVAILABLE');};
// Server-only adapter, instantiated with a fixed market/profile. No user-controlled URLs.
export function archiveHandler({base,anon,service,market,profile,origin,fetcher=fetch}){
 const url=new URL(base);if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!['https:','http:'].includes(url.protocol)||url.protocol==='http:'&&!['127.0.0.1','localhost','kong','supabase_kong'].includes(url.hostname))deny();
 if(!['fr','tn'].includes(market)||typeof profile!=='string'||typeof anon!=='string'||typeof service!=='string'||anon===service)deny();
 const prefix=market==='fr'?'lienora':'dalil',bucket=prefix+'-billing-preview';
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin','Content-Type':'application/json'};
 const reply=(status,x)=>new Response(JSON.stringify(x),{status,headers});
 return async req=>{
  if(req.headers.get('origin')!==origin)return reply(403,{error:'ARCHIVE_UNAVAILABLE'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'ARCHIVE_UNAVAILABLE'});
  try{
   const auth=req.headers.get('authorization')??'';if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>16384)deny();
   const token=auth.slice(7);const parts=token.split('.');const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(parts[1].length/4)*4,'=')),c=>c.charCodeAt(0))));
   if(!uuid(claims.sub)||!uuid(claims.session_id)||claims.role!=='authenticated'||claims.is_anonymous!==false||!Number.isSafeInteger(claims.exp)||claims.exp<=Date.now()/1000)deny();
   const reader=req.body?.getReader();if(!reader)deny();let chunks=[],size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512)deny();chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
   const input=JSON.parse(await new Blob(chunks).text());if(!input||Object.keys(input).length!==1||!uuid(input.invoiceId))deny();
   async function http(path,{method='GET',admin=false,body,contentType='application/json',extra={}}={}){
    const r=await fetcher(new URL(path,url),{method,redirect:'error',cache:'no-store',headers:{apikey:admin?service:anon,Authorization:`Bearer ${admin?service:token}`,'Content-Type':contentType,...extra},body:body===undefined?undefined:body instanceof Uint8Array?body:JSON.stringify(body)});return r;
   }
   async function json(path,opts){const r=await http(path,opts);if(!r.ok)deny();return r.json();}
   const rpc=(action,payload)=>json(`/rest/v1/rpc/${prefix}_billing_port_request`,{method:'POST',body:{p_profile:profile,p_action:action,p_payload:payload}});
   const identity=async()=>{const u=await json('/auth/v1/user');if(u.id!==claims.sub||u.is_anonymous!==false||claims.exp<=Date.now()/1000)deny();return {id:u.id,sessionId:claims.session_id};};
   const result=await archiveCurrent({market,invoiceId:input.invoiceId,identity,readiness:()=>rpc('readiness',{}),readFinance:invoiceId=>rpc('finance-read',{invoiceId}),listDocuments:invoiceId=>rpc('documents-read',{invoiceId}),uploadImmutable:async(path,bytes)=>{const r=await http(`/storage/v1/object/${bucket}/${path}`,{method:'POST',admin:true,body:bytes,contentType:'application/pdf',extra:{'x-upsert':'false'}});if(!r.ok&&![400,409].includes(r.status))deny();},readObject:async path=>{const r=await http(`/storage/v1/object/${bucket}/${path}`,{admin:true});if(!r.ok)deny();const reader=r.body?.getReader();if(!reader)deny();let chunks=[],size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536)deny();chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}const b=new Uint8Array(size);let offset=0;for(const c of chunks){b.set(c,offset);offset+=c.length;}return b;},finalize:a=>json(`/rest/v1/rpc/${prefix}_billing_archive_finalize`,{method:'POST',admin:true,body:{p_actor:a.actorId,p_session:a.sessionId,p_scope:a.scopeId,p_contact:a.contactId,p_invoice:a.invoiceId,p_document:a.id,p_revision:a.revision,p_size:a.byteSize,p_sha256:a.sha256}})});
   return reply(200,result);
  }catch{return reply(403,{error:'ARCHIVE_UNAVAILABLE'});}
 };
}
