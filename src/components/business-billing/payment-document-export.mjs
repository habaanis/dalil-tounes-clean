import {buildDownload} from './document-download.mjs';
import {checkedSummary,renderSummaryPdf,renderSummaryXml} from './payment-document-formats.mjs';
const types={csv:'text/csv;charset=utf-8',pdf:'application/pdf',xml:'application/xml'};
export async function exportPaymentRows(brand,contactId,rows,format='csv',locale='fr') {
 if(!Object.hasOwn(types,format)||!['fr','en','ar'].includes(locale)||!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('Invalid export');
 const scope={brand,ownerId:`DEMO-owner-${brand}`,profileId:`DEMO-profile-${brand}`,authorized:true};
 const files=new Map();
 const records=rows.map(row=>{
  const r=checkedSummary(brand,contactId,row);
  if(files.has(r.invoiceId))throw Error('Duplicate document');
  const amounts=['totalMinor','creditMinor','paidMinor','refundedMinor','balanceMinor'];
  const bytes=format==='pdf'?renderSummaryPdf(brand,contactId,row,locale):format==='xml'?renderSummaryXml(brand,contactId,row):new TextEncoder().encode('SIMULATION_ONLY;currency;minor_unit_scale;invoice;due_date;total_minor;credit_minor;paid_minor;refunded_minor;balance_minor\r\n'+['YES',r.currency,r.scale,r.invoiceId,r.dueDate,...amounts.map(k=>r[k])].join(';')+'\r\n');
  files.set(r.invoiceId,bytes);
  return {...scope,id:r.invoiceId,contactId,kind:'invoice',format,date:r.dueDate,bytes:bytes.length,originalRetained:true};
 });
 const result=await buildDownload(scope,records,records.map(r=>r.id),async id=>files.get(id));
 return records.length===1?{name:result.name,blob:new Blob([result.blob],{type:types[format]})}:result;
}
