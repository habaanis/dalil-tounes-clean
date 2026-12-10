import {createBrowserCreationJournal} from './creation-recovery.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safe=v=>obj(v)&&v.environment==='simulation'&&v.canIssue===false&&v.canTransmit===false;
const minor=v=>Number.isSafeInteger(v)&&v>=0;
const fail=()=>{throw Error('FINANCE_UNAVAILABLE');};
const types={pdf:'application/pdf',xml:'application/xml',csv:'text/csv'};
export function amountMinor(value,market){
 const scale=market==='fr'?2:market==='tn'?3:0;
 if(!scale||typeof value!=='string'||value.length>24||!new RegExp(`^\\d+(?:[.,]\\d{1,${scale}})?$`).test(value.trim()))throw Error('INVALID_AMOUNT');
 const [whole,fraction='']=value.trim().replace(',','.').split('.');const n=Number(BigInt(whole)*10n**BigInt(scale)+BigInt(fraction.padEnd(scale,'0')));
 if(!minor(n)||n===0)throw Error('INVALID_AMOUNT');return n;
}
export function checkedFinanceSummary(s,{market,scopeId,contactId,invoiceId}){
 if(!['fr','tn'].includes(market)||!uuid(scopeId)||!uuid(contactId)||!uuid(invoiceId)||!obj(s)||s.scope_id!==scopeId||s.invoice_id!==invoiceId||s.contact_id!==contactId||s.currency!==(market==='fr'?'EUR':'TND')||s.environment!=='simulation'||s.can_issue!==false||s.can_transmit!==false||!['refund_due','credited','settled','partially_paid','unpaid'].includes(s.payment_status)||typeof s.overdue!=='boolean'||typeof s.due_on!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.due_on)||!Number.isFinite(Date.parse(s.due_on))||new Date(s.due_on).toISOString().slice(0,10)!==s.due_on)fail();
 const keys=['total_minor','paid_minor','credit_minor','refunded_minor','revision','balance_minor','refundable_minor'];
 if(keys.some(k=>!minor(s[k]))||s.total_minor===0||s.credit_minor>s.total_minor||s.paid_minor>s.total_minor)fail();
 const diff=BigInt(s.total_minor)-BigInt(s.credit_minor)-BigInt(s.paid_minor);
 if(BigInt(s.balance_minor)!==(diff>0n?diff:0n)||BigInt(s.refundable_minor)!==(diff<0n?-diff:0n))fail();
 return Object.freeze({...Object.fromEntries(keys.map(k=>[k,s[k]])),scope_id:scopeId,invoice_id:invoiceId,contact_id:contactId,currency:s.currency,due_on:s.due_on,payment_status:s.payment_status,overdue:s.overdue,environment:'simulation',can_issue:false,can_transmit:false});
}
export function createHostedFinanceClient({market,scopeId,contactId,ownerId,invoke,readiness,download,generateArchive,storage,locks,makeId=()=>globalThis.crypto.randomUUID()}={}){
 if(!['fr','tn'].includes(market)||![scopeId,contactId,ownerId].every(uuid)||typeof invoke!=='function'||typeof readiness!=='function')fail();
 const context=invoiceId=>({market,scopeId,contactId,invoiceId});
 const check=async()=>{const r=await readiness();if(!safe(r)||r.available!==true||r.scopeId!==scopeId||r.allowedContactId!==contactId||r.market!==market)fail();};
 // Separate namespace from the quote recovery journal. One opaque operation ID per invoice.
 const journal=invoiceId=>{if(!uuid(invoiceId))fail();return createBrowserCreationJournal({market,scopeId,ownerId,storage:{getItem:k=>storage.getItem(k+':finance:'+invoiceId),setItem:(k,v)=>storage.setItem(k+':finance:'+invoiceId,v),removeItem:k=>storage.removeItem(k+':finance:'+invoiceId)},locks:{request:(k,o,fn)=>locks.request(k+':finance:'+invoiceId,o,fn)}});};
 async function read(invoiceId){if(!uuid(invoiceId))fail();const r=await invoke('finance-read',{invoiceId});if(!safe(r)||!Array.isArray(r.payments)||r.payments.length>1000)fail();const summary=checkedFinanceSummary(r.summary,context(invoiceId));const seen=new Set();const payments=r.payments.map(p=>{if(!obj(p)||!uuid(p.id)||seen.has(p.id)||!minor(p.amount_minor)||p.amount_minor===0||!minor(p.remaining_minor)||p.remaining_minor>p.amount_minor||!minor(p.revision)||p.revision===0||p.revision>summary.revision)fail();seen.add(p.id);return Object.freeze({id:p.id,amount_minor:p.amount_minor,remaining_minor:p.remaining_minor,revision:p.revision});});return Object.freeze({summary,payments:Object.freeze(payments)});}
 async function status(invoiceId,operationId){const r=await invoke('finance-status',{invoiceId,operationId});if(!safe(r)||r.invoiceId!==invoiceId||r.operationId!==operationId||!['unknown','committed'].includes(r.status)||(r.status==='committed'&&(!minor(r.revision)||r.revision===0)))fail();return r;}
 async function recover(invoiceId,j){const pending=j.read();if(pending===null)return {view:await read(invoiceId),pending:false};const r=await status(invoiceId,pending);const view=await read(invoiceId);if(r.status==='committed'&&view.summary.revision>=r.revision){j.clear(pending);return {view,pending:false};}return {view,pending:true};}
 async function load(invoiceId){return journal(invoiceId).run(j=>recover(invoiceId,j));}
 async function record(invoiceId,kind,amount,originalPaymentId,confirm){
  if(!['payment','credit','refund'].includes(kind)||!minor(amount)||amount===0||confirm!==true||(kind==='refund'?!uuid(originalPaymentId):originalPaymentId!==null))fail();
  return journal(invoiceId).run(async j=>{
   if(j.read()!==null)return recover(invoiceId,j); // Never replay an ambiguous write automatically.
   const before=await read(invoiceId);const s=before.summary;
   if((kind==='payment'&&amount>s.balance_minor)||(kind==='credit'&&amount>s.total_minor-s.credit_minor)||(kind==='refund'&&(amount>s.paid_minor||!before.payments.some(p=>p.id===originalPaymentId&&p.remaining_minor>=amount))))throw Error('INVALID_AMOUNT');
   const operationId=makeId();if(!uuid(operationId))fail();j.save(operationId);
   try{const r=await invoke('finance-record',{invoiceId,operationId,kind,amountMinor:amount,originalPaymentId,confirmSimulation:true});if(!safe(r)||r.ok!==true||r.operation_id!==operationId||typeof r.replayed!=='boolean')fail();checkedFinanceSummary(r,context(invoiceId));}
   catch(e){if(e?.message==='INVALID_COMMAND'||e?.message==='STALE_OR_CONCURRENT'){j.clear(operationId);throw e;} }
   return recover(invoiceId,j);
  });
 }
 async function documents(invoiceId){if(!uuid(invoiceId))fail();const r=await invoke('documents-read',{invoiceId});if(!safe(r)||!Array.isArray(r.documents)||r.documents.length>100)fail();const seen=new Set();return Object.freeze(r.documents.map(d=>{if(!obj(d)||!uuid(d.id)||seen.has(d.id)||d.invoice_id!==invoiceId||!Object.hasOwn(types,d.format)||d.mime_type!==types[d.format]||d.object_name!==`${scopeId}/${d.id}.${d.format}`||!minor(d.revision)||d.revision<1||d.revision>1000000||!minor(d.byte_size)||d.byte_size<1||d.byte_size>52428800||typeof d.sha256!=='string'||! /^[0-9a-f]{64}$/.test(d.sha256))fail();seen.add(d.id);return Object.freeze({id:d.id,invoice_id:invoiceId,format:d.format,mime_type:d.mime_type,object_name:d.object_name,revision:d.revision,byte_size:d.byte_size,sha256:d.sha256});}));}
 async function archive(invoiceId,id){if(!uuid(id)||typeof download!=='function')fail();const d=(await documents(invoiceId)).find(x=>x.id===id);if(!d)fail();await check();const blob=await download(d.object_name);if(!(blob instanceof Blob)||blob.size!==d.byte_size)fail();const hash=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==d.sha256)fail();await check();return {name:`simulation-${d.id}.${d.format}`,blob:new Blob([blob],{type:d.mime_type})};}
 async function archiveCurrent(invoiceId){
  if(!uuid(invoiceId)||typeof generateArchive!=='function')fail();
  return journal(invoiceId).run(async j=>{
   const before=await recover(invoiceId,j);if(before.pending)fail();await check();
   const r=await generateArchive(invoiceId);
   if(!safe(r)||!uuid(r.id)||!minor(r.revision)||r.revision<1||r.revision>1000000||r.revision<before.view.summary.revision+1)fail();
   await check();const docs=await documents(invoiceId);if(!docs.some(d=>d.id===r.id&&d.revision===r.revision&&d.format==='pdf'))fail();
   const result=await recover(invoiceId,j);await check();return {...result,documents:docs};
  });
 }
 return Object.freeze({load,record,documents,archive,archiveCurrent,check});
}
