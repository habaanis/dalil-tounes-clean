// Pure projection of the existing immutable financial event ledger. Recipe only.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>=0;
const check=v=>{if(!v)throw Error('UNAVAILABLE');};
export const maxHistory=10000;
export function projectPaymentHistory(row,events){
 check(row&&money(row.revision)&&row.revision<=maxHistory&&Array.isArray(events)&&events.length===row.revision);
 const ids=new Set(),payments=new Map();let paid=0,credit=0,refunded=0;
 for(const [i,e] of events.entries()){
  check(e&&e.scope_id===row.scope_id&&e.invoice_id===row.invoice_id&&uuid(e.operation_id)&&!ids.has(e.operation_id)&&e.revision===i+1&&money(e.amount_minor)&&e.amount_minor>0);
  ids.add(e.operation_id);
  if(e.kind==='payment'){check(e.original_payment_id===null);paid+=e.amount_minor;payments.set(e.operation_id,{id:e.operation_id,amountMinor:e.amount_minor,remainingMinor:e.amount_minor});}
  else if(e.kind==='credit'){check(e.original_payment_id===null);credit+=e.amount_minor;}
  else if(e.kind==='refund'){const p=payments.get(e.original_payment_id);check(p&&p.remainingMinor>=e.amount_minor);p.remainingMinor-=e.amount_minor;paid-=e.amount_minor;refunded+=e.amount_minor;}
  else check(false);
  check([paid,credit,refunded].every(money));
 }
 check(paid===row.paid_minor&&credit===row.credit_minor&&refunded===row.refunded_minor);
 return [...payments.values()].map(p=>Object.freeze(p));
}
export function verifyPaymentHistory(row,history){
 check(history&&history.revision===row.revision&&row.revision<=maxHistory&&Array.isArray(history.payments)&&history.payments.length<=row.revision);
 const seen=new Set();let remaining=0,refunded=0;
 const result=history.payments.map(p=>{check(p&&uuid(p.id)&&!seen.has(p.id)&&money(p.amountMinor)&&p.amountMinor>0&&money(p.remainingMinor)&&p.remainingMinor<=p.amountMinor);seen.add(p.id);remaining+=p.remainingMinor;refunded+=p.amountMinor-p.remainingMinor;check(money(remaining)&&money(refunded));return Object.freeze({id:p.id,amountMinor:p.amountMinor,remainingMinor:p.remainingMinor});});
 check(remaining===row.paid_minor&&refunded===row.refunded_minor);return result;
}
