// Dalil server-only composition. Never return credentials, hashes or confirmation secrets.
import {Buffer} from 'node:buffer';
import {createHmac,randomBytes} from 'node:crypto';
import {createRecipientEmailIntake} from './recipientEmailIntake.mjs';
import {normalizedDestination,destinationKey} from './individualPreparation.mjs';
const brand='Dalil Tounes',scopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af',noticeVersion='communications-marketing-v1';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)&&Buffer.from(v,'base64url').toString('base64url')===v;
const valid=c=>c?.brand===brand&&c.scopeId===scopeId&&uuid(c.ownerId)&&uuid(c.sessionId)&&c.sessionVerified===true&&c.anonymous===false&&c.enabled===true&&c.connectEnabled===true;
const unavailable=()=>({status:'unavailable'});
export function createHostedRecipientEmail({rpc,secret,invitationSecret,delivery,enabled=false}){
 if(typeof rpc!=='function'||![secret,invitationSecret].every(x=>Buffer.isBuffer(x)&&x.length===32)||secret.equals(invitationSecret)||typeof delivery?.send!=='function')throw Error('invalid-context');
 const active=()=>enabled===true&&delivery.mode==='pilot'&&delivery.ready===true;
 const call=async(name,args)=>{const r=await rpc('dalil_communications_'+name,{p_scope:scopeId,...args});if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('unavailable');return r.data;};
 const invitationHash=value=>createHmac('sha256',invitationSecret).update(JSON.stringify(['recipient-email-invite-v1',brand,scopeId,value])).digest('hex');
 const email=v=>normalizedDestination('email',v);
 const key=address=>destinationKey({secret,brand,scope:scopeId,channel:'email',coordinate:address});
 const match=(row,address)=>row?.brand===brand&&row.scopeId===scopeId&&uuid(row.id)&&email(row.email)===address;
 function engine(){
  // Fresh per-request closure: one verified invitation cannot authorize another request.
  let proof=null;
  return createRecipientEmailIntake({brand,scopeId,secret,noticeVersion,delivery,enabled:active(),
   allowRequest:async()=>await call('recipient_rate',{})===true,
   async verifyInitiation(q){
    if(q.brand!==brand||q.scopeId!==scopeId||!token(q.invitation)||email(q.email)!==q.email)return false;
    const h=invitationHash(q.invitation),k=key(q.email),row=await call('email_invite_read',{p_invitation:h,p_key:k,p_email:q.email});
    if(!match(row,q.email))return false;
    proof={h,k,row,address:q.email};return true;
   },
   repository:{
    async findContact(q){return proof&&q.scopeId===scopeId&&q.email===proof.address?proof.row:null;},
    async start(q){
     if(!proof||q.scopeId!==scopeId||q.contactId!==proof.row.id||q.email!==proof.address||q.destinationKey!==proof.k||q.channel!=='email'||q.noticeVersion!==noticeVersion)return false;
     const verified=proof;proof=null;
     return await call('email_code_start',{p_invitation:verified.h,p_contact:q.contactId,p_key:q.destinationKey,p_email:q.email,p_notice:q.noticeVersion,p_confirm:q.confirmHash,p_withdraw:q.withdrawHash,p_code_ref:q.challengeRef})===true;
    },
    findChallenge:q=>q.scopeId===scopeId?call('email_challenge',{p_confirm:q.confirmHash}):null,
    verifyCode:q=>q.scopeId===scopeId?call('email_code_verify',{p_code_ref:q.challengeRef,p_confirm:q.confirmHash}):false,
    confirm:q=>q.scopeId===scopeId&&q.explicit===true&&q.noticeVersion===noticeVersion?call('email_confirm',{p_contact:q.contactId,p_email:q.email,p_confirm:q.confirmHash,p_key:q.currentDestinationKey,p_notice:q.noticeVersion,p_explicit:true}):false,
    confirmCode:q=>q.scopeId===scopeId&&q.explicit===true&&q.noticeVersion===noticeVersion?call('email_code_confirm',{p_code_ref:q.challengeRef,p_contact:q.contactId,p_email:q.email,p_confirm:q.confirmHash,p_key:q.currentDestinationKey,p_notice:q.noticeVersion,p_explicit:true}):false
   }
  });
 }
 return Object.freeze({
  async issue(context,input){
   if(!active()||!valid(context)||!input||Array.isArray(input)||Object.keys(input).length!==2||!uuid(input.contactId)||!['fr','en','ar'].includes(input.language))return unavailable();
   try{
    const identity={p_owner:context.ownerId,p_session:context.sessionId,p_contact:input.contactId};
    const row=await call('email_contact',identity),address=email(row?.email);
    if(!address||!match(row,address)||row.id!==input.contactId)return unavailable();
    const value=randomBytes(32).toString('base64url');
    if(await call('email_issue',{...identity,p_invitation:invitationHash(value),p_key:key(address),p_email:address})!==true)return unavailable();
    // Invitation only, not a proof. Its raw value is shared manually by the authorized owner.
    return {status:'invitation-ready',url:'https://dalil-tounes.com/consentement?lang='+input.language+'#invite.'+value,sent:false,deliveryVerified:false};
   }catch{return unavailable();}
  },
  request:(input,context)=>engine().request(input,context),
  describe:input=>engine().describe(input),
  inspectCode:input=>engine().inspectCode(input),
  confirmCode:input=>engine().confirmCode(input),
  act:input=>engine().act(input)
 });
}
