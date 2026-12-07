// Shared non-fiscal recipe contract. All money is exact integer minor units.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const planId=v=>typeof v==='string'&&uuid.test(v);
export const planRevision=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000;
export const validDeposits=v=>Array.isArray(v)&&v.length<=20&&v.every(x=>Number.isSafeInteger(x)&&x>0);
export function calculateAllocation(netMinor,depositsMinor){
 if(!Number.isSafeInteger(netMinor)||netMinor<=0||!validDeposits(depositsMinor))throw Error('Invalid allocation');
 let balanceMinor=netMinor;for(const amount of depositsMinor){if(amount>balanceMinor)throw Error('Excess allocation');balanceMinor-=amount;}
 return {netMinor,allocatedMinor:netMinor-balanceMinor,balanceMinor};
}
export function decimalDeposit(value,currency){
 if(!['EUR','TND'].includes(currency)||typeof value!=='string')throw Error('Invalid amount');
 const decimals=currency==='TND'?3:2;const s=value.trim().replace(',','.');
 if(!new RegExp(`^\\d{1,13}(?:\\.\\d{1,${decimals}})?$`).test(s))throw Error('Invalid amount');
 const [whole,fraction='']=s.split('.');const n=BigInt(whole)*10n**BigInt(decimals)+BigInt(fraction.padEnd(decimals,'0'));
 if(n<=0n||n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid amount');return Number(n);
}
const keys=['orderId','quoteId','quoteRevision','planRevision','operationId','ownerId','profileId','brand','currency','contactId','netMinor','depositsMinor','allocatedMinor','balanceMinor','status','environment','taxStatus','taxMinor','totalMinor','paymentStatus','officialNumber','canIssue','canTransmit'];
export function validatePlan(p,order,expected){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==keys.length||!keys.every(k=>Object.hasOwn(p,k))||!order)return false;
 if(!planId(p.orderId)||!planId(p.quoteId)||!planId(p.operationId)||!planId(p.ownerId)||!planId(p.contactId)||!planRevision(p.planRevision)||p.planRevision===0||!planRevision(p.quoteRevision)||p.quoteRevision===0)return false;
 for(const k of ['orderId','quoteId','quoteRevision','ownerId','profileId','brand','currency','contactId','netMinor'])if(p[k]!==order[k])return false;
 if(p.status!=='draft_plan'||p.environment!=='simulation'||p.taxStatus!=='unverified'||p.taxMinor!==null||p.totalMinor!==null||p.paymentStatus!=='not_recorded'||p.officialNumber!==null||p.canIssue!==false||p.canTransmit!==false)return false;
 if(expected&&(p.planRevision!==expected.expectedPlanRevision+1||p.operationId!==expected.operationId||JSON.stringify(p.depositsMinor)!==JSON.stringify(expected.depositsMinor)))return false;
 try{const a=calculateAllocation(p.netMinor,p.depositsMinor);return p.allocatedMinor===a.allocatedMinor&&p.balanceMinor===a.balanceMinor;}catch{return false;}
}
