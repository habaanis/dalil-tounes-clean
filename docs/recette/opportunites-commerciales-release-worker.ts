// Existing Web Push transport, driven by approved commercial invitations only.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import webpush from 'npm:web-push@3.6.7';
import {dispatchOpportunityPush} from './opportunites-commerciales-push-worker.mjs';
const ref='kmvjegbtroksjqaqliyv',url=Deno.env.get('SUPABASE_URL')??'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const db=url==='https://'+ref+'.supabase.co'&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
Deno.serve(async req=>{
 const token=req.headers.get('x-dalil-opportunities-worker-token')??'';
 if(req.method!=='POST'||req.headers.has('origin')||!/^[a-f0-9]{64}$/.test(token))return reply(403,{code:'forbidden'});
 if(!db)return reply(503,{code:'unavailable'});
 try{
  const verified=await db.rpc('dalil_opportunities_release_consume',{p_token:token});
  if(verified.error||verified.data!==true)return reply(403,{code:'forbidden'});
  const identity=await db.rpc('dalil_opportunities_release_identity');
  if(identity.error||identity.data!==ref)return reply(503,{code:'unavailable'});
  const {data:config,error}=await db.from('dalil_push_config').select('vapid_public_key,vapid_private_key').eq('id',1).maybeSingle();
  if(error||!config)return reply(503,{code:'unavailable'});
  const totals=await dispatchOpportunityPush({enabled:true,
   rpc:async(name:string,args:unknown[])=>{
    const {data,error}=await db.rpc('dalil_opportunities_worker_dispatch',{p_action:name,p_args:args});
    if(error||!Array.isArray(data)||data.length!==1)throw Error('rpc_failed');
    return data[0].result;
   },
   send:async({subscription,notification,options}:{ subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; notification: { title: string; body: string; path: string; url: string; tag: string }; options: { TTL: number; urgency: 'normal' } })=>{
    await webpush.sendNotification(subscription,JSON.stringify(notification),{...options,timeout:5000,vapidDetails:{subject:'https://dalil-tounes.com',publicKey:config.vapid_public_key,privateKey:config.vapid_private_key}});
   }
  });
  return reply(totals.unacknowledged?503:200,totals);
 }catch{return reply(503,{code:'unavailable'});}
});