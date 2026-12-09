// Navigation only. Never creates an appointment, contact, message or campaign.
export const distributionTargets = Object.freeze(['contacts','agenda','communications']);
const same=(a,b)=>Boolean(a&&b&&['FR','TN'].includes(a.market)&&typeof a.ownerId==='string'&&a.ownerId.trim()&&typeof a.scopeId==='string'&&a.scopeId.trim()&&a.market===b.market&&a.ownerId===b.ownerId&&a.scopeId===b.scopeId);
export async function openDistributionTool({identity,target,verify,getCurrent}){
 if(!distributionTargets.includes(target)||typeof verify!=='function'||typeof getCurrent!=='function')return 'unavailable';
 const before=getCurrent();
 if(!same(identity,before?.identity))return 'denied';
 const action=Object.hasOwn(before.destinations??{},target)?before.destinations[target]:undefined;
 if(typeof action!=='function')return 'unavailable';
 let access;try{access=await verify();}catch{return 'denied';}
 const after=getCurrent();
 if(!same(identity,after?.identity)||!same(identity,access)||access.status!=='allowed'||access.enabled!==true||!Object.hasOwn(after.destinations??{},target)||after.destinations[target]!==action)return 'denied';
 try{await action();return 'opened';}catch{return 'unavailable';}
}
