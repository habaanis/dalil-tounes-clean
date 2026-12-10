// Non-fiscal local preview. No network, persistence, real payments or notifications.
const currencies = Object.freeze({fr:'EUR',tn:'TND'});
const fail = message => { throw new Error(message); };
const id = value => { if(typeof value !== 'string' || !/^DEMO-[A-Za-z0-9._:-]{1,140}$/.test(value)) fail('Fictional identifier required'); return value; };
const amount = value => { if(!Number.isSafeInteger(value) || value <= 0) fail('Positive minor units required'); return value; };
const day = value => { if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) fail('Invalid calendar date'); return value; };
export function createPaymentLedger(scope) {
  const brand=scope?.brand, ownerId=id(scope?.ownerId), profileId=id(scope?.profileId);
  if(!Object.hasOwn(currencies,brand)) fail('Unsupported market');
  const currency=currencies[brand], rows=new Map(), eventIds=new Set(), payments=new Map();
  const find = invoiceId => { const r=rows.get(id(invoiceId)); if(!r) fail('Unknown invoice'); return r; };
  const view = (r,today) => {
    day(today);
    const balanceMinor=r.totalMinor-r.creditMinor-r.paidMinor;
    return Object.freeze({...r, balanceMinor, paymentStatus:balanceMinor===0?(r.creditMinor===r.totalMinor?'credited':'settled'):r.paidMinor?'partially_paid':'unpaid', overdue:balanceMinor>0&&today>r.dueDate, environment:'simulation',canIssue:false,canTransmit:false});
  };
  return Object.freeze({currency,
    register(fixture,today) {
      day(today);
      if(!fixture || fixture.brand!==brand || fixture.ownerId!==ownerId || fixture.profileId!==profileId || fixture.currency!==currency || fixture.environment!=='simulation' || fixture.canIssue!==false || fixture.canTransmit!==false || fixture.officialNumber!==null || fixture.kind!=='fictional_invoice_fixture') fail('Non-fiscal scoped fixture required');
      const invoiceId=id(fixture.id), contactId=id(fixture.contactId), totalMinor=amount(fixture.totalMinor), dueDate=day(fixture.dueDate);
      if(rows.has(invoiceId)) fail('Duplicate invoice');
      const row={invoiceId,contactId,totalMinor,dueDate,paidMinor:0,creditMinor:0,refundedMinor:0}; rows.set(invoiceId,row); return view(row,today);
    },
    record(invoiceId,event,today) {
      day(today); const r=find(invoiceId), eventId=id(event?.id), value=amount(event?.amountMinor);
      if(!['payment','credit','refund'].includes(event?.kind)) fail('Unknown event');
      if(eventIds.has(eventId)) fail('Duplicate event');
      if(event.kind==='refund') {
        const original=payments.get(id(event.paymentId));
        if(!original || original.invoiceId!==invoiceId || value>original.remaining) fail('Refund must reference an available payment on this invoice');
        if(!Number.isSafeInteger(r.refundedMinor+value)) fail('Refund total overflow');
        original.remaining-=value; r.paidMinor-=value; r.refundedMinor+=value;
      } else {
        if(value>r.totalMinor-r.creditMinor-r.paidMinor) fail('Excess allocation');
        if(event.kind==='payment') {r.paidMinor+=value;payments.set(eventId,{invoiceId,remaining:value});} else r.creditMinor+=value;
      }
      eventIds.add(eventId); return view(r,today);
    },
    read(invoiceId,today){return view(find(invoiceId),today);},
    history(contactId,today){id(contactId);day(today);return Object.freeze([...rows.values()].filter(r=>r.contactId===contactId).map(r=>view(r,today)));},
    overdue(today){day(today);return Object.freeze([...rows.values()].map(r=>view(r,today)).filter(r=>r.overdue));}
  });
}
