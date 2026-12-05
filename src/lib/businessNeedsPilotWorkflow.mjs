// Isolated in-memory workflow. Never use as an authorization or billing backend.
import { PILOT_CREDITS, normalizePilotPhone, validatePilotNeed, pilotExpiry, simulateUnlock, simulateRefund } from './businessNeedsPilot.mjs';

export const PILOT_SOURCES = Object.freeze(['site','app','phone','whatsapp']);
export const MAX_ALERTS = 10;
const clean = value => String(value ?? '').trim();
const normalized = value => clean(value).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const aliases = [
  ['coiffure','coiffeur','coiffeuse','hairdresser','حلاقة','حلاق','حلاقة نسائية'],
  ['traiteur','traiteurs','catering','متعهد حفلات','تموين'],
  ['electricite','electricien','electricienne','electrician','كهرباء','كهربائي'],
  ['plomberie','plombier','plumber','سباكة','سباك'],
  ['comptabilite','comptable','accountant','محاسبة','محاسب'],
];
const locations = [['mahdia','المهدية','مهدية'],['sousse','سوسة'],['tunis','تونس'],['monastir','المنستير','منستير']];
const canonical = (value, groups) => {
  const key=normalized(value);
  return groups.find(group=>group.some(item=>normalized(item)===key))?.[0] || key;
};
const categoryKey = value => canonical(value,aliases);
const locationKey = value => canonical(value,locations);
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
const dateISO = value => {
  const date=new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('invalid_date');
  return date.toISOString();
};
const isEligible = profile => profile.verified===true && profile.optIn===true && profile.active===true;
const result = (state,code,extra={}) => ({state,result:code,...extra});
const getRequest = (state,id) => state.requests.find(row=>row.id===id);
const withRequest = (state,row) => ({...state,requests:state.requests.map(item=>item.id===row.id?row:item)});

// Only opted-in, active, verified matching profiles; exact normalized category + governorate.
// Same city first. Stable ordering; no cross-region guessing.
export function matchPilotProfessionals(need, profiles) {
  const category=categoryKey(need.category), governorate=locationKey(need.governorate), city=locationKey(need.city);
  if (!category||!governorate) return [];
  const seen=new Set();
  return profiles.filter(profile=>isEligible(profile)&&clean(profile.id)&&profile.categories.some(value=>categoryKey(value)===category)&&locationKey(profile.governorate)===governorate)
    .sort((a,b)=>Number(locationKey(b.city)===city)-Number(locationKey(a.city)===city)||a.id.localeCompare(b.id))
    .filter(profile=>{if(seen.has(profile.id))return false;seen.add(profile.id);return true;})
    .slice(0,MAX_ALERTS).map(profile=>profile.id);
}
export function createPilotWorkflow(profiles) {
  const unique=[...new Map(profiles.filter(p=>clean(p.id)).map(p=>[p.id,p])).values()];
  return {profiles:unique,balances:Object.fromEntries(unique.filter(isEligible).map(p=>[p.id,PILOT_CREDITS])),requests:[],privateContacts:{},alerts:[],reports:[],contacts:[],ledger:[]};
}
// Separate private details from request metadata; never spread form input into public records.
export function submitPilotRequest(state,input,source,id,now) {
  if (!PILOT_SOURCES.includes(source)||!clean(id)) return result(state,'invalid_source');
  const error=validatePilotNeed(input);
  if(error)return result(state,error);
  if(getRequest(state,id))return result(state,'duplicate');
  const phone=normalizePilotPhone(input.contact_phone);
  const title=clean(input.title),description=clean(input.description);
  // Basic preview safeguard, not a substitute for human moderation or server redaction.
  const text=title+' '+description;
  if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(text)||/(?:\d[\s().+-]*){8,}/.test(text)) return result(state,'private_text');
  const createdAt=dateISO(now);
  const duplicate=state.requests.some(row=>['pending_review','published'].includes(row.status)&&row.consent&&(row.status==='pending_review'||Date.parse(row.expiresAt)>Date.parse(createdAt))&&
    categoryKey(row.category)===categoryKey(input.category)&&locationKey(row.governorate)===locationKey(input.governorate)&&normalized(row.title)===normalized(title)&&state.privateContacts[row.id]?.phone===phone);
  if(duplicate)return result(state,'duplicate');
  const row={id,source,createdAt,requesterKind:input.requesterKind,type:input.type,title,description,category:clean(input.category),city:clean(input.city),governorate:clean(input.governorate),urgency:input.urgency,deadline:input.deadline,budgetMin:clean(input.budget_min),budgetMax:clean(input.budget_max),consent:true,consentAt:createdAt,consentVersion:'pilot-v1',status:'pending_review',expiresAt:null,matchedIds:[],unlocks:[]};
  const contact={name:clean(input.contact_name),phone,whatsapp:input.sameWhatsApp?phone:normalizePilotPhone(input.whatsapp),email:clean(input.contact_email)};
  return result({...state,requests:[...state.requests,row],privateContacts:{...state.privateContacts,[id]:contact}},'submitted');
}
export function approvePilotRequest(state,id,now) {
  const row=getRequest(state,id);
  if(!row||row.status!=='pending_review'||!row.consent)return result(state,'unavailable');
  const approvedAt=dateISO(now),matchedIds=matchPilotProfessionals(row,state.profiles);
  const approved={...row,status:'published',approvedAt,expiresAt:pilotExpiry(row.urgency,approvedAt),matchedIds};
  // Alert payload contains only the request reference and public matching metadata, not coordinates or free text.
  const alerts=matchedIds.map(professionalId=>({requestId:id,professionalId,category:row.category,governorate:row.governorate,createdAt:approvedAt}));
  return result({...withRequest(state,approved),alerts:[...state.alerts,...alerts]},'approved');
}
export function closePilotRequest(state,id) {
  const row=getRequest(state,id);
  if(!row||!['pending_review','published'].includes(row.status))return result(state,'unavailable');
  return result(withRequest(state,{...row,status:row.status==='pending_review'?'rejected':'closed'}),'closed');
}
export function withdrawPilotConsent(state,id) {
  const row=getRequest(state,id);
  if(!row||!row.consent)return result(state,'unavailable');
  const contacts=state.contacts.filter(item=>item.requestId!==id);
  return result({...withRequest(state,{...row,consent:false,status:'closed'}),contacts},'withdrawn');
}
function currentlyAvailable(row,now) {
  const time=Date.parse(now);
  return Boolean(row?.consent&&row.status==='published'&&Number.isFinite(time)&&Date.parse(row.expiresAt)>time);
}
function profileAllowed(state,row,professionalId) {
  return row.matchedIds.includes(professionalId)&&state.profiles.some(profile=>profile.id===professionalId&&isEligible(profile));
}
export function readPilotContact(state,id,professionalId,now) {
  const row=getRequest(state,id);
  if(!currentlyAvailable(row,now)||!profileAllowed(state,row,professionalId)||!row.unlocks.some(item=>item.professionalId===professionalId&&!item.refunded))return null;
  return state.privateContacts[id] ? {...state.privateContacts[id]} : null;
}
export function unlockPilotRequest(state,id,professionalId,now) {
  const row=getRequest(state,id);
  if(!currentlyAvailable(row,now))return result(state,'unavailable');
  if(!profileAllowed(state,row,professionalId))return result(state,'ineligible');
  const transition=simulateUnlock({...row,balances:state.balances},professionalId,now);
  if(transition.result!=='unlocked')return result(state,transition.result);
  const {balances,unlocks}=transition.state;
  const next=withRequest(state,{...row,unlocks});
  return result({...next,balances,contacts:[...state.contacts,{requestId:id,professionalId,status:'to_contact'}],ledger:[...state.ledger,{requestId:id,professionalId,delta:-1,kind:'unlock',createdAt:dateISO(now)}]},'unlocked');
}
const refundable=['confirmed_fraud','platform_error','invalid_contact'];
const reportReasons=[...refundable,'quote_refused','no_reply','other'];
export function reportPilotRequest(state,id,professionalId,reason,now) {
  const row=getRequest(state,id);
  if(!row?.unlocks.some(item=>item.professionalId===professionalId&&!item.refunded)||!reportReasons.includes(reason))return result(state,'unavailable');
  if(state.reports.some(item=>item.requestId===id&&item.professionalId===professionalId&&item.status==='pending'))return result(state,'duplicate');
  return result({...state,reports:[...state.reports,{id:id+':'+professionalId+':'+state.reports.length,requestId:id,professionalId,reason,status:'pending',createdAt:dateISO(now)}]},'reported');
}
// Only the administrator simulation calls this; real authorization must be server-side.
export function decidePilotReport(state,reportId,verified,reason,now) {
  const report=state.reports.find(item=>item.id===reportId);
  if(!report||report.status!=='pending')return result(state,'unavailable');
  const row=getRequest(state,report.requestId);
  if(!row)return result(state,'unavailable');
  if(verified!==true||!refundable.includes(reason))return result({...state,reports:state.reports.map(item=>item.id===reportId?{...item,status:'rejected',decidedAt:dateISO(now)}:item)},'denied');
  const transition=simulateRefund({...row,balances:state.balances},report.professionalId,reason,true);
  if(transition.result!=='refunded')return result(state,transition.result);
  const {balances,unlocks}=transition.state;
  return result({...withRequest(state,{...row,unlocks}),balances,reports:state.reports.map(item=>item.id===reportId?{...item,status:'refunded',decisionReason:reason,decidedAt:dateISO(now)}:item),contacts:state.contacts.filter(item=>!(item.requestId===row.id&&item.professionalId===report.professionalId)),ledger:[...state.ledger,{requestId:row.id,professionalId:report.professionalId,delta:1,kind:'refund',createdAt:dateISO(now)}]},'refunded');
}
