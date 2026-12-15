// Dedicated ASA recipient pilot. Campaigns and commercial composers are closed.
import {Buffer} from 'node:buffer';
import {randomBytes} from 'node:crypto';
import {createRecipientConsentHandler} from './runtime/docs/business-communications/recette-autorisations/server/recipientConsentHandler.mjs';
import {createDalilRecipientRouteProof} from './recipientRouteProof.mjs';
import {createRestrictedEmailPilot} from './restrictedEmailPilot.mjs';
import {selectDalilPilotMode} from './pilotReleaseMode.mjs';
import {createBrevoConsentDelivery} from './runtime/docs/business-communications/recette-autorisations/server/recipientEmailIntake.mjs';
import {createClient} from 'npm:@supabase/supabase-js@2.112.2';
import {createHostedCampaignManualRuntime} from './runtime/docs/business-communications/recette-autorisations/server/hostedCampaignManualRuntime.mjs';
import {createCommunicationsEdgeBridge} from './runtime/docs/business-communications/recette-autorisations/server/hostedCommunicationsTransport.mjs';
const expected="https://kmvjegbtroksjqaqliyv.supabase.co";
const brand="Dalil Tounes",scopeId="36f84b99-2c37-47d1-91ba-4c35cda8c1af",testContactId="12b6684b-791d-46fa-aabb-cd4fc7ff6250";
// Candidate remains closed until a separate delivery authorization is granted.
const hostedReleaseHold=true;
const emailProviderReleaseHold=true;
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const flag=(name:string)=>Deno.env.get('DALIL_COMMUNICATIONS_'+name)==='true';
let handle:(req:Request)=>Promise<Response>|Response=unavailable;
try{
 const mode=selectDalilPilotMode(flag);
 if(hostedReleaseHold&&mode.proof){
  const recipient=createRecipientConsentHandler({brand,origin:'https://dalil-tounes.com',secret:randomBytes(32),
   lifecycle:{act:async()=>({status:'unconfirmed'})},describe:async()=>null,allowRequest:async()=>false,
   manualWithdrawal:undefined,requestEmail:undefined,emailOtp:undefined});
  handle=createCommunicationsEdgeBridge({brand,handle:createDalilRecipientRouteProof({recipient}),enabled:true});
 }else if(!hostedReleaseHold&&mode.recipient){
  const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
  if(url!==expected||!service||!anon)throw Error('unavailable');
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const auth=createClient(url,anon,opts),db=createClient(url,service,opts);
  const a=Deno.env.get('DALIL_COMMUNICATIONS_CONSENT_SECRET'),b=Deno.env.get('DALIL_COMMUNICATIONS_WITHDRAWAL_SECRET');
  if(!a||!b||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b)||a===b)throw Error('unavailable');
  const manualConfig={secret:Buffer.from(a,'hex'),withdrawalSecret:Buffer.from(b,'hex'),noticeVersion:'communications-marketing-v1'};
  let emailConfig;
  let rpc:(n:string,a:Record<string,unknown>)=>PromiseLike<{data:unknown,error:unknown}>=(n,a)=>db.rpc(n,a);
  // Closing intake, or invalid provider configuration, must not close withdrawal.
  if(!emailProviderReleaseHold&&mode.email){try{
   const invitation=Deno.env.get('DALIL_COMMUNICATIONS_INVITATION_SECRET'),contactId=Deno.env.get('DALIL_COMMUNICATIONS_EMAIL_PILOT_CONTACT_ID'),address=Deno.env.get('DALIL_COMMUNICATIONS_EMAIL_PILOT_ADDRESS');
   if(!invitation||!/^[a-f0-9]{64}$/.test(invitation)||invitation===a||invitation===b||contactId!==testContactId)throw Error('invalid-pilot');
   const delivery=createBrevoConsentDelivery({brand,apiKey:Deno.env.get('DALIL_COMMUNICATIONS_BREVO_API_KEY'),sender:Deno.env.get('DALIL_COMMUNICATIONS_BREVO_SENDER'),mode:'pilot',senderVerified:true,freeQuotaVerified:true});
   const pilot=createRestrictedEmailPilot({contactId,address,rpc,delivery,consentSecret:manualConfig.secret});
   if(pilot.delivery.ready===true){rpc=pilot.rpc;emailConfig={enabled:true,invitationSecret:Buffer.from(invitation,'hex'),delivery:pilot.delivery};}
  }catch{/* Leave the independently authenticated withdrawal route available. */}}
  const runtime=createHostedCampaignManualRuntime({brand,scopeId,rpc,getUser:(t:string)=>auth.auth.getUser(t),campaignsEnabled:false,recipientEnabled:true,manualEnabled:false,recipientRouteVerified:true,recipientIntakeVerified:false,manualConfig,emailConfig});
  handle=createCommunicationsEdgeBridge({brand,handle:runtime,enabled:true});
 }
}catch{handle=unavailable;}
Deno.serve(handle);
