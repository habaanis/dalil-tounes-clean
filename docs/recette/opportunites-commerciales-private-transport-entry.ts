// Private one-shot transport trial; NOT the isolated business recipe.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createOpportunityHttpHandler} from './opportunites-commerciales-http.mjs';
const url=Deno.env.get('SUPABASE_URL')??'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const anon=Deno.env.get('SUPABASE_ANON_KEY')??'';
// Dedicated to the existing Dalil project. The DB checks exact pilot member and expiry.
const enabled=url==='https://kmvjegbtroksjqaqliyv.supabase.co'&&!!service&&!!anon;
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const client=enabled?createClient(url,anon,opts):null;
const server=enabled?createClient(url,service,opts):null;
const allowed=new Set(['push_config','push_status','push_subscribe','push_unsubscribe']);
const origins=['https://dalil-tounes-clean-git-preview-opport-e6040c-haba-anis-projects.vercel.app'];
const pilotScope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
Deno.serve(createOpportunityHttpHandler({enabled,origins,
 auth:client?{getUser:(token:string)=>client.auth.getUser(token)}:null,
 db:server?{query:async(_sql:string,params:unknown[],action:string)=>{
   if(!allowed.has(action)||params[1]!==pilotScope)throw Error('forbidden');
   const {data,error}=await server.rpc('dalil_opportunity_trial_dispatch',{p_action:action,p_args:params});
   if(error)throw error;
   return {rows:data};
 }}:null
}));