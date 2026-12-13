import {preflight,type Ports} from './essentialAdminPreflight.ts';
import {EssentialAirtableHttp} from './essentialAirtableHttp.ts';
import {tunisianPhone,type Approval} from './essentialApproval.ts';
const origin='https://dalil-tounes.com', api='https://kmvjegbtroksjqaqliyv.supabase.co';
const uuid=/^[0-9a-f-]{36}$/i;
const norm=(s:unknown)=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():'';
export function createPorts(anon:string,service:string,airtable:string,f:typeof fetch=fetch):Ports{
 if(!anon||!service||anon===service||!airtable)throw Error('missing_configuration');
 async function request(path:string,key:string,token:string,body?:unknown){
  const r=await f(api+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json',Accept:'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok){const endpoint=path.startsWith('/rest/v1/entreprise?')?'directory':path==='/auth/v1/user'?'auth':path==='/rest/v1/rpc/dalil_admin_essential_list'?'request_list':'admin_role';console.warn('[essential-reserve-diag] supabase_read_failed',endpoint,r.status);throw Error('provider_read_failed');} return await r.json();
 }
 return {
  async authenticate(token){try{const u=await request('/auth/v1/user',anon,token);if(!u||typeof u.id!=='string'||!uuid.test(u.id))return null;const allowed=await request('/rest/v1/rpc/dalil_registration_is_admin',anon,token,{});return allowed===true?u.id:null}catch{return null}},
  load(token,id){return request('/rest/v1/rpc/dalil_admin_essential_list',anon,token,{p_search:id,p_limit:2})},
  airtable:new EssentialAirtableHttp(airtable,f),
  async directoryConflict(a:Approval){
   // Read all directory identities, including private/archived records. Stable id ordering.
   let last='';for(let page=0;page<100;page++){
    const q=new URLSearchParams({select:'id,nom,ville,telephone,telephone2',order:'id.asc',limit:'500'});if(last)q.set('id','gt.'+last);
    const rows=await request('/rest/v1/entreprise?'+q,service,service);
    if(!Array.isArray(rows)||rows.length>500)throw Error('invalid_directory_page');
    const seen=new Set<string>();for(const row of rows){if(!row||typeof row.id!=='string'||!row.id||row.id===last||seen.has(row.id))throw Error('invalid_directory_row');seen.add(row.id);
     if((norm(row.nom)===norm(a.draft.nom)&&norm(row.ville)===norm(a.draft.ville))||[row.telephone,row.telephone2].some(v=>typeof v==='string'&&tunisianPhone(v)===a.draft.telephone))return true;
    }if(!rows.length)return false;last=rows[rows.length-1].id;
   }throw Error('directory_scan_limit');
  },now:()=>new Date().toISOString()
 };
}
export function createHandler(ports:Ports){return async (req:Request):Promise<Response>=>{
 const o=req.headers.get('Origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(o===origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(o!==origin)return reply(403,{ok:false,reason:'origin_denied'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{ok:false,reason:'method_denied'});
 const token=req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];if(!token)return reply(401,{ok:false,reason:'authentication_required'});
 try{const raw=await req.text();if(raw.length>8192)return reply(413,{ok:false,reason:'body_too_large'});const r=await preflight(token,JSON.parse(raw),ports);return reply(r.status,r.body)}catch{return reply(400,{ok:false,reason:'invalid_request'})}
}};
