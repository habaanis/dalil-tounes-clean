// PROPOSED isolated worker. Only the server can invoke this route.
// Never deploy or enable on a production project. No schedule is installed.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import webpush from 'npm:web-push@3.6.7';
import {timingSafeEqual} from 'node:crypto';
import {dispatchOpportunityPush} from './opportunites-commerciales-push-worker.mjs';
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const url=Deno.env.get('SUPABASE_URL')??'';
const ref=Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_PROJECT_REF')??'';
const secret=Deno.env.get('DALIL_OPPORTUNITIES_WORKER_TOKEN')??'';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const protectedRefs=['kmvjegbtroksjqaqliyv','pfrihjrfiynbdtdhqzey','galrmxlvixiyiiijraml','mrphegsznbfpcdvnficl'];
const enabled=Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_ENABLED')==='true'&&Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_PUSH_ENABLED')==='true'&&/^[a-z0-9]{20}$/.test(ref)&&!protectedRefs.includes(ref)&&url==='https://'+ref+'.supabase.co'&&/^[a-f0-9]{64}$/.test(secret)&&!!key;
const db=enabled?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
const bytes=(s:string)=>new TextEncoder().encode(s);
Deno.serve(async req=>{
 if(!enabled||!db)return reply(503,{code:'pilot_disabled'});
 const given=req.headers.get('x-dalil-opportunities-worker-token')??'';
 if(req.method!=='POST'||req.headers.has('origin')||!/^[a-f0-9]{64}$/.test(given)||!timingSafeEqual(bytes(given),bytes(secret)))return reply(403,{code:'forbidden'});
 try{
  // These must be dedicated VAPID keys of the isolated environment, not production keys.
  const identity=await db.rpc('dalil_opportunities_recipe_identity');
  if(identity.error||identity.data!==ref)return reply(503,{code:'pilot_disabled'});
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
