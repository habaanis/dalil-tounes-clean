// Existing Web Push transport, only the one-shot private test queue.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import webpush from 'npm:web-push@3.6.7';
import {dispatchOpportunityPush} from './opportunites-commerciales-push-worker.mjs';
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
Deno.serve(async req=>{
 const token=req.headers.get('x-dalil-opportunities-worker-token')??'';
 if(req.method!=='POST'||req.headers.has('origin')||!/^[a-f0-9]{64}$/.test(token))return reply(403,{code:'forbidden'});
 const url=Deno.env.get('SUPABASE_URL')??'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
 if(url!=='https://kmvjegbtroksjqaqliyv.supabase.co'||!key)return reply(503,{code:'unavailable'});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 try{
  const verified=await db.rpc('dalil_opportunity_trial_consume_token',{p_token:token});
  if(verified.error||verified.data!==true)return reply(403,{code:'forbidden'});
  const {data:config,error}=await db.from('dalil_push_config').select('vapid_public_key,vapid_private_key').eq('id',1).maybeSingle();
  if(error||!config)return reply(503,{code:'unavailable'});
  const totals=await dispatchOpportunityPush({enabled:true,
   rpc:async(name:string,args:unknown[])=>{
    const {data,error}=await db.rpc('dalil_opportunity_trial_worker_dispatch',{p_action:name,p_args:args});
    if(error)throw Error('rpc_failed');
    return data;
   },
   send:async({subscription,notification,options}:{ subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; notification: { title: string; body: string; path: string; url: string; tag: string }; options: { TTL: number; urgency: 'normal' } })=>{
    const payload={...notification,title:'TEST — Dalil Tounes',body:'Opportunité fictive : test des alertes professionnelles.',path:'/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte',url:'/36f84b99-2c37-47d1-91ba-4c35cda8c1af/compte',tag:notification.tag.replace('dalil-opportunity-','dalil-opportunity-trial-')};
    await webpush.sendNotification(subscription,JSON.stringify(payload),{...options,timeout:5000,vapidDetails:{subject:'https://dalil-tounes.com',publicKey:config.vapid_public_key,privateKey:config.vapid_private_key}});
   }
  });
  return reply(totals.unacknowledged?503:200,totals);
 }catch{return reply(503,{code:'unavailable'});}
});