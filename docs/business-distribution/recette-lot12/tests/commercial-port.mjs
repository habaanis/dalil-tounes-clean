// Candidate adapter for the existing authenticated client. No new client, secret or cross-market query.
const variants=Object.freeze({TN:{prefix:'dalil',currency:'TND'},UUID:{prefix:'sample',currency:'EUR'}});
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const scopeOk=x=>typeof x==='string'&&x.trim()&&x.length<=200;
const ops=Object.freeze({trade:new Set(['invite','accept','revoke','order-request','order-transition']),deposit:new Set(['propose','accept','cancel','dispatch','sale','return','loss','count','settle','close']),agency:new Set(['propose','accept','revoke']),referral:new Set(['request','approve','accept','revoke']),outlet:new Set(['approve','publish','withdraw'])});
const resources=Object.freeze({trades:{rpc:'trade_list',kind:'array'},trade:{rpc:'trade_read',kind:'object',link:true},deposits:{rpc:'deposit_read',kind:'object',link:true,deposit:true},agency:{rpc:'agency_read',kind:'object'},referrals:{rpc:'referral_read',kind:'array'},outlets:{rpc:'outlet_read',kind:'array'}});
export class CommercialPortError extends Error{constructor(code){super(code);this.code=code;}}
const fail=code=>{throw new CommercialPortError(code)};
const checkCurrency=(v,c,depth=0)=>{
 if(depth>12)fail('invalid');
 if(Array.isArray(v)){if(v.length>1000)fail('invalid');for(const x of v)checkCurrency(x,c,depth+1);}
 else if(isObj(v)){if(Object.hasOwn(v,'currency')&&v.currency!==c)fail('invalid');for(const x of Object.values(v))checkCurrency(x,c,depth+1);}
};
async function call(client,prefix,name,args){
 const r=await client.rpc(prefix+'_distribution_'+name,args);
 if(!isObj(r)||r.error){const c=r?.error?.code;fail(c==='42501'||c==='PGRST301'||c==='PGRST303'?'denied':c==='40001'?'conflict':c==='0A000'?'not-connected':'unavailable');}
 return r.data;
}
export function createCommercialPort(identity,getClient){
 const cfg=variants[identity?.market];
 if(!Object.hasOwn(variants,identity?.market??'')||!scopeOk(identity.scopeId)||!uuid(identity.ownerId)||(identity.market==='UUID'&&!uuid(identity.scopeId))||typeof getClient!=='function')fail('invalid');
 const {market,scopeId,ownerId}=identity;
 const check=async()=>{
  const client=await getClient();
  if(!client?.auth?.getUser||typeof client.rpc!=='function')fail('unavailable');
  const r=await client.auth.getUser();
  if(r?.error||r?.data?.user?.id!==ownerId||r.data.user.is_anonymous!==false)fail('denied');
  const g=await call(client,cfg.prefix,'access',{p_scope:scopeId});
  if(!isObj(g)||g.status!=='allowed'||g.enabled!==true||g.releaseMode!=='network'||g.scopeId!==scopeId||g.ownerId!==ownerId||g.market!==market)fail('denied');
  return client;
 };
 const result=(v,kind)=>{if(kind==='array'?!Array.isArray(v):!isObj(v))fail('invalid');checkCurrency(v,cfg.currency);return v;};
 return Object.freeze({
  async read(name,options={}){
   if(!Object.hasOwn(resources,name)||!isObj(options)||Object.keys(options).some(k=>!['linkId','depositId'].includes(k)))fail('invalid');
   const r=resources[name];
   if(r.link!==true&&Object.keys(options).length)fail('invalid');
   if(r.link&&!uuid(options.linkId))fail('invalid');
   if(!r.deposit&&Object.hasOwn(options,'depositId'))fail('invalid');
   if(r.deposit&&options.depositId!=null&&!uuid(options.depositId))fail('invalid');
   const c=await check(),args={p_scope:scopeId};
   if(r.link)args.p_link=options.linkId;
   if(r.deposit)args.p_deposit=options.depositId??null;
   return result(await call(c,cfg.prefix,r.rpc,args),r.kind);
  },
  async execute(domain,command){
   if(!Object.hasOwn(ops,domain)||!isObj(command)||!ops[domain].has(command.kind))fail('invalid');
   if(['ownerId','scopeId','userId','market','currency','p_scope'].some(k=>Object.hasOwn(command,k)))fail('invalid');
   const c=await check();
   return result(await call(c,cfg.prefix,domain+'_command',{p_scope:scopeId,p_command:command}),'object');
  }
 });
}
export async function readPublicOutlets(client,market,scopeId,productId){
 const cfg=variants[market];
 if(!Object.hasOwn(variants,market)||!scopeOk(scopeId)||(market==='UUID'&&!uuid(scopeId))||!uuid(productId))fail('invalid');
 const rows=await call(client,cfg.prefix,'outlet_public',{p_scope:scopeId,p_product:productId});
 if(!Array.isArray(rows)||rows.length>100)fail('invalid');
 return rows.map(x=>{
  if(!isObj(x)||typeof x.name!=='string'||typeof x.address!=='string'||typeof x.latitude!=='number'||typeof x.longitude!=='number'||!Number.isFinite(x.latitude)||!Number.isFinite(x.longitude)||Math.abs(x.latitude)>90||Math.abs(x.longitude)>180)fail('invalid');
  return {name:x.name,address:x.address,latitude:x.latitude,longitude:x.longitude};
 });
}
