const id=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const kinds=['gift','pack','coupon'];const read=['list','contacts','orders','programs'];const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const label=v=>typeof v==='string'&&v.trim()===v&&v.length>=1&&v.length<=120;
const fail=()=>{throw Error('Operation indisponible ou refusee');};
export const benefitShape=['business','action','reference','kind','label','contact','order','program','units','after','confirmed'];
export function validBenefit(b){
 if(!b||Object.keys(b).some(k=>!benefitShape.includes(k))||benefitShape.slice(1).some(k=>!Object.hasOwn(b,k)))return false;
 if(read.includes(b.action))return b.confirmed===false&&(b.after===null||id(b.after))&&['reference','kind','label','contact','order','program','units'].every(k=>b[k]===null);
 if(b.confirmed!==true||!id(b.reference)||!id(b.contact)||b.after!==null||!int(b.units,1,1000000000))return false;
 if(b.action==='use')return ['kind','label','order','program'].every(k=>b[k]===null);
 return b.action==='issue'&&kinds.includes(b.kind)&&label(b.label)&&(b.kind==='gift'?id(b.order)&&id(b.program):b.kind==='pack'?id(b.order)&&b.program===null&&b.units<=1000:b.order===null&&b.program===null&&b.units===1);
}
function item(x){if(!id(x?.id)||!kinds.includes(x.kind)||!label(x.label)||!int(x.initial,1,1000000000)||!int(x.remaining,0,x.initial)||typeof x.proof!=='boolean'||(x.kind==='coupon'&&x.initial!==1)||(x.kind==='pack'&&x.initial>1000))fail();return {id:x.id,kind:x.kind,label:x.label,initial:x.initial,remaining:x.remaining,proof:x.proof};}
export function benefitResult(d,b){
 if(!read.includes(b.action)){const x=item(d);if(typeof d.replayed!=='boolean'||(b.action==='issue'&&(x.kind!==b.kind||x.label!==b.label||x.initial!==b.units))||(b.action==='use'&&x.id!==b.contact))fail();return {...x,replayed:d.replayed};}
 if(!d||!Array.isArray(d.items)||d.items.length>30||!Object.hasOwn(d,'next'))fail();
 const items=d.items.map(x=>{if(b.action==='list')return item(x);if(!id(x?.id)||typeof x.label!=='string'||x.label.length>120)fail();if(b.action==='contacts')return {id:x.id,label:x.label};if(!int(x.amount,1,1000000000))fail();return {id:x.id,label:x.label,amount:x.amount};});
 if(items.some((x,i)=>(b.after!==null&&x.id<=b.after)||(i>0&&x.id<=items[i-1].id))||(d.next!==null&&(items.length!==30||d.next!==items[29].id)))fail();return {items,next:d.next};
}
