// Injected authenticated fetch; no localStorage, no secrets, no arbitrary URLs.
export function createBillingClient({scopeId,request,includeHistory=false}){
 const call=async(action,body={})=>{
  const r=await request({action,scopeId,...body});
  if(!r.ok){let code='UNAVAILABLE';try{code=(await r.json()).error||code;}catch{}throw Object.assign(Error(code),{code});}
  return ['download','pdpDownload'].includes(action)?r.blob():r.json();
 };
 return Object.freeze({historyEnabled:includeHistory===true,read:async invoiceId=>{const r=await call('read',{invoiceId,...(includeHistory===true?{includeHistory:true}:{})});if(includeHistory===true&&!r?.paymentHistory)throw Error('UNAVAILABLE');return r;},record:({invoiceId,operationId,kind,amountMinor,originalPaymentId=null})=>call('record',{invoiceId,operationId,kind,amountMinor,originalPaymentId}),download:documentId=>call('download',{documentId}),reminders:()=>call('reminders'),pdpStatus:()=>call('pdpStatus'),pdpDocuments:()=>call('pdpDocuments'),pdpDownload:kind=>call('pdpDownload',{kind})});
}
