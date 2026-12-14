// Review-only candidate. This module has no scheduling, claims, writes or sending.
const names=['DALIL_ESSENTIAL_RESERVATION_ENABLED','DALIL_ESSENTIAL_PUBLICATION_ENABLED','DALIL_ESSENTIAL_AUTOMATIONS_VERIFIED','DALIL_ESSENTIAL_DIRECTORY_UI_VERIFIED','DALIL_ESSENTIAL_EMAIL_ENABLED','DALIL_ESSENTIAL_RECEIPT_ENABLED'];
const flagState=(name,value)=>value===undefined||value===''?'missing':(name===names[0]?value.trim():value)==='true'?'enabled':(name===names[0]?value.trim():value)==='false'?'disabled':'invalid';
const configured=v=>typeof v==='string'&&v.trim().length>0;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const origin='https://dalil-tounes.com';
const allowedOrigin=o=>o===origin;
const response=(body,status,o)=>new Response(body===null?null:JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowedOrigin(o)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-application-name','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})}});
export function probeHandler(env,fetcher=fetch){
 const api=env.SUPABASE_URL;
 const base=env.AIRTABLE_BASE_ID;
 const anon=env.SUPABASE_ANON_KEY;
 const service=env.SUPABASE_SERVICE_ROLE_KEY;
 const air=env.AIRTABLE_TOKEN;
 // Only the deployment's own HTTPS Supabase origin and its configured Airtable base.
 const validApi=typeof api==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(api);
 async function request(url,headers,body){
  const r=await fetcher(url,{method:body===undefined?'GET':'POST',headers:{...headers,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('provider_unconfirmed');
  return await r.json();
 }
 const supabase=(path,key,token,body)=>request(api+path,{apikey:key,Authorization:'Bearer '+token},body);
 async function authorize(token){
  if(!validApi||!configured(anon))return false;
  try{const u=await supabase('/auth/v1/user',anon,token);if(!u||!uuid.test(u.id))return false;return await supabase('/rest/v1/rpc/dalil_registration_is_admin',anon,token,{})===true;}catch{return false;}
 }
 return async req=>{
  const o=req.headers.get('Origin');
  const reply=(status,body)=>response(body,status,o);
  if(!allowedOrigin(o))return reply(403,{ok:false,error:'origin_denied'});
  if(req.method==='OPTIONS')return reply(204,null);
  if(req.method!=='POST')return reply(405,{ok:false,error:'method_denied'});
  if(new URL(req.url).search||req.body!==null)return reply(400,{ok:false,error:'invalid_request'});
  const token=req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];
  if(!token||!await authorize(token))return reply(403,{ok:false,error:'admin_required'});
  const flags=Object.fromEntries(names.map(name=>[name,flagState(name,env[name])]));
  const config={service:configured(service)&&service!==anon,airtable:configured(air)&&typeof base==='string'&&/^app[A-Za-z0-9]{14}$/.test(base),resend:configured(env.RESEND_API_KEY),receiptSecret:configured(env.DALIL_ESSENTIAL_RECEIPT_SECRET),publicationSecret:configured(env.DALIL_ESSENTIAL_CRON_SECRET)};
  // RPCs already installed, verified STABLE: no lease, reservation or transition.
  let database='unconfirmed';
  if(config.service){try{
   const counts=await supabase('/rest/v1/rpc/dalil_essential_attention_counts',service,service,{});
   if(counts&&typeof counts==='object'&&!Array.isArray(counts)&&Object.keys(counts).sort().join(',')==='closurePending,expiredLease,review'&&Object.values(counts).every(v=>Number.isSafeInteger(v)&&v>=0))database='confirmed';
  }catch{}}
  // Read at most one record and only its workflow marker, never return any data.
  let airtable='unconfirmed';
  if(config.airtable){try{
   const url=new URL('https://api.airtable.com/v0/'+base+'/tbl8B6aiFeUe0hoQS');
   url.searchParams.set('maxRecords','1');url.searchParams.set('pageSize','1');url.searchParams.set('returnFieldsByFieldId','true');url.searchParams.append('fields[]','fldUZNXsLk2TauE27');
   const result=await request(url,{Authorization:'Bearer '+air});
   if(result&&Array.isArray(result.records)&&result.records.length<=1)airtable='confirmed';
  }catch{}}
  // Do not increase Resend permissions or send a diagnostic email. Do not read Vault.
  if(!await authorize(token))return reply(403,{ok:false,error:'admin_required'});
  return reply(200,{ok:true,readOnly:true,flags,config,transport:{database,airtable,resend:'not_tested',vaultMatch:'not_tested',workerInvocation:'not_tested'}});
 };
}
