// Deployment candidate, intentionally under docs rather than supabase/functions.
// Review and move to dalil-business-connect-submit/index.ts only for an isolated test.
import { createClient } from "npm:@supabase/supabase-js@2.112.2";
import { createPublicConnectHandler } from "./public-gateway.mjs";
const url=Deno.env.get("SUPABASE_URL")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const challengeSecret=Deno.env.get("BUSINESS_CONNECT_TURNSTILE_SECRET")||"";
const origins=(Deno.env.get("BUSINESS_CONNECT_ALLOWED_ORIGINS")||"").split(",").map(s=>s.trim()).filter(Boolean);
const enabled=Deno.env.get("BUSINESS_CONNECT_PUBLIC_ENABLED")==="true" && Boolean(url&&serviceKey&&challengeSecret&&origins.length);
const db=enabled?createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const handler=createPublicConnectHandler({
 enabled,allowedOrigins:origins,
 validScope:(id:unknown)=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(id),
 available:async(id:string)=>{
   if(!db)return false;
   const {data:profile,error}=await db.from("entreprise").select("id").eq("id",id).eq("approved",true).eq("statut_publication","Publié").maybeSingle();
   if(error||!profile)return false;
   const {data:pilot,error:pilotError}=await db.from("dalil_business_connect_pilots").select("enabled").eq("scope_id",id).eq("enabled",true).maybeSingle();
   return !pilotError&&pilot?.enabled===true;
 },
 verify:async(token:string)=>{
   const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:challengeSecret,response:token}),signal:AbortSignal.timeout(8000)});
   return response.ok?await response.json():null;
 },
 receive:async(input:{scopeId:string;requestId:string;name:string;company:string;phone:string;email:string;agreed:boolean;notice:string})=>{
   if(!db)return false;
   const {data,error}=await db.rpc("dalil_bc_receive",{p_scope:input.scopeId,p_request:input.requestId,p_name:input.name,p_company:input.company,p_phone:input.phone,p_email:input.email,p_agreed:input.agreed,p_notice:input.notice});
   return !error&&data===true;
 }
});
Deno.serve(handler);
