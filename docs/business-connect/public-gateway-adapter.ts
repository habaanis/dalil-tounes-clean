// Reviewed deployment bundle for the private pilot's public intake endpoint.
import { createClient } from "npm:@supabase/supabase-js@2.112.2";
import { createPublicConnectHandler } from "./public-gateway.mjs";
import { pilotConfig,pilotScope,allowedOrigins } from "./public-pilot-config.mjs";
const {url,serviceKey,sitekey,challengeSecret,enabled}=pilotConfig((key:string)=>Deno.env.get(key));
const db=enabled?createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const handler=createPublicConnectHandler({
 enabled,sitekey,allowedOrigins,
 validScope:(id:unknown)=>id===pilotScope,
 available:async(id:string)=>{
   if(!db)return false;
   const {data:profile,error}=await db.from("entreprise").select("id").eq("id",id).eq("approved",true).eq("statut_publication","Publié").maybeSingle();
   if(error||!profile)return false;
   const {data:pilot,error:pilotError}=await db.from("dalil_business_connect_pilots").select("enabled,qr_enabled").eq("scope_id",id).eq("enabled",true).eq("qr_enabled",true).maybeSingle();
   return !pilotError&&pilot?.enabled===true&&pilot.qr_enabled===true;
 },
 verify:async(token:string)=>{
   const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:challengeSecret,response:token}),signal:AbortSignal.timeout(8000)});
   return response.ok?await response.json():null;
 },
 receive:async(input:{scopeId:string;requestId:string;name:string;company:string;phone:string;email:string;agreed:boolean;notice:string})=>{
   if(!db||input.scopeId!==pilotScope)return false;
   const {data,error}=await db.rpc("dalil_bc_receive",{p_scope:input.scopeId,p_request:input.requestId,p_name:input.name,p_company:input.company,p_phone:input.phone,p_email:input.email,p_agreed:input.agreed,p_notice:input.notice});
   return !error&&data===true;
 }
});
Deno.serve(handler);
