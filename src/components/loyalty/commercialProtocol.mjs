const id=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const text=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>=1&&v.length<=max;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v));
const segment=v=>['recent','inactive','no_purchase','other'].includes(v);
const state=v=>['pending','qualified','cancelled'].includes(v);
const err=()=>{throw Error('Operation indisponible ou refusee');};
export const commercialShapes={statistics:['business','from','to'],referral:['business','action','reference','referrer','referred','confirmed'],commercial:['business','action','reference','after','text','confirmed'],draft:['business','reference','segment','contacts','title','message','channel','confirmed']};
export function validCommercial(op,b){
 if(op==='statistics')return date(b.from)&&date(b.to)&&Date.parse(b.to)>Date.parse(b.from)&&Date.parse(b.to)-Date.parse(b.from)<=366*86400000;
 if(op==='referral')return id(b.reference)&&b.confirmed===true&&(b.action==='invite'?id(b.referrer)&&id(b.referred)&&b.referrer!==b.referred:['qualify','cancel'].includes(b.action)&&b.referrer===null&&b.referred===null);
 if(op==='commercial'){
  if(b.action==='settings')return b.reference===null&&b.after===null&&b.text===null&&b.confirmed===false;
  if(b.action==='configure')return b.reference===null&&b.after===null&&text(b.text,120)&&b.confirmed===true;
  if(b.action==='deliver')return id(b.reference)&&b.after===null&&text(b.text,120)&&b.confirmed===true;
  return b.reference===null&&(b.after===null||id(b.after))&&b.confirmed===false&&(b.action==='referrals'?b.text===null:b.action==='segment'&&segment(b.text));
 }
 return op==='draft'&&id(b.reference)&&segment(b.segment)&&Array.isArray(b.contacts)&&b.contacts.length>=1&&b.contacts.length<=30&&b.contacts.every(id)&&new Set(b.contacts).size===b.contacts.length&&text(b.title,100)&&text(b.message,700)&&['email','whatsapp'].includes(b.channel)&&b.confirmed===true;
}
const counters=['credited_purchases','credited_amount_minor','verified_purchases','verified_amount_minor','reversed_credits','review_credits','advanced_cards_current','rewards_delivered','referrals_created','referrals_qualified_history','referrals_qualified_current_proof'];
const label=v=>typeof v==='string'&&v.length<=120;
export function commercialResult(op,d,b){
 if(op==='statistics'){if(d?.currency!=='TND'||d.minor_per_unit!==1000||counters.some(k=>!Number.isSafeInteger(d[k])||d[k]<0))err();return Object.fromEntries([['currency','TND'],['minor_per_unit',1000],...counters.map(k=>[k,d[k]])]);}
 if(op==='referral'){if(!id(d?.id)||!state(d.state)||typeof d.replayed!=='boolean')err();return {id:d.id,state:d.state,replayed:d.replayed};}
 if(op==='draft'){if(d!==b.reference)err();return d;}
 if(b.action==='settings'||b.action==='configure'||b.action==='deliver'){if(!d||(d.label===null?b.action!=='settings':!text(d.label,120))||(b.action==='deliver'&&typeof d.replayed!=='boolean'))err();return {label:d.label,...(b.action==='deliver'?{replayed:d.replayed}:{})};}
 if(!d||!Array.isArray(d.items)||d.items.length>30||!Object.hasOwn(d,'next'))err();
 const items=d.items.map(x=>{if(!id(x?.id))err();if(b.action==='segment'){if(!label(x.label))err();return {id:x.id,label:x.label};}if(!state(x.state)||!label(x.referrer)||!label(x.referred)||typeof x.proof!=='boolean'||(x.delivered_label!==null&&!label(x.delivered_label)))err();return {id:x.id,state:x.state,referrer:x.referrer,referred:x.referred,proof:x.proof,delivered_label:x.delivered_label};});
 if(items.some((x,i)=>(b.after!==null&&x.id<=b.after)||(i>0&&x.id<=items[i-1].id))||(d.next!==null&&(items.length!==30||d.next!==items[29].id)))err();return {items,next:d.next};
}
