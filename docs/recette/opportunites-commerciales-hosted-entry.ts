// PROPOSED isolated Supabase Edge Function entry, not deployed.
// Deploy only to a newly validated disposable project; never target Dalil or Lienora production.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createOpportunityHttpHandler} from './opportunites-commerciales-http.mjs';
const url=Deno.env.get('SUPABASE_URL')??'';
const ref=Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_PROJECT_REF')??'';
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const anonKey=Deno.env.get('SUPABASE_ANON_KEY')??'';
const protectedRefs=['kmvjegbtroksjqaqliyv','pfrihjrfiynbdtdhqzey','galrmxlvixiyiiijraml','mrphegsznbfpcdvnficl'];
const enabled=Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_ENABLED')==='true'&&/^[a-z0-9]{20}$/.test(ref)&&!protectedRefs.includes(ref)&&url==='https://'+ref+'.supabase.co'&&!!serviceKey&&!!anonKey;
const origins=(Deno.env.get('DALIL_OPPORTUNITIES_RECIPE_ORIGINS')??'').split(',').map(s=>s.trim()).filter(s=>{try{const u=new URL(s);return u.protocol==='https:'&&u.origin===s&&u.hostname.endsWith('.vercel.app');}catch{return false;}});
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const client=enabled?createClient(url,anonKey,opts):null;
const server=enabled?createClient(url,serviceKey,opts):null;
Deno.serve(createOpportunityHttpHandler({enabled,origins,
 auth:client?{getUser:(token:string)=>client.auth.getUser(token)}:null,
 db:server?{query:async(_sql:string,params:unknown[],action:string)=>{
   const identity=await server.rpc('dalil_opportunities_recipe_identity');
   if(identity.error||identity.data!==ref)throw Error('pilot_disabled');
   const {data,error}=await server.rpc('dalil_opportunities_pilot_dispatch',{p_action:action,p_args:params});
   if(error)throw error;
   return {rows:data};
 }}:null
}));
