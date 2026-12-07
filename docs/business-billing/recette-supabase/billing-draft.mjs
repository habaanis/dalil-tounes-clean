// Isolated prototype: no network, persistence, official numbering or tax submission.
// A future implementation must use the existing server-authorized quote/order snapshot.
const currencyFor = Object.freeze({fr:'EUR',tn:'TND'});
const scales = Object.freeze({EUR:2,TND:3});
function fail(message) { throw new Error(message); }
function id(value) { if(typeof value !== 'string' || !value.trim() || value.length>180) fail('Invalid identifier'); return value; }
function decimal(value, digits, field) {
  const s = String(value);
  if (!/^\d+(?:\.\d+)?$/.test(s) || s.length>24) fail(`Invalid ${field}`);
  const [whole, fraction=''] = s.split('.');
  if (fraction.length > digits) fail(`Excess precision: ${field}`);
  return BigInt(whole)*10n**BigInt(digits)+BigInt(fraction.padEnd(digits,'0')||'0');
}
function round(n,d){ return (n+d/2n)/d; }
function asNumber(n){ if(n>BigInt(Number.MAX_SAFE_INTEGER)) fail('Amount too large'); return Number(n); }
export function amountMinor(value,currency) {
  if (!Object.hasOwn(scales,currency)) fail('Unsupported currency');
  return asNumber(decimal(value,scales[currency],'amount'));
}
export function calculateQuoteLines(inputLines,discountPercent,currency) {
  if(!Object.hasOwn(scales,currency)) fail('Unsupported currency');
  if(!Array.isArray(inputLines)||!inputLines.length||inputLines.length>100) fail('Invalid lines');
  const discount=decimal(discountPercent??'0',2,'discount');
  if(discount>10000n) fail('Invalid discount');
  const lines=inputLines.map(line=>{
    const description=id(line.description);
    const quantity=decimal(line.quantity,3,'quantity'); if(quantity===0n) fail('Zero quantity');
    const price=decimal(line.unitPrice,scales[currency],'unit price');
    const gross=round(quantity*price,1000n);
    return {description,quantity:String(line.quantity),unitPriceMinor:asNumber(price),grossMinor:asNumber(gross)};
  });
  const subtotal=lines.reduce((sum,line)=>sum+BigInt(line.grossMinor),0n);
  const discountMinor=round(subtotal*discount,10000n);
  const net=subtotal-discountMinor;
  return Object.freeze({lines:Object.freeze(lines.map(Object.freeze)),subtotalMinor:asNumber(subtotal),discountMinor:asNumber(discountMinor),netMinor:asNumber(net)});
}
export function draftFromOrder({scope,order,quote}) {
  if(!scope || !Object.hasOwn(currencyFor,scope.brand)) fail('Unknown brand');
  const brand=scope.brand, currency=currencyFor[brand];
  id(scope.ownerId); id(scope.profileId);
  for(const record of [order,quote]) {
    if(!record || record.brand!==brand || record.ownerId!==scope.ownerId || record.profileId!==scope.profileId || record.currency!==currency) fail('Scope or currency mismatch');
    id(record.id); id(record.contactId);
  }
  if(quote.status!=='accepted' && quote.status!=='converted') fail('Quote not accepted');
  if(order.quoteId!==quote.id || order.quoteRevision!==quote.revision || order.contactId!==quote.contactId) fail('Source mismatch');
  if(!Number.isSafeInteger(quote.revision) || quote.revision<1) fail('Invalid revision');
  if(!['received','in_progress','completed'].includes(order.status)) fail('Order not eligible');
  const {lines,subtotalMinor,discountMinor,netMinor}=calculateQuoteLines(quote.lines,quote.discountPercent,currency);
  return Object.freeze({kind:'draft_invoice',status:'draft',brand,currency,ownerId:scope.ownerId,profileId:scope.profileId,contactId:quote.contactId,orderId:order.id,quoteId:quote.id,quoteRevision:quote.revision,sourceKey:JSON.stringify([brand,scope.profileId,order.id,quote.id,quote.revision]),lines,subtotalMinor,discountMinor,netMinor,taxMinor:null,totalMinor:null,taxStatus:'unverified',officialNumber:null,canIssue:false,canTransmit:false});
}
export function balancePreview(total,paid) {
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(paid)||total<0||paid<0||paid>total) fail('Invalid payment');
  return Object.freeze({totalMinor:total,paidMinor:paid,balanceMinor:total-paid,status:total===0?'zero':paid===0?'unpaid':paid===total?'paid':'partially_paid'});
}
