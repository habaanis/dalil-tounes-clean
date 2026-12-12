import {parseBenefitView} from './benefitLinkProtocol.mjs';
import {validBenefit,benefitResult} from './benefitProtocol.mjs';
// Candidate browser adapter: only the same-origin application gateway; no Supabase secret.
import {commercialShapes,validCommercial,commercialResult} from './commercialProtocol.mjs';
import {parseCard,parseQR,parseLink} from './protocol.mjs';
const scope=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
const id=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const token=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const action=v=>v==='purchase'||v==='reward';
const fail=()=>{throw Error('Operation indisponible ou refusee');};
const expiry=d=>typeof d==='string'&&Date.parse(d)>Date.now();
const availableList=d=>{if(!Array.isArray(d)||d.length>60||d.some(x=>!id(x?.id)||typeof x.customer!=='string'||x.customer.length>120||typeof x.product!=='string'||x.product.length>120||typeof x.amount!=='number'||!Number.isFinite(x.amount)||x.amount<=0||x.amount>1000000||typeof x.created_at!=='string'||!Number.isFinite(Date.parse(x.created_at))))fail();return d.map(x=>({id:x.id,customer:x.customer,product:x.product,amount:x.amount,created_at:x.created_at}));};
export function customerLink(origin,business,t){const u=new URL(origin);if(u.origin!==origin||!['https://app.dalil-tounes.com','https://dalil-tounes.com'].includes(origin)||!scope(business)||!token(t))fail();return 'https://dalil-tounes.com/fidelite#'+new URLSearchParams({business,token:t});}
export function createGatewayTransport(business,{getAccessToken,fetcher=globalThis.fetch}={}){
 if(!scope(business))fail();
 async function call(op,body,pro,signal){const headers={'Content-Type':'application/json'};if(pro){const t=await getAccessToken?.();if(typeof t!=='string'||!t||t.length>8192)fail();headers.Authorization='Bearer '+t;}if(signal?.aborted)fail();const res=await fetcher('/api/loyalty/'+op,{method:'POST',headers,body:JSON.stringify({business,...body}),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal});if(!res.ok)fail();return res.json();}
 const checkScope=b=>{if(b!==business)fail();};const list=d=>{if(!Array.isArray(d)||d.length>60||d.some(x=>!id(x?.id)||typeof x.label!=='string'||x.label.length>120))fail();return d.map(x=>({id:x.id,label:x.label}));};
 async function page(kind,card,after,signal){
  if(!['cards','card','programs','contacts','available','orders'].includes(kind)||(kind==='cards'||kind==='programs'?card!==null:!id(card))||(after!==null&&!id(after))||(kind==='card'&&after!==null))fail();
  const d=await call('page',{list:kind,card,after},true,signal);
  if(!d||!Array.isArray(d.items)||d.items.length>30||!Object.hasOwn(d,'next'))fail();
  const items=kind==='available'?availableList(d.items):list(d.items);
  if(items.some((x,i)=>(after!==null&&x.id<=after)||(i>0&&x.id<=items[i-1].id)))fail();
  if(d.next!==null&&(items.length!==30||d.next!==items[29].id))fail();
  if(kind==='card'&&(d.next!==null||items.length>1||items.some(x=>x.id!==card)))fail();
  return {items,next:d.next};
 }
 return {
  async benefitLink(benefit,signal){if(!id(benefit))fail();const d=await call('benefitlink',{benefit},true,signal);if(!token(d?.token)||!expiry(d.expires_at))fail();return {url:'https://dalil-tounes.com/fidelite#'+new URLSearchParams({business,benefit:d.token}),expires_at:d.expires_at};},
  async revokeBenefit(benefit,signal){if(!id(benefit))fail();if(await call('benefitrevoke',{benefit},true,signal)!==true)fail();return true;},
  async readBenefit(t,signal){if(!token(t))fail();return parseBenefitView(await call('benefitread',{token:t},false,signal));},
  async benefits(body,signal){if(!body||Object.hasOwn(body,'business')||!validBenefit(body))fail();return benefitResult(await call('benefits',body,true,signal),body);},
  async commercial(op,body,signal){if(!Object.hasOwn(commercialShapes,op)||!body||typeof body!=='object'||Object.hasOwn(body,'business')||Object.keys(body).length!==commercialShapes[op].length-1||Object.keys(body).some(k=>!commercialShapes[op].includes(k))||!validCommercial(op,body))fail();return commercialResult(op,await call(op,body,true,signal),body);},
  async choicePage(kind,card,after,signal){if(kind==='available')fail();return page(kind,card,after,signal);},
  async availablePage(card,after,signal){return page('available',card,after,signal);},
  async programs(signal){return list(await call('programs',{},true,signal));},
  async createCard(request,form,signal){if(!id(request)||!id(form?.program)||typeof form.label!=='string'||form.label.trim()!==form.label||form.label.length<1||form.label.length>120||!['purchases','points','spend'].includes(form.mode)||![form.target,form.step,form.points].every(Number.isSafeInteger)||form.target<1||form.target>1000000000||form.step<1||form.step>1000000000||form.points<1||form.points>1000||(form.mode!=='points'&&(form.step!==1||form.points!==1)))fail();const d=await call('create',{request,program:form.program,label:form.label,mode:form.mode,target:form.target,step:form.step,points:form.points},true,signal);if(!id(d?.id)||typeof d.replayed!=='boolean')fail();return {id:d.id,replayed:d.replayed};},
  async contacts(card,signal){if(!id(card))fail();return list(await call('contacts',{card},true,signal));},
  async contact(card,signal){if(!id(card))fail();const d=await call('contact',{card},true,signal);if(!d||!Object.hasOwn(d,'contact'))fail();return d.contact===null?null:list([d.contact])[0];},
  async available(card,signal){if(!id(card))fail();return availableList(await call('available',{card},true,signal));},
  async changeSource(op,card,source,confirmed,signal){if(!['attach','detach','attest','withdraw'].includes(op)||!id(card)||!id(source)||confirmed!==true)fail();const d=await call(op,{card,source,confirmed},true,signal);const key=['attach','detach'].includes(op)?'linked':'attested',expected=['attach','attest'].includes(op);if(d?.[key]!==expected||(expected&&typeof d.replayed!=='boolean'))fail();return true;},
  async cards(signal){return list(await call('list',{},true,signal));},
  async orders(card,signal){if(!id(card))fail();return list(await call('orders',{card},true,signal));},
  async issue(card,signal){if(!id(card))fail();const d=await call('issue',{card},true,signal);if(!token(d?.token)||!expiry(d.expires_at))fail();return {token:d.token,expires_at:d.expires_at};},
  async revoke(card,signal){if(!id(card))fail();const d=await call('revoke',{card},true,signal);if(typeof d!=='boolean')fail();return d;},
  async read(b,t,signal){checkScope(b);if(!token(t))fail();return parseCard(await call('read',{token:t},false,signal));},
  async challenge(b,t,a,signal){checkScope(b);if(!token(t)||!action(a))fail();const d=await call('challenge',{token:t,action:a},false,signal);if(parseQR(d?.payload)?.action!==a||!expiry(d.expires_at))fail();return {payload:d.payload,expires_at:d.expires_at};},
  async consume(b,payload,order,confirmed,signal){checkScope(b);const p=parseQR(payload);if(!p||confirmed!==true||(p.action==='purchase'?!id(order):order!==null))fail();const d=await call('consume',{...p,order,confirmed:true},true,signal);if(!d||d.action!==p.action||!Number.isSafeInteger(d.balance)||d.balance<0||typeof d.replayed!=='boolean')fail();return {action:d.action,balance:d.balance,replayed:d.replayed};}
 };
}
export {parseLink};
