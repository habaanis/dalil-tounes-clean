// Definitive gateway, distinct from the completed test transport and from the blank recipe.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createOpportunityHttpHandler} from './opportunites-commerciales-http.mjs';
const url=Deno.env.get('SUPABASE_URL')??'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',anon=Deno.env.get('SUPABASE_ANON_KEY')??'';
const ref='kmvjegbtroksjqaqliyv';
const enabled=url==='https://'+ref+'.supabase.co'&&!!service&&!!anon;
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const client=enabled?createClient(url,anon,opts):null,server=enabled?createClient(url,service,opts):null;
const origins=['https://dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com'];
// Only exact production origins. All actor and pilot authorization is checked in SQL.
Deno.serve(createOpportunityHttpHandler({enabled,origins,
 auth:client?{getUser:(token:string)=>client.auth.getUser(token)}:null,
 db:server?{query:async(_sql:string,params:unknown[],action:string)=>{
   const identity=await server.rpc('dalil_opportunities_release_identity');
   if(identity.error||identity.data!==ref)throw Error('pilot_disabled');
   const {data,error}=await server.rpc('dalil_opportunities_release_dispatch',{p_action:action,p_args:params});
   if(error)throw error;
   return {rows:data};
 }}:null
}));