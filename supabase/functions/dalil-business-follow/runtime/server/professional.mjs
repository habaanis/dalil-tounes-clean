import {CHANNELS} from './follow.mjs';
// Only the existing verified owner/entitlement gate may authorize this read.
// A client-supplied owner ID, scope ID or plan is never sufficient.
export function createFollowProfessional({brand,verifyOwner,db}) {
 if(!['Dalil Tounes','Lienora France'].includes(brand)||typeof verifyOwner!=='function'||typeof db?.summary!=='function')throw new Error('invalid-professional-adapter');
 return async function summary({accessToken,scope}) {
  if(typeof accessToken!=='string'||accessToken.length<1||accessToken.length>8192||typeof scope!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(scope))return {status:'unavailable'};
  try {
   const verified=await verifyOwner({brand,scope,accessToken});
   if(verified?.authorized!==true||verified?.brand!==brand||verified?.scope!==scope)return {status:'unavailable'};
   const result=await db.summary({scope});
   if(result?.status!=='available'||!Array.isArray(result.channels)||result.channels.length!==CHANNELS.length)return {status:'unavailable'};
   const names=new Set();const counts=[];
   for(const row of result.channels){if(!CHANNELS.includes(row?.channel)||names.has(row.channel)||['active','revoked','expired','pending'].some(k=>!Number.isSafeInteger(row[k])||row[k]<0))return {status:'unavailable'};names.add(row.channel);counts.push({channel:row.channel,active:row.active,revoked:row.revoked,expired:row.expired,pending:row.pending});}
   return {status:'available',channels:counts,commercialSending:false};
  }catch{return {status:'unavailable'};}
 };
}
