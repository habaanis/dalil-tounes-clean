import type {Approval} from './essentialApproval.ts';
import type {NotificationPlan} from './essentialNotificationRouting.ts';
// Pure orchestration contract. Real implementation must persist every transition
// with compare-and-swap and exclusive leases; no external calls are made here.
type Phase='approved'|'airtable_draft'|'synced_draft'|'publish_requested'|'published_verified'|'notification_queued'|'done'|'review';
export type State={approval:Approval;phase:Phase;version:number;airtableId:string|null;enterpriseId:string|null;reason?:string;notificationKey?:string;notificationOutcome?:'queued'|'manual_whatsapp'|'no_channel'|'sent'|'unknown'};
export type Event=
 | {kind:'airtable_draft';airtableId:string;sourceRequestId:string;approved:false;publication:'Brouillon'}
 | {kind:'synced_draft';airtableId:string;enterpriseId:string;approved:false;publication:'Brouillon';anonymousVisible:false}
 | {kind:'publish_requested';airtableId:string;enterpriseId:string;approvalStillValid:true}
 | {kind:'public_verified';airtableId:string;enterpriseId:string;approved:true;publication:'Publié';anonymousVisible:true;directoryVisible:true;essentialOnly:true}
 | {kind:'notification_plan';plan:NotificationPlan;persisted:true}
 | {kind:'notification_sent';key:string;providerId:string}
 | {kind:'uncertain';reason:string};
const rec=(x:string)=>/^rec[A-Za-z0-9]{14}$/.test(x);
const uuid=(x:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
export function initialState(approval:Approval):State{return {approval:structuredClone(approval),phase:'approved',version:0,airtableId:null,enterpriseId:null};}
export function nextAction(s:State):string|null {
  switch(s.phase){case 'approved':return 'reconcile_or_create_private_airtable_draft';case 'airtable_draft':return 'verify_private_supabase_draft';case 'synced_draft':return 'publish_exact_link_after_recheck';case 'publish_requested':return 'verify_public_directory';case 'published_verified':return 'persist_notification_plan';case 'notification_queued':return 'dispatch_claimed_notification';default:return null;}
}
export function advance(s:State,expectedVersion:number,event:Event):State {
  if(s.version!==expectedVersion)throw Error('stale_state');
  const result=(phase:Phase,extra:Partial<State>={}):State=>({...s,...extra,phase,version:s.version+1});
  const fail=()=>{throw Error('invalid_transition_or_evidence')};
  if(event.kind==='uncertain'){
    if(!nextAction(s))return fail() as never;
    return result('review',{reason:event.reason.slice(0,200),...(s.phase==='notification_queued'?{notificationOutcome:'unknown' as const}:{})});
  }
  if(s.phase==='approved'&&event.kind==='airtable_draft'&&rec(event.airtableId)&&event.airtableId!==s.approval.sourceAirtableId&&event.sourceRequestId===s.approval.requestId&&event.approved===false&&event.publication==='Brouillon')return result('airtable_draft',{airtableId:event.airtableId});
  if(s.phase==='airtable_draft'&&event.kind==='synced_draft'&&event.airtableId===s.airtableId&&uuid(event.enterpriseId)&&event.approved===false&&event.publication==='Brouillon'&&event.anonymousVisible===false)return result('synced_draft',{enterpriseId:event.enterpriseId});
  if(s.phase==='synced_draft'&&event.kind==='publish_requested'&&event.airtableId===s.airtableId&&event.enterpriseId===s.enterpriseId&&event.approvalStillValid===true)return result('publish_requested');
  if(s.phase==='publish_requested'&&event.kind==='public_verified'&&event.airtableId===s.airtableId&&event.enterpriseId===s.enterpriseId&&event.approved===true&&event.publication==='Publié'&&event.anonymousVisible===true&&event.directoryVisible===true&&event.essentialOnly===true)return result('published_verified');
  if(s.phase==='published_verified'&&event.kind==='notification_plan'&&event.persisted===true){
    const p=event.plan;
    if(p.kind==='none')return p.reason==='no_authorized_channel'?result('done',{notificationOutcome:'no_channel'}):result('review',{reason:'notification_not_eligible'});
    if(p.message.key!==`dalil-essential/${s.approval.requestId}/published/v1`)return fail() as never;
    if(p.kind==='manual_whatsapp')return result('done',{notificationOutcome:'manual_whatsapp',notificationKey:p.message.key});
    if(p.kind==='email')return result('notification_queued',{notificationOutcome:'queued',notificationKey:p.message.key});
  }
  if(s.phase==='notification_queued'&&event.kind==='notification_sent'&&event.key===s.notificationKey&&typeof event.providerId==='string'&&event.providerId.trim())return result('done',{notificationOutcome:'sent'});
  return fail() as never;
}
