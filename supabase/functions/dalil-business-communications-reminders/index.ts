// Private professional entry; explicit enable switch plus database release hold.
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import postgres from 'npm:postgres@3.4.10';
import {createHostedOptinGateway} from './hostedOptinGateway.mjs';
const expected='https://kmvjegbtroksjqaqliyv.supabase.co',scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af',role='dalil_hosted_reminder_registrar';
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
let handle:(req:Request)=>Promise<Response>|Response;
try{
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 const configured=Deno.env.get('DALIL_COMMUNICATIONS_REGISTRAR_URL')??'';
 if(url!==expected||!service||!anon||Deno.env.get('DALIL_COMMUNICATIONS_REMINDERS_HTTP_ENABLED')!=='true')throw Error('disabled');
 const uri=new URL(configured),username=decodeURIComponent(uri.username);
 const direct=uri.hostname==='db.kmvjegbtroksjqaqliyv.supabase.co'&&username===role&&(!uri.port||uri.port==='5432');
 const pooled=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(uri.hostname)&&username===role+'.kmvjegbtroksjqaqliyv'&&['5432','6543'].includes(uri.port);
 if(!['postgres:','postgresql:'].includes(uri.protocol)||!(direct||pooled)||uri.pathname!=='/postgres'||!uri.password||uri.search||uri.hash)throw Error('wrong-registrar');
 const registrar=postgres(configured,{prepare:false,max:1,connect_timeout:5,idle_timeout:15,fetch_types:false,ssl:{rejectUnauthorized:true},debug:false,onnotice:()=>{}});
 const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const auth=createClient(url,anon,opts),db=createClient(url,service,opts);
 handle=createHostedOptinGateway({brand:"Dalil Tounes",scopeId:scope,issuer:expected+'/auth/v1',origins:["https://dalil-tounes.com","https://app.dalil-tounes.com","https://appli.dalil-tounes.com"],enabled:true,
  getUser:(token:string)=>auth.auth.getUser(token),rpc:(name:string,args:Record<string,unknown>)=>db.rpc(name,args),
  consume:async(sc:string,proof:string)=>{
   if(sc!==scope)return false;
   return await registrar.begin(async tx=>{
    await tx.unsafe("set local statement_timeout='5000ms'");
    const [identity]=await tx`select current_user::text as role,current_database() as db`;
    if(identity?.role!==role||identity?.db!=='postgres')throw Error('wrong-registrar');
    const [result]=await tx`select dalil_communications_internal.consume_reminder_registration_proof(${sc}::text,${proof}::uuid) as value`;
    return result?.value===true;
   });
  }
 });
}catch{handle=unavailable;}
Deno.serve(handle);
