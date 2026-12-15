// Optional scoped acquisition; never commercial delivery.
// Keep withdrawal separately available when a professional or manual mode is suspended.
import {createManualHandoff} from './manualHandoff.mjs';
import {destinationKey} from './individualPreparation.mjs';
import {consentTokenHash} from './consentLifecycle.mjs';
import {createManualWithdrawalResolver} from './manualWithdrawal.mjs';
import {createRecipientConsentHandler} from './recipientConsentHandler.mjs';
const domains={'Dalil Tounes':'https://dalil-tounes.com','Lienora France':'https://lienora.fr'};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const blocked=()=>({status:'blocked',sent:false,deliveryVerified:false});
export function createManualPilotRuntime({brand,scopeId,verifySession,queryPrivate,allowProfessional,allowRecipient,emailIntake=null,enabled=false,config}){
 if(!Object.hasOwn(domains,brand)||!uuid(scopeId)||typeof verifySession!=='function'||typeof queryPrivate!=='function'||typeof allowProfessional!=='function'||typeof allowRecipient!=='function')throw Error('invalid-context');
 const origin=domains[brand];
 if(config?.recipientEnabled!==true)return Object.freeze({recipient:null,prepare:null});
 const {secret,withdrawalSecret,noticeVersion}=config;
 if(!Buffer.isBuffer(secret)||secret.length<32||!Buffer.isBuffer(withdrawalSecret)||withdrawalSecret.length<32||secret.equals(withdrawalSecret)||typeof noticeVersion!=='string'||!noticeVersion.trim()||noticeVersion.length>100)throw Error('invalid-context');
 const withdraw=digest=>queryPrivate('pilot_withdraw_consent',[scopeId,digest]);
 const resolver=createManualWithdrawalResolver({brand,secret:withdrawalSecret,readConfirmedChallenge:id=>queryPrivate('pilot_manual_challenge',[scopeId,id]),withdraw});
 const recipient=createRecipientConsentHandler({origin,brand,secret,manualWithdrawal:resolver,
  requestEmail:emailIntake?input=>emailIntake.request(input):undefined,
  emailOtp:emailIntake?{inspect:input=>emailIntake.inspectCode(input),confirm:input=>emailIntake.confirmCode(input)}:undefined,
  describe:({action,digest})=>action==='withdraw'?queryPrivate('pilot_withdraw_descriptor',[scopeId,digest]):emailIntake?.describe({action,digest})??null,
  lifecycle:{async act({method,action,value,explicit}){
   if(method!=='POST'||explicit!==true)return {status:'unconfirmed'};
   if(action==='confirm')return emailIntake?emailIntake.act({method,action,value,explicit}):{status:'unconfirmed'};
   if(action!=='withdraw')return {status:'unconfirmed'};
   try{return await withdraw(consentTokenHash(secret,brand,'withdraw',value))===true?{status:'withdrawn'}:{status:'unconfirmed'};}catch{return {status:'unconfirmed'};}
  }},
  allowRequest:()=>allowRecipient({kind:'recipient-consent'})
 });
 // Host must explicitly confirm that the independent public withdrawal route is installed and tested.
 // This flag is NOT proof by itself. It is never inferred from an existing preview or user input.
 if(enabled!==true||config.manualEnabled!==true||config.recipientRouteVerified!==true)return Object.freeze({recipient,prepare:null});
 const handoff=createManualHandoff({brand,origin,secret,withdrawalSecret,noticeVersion,allowRequest:ctx=>allowProfessional({kind:'manual-handoff',authContext:ctx}),
  async readSnapshot({draftId,authContext}){
   const c=await verifySession({scopeId,authorization:authContext?.authorization});
   if(!c||c.brand!==brand||c.scopeId!==scopeId||!uuid(c.ownerId)||!uuid(c.sessionId)||c.sessionVerified!==true||c.anonymous!==false||c.enabled!==true||c.connectEnabled!==true)return null;
   const args=[scopeId,c.ownerId,c.sessionId,draftId],base=await queryPrivate('pilot_manual_base',args);
   if(!base?.draft||!base.contact)return null;
   const channel=base.draft.channel,coordinate=channel==='email'?base.contact.email:base.contact.phone;
   const key=destinationKey({secret,brand,scope:scopeId,channel,coordinate});
   if(!key||typeof coordinate!=='string'||coordinate.length>254)return null;
   const snapshot=await queryPrivate('pilot_manual_snapshot',[...args,key,coordinate,noticeVersion]);
   if(!snapshot?.draft||!snapshot.contact||snapshot.draft.channel!==channel||snapshot.draft.revision!==base.draft.revision)return null;
   const current=channel==='email'?snapshot.contact.email:snapshot.contact.phone;
   if(current!==coordinate||destinationKey({secret,brand,scope:scopeId,channel,coordinate:current})!==key)return null;
   return {...snapshot,context:c};
  }
 });
 const prepare=async(req,ctx)=>{
  if(!req||typeof req!=='object'||Array.isArray(req)||req.scopeId!==scopeId)return blocked();
  const {scopeId:_,...request}=req;
  return handoff(request,ctx);
 };
 return Object.freeze({recipient,prepare});
}
