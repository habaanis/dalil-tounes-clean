// Temporary private workspace. Pure functions; no database, browser storage, dispatch or permissions mutation.
import {localMarketDay} from './businessCommunications.mjs';
export const stages=Object.freeze(['new','interested','meeting','quote','negotiation','won','loyal','lost']);
export const groups=Object.freeze(['client','prospect','partner','supplier']);
const channels=['email','whatsapp'];
const validId=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160;
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const validInstant=v=>typeof v==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const cleanText=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('invalid-text');return v.trim()};
export function workspaceDay(brand,instant){if(!['Dalil Tounes','Lienora France'].includes(brand))throw Error('invalid-brand');return localMarketDay(brand==='Dalil Tounes'?'TN':'FR',instant)}
export function emptyWorkspace(scope){if(!validId(scope)&&!(typeof scope==='string'&&scope.length<=600&&scope.trim()))throw Error('invalid-scope');return {scope,drafts:[],opportunities:[],history:[]}}
function verifiedContacts(contacts){
 if(!Array.isArray(contacts))throw Error('invalid-contacts');
 const counts=new Map();
 for(const c of contacts)if(c&&validId(c.id))counts.set(c.id,(counts.get(c.id)||0)+1);
 return new Map(contacts.filter(c=>c&&counts.get(c.id)===1).map(c=>[c.id,c]));
}
export function draftAudience(contacts,kind,contactId=''){
 const index=verifiedContacts(contacts);
 if(kind==='individual')return index.has(contactId)?[contactId]:[];
 if(!groups.includes(kind))return [];
 // No silent truncation; the UI blocks oversized group drafts.
 return [...index.values()].filter(c=>c.kind===kind).map(c=>c.id).sort();
}
export function applyWorkspaceCommand(state,{scope,contacts,today,instant,command}){
 if(!state||state.scope!==scope||!validDay(today)||!validInstant(instant)||!command||!validId(command.eventId))throw Error('invalid-context');
 const index=verifiedContacts(contacts);
 if(state.history.some(x=>x.id===command.eventId))return state;
 if(state.history.length>=500)throw Error('session-limit');
 const when=command.reminderDate||null;
 if(when!==null&&(!validDay(when)||when<today))throw Error('invalid-reminder');
 let drafts=state.drafts,opportunities=state.opportunities,ids=[],label='',event;
 if(command.type==='draft'){
  if(!channels.includes(command.channel)||!['marketing','request'].includes(command.purpose))throw Error('invalid-channel');
  ids=draftAudience(contacts,command.audience,command.contactId);
  if(!ids.length||ids.length>50||(command.purpose==='request'&&command.audience!=='individual'))throw Error('invalid-audience');
  if(drafts.length>=100)throw Error('session-limit');
  label=cleanText(command.title,100);
  const body=cleanText(command.body,2000);
  // A draft is not eligible, prepared for transmission, sent or scheduled.
  drafts=[...drafts,{id:command.eventId,contactIds:ids,title:label,body,channel:command.channel,purpose:command.purpose,reminderDate:when,reminderDone:false,state:'draft',permission:'unverified',sent:false,deliveryVerified:false}];
  event='draft';
 }else if(command.type==='opportunity'){
  if(!index.has(command.contactId)||!stages.includes(command.stage))throw Error('invalid-opportunity');
  if(opportunities.length>=100)throw Error('session-limit');
  ids=[command.contactId];label=cleanText(command.title,100);
  opportunities=[...opportunities,{id:command.eventId,contactId:command.contactId,title:label,stage:command.stage,reminderDate:when,reminderDone:false}];
  event='opportunity';
 }else if(command.type==='stage'){
  const item=opportunities.find(x=>x.id===command.id);
  if(!item||!index.has(item.contactId)||!stages.includes(command.stage))throw Error('invalid-opportunity');
  if(item.stage===command.stage)return state;
  ids=[item.contactId];label=item.title;
  opportunities=opportunities.map(x=>x.id===item.id?{...x,stage:command.stage,reminderDone:command.stage==='won'||command.stage==='lost'?true:x.reminderDone}:x);
  event='stage';
 }else if(command.type==='reminder'){
  const item=command.kind==='draft'?drafts.find(x=>x.id===command.id):command.kind==='opportunity'?opportunities.find(x=>x.id===command.id):null;
  if(!item)throw Error('invalid-reminder');
  if(command.action==='schedule'){
   if(command.kind!=='draft'||when===null||(item.reminderDate&&!item.reminderDone))throw Error('invalid-reminder');
  }else if(!item.reminderDate||item.reminderDone)throw Error('invalid-reminder');
  ids='contactIds' in item?item.contactIds:[item.contactId];
  if(!ids.length||ids.some(id=>!index.has(id)))throw Error('invalid-audience');
  if(!['done','postpone','schedule'].includes(command.action))throw Error('invalid-reminder');
  if(command.action==='postpone'&&(when===null||when<=item.reminderDate))throw Error('invalid-reminder');
  label=item.title;
  const update=x=>x.id===item.id?{...x,reminderDone:command.action==='done',reminderDate:command.action==='done'?x.reminderDate:when}:x;
  if(command.kind==='draft')drafts=drafts.map(update);else opportunities=opportunities.map(update);
  event=command.action==='done'?'done':command.action==='schedule'?'scheduled':'postponed';
 }else throw Error('invalid-command');
 return {scope,drafts,opportunities,history:[{id:command.eventId,event,contactIds:ids,label,at:instant},...state.history]};
}
export function workspaceSummary(state,{scope,contacts,today}){
 if(!state||state.scope!==scope||!validDay(today))throw Error('invalid-context');
 const index=verifiedContacts(contacts);
 const drafts=state.drafts.filter(x=>x.contactIds.every(id=>index.has(id)));
 const opportunities=state.opportunities.filter(x=>index.has(x.contactId));
 const history=state.history.filter(x=>x.contactIds.every(id=>index.has(id)));
 const reminders=[
  ...drafts.map(x=>({...x,kind:'draft'})),
  ...opportunities.filter(x=>!['won','lost'].includes(x.stage)).map(x=>({...x,kind:'opportunity'}))
 ].filter(x=>x.reminderDate&&!x.reminderDone).map(x=>({id:x.id,kind:x.kind,title:x.title,date:x.reminderDate,priority:x.reminderDate<today?'overdue':x.reminderDate===today?'today':'future'})).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 return {drafts,opportunities,history,reminders,stats:{drafts:drafts.length,openOpportunities:opportunities.filter(x=>!['won','lost'].includes(x.stage)).length,remindersDue:reminders.filter(x=>x.priority!=='future').length,sent:0,deliveryVerified:0}};
}

 // Results from the authorized workspace view only; no fabricated conversion or delivery.
export function commercialResults(view){
 const drafts=view.drafts.filter(d=>d.contactIds.length>0&&d.state==='draft');
 const ids=new Set(drafts.map(d=>d.id));
 const planned=view.reminders.filter(r=>r.kind==='draft'&&ids.has(r.id));
 return {drafts:drafts.length,email:drafts.filter(d=>d.channel==='email').length,whatsapp:drafts.filter(d=>d.channel==='whatsapp').length,quote:view.opportunities.filter(o=>o.stage==='quote').length,customer:view.opportunities.filter(o=>o.stage==='won'||o.stage==='loyal').length,actions:new Set(view.history.map(h=>h.id)).size,planned:planned.length,due:planned.filter(r=>r.priority!=='future').length,upcoming:planned.filter(r=>r.priority==='future').length,visits:null,orders:null,delivered:null};
}
