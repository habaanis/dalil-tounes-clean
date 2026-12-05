// In-memory pilot rules only: no persistence, real contacts or payments.
export const VALIDITY_HOURS = Object.freeze({ urgent:48, normal:168, low:720 });
export const MAX_UNLOCKS = 3;
export const PILOT_CREDITS = 5;
const trim = value => String(value ?? '').trim();
const types = ['supplier_search','service_provider_search','equipment_purchase','equipment_sale','liquidation','partnership','business_opportunity','other'];
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);

export function normalizePilotPhone(value) {
  let phone=trim(value).replace(/[\s().-]/g,'');
  if (phone.startsWith('00')) phone='+'+phone.slice(2);
  if (/^[0-9]{8}$/.test(phone)) return '+216'+phone;
  return /^\+[1-9][0-9]{6,14}$/.test(phone) ? phone : null;
}
export function pilotExpiry(urgency, approvedAt) {
  const start=new Date(approvedAt).getTime();
  if (!own(VALIDITY_HOURS,urgency)||!Number.isFinite(start)) throw new Error('invalid_validity');
  return new Date(start+VALIDITY_HOURS[urgency]*3600000).toISOString();
}
export function validatePilotNeed(input) {
  if (!['individual','company'].includes(input.requesterKind)||!types.includes(input.type)||!own(VALIDITY_HOURS,input.urgency)) return 'required';
  if (['title','description','contact_name','city','governorate','category','deadline'].some(key=>!trim(input[key]))) return 'required';
  if (input.requesterKind==='company'&&!trim(input.company_name)) return 'required';
  if (!normalizePilotPhone(input.contact_phone)) return 'phone';
  if (!input.sameWhatsApp&&trim(input.whatsapp)&&!normalizePilotPhone(input.whatsapp)) return 'whatsapp';
  if (trim(input.contact_email)&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(input.contact_email))) return 'email';
  const date=trim(input.deadline);
  const parsed=new Date(date+'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date) return 'date';
  const budgets=[input.budget_min,input.budget_max].filter(v=>trim(v)!=='').map(Number);
  if (budgets.some(v=>!Number.isFinite(v)||v<0)||(budgets.length===2&&budgets[0]>budgets[1])) return 'budget';
  if (input.consent!==true) return 'consent';
  return null;
}
export function simulateUnlock(state, professionalId, now) {
  const id=trim(professionalId);
  if (!id||!own(state.balances,id)) return {state,result:'ineligible'};
  const previous=state.unlocks.find(item=>item.professionalId===id);
  if (previous) return {state,result:previous.refunded?'refunded':'already_unlocked'};
  if (!state.consent||state.status!=='published') return {state,result:'unavailable'};
  const time=new Date(now).getTime(), expiry=new Date(state.expiresAt).getTime();
  if (!Number.isFinite(time)||!Number.isFinite(expiry)||time>=expiry) return {state,result:'expired'};
  if (state.unlocks.length>=MAX_UNLOCKS) return {state,result:'full'};
  const balance=state.balances[id];
  if (!Number.isInteger(balance)||balance<1) return {state,result:'insufficient'};
  return {result:'unlocked',state:{...state,balances:{...state.balances,[id]:balance-1},unlocks:[...state.unlocks,{professionalId:id,refunded:false}]}};
}
export function simulateRefund(state, professionalId, reason, verified) {
  if (verified!==true||!['confirmed_fraud','platform_error','invalid_contact'].includes(reason)) return {state,result:'denied'};
  const index=state.unlocks.findIndex(item=>item.professionalId===professionalId);
  if (index<0||!own(state.balances,professionalId)) return {state,result:'not_found'};
  if (state.unlocks[index].refunded) return {state,result:'already_refunded'};
  const balance=state.balances[professionalId];
  if (!Number.isInteger(balance)||balance<0) return {state,result:'invalid_balance'};
  // A refunded disclosure still occupies a slot; the contact may have been seen.
  return {result:'refunded',state:{...state,balances:{...state.balances,[professionalId]:balance+1},unlocks:state.unlocks.map((item,i)=>i===index?{...item,refunded:true}:item)}};
}
