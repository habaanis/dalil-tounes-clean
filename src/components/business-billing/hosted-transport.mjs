import {createHostedFinanceClient} from './hosted-finance.mjs';
// Candidate user-JWT transport for the existing quote/conversion panels. No service credentials.
// This file does not register a route or change the loopback-only production guard.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,ks)=>obj(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const deny=()=>({available:false,environment:'simulation',canIssue:false,canTransmit:false});
const closed=code=>({ok:false,code,environment:'simulation',canIssue:false,canTransmit:false});
const safeSimulation=r=>obj(r)&&r.environment==='simulation'&&r.canIssue===false&&r.canTransmit===false;
const clone=v=>JSON.parse(JSON.stringify(v));
// Read-only discovery: the approved contact ID comes from the authenticated server, never a public build variable.
export async function discoverHostedPilot({market,profileId,allowedUserId,client,enabled=false}={}){
 const fr=market==='fr',currency=fr?'EUR':'TND';
 const profileOk=fr?uuid(profileId):typeof profileId==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(profileId);
 if(enabled!==true||!['fr','tn'].includes(market)||!profileOk||!uuid(allowedUserId)||typeof client?.rpc!=='function'||typeof client?.auth?.getUser!=='function')return deny();
 try{
  const valid=identity=>!identity?.error&&identity?.data?.user?.id===allowedUserId&&identity.data.user.is_anonymous===false;
  if(!valid(await client.auth.getUser()))return deny();
  const r=await client.rpc(fr?'lienora_billing_port_request':'dalil_billing_port_request',{p_profile:profileId,p_action:'readiness',p_payload:{}});
  if(!r||r.error||!valid(await client.auth.getUser()))return deny();
  const d=r.data;
  return safeSimulation(d)&&d.available===true&&d.market===market&&d.currency===currency&&uuid(d.scopeId)&&uuid(d.allowedContactId)?{...deny(),available:true,market,currency,scopeId:d.scopeId,allowedContactId:d.allowedContactId}:deny();
 }catch{return deny();}
}
export function createHostedTransport({market,profileId,allowedUserId,allowedContactId,client,enabled=false}={}){
 const fr=market==='fr',currency=fr?'EUR':'TND';
 const profileOk=fr?uuid(profileId):typeof profileId==='string'&&/^[A-Za-z0-9_-]{1,256}$/.test(profileId);
 if(enabled===true&&(!['fr','tn'].includes(market)||!profileOk||!uuid(allowedUserId)||!uuid(allowedContactId)||typeof client?.rpc!=='function'||typeof client?.auth?.getUser!=='function'))throw Error('INVALID_CONFIG');
 const rpc=fr?'lienora_billing_port_request':'dalil_billing_port_request';
 let closedPort=false;
 async function invoke(action,payload){
  if(enabled!==true||closedPort)throw Error('UNAVAILABLE');
  const args=clone(payload);
  if(new TextEncoder().encode(JSON.stringify(args)).length>81920)throw Error('INVALID_COMMAND');
  // Always authenticate the existing user client afresh. The DB checks auth.uid/session/membership again.
  const identity=await client.auth.getUser();
  if(closedPort||identity?.error||identity?.data?.user?.id!==allowedUserId||identity.data.user.is_anonymous!==false)throw Error('UNAVAILABLE');
  const r=await client.rpc(rpc,{p_profile:profileId,p_action:action,p_payload:args});
  if(closedPort)throw Error('UNAVAILABLE');
  if(!r||!Object.hasOwn(r,'data'))throw Error('UNCONFIRMED');
  if(r.error){const code=r.error.code;throw Error(code==='PT409'?'STALE_OR_CONCURRENT':code==='22023'?'INVALID_COMMAND':'UNCONFIRMED');}
  // Do not return private data after a local sign-out or identity change during the request.
  const final=await client.auth.getUser();
  if(closedPort||final?.error||final?.data?.user?.id!==allowedUserId||final.data.user.is_anonymous!==false)throw Error('UNCONFIRMED');
  return r.data;
 }
 async function readiness(){try{const r=await invoke('readiness',{});return safeSimulation(r)&&r.available===true&&r.market===market&&r.currency===currency&&uuid(r.scopeId)&&r.allowedContactId===allowedContactId?{...deny(),available:true,market,currency,scopeId:r.scopeId,allowedContactId}:deny();}catch{return deny();}}
 async function command(kind,c,keys){if(!own(c,keys)|| (kind==='quote-command'&&['create','edit'].includes(c.action)&&c.fields?.contactId!==allowedContactId))return closed('INVALID_COMMAND');let snapshot;try{snapshot=clone(c);}catch{return closed('INVALID_COMMAND');}try{const r=await invoke(kind,snapshot);if(!safeSimulation(r)||r.ok!==true||typeof r.replayed!=='boolean'||!obj(kind==='quote-command'?r.quote:r.order))return closed('UNCONFIRMED');return r;}catch(e){return closed(['INVALID_COMMAND','STALE_OR_CONCURRENT'].includes(e?.message)?e.message:'UNCONFIRMED');}}
 async function generateArchive(invoiceId){
  if(enabled!==true||closedPort||!uuid(invoiceId)||typeof client?.functions?.invoke!=='function')throw Error('UNAVAILABLE');
  const valid=identity=>!identity?.error&&identity?.data?.user?.id===allowedUserId&&identity.data.user.is_anonymous===false;
  if(!valid(await client.auth.getUser())||closedPort)throw Error('UNAVAILABLE');
  const r=await client.functions.invoke(fr?'lienora-billing-archive':'dalil-billing-archive',{body:{invoiceId}});
  if(closedPort||!r||r.error||!safeSimulation(r.data)||!valid(await client.auth.getUser())||closedPort)throw Error('UNCONFIRMED');
  return r.data;
 }
 function finance(scopeId){return createHostedFinanceClient({market,scopeId,contactId:allowedContactId,ownerId:allowedUserId,invoke,readiness,generateArchive,storage:globalThis.localStorage,locks:globalThis.navigator?.locks,download:async name=>{const r=await client.storage.from(fr?'lienora-billing-preview':'dalil-billing-preview').download(name);if(closedPort||r.error||!(r.data instanceof Blob))throw Error('UNAVAILABLE');return r.data;}});}
 return Object.freeze({readiness,finance,quote:Object.freeze({creationStatus:async operationId=>{if(!uuid(operationId))throw Error('INVALID_COMMAND');const r=await invoke('creation-status',{operationId});if(!safeSimulation(r)||r.operationId!==operationId||!['committed','unknown'].includes(r.status)||(r.status==='committed'&&!uuid(r.quoteId)))throw Error('UNAVAILABLE');return r.status==='committed'?{status:'committed',quoteId:r.quoteId}:{status:'unknown'};},list:async contactId=>{if(contactId!==allowedContactId)throw Error('INVALID_COMMAND');const r=await invoke('quotes',{contactId});if(!Array.isArray(r)||r.length>100)throw Error('UNAVAILABLE');return r;},command:c=>command('quote-command',c,['operationId','action','quoteId','revision','fields'])}),conversion:Object.freeze({read:async quoteId=>{if(!uuid(quoteId))throw Error('INVALID_COMMAND');const r=await invoke('conversion-read',{quoteId});if(r!==null&&!obj(r))throw Error('UNAVAILABLE');return r;},command:c=>command('conversion-command',c,['operationId','action','quoteId','revision','dueOn','confirmSimulation'])}),close:()=>{closedPort=true;}});
}
