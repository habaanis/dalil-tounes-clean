import {createPaymentPreviewSession} from './payment-preview-session.mjs';
import {amountMinor} from './billing-draft.mjs';
export function createPaymentPanel(brand,contacts){
  const session=createPaymentPreviewSession(brand), allowed=new Set(contacts.map(c=>c.id)), events=new Map();let seq=0;
  const contact=id=>{if(!allowed.has(id))throw Error('Unknown preview contact');return id;};
  const next=()=>`DEMO-panel-event-${++seq}`;
  return Object.freeze({currency:session.currency,
    create(contactId,total,due,today){return session.register(contact(contactId),amountMinor(total,session.currency),due,today);},
    record(invoiceId,contactId,kind,amount,paymentId,today){
      if(!session.history(contact(contactId),today).some(x=>x.invoiceId===invoiceId))throw Error('Wrong contact');
      const id=next();const row=session.record(invoiceId,{id,kind,amountMinor:amountMinor(amount,session.currency),paymentId},today);
      if(kind==='payment')events.set(id,{id,invoiceId});return row;
    },
    payments(invoiceId){return [...events.values()].filter(x=>x.invoiceId===invoiceId).map(x=>({...x}));},
    history(contactId,today){return session.history(contact(contactId),today);},
    dashboard:session.dashboard,reminders:session.reminderCandidates});
}
