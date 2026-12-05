// PROPOSED deployment entry. Do not deploy before review, SQL migration and explicit pilot activation.
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { createAgendaPilotHandler } from './pilot-gateway-handler.mjs';

const url=Deno.env.get('SUPABASE_URL')??'';
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const anonKey=Deno.env.get('SUPABASE_ANON_KEY')??'';
const enabled=Deno.env.get('DALIL_AGENDA_PILOT_ENABLED')==='true'&&!!url&&!!serviceKey&&!!anonKey;
const origins=['https://dalil-tounes.com','https://www.dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com'];
// Only an exact, explicitly configured HTTPS preview origin is accepted.
const preview=Deno.env.get('DALIL_AGENDA_PILOT_PREVIEW_ORIGIN')??'';
try{const u=new URL(preview);if(u.origin===preview&&u.protocol==='https:'&&u.hostname.endsWith('.vercel.app'))origins.push(preview);}catch{/* no preview configured */}
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const auth=enabled?createClient(url,anonKey,opts):null;
const db=enabled?createClient(url,serviceKey,opts):null;
Deno.serve(createAgendaPilotHandler({
 enabled,origins,
 verifyUser:async(token:string)=>{if(!auth)return null;const {data,error}=await auth.auth.getUser(token);return error?null:data.user;},
 dispatch:async(actor:string,input:Record<string,unknown>)=>{
  if(!db)return {data:null,error:{code:'unavailable'}};
  const isPush=typeof input.op==='string'&&input.op.startsWith('push_');
  if(!isPush)return await db.rpc('dalil_agenda_pilot_dispatch',{p_actor:actor,p_input:input});
  const ready=Deno.env.get('DALIL_AGENDA_PUSH_ENABLED')==='true';
  if(input.op==='push_subscribe'&&!ready)return {data:null,error:{code:'42501'}};
  const result=await db.rpc('dalil_agenda_device_dispatch',{p_actor:actor,p_input:input});
  if(result.error||input.op!=='push_config')return result;
  if(!ready||result.data?.enabled!==true)return {data:{enabled:false},error:null};
  // This public key is safe to expose; the private VAPID key never leaves the server.
  const {data:config,error}=await db.from('dalil_push_config').select('vapid_public_key').eq('id',1).maybeSingle();
  if(error||typeof config?.vapid_public_key!=='string')return {data:{enabled:false},error:null};
  return {data:{enabled:true,publicKey:config.vapid_public_key},error:null};
 }
}));
