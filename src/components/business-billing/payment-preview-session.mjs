// Local adapter for the existing business-billing preview. No external actions.
import {createPaymentLedger} from './payment-ledger.mjs';
export function createPaymentPreviewSession(brand){
  const scope={brand,ownerId:`DEMO-owner-${brand}`,profileId:`DEMO-profile-${brand}`};
  const ledger=createPaymentLedger(scope), invoices=new Set();
  let sequence=0;
  const register=(contactId, totalMinor, dueDate,today)=>{
    const id=`DEMO-payment-invoice-${brand}-${sequence+1}`;
    const row=ledger.register({...scope,id,contactId,totalMinor,dueDate,currency:ledger.currency,kind:'fictional_invoice_fixture',environment:'simulation',officialNumber:null,canIssue:false,canTransmit:false},today);
    sequence++; invoices.add(id); return row;
  };
  const sum=(rows,key)=>{const total=rows.reduce((n,r)=>n+BigInt(r[key]),0n);if(total>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Dashboard amount overflow');return Number(total);};
  return Object.freeze({currency:ledger.currency,register,
    record:(invoiceId,event,today)=>ledger.record(invoiceId,event,today),
    history:(contactId,today)=>ledger.history(contactId,today),
    dashboard(today){
      const rows=[...invoices].map(id=>ledger.read(id,today));
      const late=ledger.overdue(today);
      return Object.freeze({currency:ledger.currency,count:rows.length,totalMinor:sum(rows,'totalMinor'),creditMinor:sum(rows,'creditMinor'),paidMinor:sum(rows,'paidMinor'),refundedMinor:sum(rows,'refundedMinor'),balanceMinor:sum(rows,'balanceMinor'),overdueMinor:sum(late,'balanceMinor'),overdueCount:late.length,environment:'simulation',canTransmit:false});
    },
    reminderCandidates(today){return Object.freeze(ledger.overdue(today).map(r=>Object.freeze({invoiceId:r.invoiceId,contactId:r.contactId,balanceMinor:r.balanceMinor,dueDate:r.dueDate,kind:'invoice_overdue',environment:'simulation',canSend:false})));}
  });
}
