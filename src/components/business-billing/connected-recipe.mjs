import {verifyPaymentHistory} from './payment-history.mjs';
// Controller for a fictional, France-only isolated browser recipe. Not a production adapter.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>=0;
const definitive=new Set(['INVALID_INPUT','INVALID_OPERATION','FORBIDDEN','UNAUTHORIZED']);
const kinds=new Set(['payment','credit','refund']);
export const recipeIds=Object.freeze({scopeId:'22222222-2222-4222-8222-222222222222',invoiceId:'88888888-8888-4888-8888-888888888888',documentId:'33333333-3333-4333-8333-333333333333'});
export function parseRecipeAmount(value){
 if(typeof value!=='string'||!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(value))throw Error('INVALID_INPUT');
 const [whole,fraction='']=value.replace(',','.').split('.');const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(!money(n)||n===0)throw Error('INVALID_INPUT');return n;
}
function invoiceRow(r){
 if(!r||r.environment!=='simulation'||r.can_issue!==false||r.can_transmit!==false||r.currency!=='EUR'||r.scope_id!==recipeIds.scopeId||r.invoice_id!==recipeIds.invoiceId||!uuid(r.contact_id)||!/^DEMO-[A-Za-z0-9_-]+$/.test(r.reference??'')||!/^\d{4}-\d{2}-\d{2}$/.test(r.due_on??'')||!['total_minor','paid_minor','credit_minor','refunded_minor','revision','balance_minor','refundable_minor'].every(k=>money(r[k]))||r.total_minor<1||r.paid_minor>r.total_minor||r.credit_minor>r.total_minor)throw Error('UNAVAILABLE');
 const delta=r.total_minor-r.credit_minor-r.paid_minor;
 if(r.balance_minor!==Math.max(delta,0)||r.refundable_minor!==Math.max(-delta,0))throw Error('UNAVAILABLE');
 return Object.freeze({...r});
}
export function createConnectedRecipe({client,makeId=()=>crypto.randomUUID()}={}){
 if(!client||!['read','record','download','reminders','pdpStatus','pdpDocuments','pdpDownload'].every(k=>typeof client[k]==='function'))throw Error('INVALID_INPUT');
 let row=null,pending=null,busy=false,closed=false,uncertain=false;
 const confirmedPayments=new Map();const acknowledged=new Set();let historyReady=false;
 const guard=()=>{if(closed||busy)throw Error('BUSY');};
 async function exclusive(fn){guard();busy=true;try{const result=await fn();if(closed)throw Error('CLOSED');return result;}finally{busy=false;}}
 async function read(){return exclusive(async()=>{try{const next=invoiceRow(await client.read(recipeIds.invoiceId));if(closed||row&&next.revision<row.revision)throw Error('UNAVAILABLE');if(client.historyEnabled===true){const items=verifyPaymentHistory(next,next.paymentHistory);confirmedPayments.clear();for(const p of items)confirmedPayments.set(p.id,p);historyReady=true;}row=next;return row;}catch(e){if(client.historyEnabled===true){row=null;confirmedPayments.clear();historyReady=false;}throw e;}});}
 async function record(){return exclusive(async()=>{
  if(!pending)throw Error('INVALID_INPUT');
  try{const r=invoiceRow(await client.record(pending));if(closed||r.operation_id!==pending?.operationId||typeof r.replayed!=='boolean'||row&&r.revision<row.revision)throw Error('UNAVAILABLE');const command=pending;
   if(!acknowledged.has(command.operationId)){
    if(command.kind==='payment')confirmedPayments.set(command.operationId,Object.freeze({id:command.operationId,amountMinor:command.amountMinor,remainingMinor:command.amountMinor}));
    if(command.kind==='refund'&&confirmedPayments.has(command.originalPaymentId)){
     const p=confirmedPayments.get(command.originalPaymentId);confirmedPayments.set(p.id,Object.freeze({...p,remainingMinor:Math.max(0,p.remainingMinor-command.amountMinor)}));
    }
    acknowledged.add(command.operationId);
   }
   row=r;pending=null;uncertain=false;if(client.historyEnabled===true){historyReady=false;confirmedPayments.clear();}return row;}
  catch(e){if(!uncertain&&definitive.has(e?.code))pending=null;else uncertain=true;throw e;}
 });}
 return Object.freeze({read,async submit(kind,value,originalPaymentId=null){guard();if(!row||pending||(client.historyEnabled===true&&!historyReady)||!kinds.has(kind)||(kind==='refund'?!uuid(originalPaymentId):originalPaymentId!==null))throw Error('INVALID_INPUT');const id=makeId();if(!uuid(id))throw Error('INVALID_INPUT');const amountMinor=parseRecipeAmount(value);if(client.historyEnabled===true&&kind==='refund'&&(amountMinor>row.refundable_minor||amountMinor>(confirmedPayments.get(originalPaymentId)?.remainingMinor??0)))throw Error('INVALID_INPUT');pending=Object.freeze({invoiceId:recipeIds.invoiceId,operationId:id,kind,amountMinor,originalPaymentId});return record();},retry:record,
  async download(){return exclusive(async()=>{const blob=await client.download(recipeIds.documentId);if(!(blob instanceof Blob)||blob.type!=='text/csv'||blob.size<1||blob.size>50*1024*1024)throw Error('UNAVAILABLE');return blob;});},
  async reminders(){return exclusive(async()=>{const r=await client.reminders();if(r?.environment!=='simulation'||r.channel!=='owner_reminder_preview'||r.dispatchAllowed!==false||!Array.isArray(r.items)||r.items.length>100||!r.items.every(x=>x.invoiceId===recipeIds.invoiceId&&money(x.balanceMinor)&&x.balanceMinor>0))throw Error('UNAVAILABLE');return r.items.length;});},
  async pdpStatus(){return exclusive(async()=>{const r=await client.pdpStatus();const states=['available_to_recipient','platform_available','validated','uploaded','unconfirmed'];if(r?.environment!=='sandbox'||r.source!=='existing_lot25_evidence'||r.productionAllowed!==false||r.submissionAllowed!==false||r.paymentStatusInferred!==false||![r.invoice,r.credit].every(x=>states.includes(x?.stage)&&typeof x.reviewRequired==='boolean'))throw Error('UNAVAILABLE');return Object.freeze({invoice:r.invoice.stage,credit:r.credit.stage,reviewRequired:r.invoice.reviewRequired||r.credit.reviewRequired});});},
  async pdpDocuments(){return exclusive(async()=>{const r=await client.pdpDocuments();if(r?.environment!=='sandbox'||r.productionAllowed!==false||r.paymentStatusInferred!==false||r.cryptographicProviderSignatureVerified!==false||!Array.isArray(r.documents)||r.documents.length!==2||!r.documents.every((d,i)=>d.kind===['invoice','credit'][i]&&d.reference===['TEST-LIENORA-4F5604C994F24AF0','TEST-LIENORA-85AEDBDE000E4D6D'][i]&&d.buyerInvoiceId===['2850452','2850765'][i]&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.bytes<=5000000&&/^[a-f0-9]{64}$/.test(d.sha256)))throw Error('UNAVAILABLE');return r.documents.map(d=>Object.freeze({...d}));});},
  async pdpDownload(kind){return exclusive(async()=>{if(!['invoice','credit'].includes(kind))throw Error('INVALID_INPUT');const blob=await client.pdpDownload(kind);if(!(blob instanceof Blob)||blob.type!=='application/xml'||blob.size<1||blob.size>5000000)throw Error('UNAVAILABLE');return blob;});},
  snapshot:()=>Object.freeze({row,pending,busy,closed,payments:Object.freeze([...confirmedPayments.values()])}),close(){closed=true;row=null;pending=null;confirmedPayments.clear();acknowledged.clear();}
 });
}
// Deliberately only accessible on a loopback browser fixture, never from a published app.
export function createRecipeTransport({origin,fetchImpl=fetch}={}){
 const u=new URL(origin);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.origin!==origin)throw Error('INVALID_INPUT');
 const actions=new Set(['read','record','download','reminders','pdpStatus','pdpDocuments','pdpDownload']);
 return async body=>{if(!actions.has(body?.action)||body.scopeId!==recipeIds.scopeId)throw Error('INVALID_INPUT');return fetchImpl(origin+'/__billing_recipe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});};
}
