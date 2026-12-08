import {hasDistributionAccess, distributionMode, visiblePanels, type Access, type Identity, type Panel} from './distributionAccess';

// Closed list of business operations. No arbitrary URL, table or SQL from the UI.
export type Resource = 'workspace'|'network'|'private-map'|'agent-directory'|'mandates'|'introductions'|'consignments';
export const panelResources: Record<Panel,readonly Resource[]> = {
  catalog:['workspace'], search:['workspace'], retailers:['workspace','network'],
  agents:['agent-directory','mandates','introductions'], map:['private-map'], activity:['network'],
};
export type Dict = Record<string,unknown>;
export type Command = {kind:'offer'; productId:string; priceMinor:number; minimumUnits:number; expectedVersion:number} | {kind:'select';candidateId:string} | {kind:'relation-stage';relationId:string;stage:'interested'|'negotiating'|'declined';expectedVersion:number;reason:string} | {kind:'stock';productId:string;onHand:number;threshold:number;expectedVersion:number;reason:string};
export type SourceProduct = {id:string;title:string;description:string};
export type SourceContact = {id:string;name:string;company:string;kind:string};
export interface DistributionPort {
  currentUser(): Promise<{id:string;anonymous:boolean}|null>;
  access(scopeId:string): Promise<unknown>;
  read(scopeId:string,resource:Resource): Promise<unknown>;
  command(scopeId:string,command:Command): Promise<unknown>;
  // Reads the existing catalogue/carnet in the host, without creating any rows.
  sourceProducts?(scopeId:string): Promise<unknown>;
  sourceContacts?(scopeId:string): Promise<unknown>;
}
export class DistributionError extends Error {constructor(public readonly code:'denied'|'unavailable'|'invalid'|'conflict'|'not-connected'){super(code);}}
export const object = (v:unknown):Dict => {if(!v || typeof v!=='object' || Array.isArray(v))throw new DistributionError('invalid');return v as Dict;};
export const text = (v:unknown):string => {if(typeof v!=='string')throw new DistributionError('invalid');return v;};
const identifier = (v:unknown):string => {const s=text(v);if(!s.trim()||s.length>200)throw new DistributionError('invalid');return s;};
const int = (v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):number => {if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new DistributionError('invalid');return v;};
const bool = (v:unknown):boolean => {if(typeof v!=='boolean')throw new DistributionError('invalid');return v;};
export function rows(v:unknown):Dict[] {if(!Array.isArray(v)||v.length>50000)throw new DistributionError('invalid');return v.map(object);}
function pick(r:Dict,fields:readonly string[]):Dict {return Object.fromEntries(fields.filter(k=>Object.prototype.hasOwnProperty.call(r,k)).map(k=>[k,r[k]]));}
const strings=(v:unknown):string[]=>{if(!Array.isArray(v))throw new DistributionError('invalid');return v.map(text);};
const unique=<T extends {id:string}>(xs:T[]):T[]=>{if(new Set(xs.map(x=>x.id)).size!==xs.length)throw new DistributionError('invalid');return xs;};
function sources(v:unknown,kind:'product'|'contact'): (SourceProduct|SourceContact)[] {
  return unique(rows(v).map(r=>kind==='product'?{id:identifier(r.id),title:text(r.title),description:text(r.description??'')}:{id:identifier(r.id),name:text(r.name),company:text(r.company),kind:text(r.kind)}));
}
const capabilities=(v:unknown,keys:readonly string[])=>{const d=object(v);return Object.fromEntries(keys.filter(k=>k in d).map(k=>[k,bool(d[k])]));};
const reason=(v:unknown)=>{const s=text(v).trim();if(s.length<3||s.length>240)throw new DistributionError('invalid');return s;};
function currency(identity:Identity){return identity.market==='FR'?'EUR':'TND';}
function projection(resource:Resource,value:unknown,identity:Identity):Dict {
  const d=object(value); if('currency' in d&&d.currency!==currency(identity))throw new DistributionError('invalid');
  if('market' in d&&d.market!==identity.market)throw new DistributionError('invalid');
  switch(resource){
    case 'workspace': return {products:unique(rows(d.products).map(r=>{const p={id:identifier(r.id),title:text(r.title),description:text(r.description??'')};if(r.b2b===undefined)return p;const b=object(r.b2b);if(b.currency!==currency(identity))throw new DistributionError('invalid');return {...p,b2b:{priceMinor:int(b.priceMinor),minimumUnits:int(b.minimumUnits,1),version:int(b.version,1),currency:b.currency}};})),
      contacts:sources(d.contacts,'contact'),candidates:unique(rows(d.candidates).map(r=>({id:identifier(r.id),establishment:text(r.establishment),provider:text(r.provider),evidence:text(r.evidence),verified:r.verified===true||r.verified===1}))),
      relations:rows(d.relations).map(r=>pick(r,['id','candidate','contact','stage'])),drafts:rows(d.drafts).map(r=>pick(r,['relation','target']))};
    case 'network': return {...(d.capabilities===undefined?{}:{capabilities:capabilities(d.capabilities,['stock','stages','orders'])}),relations:rows(d.relations).map(r=>pick(r,['id','candidate','contact','stage','version'])),inventory:rows(d.inventory).map(r=>pick(r,['productId','product','onHand','available','reserved','threshold','version','replenishUnits'])),orders:rows(d.orders).map(r=>pick(r,['id','status','totalMinor','currency','created','version'])),stats:pick(object(d.stats),['requested','confirmed','dispatched','cancelled','activeRetailers','dispatchedMinor'])};
    case 'private-map': return {points:rows(d.points).map(r=>{const p=pick(r,['relationId','candidateId','stage','eligible','visible']);if(r.publication)p.publication=pick(object(r.publication),['state','version']);if(r.location&&typeof r.location==='object')p.location=pick(object(r.location),['name','address','city','latitude','longitude','lat','lng']);return p;})};
    case 'agent-directory': return {agents:rows(d.agents).map(r=>({id:identifier(r.id),name:text(r.name),kind:text(r.kind),zones:strings(r.zones)})),zones:strings(d.zones)};
    case 'mandates': return {mandates:rows(d.mandates).map(r=>pick(r,['id','agentId','label','state','zone','expiresAt','version','productIds','priceAccess']))};
    case 'introductions': return {introductions:rows(d.introductions).map(r=>pick(r,['id','state','productId','candidateId','zone','version']))};
    case 'consignments': return {...(d.capabilities===undefined?{}:{capabilities:capabilities(d.capabilities,['consignments'])}),deposits:rows(d.deposits).map(r=>pick(r,['id','title','lot','deposited','sold','returned','lost','remaining','grossMinor','commissionMinor','settledMinor','dueMinor','closed','version','countVariance']))};
  }
}
function validateCommand(c:Command,identity:Identity):Command {
  if(c.kind==='select')return {kind:c.kind,candidateId:identifier(c.candidateId)};
  if(c.kind==='offer')return {kind:c.kind,productId:identifier(c.productId),priceMinor:int(c.priceMinor,0,100000*(identity.market==='FR'?100:1000)),minimumUnits:int(c.minimumUnits,1,100000),expectedVersion:int(c.expectedVersion,0,2147483646)};
  if(c.kind==='stock')return {kind:c.kind,productId:identifier(c.productId),onHand:int(c.onHand,0,1000000),threshold:int(c.threshold,0,1000000),expectedVersion:int(c.expectedVersion,0,2147483646),reason:reason(c.reason)};
  if(c.kind==='relation-stage'){if(!['interested','negotiating','declined'].includes(c.stage))throw new DistributionError('invalid');return {kind:c.kind,relationId:identifier(c.relationId),stage:c.stage,expectedVersion:int(c.expectedVersion,0,2147483646),reason:reason(c.reason)};}
  throw new DistributionError('invalid');
}
export function createDistributionGateway(identity:Identity,port:DistributionPort){
  const denied=()=>new DistributionError('denied');
  const verify=async():Promise<Access>=>{
    const user=await port.currentUser();if(!user||user.anonymous||user.id!==identity.ownerId)throw denied();
    const r=object(await port.access(identity.scopeId));
    const access={status:r.status,enabled:r.enabled,ownerId:r.ownerId,scopeId:r.scopeId,market:r.market,releaseMode:distributionMode({releaseMode:r.releaseMode})} as Access;
    if(!hasDistributionAccess(identity,access))throw denied();
    const after=await port.currentUser();if(!after||after.anonymous||after.id!==identity.ownerId)throw denied();
    return access;
  };
  return {
    verify,
    async panel(panel:Panel):Promise<Partial<Record<Resource,Dict>>>{
      if(!Object.prototype.hasOwnProperty.call(panelResources,panel))throw new DistributionError('invalid');
      const before=await verify();if(!visiblePanels(before).includes(panel))throw denied();const out:Partial<Record<Resource,Dict>>={};
      // Sequential and independently authorized on server; never render a partial response.
      for(const resource of panelResources[panel])out[resource]=projection(resource,await port.read(identity.scopeId,resource),identity);
      if(out.workspace){
        if(panel==='catalog'&&port.sourceProducts){const ps=sources(await port.sourceProducts(identity.scopeId),'product') as SourceProduct[];
          const offers=new Map(rows(out.workspace.products).map(r=>[r.id,r.b2b]));
          out.workspace.products=ps.filter(p=>offers.has(p.id)).map(p=>({...p,...(offers.has(p.id)&&offers.get(p.id)!==undefined?{b2b:offers.get(p.id)}:{})}));}
        if(panel==='retailers'&&port.sourceContacts)out.workspace.contacts=sources(await port.sourceContacts(identity.scopeId),'contact');
        if(panel==='catalog'){delete out.workspace.contacts;delete out.workspace.candidates;delete out.workspace.relations;delete out.workspace.drafts;}
        if(panel==='search'){delete out.workspace.products;delete out.workspace.contacts;delete out.workspace.relations;delete out.workspace.drafts;}
        if(panel==='retailers'){delete out.workspace.products;delete out.workspace.drafts;}
      }
      const after=await verify();if(distributionMode(before)!==distributionMode(after)||!visiblePanels(after).includes(panel))throw denied();return out;
    },
    async execute(command:Command):Promise<Dict>{
      const c=validateCommand(command,identity);const before=await verify();if(distributionMode(before)!=='network'&&c.kind!=='offer'&&c.kind!=='stock')throw denied();
      const result=object(await port.command(identity.scopeId,c));
      // No automatic retry: server may have committed even if the response is lost.
      let confirmed:Dict;
      if(c.kind==='select')confirmed={id:identifier(result.id),existing:bool(result.existing)};
      else {
        const version=int(result.version,1);if(version!==c.expectedVersion+1)throw new DistributionError('invalid');
        if(c.kind==='offer')confirmed={version};
        else if(c.kind==='stock'){if(result.productId!==c.productId||result.onHand!==c.onHand||result.threshold!==c.threshold)throw new DistributionError('invalid');confirmed={productId:c.productId,version,onHand:c.onHand,threshold:c.threshold};}
        else {if(result.id!==c.relationId||result.stage!==c.stage)throw new DistributionError('invalid');confirmed={id:c.relationId,version,stage:c.stage};}
      }
      const after=await verify();if(distributionMode(before)!==distributionMode(after))throw denied();return confirmed;
    }
  };
}
export type DistributionGateway=ReturnType<typeof createDistributionGateway>;
