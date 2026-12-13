// The existing database pilot hold remains authoritative; no new secret or send operation.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createHostedResultsGateway} from './hostedResultsGateway.mjs';
const expected='https://kmvjegbtroksjqaqliyv.supabase.co';
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
let handle:(req:Request)=>Promise<Response>|Response;
try{
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(url!==expected||!service||!anon)throw Error('unavailable');
 const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const auth=createClient(url,anon,opts),db=createClient(url,service,opts);
 handle=createHostedResultsGateway({brand:"Dalil Tounes",scopeId:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',issuer:expected+'/auth/v1',origins:["https://dalil-tounes.com","https://app.dalil-tounes.com","https://appli.dalil-tounes.com"],enabled:true,getUser:(t:string)=>auth.auth.getUser(t),rpc:(n:string,a:Record<string,unknown>)=>db.rpc(n,a)});
}catch{handle=unavailable;}
Deno.serve(handle);
