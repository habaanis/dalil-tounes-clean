// Inactive candidate. Recipient email acquisition wired; provider and release remain locked.
import {Buffer} from 'node:buffer';
import {randomBytes} from 'node:crypto';
import {createRecipientConsentHandler} from './runtime/docs/business-communications/recette-autorisations/server/recipientConsentHandler.mjs';
import {createDalilRecipientRouteProof} from './recipientRouteProof.mjs';
import {createRestrictedEmailPilot} from './restrictedEmailPilot.mjs';
import {createBrevoConsentDelivery} from './runtime/docs/business-communications/recette-autorisations/server/recipientEmailIntake.mjs';
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createHostedCampaignManualRuntime} from './runtime/docs/business-communications/recette-autorisations/server/hostedCampaignManualRuntime.mjs';
import {createCommunicationsEdgeBridge} from './runtime/docs/business-communications/recette-autorisations/server/hostedCommunicationsTransport.mjs';
const expected="https://kmvjegbtroksjqaqliyv.supabase.co";
const brand="Dalil Tounes",scopeId="36f84b99-2c37-47d1-91ba-4c35cda8c1af";
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const flag=(name:string)=>Deno.env.get('DALIL_COMMUNICATIONS_'+name)==='true';
let handle:(req:Request)=>Promise<Response>|Response=unavailable;
// The hold remains absolute for all actions. The optional proof exposes only static GET assets.
const hostedReleaseHold=true;
const emailProviderReleaseHold=true;
try{
 if(hostedReleaseHold&&flag('RECIPIENT_ROUTE_PROOF_ENABLED')){
  const recipient=createRecipientConsentHandler({brand,origin:'https://dalil-tounes.com',secret:randomBytes(32),
   lifecycle:{act:async()=>({status:'unconfirmed'})},describe:async()=>null,allowRequest:async()=>false});
  handle=createCommunicationsEdgeBridge({brand,handle:createDalilRecipientRouteProof({recipient}),enabled:true});
 }else if(!hostedReleaseHold&&flag('LINKS_HTTP_ENABLED')){
  const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
  if(url!==expected||!service||!anon)throw Error('unavailable');
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const auth=createClient(url,anon,opts),db=createClient(url,service,opts);
  const recipientEnabled=flag('RECIPIENT_HTTP_ENABLED');
  let manualConfig;
  if(recipientEnabled){
   const a=Deno.env.get('DALIL_COMMUNICATIONS_CONSENT_SECRET'),b=Deno.env.get('DALIL_COMMUNICATIONS_WITHDRAWAL_SECRET');
   if(!a||!b||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b)||a===b)throw Error('unavailable');
   manualConfig={secret:Buffer.from(a,'hex'),withdrawalSecret:Buffer.from(b,'hex'),noticeVersion:'communications-marketing-v1'};
  }
  // No provider credentials are read until a separate, explicitly authorized release.
  let emailConfig;
  let rpc:(n:string,a:Record<string,unknown>)=>PromiseLike<{data:unknown,error:unknown}>=(n,a)=>db.rpc(n,a);
  if(!emailProviderReleaseHold&&recipientEnabled&&flag('EMAIL_INTAKE_ENABLED')){
   const invitation=Deno.env.get('DALIL_COMMUNICATIONS_INVITATION_SECRET');
   if(!invitation||!/^[a-f0-9]{64}$/.test(invitation))throw Error('unavailable');
   const delivery=createBrevoConsentDelivery({brand,apiKey:Deno.env.get('DALIL_COMMUNICATIONS_BREVO_API_KEY'),sender:Deno.env.get('DALIL_COMMUNICATIONS_BREVO_SENDER'),mode:'pilot',senderVerified:flag('EMAIL_SENDER_VERIFIED'),freeQuotaVerified:flag('EMAIL_FREE_QUOTA_VERIFIED')});
   const pilot=createRestrictedEmailPilot({contactId:Deno.env.get('DALIL_COMMUNICATIONS_EMAIL_PILOT_CONTACT_ID'),address:Deno.env.get('DALIL_COMMUNICATIONS_EMAIL_PILOT_ADDRESS'),rpc,delivery});
   rpc=pilot.rpc;
   emailConfig={enabled:true,invitationSecret:Buffer.from(invitation,'hex'),delivery:pilot.delivery};
  }
  const runtime=createHostedCampaignManualRuntime({brand,scopeId,rpc,getUser:(t:string)=>auth.auth.getUser(t),campaignsEnabled:flag('CAMPAIGNS_HTTP_ENABLED'),recipientEnabled,manualEnabled:false,recipientRouteVerified:flag('RECIPIENT_ROUTE_VERIFIED'),recipientIntakeVerified:false,manualConfig,emailConfig});
  handle=createCommunicationsEdgeBridge({brand,handle:runtime,enabled:true});
 }
}catch{handle=unavailable;}
Deno.serve(handle);
