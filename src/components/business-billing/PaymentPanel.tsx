import {useState} from 'react';
import {exportPaymentRows} from './payment-document-export.mjs';
import {createPaymentPanel} from './payment-panel-model.mjs';
import type {PaymentRow} from './payment-panel-model.mjs';
const messages={
  "fr": {
    "heading": "Mes factures — simulation",
    "notice": "Données fictives, aucun document fiscal, paiement ou rappel envoyé. Aucun enregistrement permanent.",
    "billed": "Facturé",
    "credits": "Avoirs",
    "paid": "Encaissé net",
    "balance": "Reste à encaisser",
    "late": "En retard",
    "client": "Client fictif",
    "choose": "Choisir",
    "createTitle": "Créer une facture fictive indépendante",
    "total": "Montant TTC fictif",
    "due": "Échéance",
    "create": "Créer la simulation",
    "history": "Historique et opérations simulées",
    "invoice": "Facture",
    "operation": "Opération",
    "payment": "Règlement",
    "credit": "Avoir",
    "refund": "Remboursement",
    "initial": "Règlement initial",
    "amount": "Montant",
    "simulate": "Simuler",
    "export": "Exporter tout le client (ZIP si plusieurs)",
    "exportOne": "Télécharger la fiche sélectionnée",
    "format": "Format de la fiche non fiscale",
    "xmlNotice": "XML interne, non UBL. PDF de suivi, non fiscal.",
    "reminders": "relance(s) potentielle(s), aucun envoi.",
    "error": "Action impossible : vérifiez les montants, la sélection et les dates.",
    "aria": "Simulation de facturation"
  },
  "en": {
    "heading": "My invoices — simulation",
    "notice": "Fictional data only. No fiscal document, payment or reminder sent. Nothing saved permanently.",
    "billed": "Invoiced",
    "credits": "Credit notes",
    "paid": "Net received",
    "balance": "Outstanding",
    "late": "Overdue",
    "client": "Fictional customer",
    "choose": "Choose",
    "createTitle": "Create a standalone fictional invoice",
    "total": "Fictional total including tax",
    "due": "Due date",
    "create": "Create simulation",
    "history": "History and simulated operations",
    "invoice": "Invoice",
    "operation": "Operation",
    "payment": "Payment",
    "credit": "Credit note",
    "refund": "Refund",
    "initial": "Original payment",
    "amount": "Amount",
    "simulate": "Simulate",
    "export": "Export all for this customer (ZIP if several)",
    "exportOne": "Download selected summary",
    "format": "Non-fiscal summary format",
    "xmlNotice": "Internal XML, not UBL. Non-fiscal PDF summary.",
    "reminders": "potential reminder(s); nothing sent.",
    "error": "Action unavailable: check amounts, selection and dates.",
    "aria": "Billing simulation"
  },
  "ar": {
    "heading": "فواتيري — محاكاة",
    "notice": "بيانات وهمية فقط. لا إصدار ضريبي أو دفع أو إرسال تذكير. لا حفظ دائم.",
    "billed": "المفوتر",
    "credits": "الإشعارات الدائنة",
    "paid": "صافي المقبوضات",
    "balance": "المتبقي للتحصيل",
    "late": "متأخر",
    "client": "عميل وهمي",
    "choose": "اختر",
    "createTitle": "إنشاء فاتورة وهمية مستقلة",
    "total": "المبلغ الوهمي شامل الضريبة",
    "due": "تاريخ الاستحقاق",
    "create": "إنشاء المحاكاة",
    "history": "السجل والعمليات المحاكاة",
    "invoice": "فاتورة",
    "operation": "العملية",
    "payment": "دفع",
    "credit": "إشعار دائن",
    "refund": "استرداد",
    "initial": "الدفع الأصلي",
    "amount": "المبلغ",
    "simulate": "محاكاة",
    "export": "تصدير كل ملفات العميل (ZIP عند التعدد)",
    "exportOne": "تنزيل الملخص المحدد",
    "format": "صيغة الملخص غير الضريبي",
    "xmlNotice": "XML داخلي وليس UBL. ملخص PDF غير ضريبي باللغة الإنجليزية.",
    "reminders": "تذكير محتمل؛ لم يتم الإرسال.",
    "error": "تعذر الإجراء: تحقق من المبالغ والاختيار والتواريخ.",
    "aria": "محاكاة الفوترة"
  }
} as const;
export default function PaymentPanel({brand,contacts,locale='fr'}:{brand:'fr'|'tn';locale?:'fr'|'en'|'ar';contacts:readonly {id:string;name:string}[]}){
 const t=messages[locale];
 const [model]=useState(()=>createPaymentPanel(brand,contacts));
 const [contact,setContact]=useState(''),[invoice,setInvoice]=useState(''),[total,setTotal]=useState(''),[due,setDue]=useState(''),[value,setValue]=useState(''),[kind,setKind]=useState<'payment'|'credit'|'refund'>('payment'),[payment,setPayment]=useState(''),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:brand==='fr'?'Europe/Paris':'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const money=(n:number)=>new Intl.NumberFormat(locale==='ar'?'ar-TN':locale==='en'?'en-GB':brand==='fr'?'fr-FR':'fr-TN',{style:'currency',currency:model.currency}).format(n/(brand==='fr'?100:1000));
 const dashboard=model.dashboard(today), rows=contact?model.history(contact,today):[];
 const [exporting,setExporting]=useState(false);
 const [format,setFormat]=useState<'csv'|'pdf'|'xml'>('pdf');
 const download=async(single:boolean)=>{const selected=single?rows.filter(r=>r.invoiceId===invoice):rows;if(exporting||!selected.length)return;setExporting(true);try{const file=await exportPaymentRows(brand,contact,selected,format,locale);const url=URL.createObjectURL(file.blob);const a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);try{a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);}setError(false);}catch{setError(true);}finally{setExporting(false);}};
 const run=(action:()=>void)=>{try{action();setRevision(n=>n+1);setError(false);}catch{setError(true);}};
 return <section className="bb-preview-content" aria-label={t.aria} data-revision={revision}>
 <h3>{t.heading}</h3><p role="note">{t.notice}</p>
 <dl>{([[t.billed,dashboard.totalMinor],[t.credits,dashboard.creditMinor],[t.paid,dashboard.paidMinor],[t.balance,dashboard.balanceMinor],[t.late,dashboard.overdueMinor]] as [string,number][]).map(([label,n])=><div key={label}><dt>{label}</dt><dd>{money(Number(n))}</dd></div>)}</dl>
 <label>{t.client}<select value={contact} onChange={e=>{setContact(e.target.value);setInvoice('');setPayment('');}}><option value="">{t.choose}</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <fieldset disabled={!contact}><legend>{t.createTitle}</legend><label>{t.total}<input inputMode="decimal" value={total} onChange={e=>setTotal(e.target.value)}/></label><label>{t.due}<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><button type="button" onClick={()=>run(()=>{const row=model.create(contact,total,due,today);setInvoice(row.invoiceId);setPayment('');setTotal('');})}>{t.create}</button></fieldset>
 <fieldset disabled={!contact||!rows.length}><legend>{t.history}</legend><label>{t.invoice}<select value={invoice} onChange={e=>{setInvoice(e.target.value);setPayment('');}}><option value="">{t.choose}</option>{rows.map((r:PaymentRow)=><option key={r.invoiceId} value={r.invoiceId}>{r.invoiceId} — {money(r.balanceMinor)}</option>)}</select></label><label>{t.operation}<select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);setPayment('');}}><option value="payment">{t.payment}</option><option value="credit">{t.credit}</option><option value="refund">{t.refund}</option></select></label>{kind==='refund'&&<label>{t.initial}<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="">{t.choose}</option>{model.payments(invoice).map(p=><option key={p.id} value={p.id}>{p.id}</option>)}</select></label>}<label>{t.amount}<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></label><button type="button" disabled={!invoice||(kind==='refund'&&!payment)} onClick={()=>run(()=>{model.record(invoice,contact,kind,value,payment,today);setValue('');})}>{t.simulate}</button></fieldset>
 <label>{t.format}<select value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="pdf">PDF</option><option value="xml">XML</option><option value="csv">CSV</option></select></label>
 <p role="note">{t.xmlNotice}</p>
 <button type="button" disabled={exporting||!rows.some(r=>r.invoiceId===invoice)} onClick={()=>void download(true)}>{t.exportOne}</button>
 <button type="button" disabled={exporting||!rows.length} onClick={()=>void download(false)}>{t.export}</button>
 <p role="status">{model.reminders(today).length} {t.reminders}</p>{error&&<p role="alert">{t.error}</p>}
 </section>;
}
