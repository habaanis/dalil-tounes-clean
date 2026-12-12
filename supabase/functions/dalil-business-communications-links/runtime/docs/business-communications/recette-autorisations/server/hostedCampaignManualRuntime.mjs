import {Buffer} from 'node:buffer';
import {createHostedRecipientEmail} from './hostedRecipientEmail.mjs';
// Candidate composition of the already tested engines. Server only, not a deployed route.
import {createHostedCommunicationsHttp,hostedCommunicationsBrands} from './hostedCommunicationsHttp.mjs';
import {createHostedCommunicationsSqlAdapter} from './hostedCommunicationsSqlAdapter.mjs';
import {createProfessionalSessionGate} from './professionalSessionGate.mjs';
import {createCommunicationsRequestLimiter} from './requestLimits.mjs';
import {createCampaignLinks} from '../../recette-liens/server/campaignLinks.mjs';
import {createCampaignPublicationRepository} from '../../recette-liens/server/publicationRepository.mjs';
import {createManualPilotRuntime} from './manualPilotRuntime.mjs';
export function createHostedCampaignManualRuntime({brand,scopeId,rpc,getUser,campaignsEnabled=false,recipientEnabled=false,manualEnabled=false,recipientRouteVerified=false,recipientIntakeVerified=false,manualConfig,emailConfig}){
 const c=Object.hasOwn(hostedCommunicationsBrands,brand)?hostedCommunicationsBrands[brand]:null;
 if(!c||scopeId!==c.scopeId||typeof rpc!=='function'||typeof getUser!=='function')throw Error('invalid-context');
 const prefix=brand==='Dalil Tounes'?'dalil':'lienora';
 const call=async(name,args)=>{const r=await rpc(prefix+'_communications_'+name,args);if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('unavailable');return r.data;};
 const gate=createProfessionalSessionGate({brand,issuer:c.issuer,getUser,
  readSession:async({sessionId,userId})=>await call('reminder_session',{p_scope:scopeId,p_owner:userId,p_session:sessionId})===true?{id:sessionId,userId,active:true}:null,
  readAccess:async({ownerId,scopeId:requested})=>requested===scopeId&&await call('reminder_access',{p_scope:scopeId,p_owner:ownerId})===true?{brand,scopeId,ownerId,enabled:true,connectEnabled:true}:null});
 const adapter=(mode,context)=>createHostedCommunicationsSqlAdapter({brand,scopeId,rpc,mode,context});
 const rate=(queryPrivate,enabled)=>createCommunicationsRequestLimiter({brand,queryPrivate,enabled});
 function campaigns(queryPrivate,verifySession){
  const publication=createCampaignPublicationRepository({brand,queryPrivate});
  const find=code=>queryPrivate('pilot_campaign_find',[scopeId,code]);
  return createCampaignLinks({brand,verifySession,allowRequest:rate(queryPrivate,campaignsEnabled),readPublication:publication.readPublication,
   repository:{find,list:ctx=>queryPrivate('pilot_campaign_list',[scopeId,ctx.ownerId,ctx.sessionId]),
    create:async(ctx,row)=>await queryPrivate('pilot_campaign_change',[scopeId,ctx.ownerId,ctx.sessionId,'create',row.code,row.targetId,row.label])===true?find(row.code):null,
    revoke:async(ctx,code)=>await queryPrivate('pilot_campaign_change',[scopeId,ctx.ownerId,ctx.sessionId,'revoke',code,'',''])===true?find(code):null,
    recordRedirect:publication.recordRedirect}});
 }
 const no=async()=>false,notProfessional=async()=>null;
 const publicLinks=campaigns(adapter('campaign-public'),notProfessional);
 // Email acquisition is an independent, explicitly verified Dalil pilot only.
 const emailReady=brand==='Dalil Tounes'&&recipientEnabled===true&&recipientRouteVerified===true&&emailConfig?.enabled===true&&emailConfig.delivery?.mode==='pilot'&&emailConfig.delivery?.ready===true&&Buffer.isBuffer(emailConfig.invitationSecret)&&emailConfig.invitationSecret.length===32&&Buffer.isBuffer(manualConfig?.secret)&&manualConfig.secret.length===32&&Buffer.isBuffer(manualConfig?.withdrawalSecret)&&manualConfig.withdrawalSecret.length===32&&!manualConfig.secret.equals(manualConfig.withdrawalSecret)&&![manualConfig.secret,manualConfig.withdrawalSecret].some(s=>s.equals(emailConfig.invitationSecret));
 const emailIntake=emailReady?createHostedRecipientEmail({rpc,secret:manualConfig.secret,invitationSecret:emailConfig.invitationSecret,delivery:emailConfig.delivery,enabled:true}):null;
 // The public withdrawal adapter is never the authenticated professional adapter.
 let recipient;
 if(recipientEnabled===true){
  const queryPrivate=adapter('recipient');
  recipient=createManualPilotRuntime({brand,scopeId,verifySession:notProfessional,queryPrivate,allowProfessional:no,allowRecipient:rate(queryPrivate,true),emailIntake,enabled:false,config:{...manualConfig,recipientEnabled:true,manualEnabled:false,recipientRouteVerified:false}}).recipient;
 }
 const manualReady=manualEnabled===true&&recipientEnabled===true&&recipientRouteVerified===true&&recipientIntakeVerified===true;
 const makeProfessional=({context,authorization,origin})=>{
  const queryPrivate=adapter('professional',context);
  const verifySession=async input=>input?.scopeId===scopeId&&input.authorization===authorization?context:null;
  const links=campaigns(queryPrivate,verifySession);
  const manual=manualReady?createManualPilotRuntime({brand,scopeId,verifySession,queryPrivate,allowProfessional:rate(queryPrivate,true),allowRecipient:no,enabled:true,config:{...manualConfig,recipientEnabled:true,manualEnabled:true,recipientRouteVerified:true}}).prepare:null;
  return {manageCampaign:input=>links.manage(input,{authorization,origin}),prepareManual:manual||emailIntake?input=>input.operation==='invite'?emailIntake?.issue(context,{contactId:input.contactId,language:input.language}):manual?.(input,{authorization,origin}):undefined};
 };
 return createHostedCommunicationsHttp({brand,scopeId,verifySession:gate,makeProfessional,resolveCampaign:req=>publicLinks.resolve(req,{}),recipient,campaignsEnabled,recipientEnabled,manualEnabled,recipientRouteVerified,recipientIntakeVerified,emailIntakeEnabled:emailReady});
}
