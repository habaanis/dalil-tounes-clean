// Private communications worker. Sole authority is the separate, single-use SQL capability.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import webpush from 'npm:web-push@3.6.7';
import {createCapabilityReminderGateway} from './capabilityReminderGateway.mjs';
const expected='https://kmvjegbtroksjqaqliyv.supabase.co';
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let handle:(req:Request)=>Promise<Response>|Response;
try{
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(url!==expected||!key)throw Error('wrong-project');
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 handle=createCapabilityReminderGateway({brand:'Dalil Tounes',scopeId:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',
  consume:async(token:string)=>{const {data,error}=await db.rpc('dalil_communications_worker_consume',{p_token:token});if(error)throw Error('consume-unavailable');return data;},
  loadKeys:async()=>{const {data,error}=await db.from('dalil_push_config').select('vapid_public_key,vapid_private_key').eq('id',1).maybeSingle();if(error||!data)throw Error('push-config-unavailable');return {publicKey:data.vapid_public_key,privateKey:data.vapid_private_key};},
  rpc:(name:string,args:Record<string,unknown>)=>db.rpc(name,args),provider:webpush
 });
}catch{handle=unavailable;}
Deno.serve(handle);
