import { EssentialServerAdapters, type EssentialServerPorts } from './essentialServerAdapters.ts';
import { scopedDraftTransport, materializePrivateDraft } from './essentialDraftTransfer.ts';
import { publishExact, verifyPublishedAirtable } from './essentialPublishExact.ts';
import { closeExact, transactionalSender } from './essentialFinish.ts';
import { EssentialPostgresStore, type ServiceRpc } from './essentialPostgresStore.ts';
import { runEssentialStep, type EssentialStore, type Lease } from './essentialWorker.ts';
import { type State } from './essentialPublicationFlow.ts';
import { type DraftTransport } from './essentialAirtableAdapter.ts';
import { type DirectoryReadTransport } from './essentialDirectoryProof.ts';

// Internal composition only. No browser endpoint, scheduler or production activation.
// Independent authority and actual UI proof MUST be implemented by the hosting server.
export type IntegratedPorts = {
 service: ServiceRpc;
 airtable: DraftTransport;
 directory: DirectoryReadTransport;
 readAuthority: (lease: Lease) => ReturnType<EssentialServerPorts['readAuthority']>;
 assertLiveAuthority: (lease: Lease) => Promise<boolean>;
 observeDirectoryCard: (state: State) => Promise<boolean>;
 airtableToken: string;
 resendKey: string;
 enabled: boolean;
 emailEnabled: boolean;
 fetcher: typeof fetch;
};
export type IntegratedResult = 'disabled'|'idle'|'advanced'|'review'|'lease_lost'|'closed'|'closure_review';
export async function runIntegratedStep(id: string,p: IntegratedPorts):Promise<IntegratedResult>{
 if(p.enabled!==true)return 'disabled';
 const db=new EssentialPostgresStore(p.service);
 let committed:State|undefined;
 const store:EssentialStore={claim:requestId=>db.claim(requestId),async complete(lease,next,event){
  const ok=await db.complete(lease,next,event);if(ok)committed=next;return ok;
 }};
 const result=await runEssentialStep(store,{async perform(action,lease){
  const s=lease.state;
  if(await p.assertLiveAuthority(lease)!==true)throw Error('authority_or_lease_unconfirmed');
  const guarded=()=>p.assertLiveAuthority(lease);
  const airtable=scopedDraftTransport(p.airtable,s.approval,p.airtableToken,p.enabled,guarded,p.fetcher);
  const sender=transactionalSender(p.resendKey,p.emailEnabled,p.fetcher);
  const adapter=new EssentialServerAdapters({airtable,directory:p.directory,
   readAuthority:()=>p.readAuthority(lease),
   materializeDraft:async l=>{if(await guarded()!==true)throw Error('authority_or_lease_unconfirmed');return materializePrivateDraft(l,airtable,p.directory,p.service,p.enabled);},
   publishExact:l=>publishExact(l,airtable,p.directory,p.service,p.airtableToken,p.enabled,guarded,p.fetcher),
   observeDirectoryCard:async l=>!!l.state.airtableId&&verifyPublishedAirtable(await airtable.read(l.state.airtableId),l.state.approval,l.state.airtableId)&&await p.observeDirectoryCard(l.state),
   claimedNotification:l=>db.claimedNotification(l),
   sendTransactionalEmail:async m=>{if(await guarded()!==true)throw Error('authority_or_lease_unconfirmed');return sender(m);}
  });
  return adapter.perform(action,lease);
 }},id);
 // Only the invocation which actually committed DONE may attempt closure.
 // If the process crashes here, or a provider response is ambiguous, recovery
 // requires manual reconciliation; no automatic replay of external mutations.
 if(result!=='advanced'||!committed||committed.phase!=='done')return result;
 const final:State=committed;
 try{
  await closeExact(final,p.airtable,p.directory,p.service,p.airtableToken,p.enabled,()=>p.observeDirectoryCard(final),p.fetcher);
  return 'closed';
 }catch{return 'closure_review';}
}
