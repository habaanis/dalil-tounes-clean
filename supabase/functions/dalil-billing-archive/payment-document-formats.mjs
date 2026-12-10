import {checkedFinanceSummary} from './hosted-finance.mjs';
// Local, non-fiscal payment summaries. No UBL, fiscal numbering or transmission.
const enc=new TextEncoder();
const keys=['totalMinor','creditMinor','paidMinor','refundedMinor','balanceMinor'];
const id=s=>typeof s==='string'&&/^DEMO-[A-Za-z0-9_-]{1,100}$/.test(s);
export function checkedSummary(brand,contactId,row){
 if(!['fr','tn'].includes(brand)||!id(contactId)||!row||row.contactId!==contactId||!id(row.invoiceId)||!row.invoiceId.startsWith(`DEMO-payment-invoice-${brand}-`)||row.environment!=='simulation'||row.canIssue!==false||row.canTransmit!==false)throw Error('Scoped fictional summary required');
 const d=row.dueDate;
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw Error('Invalid due date');
 if(keys.some(k=>!Number.isSafeInteger(row[k])||row[k]<0)||row.totalMinor<=0||row.creditMinor>row.totalMinor||row.paidMinor>row.totalMinor-row.creditMinor||row.balanceMinor!==row.totalMinor-row.creditMinor-row.paidMinor)throw Error('Invalid summary amounts');
 const currency=brand==='fr'?'EUR':'TND', scale=brand==='fr'?2:3;
 return Object.freeze({currency,scale,brand,invoiceId:row.invoiceId,contactId,dueDate:d,...Object.fromEntries(keys.map(k=>[k,row[k]]))});
}
const decimal=(n,scale)=>{const a=BigInt(n),p=10n**BigInt(scale);return `${a/p}.${String(a%p).padStart(scale,'0')}`;};
// IDs and dates are restricted before this renderer. Values are nevertheless escaped.
const xmlEscape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function renderSummaryXml(brand,contactId,row){
 const r=checkedSummary(brand,contactId,row);
 const tag=(k,v)=>`  <${k}>${xmlEscape(v)}</${k}>`;
 return enc.encode(['<?xml version="1.0" encoding="UTF-8"?>','<PaymentSummary xmlns="urn:lienora:internal:payment-summary:1" environment="simulation" fiscal="false" transmissionAllowed="false">',...['brand','currency','scale','invoiceId','contactId','dueDate',...keys].map(k=>tag(k,r[k])),'</PaymentSummary>',''].join('\n'));
}
// Portable browser PDF: WinAnsi labels, PDF base fonts, no external resource.
// Arabic UI uses the English document variant until proper embedded RTL fonts exist.
const labels={fr:{title:'Suivi de facturation',warning:'SIMULATION - DOCUMENT NON FISCAL',id:'Référence fictive',contact:'Contact fictif',due:'Échéance',items:['Montant initial','Avoirs','Encaissé net','Remboursements cumulés','Reste à encaisser'],foot:'Aucun document fiscal émis. Aucun paiement ni transmission réel.'},en:{title:'Billing summary',warning:'SIMULATION - NON-FISCAL DOCUMENT',id:'Fictional reference',contact:'Fictional contact',due:'Due date',items:['Initial amount','Credits','Net received','Total refunds','Outstanding'],foot:'No fiscal document issued. No actual payment or transmission.'}};
const literal=s=>`(${Array.from(String(s),c=>{const code=c.charCodeAt(0);if(code>255)throw Error('Unsupported PDF character');return code>126||code<32?'\\'+code.toString(8).padStart(3,'0'):/[\\()]/.test(c)?'\\'+c:c;}).join('')})`;
export function renderSummaryPdf(brand,contactId,row,locale='fr'){
 return renderCheckedPdf(checkedSummary(brand,contactId,row),locale,false);
}
// A separately checked, non-fiscal snapshot of the hosted simulation. Not an archive.
export function renderHostedSummaryPdf(brand,scopeId,contactId,invoiceId,summary,locale='fr'){
 const s=checkedFinanceSummary(summary,{market:brand,scopeId,contactId,invoiceId});
 return renderCheckedPdf({invoiceId,contactId,dueDate:s.due_on,currency:s.currency,scale:brand==='fr'?2:3,totalMinor:s.total_minor,creditMinor:s.credit_minor,paidMinor:s.paid_minor,refundedMinor:s.refunded_minor,balanceMinor:s.balance_minor,refundableMinor:s.refundable_minor},locale,true);
}
// Server-only canonical archived rendering: one immutable French PDF per finance revision.
export function renderArchivedSummaryPdf(brand,scopeId,contactId,invoiceId,summary){
 const s=checkedFinanceSummary(summary,{market:brand,scopeId,contactId,invoiceId});
 return renderCheckedPdf({invoiceId,contactId,dueDate:s.due_on,currency:s.currency,scale:brand==='fr'?2:3,totalMinor:s.total_minor,creditMinor:s.credit_minor,paidMinor:s.paid_minor,refundedMinor:s.refunded_minor,balanceMinor:s.balance_minor,refundableMinor:s.refundable_minor,revision:s.revision},'fr',true,true);
}
function renderCheckedPdf(r,locale,hosted,archived=false){
 if(!['fr','en','ar'].includes(locale))throw Error('Invalid locale');
 const t=labels[locale==='fr'?'fr':'en'];
 const text=(x,y,size,s,font='F1')=>`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${literal(s)} Tj ET\n`;
 const wrap=(s)=>String(s).match(/.{1,55}/g)??[''];
 let stream='0.13 0.30 0.23 rg\n'+text(44,788,24,t.title,'F2')+'0.30 0.30 0.30 rg\n'+text(44,755,11,t.warning,'F2')+'0.83 0.83 0.83 RG 44 738 m 551 738 l S\n0.12 0.12 0.12 rg\n';
 let y=708;
 for(const [k,v] of [[t.id,r.invoiceId],[t.contact,r.contactId],[t.due,r.dueDate]]){
  stream+=text(44,y,10,k,'F2');y-=19;for(const line of wrap(v)){stream+=text(44,y,11,line);y-=16;}y-=13;
 }
 y-=9;stream+='0.83 0.83 0.83 RG 44 '+(y+12)+' m 551 '+(y+12)+' l S\n';
 const rowKeys=hosted?[...keys,'refundableMinor']:keys;
 for(let i=0;i<rowKeys.length;i++){const last=i===rowKeys.length-1,sz=last?15:11;
  if(last)stream+=`0.93 0.96 0.94 rg 40 ${y-15} 515 42 re f\n0.13 0.30 0.23 rg\n`;
  else stream+='0.12 0.12 0.12 rg\n';
  stream+=text(48,y,sz,i===5?(locale==='fr'?'À rembourser':'Refund due'):t.items[i],last?'F2':'F1');
  stream+=text(324,y,sz,`${decimal(r[rowKeys[i]],r.scale)} ${r.currency}`,last?'F2':'F1');y-=39;
 }
 stream+='0.35 0.35 0.35 rg\n'+text(44,70,10,t.foot)+text(44,53,9,archived?'Archive de simulation - revision '+r.revision:hosted?(locale==='fr'?'Instantané local - non archivé':'Local snapshot - not archived'):'1 / 1');
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',`<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}endstream`];
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(enc.encode(pdf).length);pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
 const start=enc.encode(pdf).length;pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
 return enc.encode(pdf);
}
