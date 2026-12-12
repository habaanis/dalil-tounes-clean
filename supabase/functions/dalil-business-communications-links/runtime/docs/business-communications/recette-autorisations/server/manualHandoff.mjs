import {Buffer} from 'node:buffer';
// Server-only candidate. No actual dispatch, no production route.
// readSnapshot must verify the live authenticated session, pilot, draft and complete
// permission evidence from a consistent private read. A browser body is never authority.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {individualPreparation,normalizedDestination,destinationKey} from './individualPreparation.mjs';
import {consentDecision} from '../../../../src/lib/businessCommunicationsConsent.mjs';
import {createManualWithdrawalToken} from './manualWithdrawal.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const enc=v=>encodeURIComponent(v);
const crlf=v=>v.replace(/\r\n|\r|\n/g,'\r\n');
const invalidControls=v=>typeof v!=='string'||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const invalidTitle=v=>typeof v!=='string'||/[\x00-\x1f\x7f]/.test(v);
const footer={fr:'Pour ne plus recevoir ces communications :',en:'To stop receiving these communications:',ar:'لإلغاء الاشتراك في هذه الرسائل:'};
const origins={'Dalil Tounes':'https://dalil-tounes.com','Lienora France':'https://lienora.fr'};
const blocked=()=>({status:'blocked',sent:false,deliveryVerified:false});
const eq=(a,b)=>typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
function composer(channel,coordinate,title,body){
 if(channel==='whatsapp')return 'https://wa.me/'+coordinate.slice(1)+'?text='+enc(title+'\n\n'+body);
 const at=coordinate.lastIndexOf('@');
 return 'mailto:'+enc(coordinate.slice(0,at))+'@'+coordinate.slice(at+1)+'?subject='+enc(title)+'&body='+enc(crlf(body));
}
export function createManualHandoff({brand,origin,secret,withdrawalSecret,noticeVersion,readSnapshot,allowRequest,clock=()=>Date.now(),fixture=false}){
 const url=new URL(origin);
 if(!origins[brand]||url.origin!==origin||!(origin===origins[brand]||fixture===true&&url.protocol==='http:'&&url.hostname==='127.0.0.1')||!Buffer.isBuffer(secret)||secret.length<32||!Buffer.isBuffer(withdrawalSecret)||withdrawalSecret.length<32||secret.equals(withdrawalSecret)||typeof noticeVersion!=='string'||!noticeVersion||typeof readSnapshot!=='function'||typeof allowRequest!=='function')throw Error('invalid-context');
 const seal=(s,lang,bucket,key,proofId,body)=>createHmac('sha256',secret).update(JSON.stringify(['manual-handoff-v1',brand,origin,s.context.ownerId,s.context.scopeId,s.draft.id,s.draft.revision,s.contact.id,s.draft.channel,s.draft.title,body,key,proofId,lang,bucket])).digest('hex');
 return async function prepare(request,authContext){
  try{
   if(!request||typeof request!=='object'||Array.isArray(request)||!['inspect','open'].includes(request.operation)||!uuid(request.draftId)||!Number.isSafeInteger(request.revision)||request.revision<1||!Object.hasOwn(footer,request.language))return blocked();
   const allowed=request.operation==='inspect'?['operation','draftId','revision','language']:['operation','draftId','revision','language','receipt','explicit'];
   if(Object.keys(request).some(k=>!allowed.includes(k))||request.operation==='open'&&request.explicit!==true)return blocked();
   if(await allowRequest(authContext)!==true)return blocked();
   const s=await readSnapshot({draftId:request.draftId,authContext});
   if(!s||s.context?.brand!==brand||s.draft?.id!==request.draftId||s.draft.revision!==request.revision)return blocked();
   const instant=new Date(clock()).toISOString();
   const p=individualPreparation({...s,secret,noticeVersion,instant});
   if(p.status!=='preview-ready'||invalidTitle(p.title)||invalidControls(p.body))return blocked();
   const coordinate=normalizedDestination(p.channel,p.channel==='email'?s.contact.email:s.contact.phone);
   if(!coordinate)return blocked();
   const key=destinationKey({secret,brand,scope:s.context.scopeId,channel:p.channel,coordinate});
   const decision=consentDecision({brand,scope:s.context.scopeId,contactId:s.contact.id,channel:p.channel,destinationKey:key,events:s.evidence.events,instant,noticeVersion});
   // Only the verified double-opt-in challenge can support this reusable unsubscribe link.
   const proof=s.evidence.events.find(e=>e.proofId===decision.evidenceId&&e.contactId===s.contact.id&&e.source==='double-opt-in');
   const challenge=s.challenge;
   if(decision.status!=='allowed'||!proof||!challenge||challenge.confirmed!==true||!uuid(challenge.id)||proof.proofId!==challenge.id+':confirm'||challenge.scopeId!==s.context.scopeId||challenge.contactId!==s.contact.id||challenge.channel!==p.channel||challenge.destinationKey!==key||challenge.noticeVersion!==noticeVersion)return blocked();
   const token=createManualWithdrawalToken({secret:withdrawalSecret,brand,challengeId:challenge.id});
   const unsubscribe=origin+'/consentement?lang='+request.language+'#withdraw.'+token;
   const body=p.body.trim()+'\n\n'+footer[request.language]+'\n'+unsubscribe;
   const bucket=Math.floor(clock()/60000);
   const receipt=seal(s,request.language,bucket,key,proof.proofId,body);
   const link=composer(p.channel,coordinate,p.title,body);
   // A conservative URI length limit for mobile compatibility. No silent truncation.
   if(link.length>8000)return blocked();
   if(request.operation==='inspect')return {status:'ready',draftId:p.draftId,revision:p.revision,channel:p.channel,title:p.title,body,receipt,sent:false,deliveryVerified:false};
   if(![bucket,bucket-1].some(v=>eq(request.receipt,seal(s,request.language,v,key,proof.proofId,body))))return blocked();
   // This is a URL to a manual composer, not a send operation or delivery receipt.
   return {status:'composer-ready',channel:p.channel,url:link,sent:false,deliveryVerified:false};
  }catch{return blocked();}
 };
}
