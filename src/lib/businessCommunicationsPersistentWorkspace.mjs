// Bridge between the existing workspace commands and the candidate persistent repository.
import {applyWorkspaceCommand,workspaceDay} from './businessCommunicationsWorkspace.mjs';
export function restoredWorkspace(scope,snapshot){
 const {drafts,opportunities,history}=snapshot;
 const draftMap=new Map(drafts.map(d=>[d.id,d])),oppMap=new Map(opportunities.map(o=>[o.id,o]));
 return {scope,drafts,opportunities,history:history.flatMap(h=>{
  const d=h.draft_id?draftMap.get(h.draft_id):null,o=h.opportunity_id?oppMap.get(h.opportunity_id):null;
  if((!d&&!o)||(d&&o))return [];
  const event=h.event==='draft-created'&&d?'draft':h.event==='opportunity-created'&&o?'opportunity':h.event==='draft-updated'&&d?'draftUpdated':h.event==='opportunity-updated'&&o?'opportunityUpdated':null;
  return event?[{id:h.id,event,contactIds:d?d.contactIds:[o.contactId],label:(d||o).title,at:h.occurred_at}]:[];
 })};
}
export async function persistWorkspaceCommand({store,snapshot,scope,contacts,brand,instant,command}){
 const state=restoredWorkspace(scope,snapshot);
 const validationState={...state,history:state.history.slice(0,499)};
 const next=applyWorkspaceCommand(validationState,{scope,contacts,today:workspaceDay(brand,instant),instant,command});
 if(next===validationState)return;
 if(command.type==='draft'){
  const d=next.drafts.find(x=>x.id===command.eventId);
  if(!d)throw Error('invalid-command');
  await store.createDraft({id:d.id,contactIds:d.contactIds,title:d.title,body:d.body,channel:d.channel,purpose:d.purpose,reminderDate:d.reminderDate});
 }else if(command.type==='opportunity'){
  const o=next.opportunities.find(x=>x.id===command.eventId);
  if(!o)throw Error('invalid-command');
  await store.createOpportunity({id:o.id,contactId:o.contactId,title:o.title,stage:o.stage,reminderDate:o.reminderDate});
 }else if(command.type==='stage'){
  const o=snapshot.opportunities.find(x=>x.id===command.id);
  if(!o)throw Error('reload-required');
  await store.updateOpportunity({id:o.id,revision:o.revision,changes:{stage:command.stage}});
 }else if(command.type==='reminder'){
  const isDraft=command.kind==='draft';
  const original=(isDraft?snapshot.drafts:snapshot.opportunities).find(x=>x.id===command.id);
  if(!original)throw Error('reload-required');
  const changes=command.action==='done'?{reminderDone:true}:{reminderDate:command.reminderDate,reminderDone:false};
  const input={id:original.id,revision:original.revision,changes};
  if(isDraft)await store.updateDraft(input);else await store.updateOpportunity(input);
 }else throw Error('invalid-command');
}
