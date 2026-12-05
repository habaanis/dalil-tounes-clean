// Candidate client repository. No use in production UI until explicitly enabled and verified.
// All actual authorization is enforced by the database. No transport, secrets or consent writes.
const brands={'Dalil Tounes':'dalil','Lienora France':'lienora'};
const stages=['new','interested','meeting','quote','negotiation','won','loyal','lost'];
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('invalid-text');return v.trim()};
const day=v=>{if(v===null)return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error('invalid-date');return v};
const rev=v=>{if(!Number.isSafeInteger(v)||v<1)throw Error('invalid-revision');return v};
const channel=v=>{if(!['email','whatsapp'].includes(v))throw Error('invalid-channel');return v};
const purpose=v=>{if(!['marketing','request'].includes(v))throw Error('invalid-purpose');return v};
const stage=v=>{if(!stages.includes(v))throw Error('invalid-stage');return v};
const id=v=>{if(!uuid(v))throw Error('invalid-id');return v.toLowerCase()};
const columns={drafts:'id,scope_id,owner_id,title,body,channel,purpose,reminder_date,reminder_done,revision,created_at,updated_at',opportunities:'id,scope_id,owner_id,contact_id,title,stage,reminder_date,reminder_done,revision,created_at,updated_at'};
export function createCommunicationsPersistence({client,brand,ownerId,scopeId,enabled=false}){
 if(!Object.prototype.hasOwnProperty.call(brands,brand)||!uuid(ownerId)||!uuid(scopeId)||!client)throw Error('invalid-context');
 const prefix=brands[brand], table=s=>prefix+'_communications_'+s;
 const verify=async()=>{
  if(enabled!==true)throw Error('disabled');
  const auth=await client.auth.getUser();
  if(auth.error||auth.data?.user?.id!==ownerId||auth.data.user.is_anonymous===true)throw Error('unauthorized');
  for(const name of [prefix+'_business_connect_pilots',table('pilots')]){
   const r=await client.from(name).select('scope_id,enabled').eq('scope_id',scopeId).maybeSingle();
   if(r.error||r.data?.scope_id!==scopeId||r.data.enabled!==true)throw Error('unavailable');
  }
 };
 const confirm=r=>{if(r?.error)throw Error('unconfirmed');return r?.data};
 const own=row=>row&&row.owner_id===ownerId&&row.scope_id===scopeId&&uuid(row.id);
 const bounded=async(kind,max)=>{
  const rows=confirm(await client.from(table(kind)).select(columns[kind]).eq('scope_id',scopeId).eq('owner_id',ownerId).order('id').limit(max+1));
  if(!Array.isArray(rows)||rows.length>max||rows.some(r=>!own(r))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('unconfirmed');
  return rows;
 };
 const getRow=async(kind,rowId)=>{
  const row=confirm(await client.from(table(kind)).select(columns[kind]).eq('scope_id',scopeId).eq('owner_id',ownerId).eq('id',rowId).maybeSingle());
  if(!own(row)||row.id!==rowId)throw Error('unconfirmed');
  return row;
 };
 const getRecipients=async(draftIds)=>{
  if(!draftIds.length)return [];
  const allowed=new Set(draftIds), rows=[];
  for(let offset=0;offset<=5000;offset+=250){
   const page=confirm(await client.from(table('draft_recipients')).select('draft_id,contact_id').in('draft_id',draftIds).order('draft_id').order('contact_id').range(offset,offset+249));
   if(!Array.isArray(page)||page.length>250||page.some(r=>!allowed.has(r.draft_id)||!uuid(r.contact_id)))throw Error('unconfirmed');
   rows.push(...page);if(rows.length>5000)throw Error('unconfirmed');
   if(page.length<250)break;
  }
  if(new Set(rows.map(r=>r.draft_id+':'+r.contact_id)).size!==rows.length)throw Error('unconfirmed');
  return rows;
 };
 const readHistory=async(field,ids)=>{
  if(!ids.length)return [];
  const set=new Set(ids);
  const rows=confirm(await client.from(table('history')).select('id,draft_id,opportunity_id,event,revision,occurred_at').in(field,ids).order('occurred_at',{ascending:false}).order('id',{ascending:false}).limit(500));
  if(!Array.isArray(rows)||rows.length>500||rows.some(r=>!uuid(r.id)||!set.has(r[field])||!['draft-created','draft-updated','opportunity-created','opportunity-updated'].includes(r.event)||!Number.isFinite(Date.parse(r.occurred_at))))throw Error('unconfirmed');
  return rows;
 };
 const load=async()=>{
  await verify();
  const [drafts,opportunities]=await Promise.all([bounded('drafts',100),bounded('opportunities',100)]);
  const [recipients,dh,oh]=await Promise.all([getRecipients(drafts.map(r=>r.id)),readHistory('draft_id',drafts.map(r=>r.id)),readHistory('opportunity_id',opportunities.map(r=>r.id))]);
  const [latestDrafts,latestOpps]=await Promise.all([bounded('drafts',100),bounded('opportunities',100)]);
  const signatures=rows=>JSON.stringify(rows.map(r=>[r.id,r.revision]));
  if(signatures(drafts)!==signatures(latestDrafts)||signatures(opportunities)!==signatures(latestOpps))throw Error('reload-required');
  await verify();
  return {drafts:drafts.map(r=>{
   const contactIds=recipients.filter(x=>x.draft_id===r.id).map(x=>x.contact_id);
   if(contactIds.length>50||(r.purpose==='request'&&contactIds.length>1))throw Error('unconfirmed');
   return {id:r.id,contactIds,title:r.title,body:r.body,channel:channel(r.channel),purpose:purpose(r.purpose),reminderDate:day(r.reminder_date),reminderDone:r.reminder_done===true,revision:rev(r.revision),state:'draft',permission:'unverified',sent:false,deliveryVerified:false,incomplete:contactIds.length===0};
  }),opportunities:opportunities.map(r=>({id:r.id,contactId:id(r.contact_id),title:r.title,stage:stage(r.stage),reminderDate:day(r.reminder_date),reminderDone:r.reminder_done===true,revision:rev(r.revision)})),history:[...dh,...oh].sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)||b.id.localeCompare(a.id)).slice(0,500)};
 };
 const createDraft=async(input)=>{
  const rowId=id(input.id),s=purpose(input.purpose);
  if(!Array.isArray(input.contactIds)||input.contactIds.length<1||input.contactIds.length>50)throw Error('invalid-audience');
  const ids=input.contactIds.map(id);
  if(new Set(ids).size!==ids.length||(s==='request'&&ids.length!==1))throw Error('invalid-audience');
  const args={p_id:rowId,p_scope:scopeId,p_title:text(input.title,100),p_body:text(input.body,2000),p_channel:channel(input.channel),p_purpose:s,p_contact_ids:ids,p_reminder_date:day(input.reminderDate??null)};
  await verify();
  const result=confirm(await client.rpc(table('create_draft'),args));
  if(result!==rowId)throw Error('unconfirmed');
  await verify();
  return rowId;
 };
 const createOpportunity=async(input)=>{
  const row={id:id(input.id),scope_id:scopeId,contact_id:id(input.contactId),title:text(input.title,100),stage:stage(input.stage),reminder_date:day(input.reminderDate??null)};
  await verify();
  const r=await client.from(table('opportunities')).insert(row).select(columns.opportunities).single();
  const actual=r.error?.code==='23505'?await getRow('opportunities',row.id):confirm(r);
  if(!own(actual)||Object.entries(row).some(([k,v])=>actual[k]!==v))throw Error('unconfirmed');
  await verify();return {id:actual.id,revision:rev(actual.revision)};
 };
 const update=async(kind,input)=>{
  if(!['drafts','opportunities'].includes(kind))throw Error('invalid-kind');
  const rowId=id(input.id),version=rev(input.revision),changes=input.changes;
  if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('invalid-changes');
  const allowed=kind==='drafts'?['title','body','reminderDate','reminderDone']:['title','stage','reminderDate','reminderDone'];
  const patch={};
  for(const [k,v] of Object.entries(changes)){
   if(!allowed.includes(k))throw Error('invalid-changes');
   if(k==='title')patch.title=text(v,100);
   else if(k==='body')patch.body=text(v,2000);
   else if(k==='stage')patch.stage=stage(v);
   else if(k==='reminderDate')patch.reminder_date=day(v);
   else if(k==='reminderDone'){if(typeof v!=='boolean')throw Error('invalid-changes');patch.reminder_done=v;}
  }
  if(!Object.keys(patch).length)throw Error('invalid-changes');
  await verify();
  const r=await client.from(table(kind)).update(patch).eq('scope_id',scopeId).eq('owner_id',ownerId).eq('id',rowId).eq('revision',version).select(columns[kind]).maybeSingle();
  const row=confirm(r);
  if(!own(row)||row.id!==rowId||row.revision!==version+1)throw Error('reload-required');
  await verify();return {id:rowId,revision:row.revision};
 };
 return Object.freeze({load,createDraft,createOpportunity,updateDraft:input=>update('drafts',input),updateOpportunity:input=>update('opportunities',input)});
}
