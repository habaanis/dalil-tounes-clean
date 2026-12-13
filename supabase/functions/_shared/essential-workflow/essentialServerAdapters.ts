import { reconcileDraft, type DraftTransport } from './essentialAirtableAdapter.ts';
import { verifySyncedPrivateDraft, inspectPublicDirectory, type DirectoryReadTransport } from './essentialDirectoryProof.ts';
import { planEssentialNotification, type ContactEvidence } from './essentialNotificationRouting.ts';
import { isEssentialRequest } from './essentialRegistrationMessages.ts';
import { tunisianPhone, type Source, type Approval } from './essentialApproval.ts';
import { nextAction, type Event } from './essentialPublicationFlow.ts';
import type { EssentialAdapters, Lease } from './essentialWorker.ts';

// Composition is server-only. Dependencies must derive evidence independently;
// no endpoint or production write transport is installed by this module.
export interface EssentialServerPorts {
  airtable: DraftTransport;
  directory: DirectoryReadTransport;
  readAuthority(approval: Approval): Promise<{ source: Source; adminStillAuthorized: boolean; contact: ContactEvidence; duplicateClear: boolean; automationSafe: boolean }>;
  // Must recheck exact identity and conditional private state in the write transaction.
  publishExact(lease: Lease): Promise<void>;
  materializeDraft?(lease: Lease): Promise<Extract<Event,{kind:'synced_draft'}>>;
  // Independent observation of exact card in public annuaire, not just HTTP 200.
  observeDirectoryCard(lease: Lease): Promise<boolean>;
  claimedNotification(lease: Lease): Promise<unknown>;
  sendTransactionalEmail(message: { recipient: string; subject: string; text: string; key: string }): Promise<{ providerId: string }>;
}
const norm = (v: string | null) => (v ?? '').trim().replace(/\s+/g,' ');
export class EssentialServerAdapters implements EssentialAdapters {
  private readonly ports: EssentialServerPorts;
  constructor(ports: EssentialServerPorts) { this.ports=ports; }
  private async authority(lease: Lease) {
    const a=lease.state.approval;
    const e=await this.ports.readAuthority(a);
    const s=e.source;
    if(e.adminStillAuthorized!==true || e.duplicateClear!==true || e.automationSafe!==true ||
      !isEssentialRequest(s) || s.id!==a.requestId || s.statut!=='en_attente' || s.snapshotVersion!==a.sourceVersion ||
      s.synced_to_airtable!==true || s.airtable_record_id!==a.sourceAirtableId ||
      norm(s.nom_entreprise)!==a.draft.nom || norm(s.ville)!==a.draft.ville || tunisianPhone(s.telephone)!==a.draft.telephone) throw Error('authority_or_source_changed');
    return e;
  }
  private async publicProof(lease: Lease) {
    const {approval,airtableId,enterpriseId}=lease.state;
    if(!airtableId||!enterpriseId)throw Error('missing_link');
    await inspectPublicDirectory(approval,airtableId,enterpriseId,this.ports.directory);
    if(await this.ports.observeDirectoryCard(lease)!==true)throw Error('directory_card_unconfirmed');
  }
  async perform(action:string,lease:Lease):Promise<Event>{
    const s=lease.state,a=s.approval;
    if(action!==nextAction(s))throw Error('unexpected_action');
    const e=await this.authority(lease);
    switch(action){
      case 'reconcile_or_create_private_airtable_draft': {
        const row=await reconcileDraft(a,this.ports.airtable);
        return {kind:'airtable_draft',airtableId:row.id,sourceRequestId:a.requestId,approved:false,publication:'Brouillon'};
      }
      case 'verify_private_supabase_draft': {
        if(!s.airtableId)throw Error('missing_link');
        if(this.ports.materializeDraft)return this.ports.materializeDraft(lease);
        return verifySyncedPrivateDraft(a,await this.ports.airtable.read(s.airtableId),this.ports.directory);
      }
      case 'publish_exact_link_after_recheck': {
        if(!s.airtableId||!s.enterpriseId)throw Error('missing_link');
        const proof=await verifySyncedPrivateDraft(a,await this.ports.airtable.read(s.airtableId),this.ports.directory);
        if(proof.enterpriseId!==s.enterpriseId)throw Error('changed_link');
        await this.ports.publishExact(lease);
        return {kind:'publish_requested',airtableId:s.airtableId,enterpriseId:s.enterpriseId,approvalStillValid:true};
      }
      case 'verify_public_directory': {
        await this.publicProof(lease);
        return {kind:'public_verified',airtableId:s.airtableId!,enterpriseId:s.enterpriseId!,approved:true,publication:'Publié',anonymousVisible:true,directoryVisible:true,essentialOnly:true};
      }
      case 'persist_notification_plan': {
        await this.publicProof(lease);
        // Transactional only: marketing stays off until separate consent integration.
        const plan=planEssentialNotification(e.source,'published',{receiptStored:true,publicListingVerified:true,marketingAuthorized:false},e.contact);
        // Worker.complete commits the plan and outbox atomically.
        return {kind:'notification_plan',plan,persisted:true};
      }
      case 'dispatch_claimed_notification': {
        await this.publicProof(lease);
        const stored=await this.ports.claimedNotification(lease);
        const current=planEssentialNotification(e.source,'published',{receiptStored:true,publicListingVerified:true,marketingAuthorized:false},e.contact);
        // Compare explicit fields, not JSON object order (Postgres JSONB reorders keys).
        if(current.kind!=='email'||!stored||typeof stored!=='object')throw Error('notification_unconfirmed');
        const p=stored as typeof current;
        if(p.kind!=='email'||p.recipient!==current.recipient||p.message?.key!==current.message.key||p.message?.subject!==current.message.subject||p.message?.text!==current.message.text||p.message?.locale!==current.message.locale||s.notificationKey!==current.message.key)throw Error('notification_changed');
        const response=await this.ports.sendTransactionalEmail({recipient:current.recipient,subject:current.message.subject,text:current.message.text,key:current.message.key});
        if(typeof response.providerId!=='string'||!response.providerId.trim())throw Error('delivery_unknown');
        return {kind:'notification_sent',key:current.message.key,providerId:response.providerId};
      }
      default:throw Error('unknown_action');
    }
  }
}
