// Candidate TN adapter only; not mounted in the production account. Server RPC contract requires a TN-specific recipe.
import {isTunisiaIdentity} from './tn-contract.mjs';
// Narrow client contract for lot 27. No legacy network, public map or commerce RPC.
import {BilateralError} from './bilateral-port.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const version=v=>int(v,1,2147483647);
const label=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const territory=v=>typeof v==='string'&&/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const fail=code=>{throw new BilateralError(code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bool=v=>typeof v==='boolean';
function terms(t){
 if(t===null)return null;
 if(!obj(t)||t.currency!=='TND'||!int(t.priceMinor,0,100000000)||!int(t.minimumUnits,1,100000)||!version(t.version))fail('invalid');
 return {currency:'TND',priceMinor:t.priceMinor,minimumUnits:t.minimumUnits,version:t.version};
}
function connection(c){
 if(!obj(c)||!uuid(c.id)||!['producer','agent'].includes(c.side)||!territory(c.territory)||!date(c.validUntil)||!bool(c.available))fail('invalid');
 if(c.available?(!label(c.peerName,200)||!label(c.productTitle,500)):(c.peerName!==null||c.productTitle!==null))fail('invalid');
 if(c.available&&c.side==='producer'?!uuid(c.productId):c.productId!==null)fail('invalid');
 if((!c.available||c.side!=='producer')&&c.ownOffer!==null)fail('invalid');
 return {id:c.id,side:c.side,peerName:c.peerName,productTitle:c.productTitle,productId:c.productId,territory:c.territory,validUntil:c.validUntil,available:c.available,ownOffer:terms(c.ownOffer)};
}
function mandate(m,c){
 if(!obj(m)||!uuid(m.id)||m.connectionId!==c.id||m.side!==c.side||m.territory!==c.territory||!date(m.validUntil)||!['offered','accepted','revoked'].includes(m.state)||!version(m.version)||!bool(m.active)||!bool(m.available)||!bool(m.priceAllowed)||Date.parse(m.validUntil)>Date.parse(c.validUntil))fail('invalid');
 if(m.available&&(!c.available||m.state==='revoked'||m.peerName!==c.peerName||m.productTitle!==c.productTitle))fail('invalid');
 if(!m.available&&(m.peerName!==null||m.productTitle!==null||m.terms!==null))fail('invalid');
 if(m.active!==(m.available&&m.state==='accepted')||(!m.active||!m.priceAllowed)&&m.terms!==null)fail('invalid');
 return {id:m.id,connectionId:m.connectionId,side:m.side,peerName:m.peerName,productTitle:m.productTitle,territory:m.territory,validUntil:m.validUntil,state:m.state,active:m.active,available:m.available,priceAllowed:m.priceAllowed,terms:terms(m.terms),version:m.version};
}
export function parseAgency(identity,v){
 if(!isTunisiaIdentity(identity))fail('invalid');
 if(!obj(v)||v.ownerId!==identity.ownerId||v.scopeId!==identity.scopeId||!Array.isArray(v.connections)||v.connections.length<1||v.connections.length>2||!Array.isArray(v.mandates)||v.mandates.length>2)fail('invalid');
 const connections=v.connections.map(connection);
 if(new Set(connections.map(c=>c.id)).size!==connections.length||new Set(connections.map(c=>c.side)).size!==1)fail('invalid');
 const mandates=v.mandates.map(m=>{const c=connections.find(c=>c.id===m?.connectionId);if(!c)fail('invalid');return mandate(m,c);});
 if(new Set(mandates.map(m=>m.id)).size!==mandates.length||new Set(mandates.map(m=>m.connectionId)).size!==mandates.length)fail('invalid');
 return {connections,mandates};
}
export function agencyActions(c,m,withdrawOnly=false){
 if(!m)return !withdrawOnly&&c.available&&c.side==='producer'?['propose']:[];
 if(m.state==='revoked'||m.version>=2147483647)return [];
 return [...(!withdrawOnly&&m.available&&m.side==='agent'&&m.state==='offered'?['accept']:[]),'revoke'];
}
export function buildAgencyCommand(v,a,withdrawOnly=false){
 if(!obj(a))fail('invalid');
 const c=v.connections.find(x=>x.id===a.connectionId);
 if(!c)fail('denied');
 const m=v.mandates.find(x=>x.connectionId===c.id);
 if(!agencyActions(c,m,withdrawOnly).includes(a.kind))fail('denied');
 if(a.kind==='propose'){
  if(!int(a.durationDays,1,30)||!bool(a.priceAllowed)||a.priceAllowed&&!c.ownOffer||!c.productId||Date.now()+a.durationDays*86400000>Date.parse(c.validUntil))fail('invalid');
  return {kind:'propose',connectionId:c.id,productId:c.productId,territory:c.territory,durationDays:a.durationDays,priceAllowed:a.priceAllowed,expectedOfferVersion:a.priceAllowed?c.ownOffer.version:null};
 }
 return {kind:a.kind,mandateId:m.id,expectedVersion:m.version};
}
function point(p){
 if(!obj(p)||!label(p.name,160)||!label(p.address,300)||typeof p.latitude!=='number'||typeof p.longitude!=='number'||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||Math.abs(p.latitude)>90||Math.abs(p.longitude)>180)fail('invalid');
 return {name:p.name,address:p.address,latitude:p.latitude,longitude:p.longitude};
}
export function parsePrivateOutlet(identity,v){
 if(!isTunisiaIdentity(identity))fail('invalid');
 if(!obj(v)||v.ownerId!==identity.ownerId||v.scopeId!==identity.scopeId||!uuid(v.id)||!uuid(v.linkId)||!['producer','recipient'].includes(v.side)||!version(v.version)||!version(v.addressVersion)||!['staged','retailer_ok','accepted','withdrawn'].includes(v.state)||!bool(v.available)||!bool(v.mapAllowed)||v.public!==false)fail('invalid');
 if(v.state==='withdrawn'&&v.available)fail('invalid');
 const canSee=v.available&&(v.side==='recipient'||['retailer_ok','accepted'].includes(v.state));
 if(canSee?v.point===null:v.point!==null)fail('invalid');
 if(v.mapAllowed!==(v.available&&v.state==='accepted'))fail('invalid');
 return {id:v.id,linkId:v.linkId,side:v.side,version:v.version,addressVersion:v.addressVersion,state:v.state,available:v.available,mapAllowed:v.mapAllowed,point:canSee?point(v.point):null,public:false};
}
export function outletActions(v,withdrawOnly=false){
 if(v.state==='withdrawn'||v.version>=2147483647)return [];
 return [...(!withdrawOnly&&v.available&&v.side==='recipient'&&v.state==='staged'?['retailer-approve']:[]),...(!withdrawOnly&&v.available&&v.side==='producer'&&v.state==='retailer_ok'?['producer-approve']:[]),'withdraw'];
}
export function buildOutletCommand(v,a,withdrawOnly=false){
 if(!obj(a)||!outletActions(v,withdrawOnly).includes(a.kind))fail('denied');
 return {kind:a.kind,outletId:v.id,expectedVersion:v.version,addressVersion:v.addressVersion};
}
function transport(identity,getClient,domain){
 if(!isTunisiaIdentity(identity)||typeof getClient!=='function')fail('invalid');
 const bound={...identity};
 const user=async c=>{const r=await c?.auth?.getUser?.();if(r?.error||r?.data?.user?.id!==bound.ownerId||r.data.user.is_anonymous!==false||typeof c.rpc!=='function')fail('denied');};
 const get=async()=>{const c=await getClient();await user(c);return c;};
 const call=async(c,verb,command)=>{const r=await c.rpc('dalil_distribution_'+domain+'_'+verb,{p_scope:bound.scopeId,...(command?{p_command:command}:{})});if(!obj(r)||r.error){const code=r?.error?.code;fail(['42501','PGRST301','PGRST303'].includes(code)?'denied':code==='40001'?'conflict':'unavailable');}await user(c);return r.data;};
 return {bound,get,call};
}
export function createAgencyPilotPort(identity,getClient,withdrawOnly=false){
 const t=transport(identity,getClient,'agency_pilot');
 const readOn=async c=>parseAgency(t.bound,await t.call(c,'read'));
 return Object.freeze({async read(){return readOn(await t.get());},async execute(v,a){
  const c=await t.get(),fresh=await readOn(c);if(!same(v,fresh))fail('conflict');
  const command=buildAgencyCommand(fresh,a,withdrawOnly),conn=fresh.connections.find(x=>x.id===a.connectionId),old=fresh.mandates.find(x=>x.connectionId===conn.id);
  const m=mandate(await t.call(c,'command',command),conn);
  if(a.kind==='propose'?(m.state!=='offered'||m.version!==1||m.priceAllowed!==command.priceAllowed):(m.id!==old.id||m.version!==old.version+1||m.state!==(a.kind==='accept'?'accepted':'revoked')))fail('unavailable');
 }});
}
export function createPrivateOutletPort(identity,getClient,withdrawOnly=false){
 const t=transport(identity,getClient,'private_outlet');
 const readOn=async c=>parsePrivateOutlet(t.bound,await t.call(c,'read'));
 return Object.freeze({async read(){return readOn(await t.get());},async execute(v,a){
  const c=await t.get(),fresh=await readOn(c);if(!same(v,fresh))fail('conflict');
  const command=buildOutletCommand(fresh,a,withdrawOnly),r=parsePrivateOutlet(t.bound,await t.call(c,'command',command));
  const next=a.kind==='withdraw'?'withdrawn':a.kind==='retailer-approve'?'retailer_ok':'accepted';
  if(r.id!==fresh.id||r.linkId!==fresh.linkId||r.side!==fresh.side||r.addressVersion!==fresh.addressVersion||r.version!==fresh.version+1||r.state!==next)fail('unavailable');
 }});
}

 // Lot 28A: only the role-specific consent projection, not the underlying mandate or trade record.
export function parseReferralPilot(identity,v){
 if(!isTunisiaIdentity(identity))fail('invalid');
 const keys=['ownerId','scopeId','id','side','version','state','available','active','productTitle','territory','validUntil','producerName','agentName','retailerName'];
 if(!obj(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(v,k))||v.ownerId!==identity.ownerId||v.scopeId!==identity.scopeId||!uuid(v.id)||!['agent','producer','recipient'].includes(v.side)||!version(v.version)||!['verified','requested','producer_ok','accepted','revoked'].includes(v.state)||!date(v.validUntil)||!bool(v.available)||!bool(v.active))fail('invalid');
 if(v.side==='recipient'&&['verified','requested'].includes(v.state))fail('invalid');
 if(v.state==='revoked'&&v.available||v.active!==(v.available&&v.state==='accepted'))fail('invalid');
 if(v.available?(!label(v.productTitle,500)||!territory(v.territory)):(v.productTitle!==null||v.territory!==null))fail('invalid');
 if(['producerName','agentName','retailerName'].some(k=>v.active?!label(v[k],200):v[k]!==null))fail('invalid');
 return {id:v.id,side:v.side,version:v.version,state:v.state,available:v.available,active:v.active,productTitle:v.productTitle,territory:v.territory,validUntil:v.validUntil,producerName:v.producerName,agentName:v.agentName,retailerName:v.retailerName};
}
export function referralActions(v,withdrawOnly=false){
 if(v.state==='revoked'||v.version>=2147483647)return [];
 if(withdrawOnly||!v.available||Date.parse(v.validUntil)<=Date.now())return ['revoke'];
 return [...(v.side==='agent'&&v.state==='verified'?['request']:[]),...(v.side==='producer'&&v.state==='requested'?['approve']:[]),...(v.side==='recipient'&&v.state==='producer_ok'?['accept']:[]),'revoke'];
}
export function buildReferralCommand(v,a,withdrawOnly=false){
 if(!obj(a)||!referralActions(v,withdrawOnly).includes(a.kind))fail('denied');
 return {kind:a.kind,referralId:v.id,expectedVersion:v.version};
}
export function createReferralPilotPort(identity,getClient,withdrawOnly=false){
 const t=transport(identity,getClient,'referral_pilot');
 const readOn=async c=>parseReferralPilot(t.bound,await t.call(c,'read'));
 return Object.freeze({async read(){return readOn(await t.get());},async execute(v,a){
  const c=await t.get(),fresh=await readOn(c);if(!same(v,fresh))fail('conflict');
  const command=buildReferralCommand(fresh,a,withdrawOnly),r=parseReferralPilot(t.bound,await t.call(c,'command',command));
  const next={request:'requested',approve:'producer_ok',accept:'accepted',revoke:'revoked'}[a.kind];
  if(r.id!==fresh.id||r.side!==fresh.side||r.version!==fresh.version+1||r.state!==next||r.validUntil!==fresh.validUntil)fail('unavailable');
 }});
}
export function sameVerifiedOutlet(before,after){
 return obj(before)&&obj(after)&&before.public===false&&after.public===false&&before.available===true&&after.available===true&&before.state==='accepted'&&after.state==='accepted'&&before.mapAllowed===true&&after.mapAllowed===true&&obj(before.point)&&obj(after.point)&&same(before,after);
}
