// Candidate TN adapter only; not mounted in the production account. Server RPC contract requires a TN-specific recipe.
import {isTunisiaIdentity,parseDecimalMinor} from './tn-contract.mjs';
// Narrow adapter for the existing authenticated Tunisia client. No legacy network RPC,
// persisted credentials, fixtureNetwork or client-created partner identities.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const states=['verified','offered','accepted','revoked'];
export class BilateralError extends Error{constructor(code){super(code);this.code=code;}}
const fail=code=>{throw new BilateralError(code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function parseBilateralView(identity,v){
 if(!isTunisiaIdentity(identity))fail('invalid');
 if(!obj(v)||v.ownerId!==identity.ownerId||v.scopeId!==identity.scopeId||!uuid(v.linkId)||!['producer','recipient'].includes(v.side)||!states.includes(v.state)||!int(v.version,1,2147483647)||typeof v.live!=='boolean'||v.ordersEnabled!==false||v.depositsEnabled!==false)fail('invalid');
 if(v.side==='recipient'&&v.state==='verified')fail('invalid');
 if(!v.live||v.state==='revoked'){
  if(v.terms!==null||v.offerVersion!==null||v.peerName!==null||v.productTitle!==null||v.live)fail('invalid');
  return {linkId:v.linkId,side:v.side,state:v.state,version:v.version,live:false,peerName:null,productTitle:null,offerVersion:null,terms:null};
 }
 if(!label(v.peerName)||!label(v.productTitle))fail('invalid');
 const pending=v.state==='offered'||v.state==='accepted';
 if(pending?!int(v.offerVersion,1,2147483647):v.offerVersion!==null)fail('invalid');
 if(v.side==='recipient'&&v.state==='offered'&&v.terms!==null)fail('invalid');
 let terms=null;
 if(v.terms!==null){
  const t=v.terms;
  if(!obj(t)||t.currency!=='TND'||!int(t.priceMinor,0,100000000)||!int(t.minimumUnits,1,100000)||!int(t.version,1,2147483647)||(pending&&t.version!==v.offerVersion))fail('invalid');
  terms={currency:'TND',priceMinor:t.priceMinor,minimumUnits:t.minimumUnits,version:t.version};
 }
 if((v.state==='accepted'||(v.state==='offered'&&v.side==='producer'))&&!terms)fail('invalid');
 return {linkId:v.linkId,side:v.side,state:v.state,version:v.version,live:true,peerName:v.peerName,productTitle:v.productTitle,offerVersion:v.offerVersion,terms};
}
export function bilateralActions(v){
 const a=[];
 if(v.live&&v.version<2147483647){
  if(v.side==='producer'&&v.state==='verified'){
   if(!v.terms||v.terms.version<2147483647)a.push('set-offer');
   if(v.terms)a.push('invite');
  }
  if(v.side==='recipient'&&v.state==='offered')a.push('accept');
 }
 if(v.version<2147483647&&['offered','accepted'].includes(v.state))a.push('revoke');
 return a;
}
export function buildBilateralAction(v,action){
 if(!obj(action)||!bilateralActions(v).includes(action.kind))fail('invalid');
 const base={kind:action.kind,linkId:v.linkId,expectedVersion:v.version};
 if(action.kind==='set-offer'){
  if(typeof action.price!=='string'||!/^\d{1,6}(?:[.,]\d{1,3})?$/.test(action.price)||typeof action.minimum!=='string'||!/^\d{1,6}$/.test(action.minimum))fail('invalid');
  const priceMinor=parseDecimalMinor(action.price,1000),minimumUnits=Number(action.minimum);
  if(!int(priceMinor,0,100000000)||!int(minimumUnits,1,100000))fail('invalid');
  return {...base,offerVersion:v.terms?.version??0,priceMinor,minimumUnits};
 }
 if(action.kind==='invite'||action.kind==='accept')return {...base,offerVersion:action.kind==='invite'?v.terms.version:v.offerVersion};
 return base;
}
export function createBilateralPort(identity,getClient){
 if(!isTunisiaIdentity(identity)||typeof getClient!=='function')fail('invalid');
 const bound={market:identity.market,ownerId:identity.ownerId,scopeId:identity.scopeId};
 const user=async c=>{const r=await c.auth.getUser();if(r?.error||r?.data?.user?.id!==bound.ownerId||r.data.user.is_anonymous!==false)fail('denied');};
 const rpc=async(c,name,args)=>{
  const r=await c.rpc('dalil_distribution_bilateral_'+name,args);
  if(!obj(r)||r.error){const code=r?.error?.code;fail(code==='42501'||code==='PGRST301'||code==='PGRST303'?'denied':code==='40001'?'conflict':'unavailable');}
  return r.data;
 };
 const get=async()=>{const c=await getClient();if(!c?.auth?.getUser||typeof c.rpc!=='function')fail('unavailable');await user(c);return c;};
 const readOn=async c=>{const v=parseBilateralView(bound,await rpc(c,'view',{p_scope:bound.scopeId}));await user(c);return v;};
 return Object.freeze({
  async read(){return readOn(await get());},
  async execute(view,action){
   // Compare fresh server state before every command. Never auto-retry a lost response.
   const c=await get(),fresh=await readOn(c);
   if(!same(view,fresh))fail('conflict');
   const command=buildBilateralAction(fresh,action);
   const r=await rpc(c,'action',{p_scope:bound.scopeId,p_command:command});
   await user(c);
   const next=command.kind==='invite'?'offered':command.kind==='accept'?'accepted':command.kind==='revoke'?'revoked':fresh.state;
   if(!obj(r)||r.linkId!==fresh.linkId||r.state!==next||r.version!==fresh.version+(command.kind==='set-offer'?0:1)||(command.kind==='set-offer'&&r.offerVersion!==command.offerVersion+1))fail('unavailable');
  }
 });
}
