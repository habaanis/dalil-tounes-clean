// PROPOSED Edge Function, not deployed. Dedicated worker secret; no browser endpoint.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import webpush from 'npm:web-push@3.6.7';
import {dispatchAgendaPush} from './push-worker.mjs';

const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
Deno.serve(async req=>{
 const capability=req.headers.get('x-dalil-agenda-worker-token')??'';
 if(req.method!=='POST'||req.headers.has('origin')||!/^[a-f0-9]{64}$/.test(capability))return reply({error:'unavailable'},403);
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!key)return reply({error:'unavailable'},503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 try{
  const verified=await db.rpc('dalil_agenda_worker_consume',{p_token:capability});
  if(verified.error||verified.data!==true)return reply({error:'unavailable'},403);
  const {data:config,error}=await db.from('dalil_push_config').select('vapid_public_key,vapid_private_key').eq('id',1).maybeSingle();
  if(error||!config)return reply({error:'unavailable'},503);
  const totals=await dispatchAgendaPush({enabled:true,
   rpc:async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await db.rpc(name,args);if(error)throw Error('rpc_failed');return data;},
   send:async({subscription,notification,options}:{ subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; notification: { title: string; body: string; path: string; url: string; tag: string }; options: { TTL: number; urgency: 'normal' } })=>{await webpush.sendNotification(subscription,JSON.stringify(notification),{...options,timeout:5000,vapidDetails:{subject:'https://dalil-tounes.com',publicKey:config.vapid_public_key,privateKey:config.vapid_private_key}});}
  });
  return reply(totals,totals.unacknowledged?503:200);
 }catch{return reply({error:'unavailable'},503);}
});
