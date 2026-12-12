// Private hosted Edge entry, not deployed automatically. Dedicated token, no browser action.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createHostedReminderTransport} from './hostedReminderTransport.ts';
import {createReminderBatch} from './reminderBatch.mjs';
import {createHostedReminderHandler,createHostedReminderQuery} from './hostedReminderGateway.mjs';
const brand='Dalil Tounes' as const;
const env=(key:string)=>Deno.env.get(key)??'';
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
function build(){
 const enabled=env('COMMUNICATIONS_PILOT_ENABLED')==='true',workerEnabled=env('COMMUNICATIONS_WORKER_ENABLED')==='true',scheduleEnabled=env('COMMUNICATIONS_SCHEDULE_ENABLED')==='true';
 const url=env('SUPABASE_URL'),serviceKey=env('SUPABASE_SERVICE_ROLE_KEY'),scopeId=env('COMMUNICATIONS_SCOPE_ID');
 if(!enabled||!workerEnabled||!scheduleEnabled||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||url!==env('COMMUNICATIONS_EXPECTED_PROJECT_URL')||!serviceKey)return unavailable;
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const queryService=createHostedReminderQuery({brand,scopeId,rpc:(name:string,args:Record<string,unknown>)=>db.rpc(name,args)});
 const send=createHostedReminderTransport({brand,enabled:true,publicKey:env('COMMUNICATIONS_VAPID_PUBLIC_KEY'),privateKey:env('COMMUNICATIONS_VAPID_PRIVATE_KEY')});
 const runReminders=createReminderBatch({brand,scopeId,enabled:true,queryService,send});
 return createHostedReminderHandler({enabled,workerEnabled,scheduleEnabled,token:env('COMMUNICATIONS_WORKER_TOKEN'),start:env('COMMUNICATIONS_START_LOCAL'),end:env('COMMUNICATIONS_END_LOCAL'),runReminders});
}
let handler:(req:Request)=>Response|Promise<Response>;
try{handler=build();}catch{handler=unavailable;}
Deno.serve(handler);
