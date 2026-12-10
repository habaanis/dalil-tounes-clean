// Candidate TN adapter only; not mounted in the production account. Server RPC contract requires a TN-specific recipe.
import {isTunisiaIdentity,parseDecimalMinor} from './tn-contract.mjs';
// Narrow client for the exact bilateral fulfillment RPC. Never opens a legacy network RPC.
import {createBilateralPort,BilateralError} from './bilateral-port.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const label=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const fail=code=>{throw new BilateralError(code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const version=v=>int(v,1,2147483647);
const maxMinor=10000000000000;
const orderStates=['requested','confirmed','shipped','cancelled'];
const depositStates=['proposed','accepted','deposited','cancelled','closed'];
function order(o){
 if(!obj(o)||!uuid(o.id)||!label(o.productTitle,500)||o.currency!=='TND'||!int(o.quantity,1,100000)||!int(o.unitPriceMinor,0,100000000)||!version(o.offerVersion)||!version(o.version)||!orderStates.includes(o.stage)||o.totalMinor!==o.quantity*o.unitPriceMinor)fail('invalid');
 return {id:o.id,productTitle:o.productTitle,currency:'TND',quantity:o.quantity,unitPriceMinor:o.unitPriceMinor,totalMinor:o.totalMinor,offerVersion:o.offerVersion,version:o.version,stage:o.stage};
}
function deposit(d,linkId){
 if(!obj(d)||!uuid(d.id)||d.linkId!==linkId||!label(d.productTitle,500)||!label(d.lotRef,80)||d.currency!=='TND'||!int(d.quantity,1,100000)||!int(d.unitPriceMinor,1,100000000)||!int(d.commissionBps,0,10000)||!version(d.version)||!depositStates.includes(d.state)||typeof d.discrepancy!=='boolean'||(d.lastCount!==null&&!int(d.lastCount,0,1000000)))fail('invalid');
 if(![d.sold,d.returned,d.lost].every(v=>int(v,0,d.quantity))||d.sold+d.returned+d.lost>d.quantity||!int(d.resellable,0,d.returned)||!int(d.paidMinor,0,maxMinor))fail('invalid');
 const held=['deposited','closed'].includes(d.state),remaining=held?d.quantity-d.sold-d.returned-d.lost:0;
 const gross=d.sold*d.unitPriceMinor,commission=Number((BigInt(gross)*BigInt(d.commissionBps)+5000n)/10000n),due=gross-commission-d.paidMinor;
 if(d.remaining!==remaining||d.grossMinor!==gross||d.commissionMinor!==commission||d.dueMinor!==due||due<0||(!held&&(d.sold+d.returned+d.lost+d.paidMinor!==0||d.discrepancy||d.lastCount!==null))||(d.state==='closed'&&(remaining!==0||due!==0||d.discrepancy)))fail('invalid');
 return {id:d.id,linkId,productTitle:d.productTitle,lotRef:d.lotRef,currency:'TND',quantity:d.quantity,unitPriceMinor:d.unitPriceMinor,commissionBps:d.commissionBps,state:d.state,sold:d.sold,returned:d.returned,resellable:d.resellable,lost:d.lost,remaining,grossMinor:gross,commissionMinor:commission,paidMinor:d.paidMinor,dueMinor:due,lastCount:d.lastCount,discrepancy:d.discrepancy,version:d.version};
}
function stock(s){
 if(!obj(s)||!int(s.onHand,0,1000000)||!int(s.reserved,0,s.onHand)||s.available!==s.onHand-s.reserved||!int(s.threshold,0,1000000)||!version(s.version))fail('invalid');
 return {onHand:s.onHand,reserved:s.reserved,available:s.available,threshold:s.threshold,version:s.version};
}
export function parseFulfillment(identity,agreement,v){
 if(!isTunisiaIdentity(identity)||!agreement||(agreement.terms&&agreement.terms.currency!=='TND'))fail('invalid');
 if(!obj(v)||v.ownerId!==identity.ownerId||v.scopeId!==identity.scopeId||v.linkId!==agreement.linkId||v.side!==agreement.side||typeof v.ordersEnabled!=='boolean'||typeof v.depositsEnabled!=='boolean'||!Array.isArray(v.orders)||v.orders.length>200||!Array.isArray(v.deposits)||v.deposits.length>200)fail('invalid');
 if(!['accepted','revoked'].includes(agreement.state))fail('invalid');
 if((v.ordersEnabled||v.depositsEnabled)&&(agreement.state!=='accepted'||!agreement.live||!agreement.terms))fail('invalid');
 if(v.stock!==null&&(v.side!=='producer'||!(v.ordersEnabled||v.depositsEnabled)))fail('invalid');
 const orders=v.orders.map(order),deposits=v.deposits.map(d=>deposit(d,v.linkId));
 if(new Set(orders.map(o=>o.id)).size!==orders.length||new Set(deposits.map(d=>d.id)).size!==deposits.length)fail('invalid');
 return {linkId:v.linkId,side:v.side,ordersEnabled:v.ordersEnabled,depositsEnabled:v.depositsEnabled,stock:v.stock===null?null:stock(v.stock),orders,deposits};
}
export function orderActions(v,o){
 if(o.version>=2147483647)return [];
 const producer=v.side==='producer',a=[];
 if(producer&&v.ordersEnabled&&o.stage==='requested')a.push('confirmed');
 if(producer&&v.ordersEnabled&&o.stage==='confirmed')a.push('shipped');
 if(o.stage==='requested'||(producer&&o.stage==='confirmed'))a.push('cancelled');
 return a;
}
export function depositActions(v,d){
 if(d.version>=2147483647)return [];
 const producer=v.side==='producer',a=[];
 if(!producer&&v.depositsEnabled&&d.state==='proposed')a.push('accept');
 if(producer&&v.depositsEnabled&&d.state==='accepted')a.push('dispatch');
 if(['proposed','accepted'].includes(d.state))a.push('cancel');
 if(producer&&d.state==='deposited'){
  if(d.remaining>0)a.push('sale','return','loss');
  a.push('count');
  if(d.dueMinor>0)a.push('settle');
  if(d.remaining===0&&d.dueMinor===0&&!d.discrepancy)a.push('close');
 }
 return a;
}
export function decimalMinor(raw,scale=1000){
 try{return parseDecimalMinor(raw,scale);}catch{fail('invalid');}
}
export function buildFulfillmentCommand(agreement,v,action,requestId){
 if(!obj(action)||v.linkId!==agreement.linkId||v.side!==agreement.side)fail('invalid');
 const k=action.kind,base={linkId:v.linkId};
 const integer=(value,min,max)=>{if(!int(value,min,max))fail('invalid');return value;};
 const reason=()=>{if(!label(action.reason,240)||action.reason.trim().length<3)fail('invalid');return action.reason.trim();};
 const req=()=>{if(!uuid(requestId))fail('invalid');return requestId;};
 if(k==='order-request'){
  if(v.side!=='recipient'||!v.ordersEnabled||!agreement.terms||agreement.state!=='accepted'||!agreement.live)fail('denied');
  return {domain:'orders',command:{kind:k,...base,requestId:req(),quantity:integer(action.quantity,agreement.terms.minimumUnits,100000),offerVersion:agreement.terms.version}};
 }
 if(k==='order-transition'){
  const o=v.orders.find(x=>x.id===action.id);
  if(!o||!orderActions(v,o).includes(action.stage))fail('denied');
  return {domain:'orders',command:{kind:k,...base,orderId:o.id,stage:action.stage,expectedVersion:o.version}};
 }
 if(k==='set-stock'){
  if(v.side!=='producer'||!(v.ordersEnabled||v.depositsEnabled)||(v.stock?.version??0)>=2147483647)fail('denied');
  return {domain:'stock',command:{kind:k,...base,expectedVersion:v.stock?.version??0,onHand:integer(action.onHand,v.stock?.reserved??0,1000000),threshold:integer(action.threshold,0,1000000),reason:reason()}};
 }
 if(k==='propose'){
  if(v.side!=='producer'||!v.depositsEnabled||agreement.state!=='accepted'||!agreement.live||!label(action.lotRef,80))fail('denied');
  return {domain:'deposits',command:{kind:k,...base,requestId:req(),linkVersion:agreement.version,quantity:integer(action.quantity,1,100000),unitPriceMinor:integer(action.unitPriceMinor,1,100000000),commissionBps:integer(action.commissionBps,0,10000),lotRef:action.lotRef.trim()}};
 }
 const d=v.deposits.find(x=>x.id===action.id);
 if(!d||!depositActions(v,d).includes(k))fail('denied');
 const cmd={kind:k,...base,requestId:req(),depositId:d.id,expectedVersion:d.version};
 if(k==='settle')Object.assign(cmd,{amountMinor:integer(action.amountMinor,1,d.dueMinor),reason:reason()});
 if(['sale','return','loss','count'].includes(k)){
  Object.assign(cmd,{quantity:integer(action.quantity,k==='count'?0:1,k==='count'?1000000:d.remaining),reason:reason()});
  if(k==='return')cmd.resellable=integer(action.resellable,0,cmd.quantity);
 }
 return {domain:'deposits',command:cmd};
}
export function createFulfillmentPort(identity,getClient){
 const consent=createBilateralPort(identity,getClient);
 const bound={...identity};
 const get=async()=>{const c=await getClient();await user(c);return c;};
 const user=async c=>{const r=await c?.auth?.getUser?.();if(r?.error||r?.data?.user?.id!==bound.ownerId||r.data.user.is_anonymous!==false||typeof c.rpc!=='function')fail('denied');};
 const rpc=async(c,name,args)=>{const r=await c.rpc('dalil_distribution_bilateral_fulfillment_'+name,args);if(!obj(r)||r.error){const code=r?.error?.code;fail(code==='42501'||code==='PGRST301'||code==='PGRST303'?'denied':code==='40001'?'conflict':'unavailable');}return r.data;};
 const readOn=async(c,agreement)=>{const v=parseFulfillment(bound,agreement,await rpc(c,'read',{p_scope:bound.scopeId}));await user(c);if(!same(agreement,await consent.read()))fail('conflict');return v;};
 return Object.freeze({
  async read(agreement){return readOn(await get(),agreement);},
  async execute(agreement,view,action,requestId){
   const c=await get(),fresh=await readOn(c,agreement);
   if(!same(view,fresh))fail('conflict');
   const {domain,command}=buildFulfillmentCommand(agreement,fresh,action,requestId);
   const result=await rpc(c,'command',{p_scope:bound.scopeId,p_domain:domain,p_command:command});
   await user(c);
   if(domain==='stock'){
    const s=stock(result);if(s.version!==command.expectedVersion+1||s.onHand!==command.onHand||s.threshold!==command.threshold||s.reserved!==(fresh.stock?.reserved??0))fail('unavailable');
   }else if(domain==='orders'){
    const o=order(result);
    if(command.kind==='order-request'?(o.quantity!==command.quantity||o.offerVersion!==command.offerVersion||o.unitPriceMinor!==agreement.terms.priceMinor||o.stage!=='requested'||o.version!==1):(o.id!==command.orderId||o.version!==command.expectedVersion+1||o.stage!==command.stage))fail('unavailable');
   }else{
    const d=deposit(result,fresh.linkId);
    if(command.kind==='propose'?(d.state!=='proposed'||d.version!==1||d.quantity!==command.quantity||d.unitPriceMinor!==command.unitPriceMinor||d.commissionBps!==command.commissionBps||d.lotRef!==command.lotRef):(d.id!==command.depositId||d.version!==command.expectedVersion+1))fail('unavailable');
   }
  }
 });
}
