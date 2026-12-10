// Local recipe only: choices come from acknowledged operations, not typed identifiers.
export function paymentChoices(payments,row,selected='') {
 const options=row?.refundable_minor>0?payments.filter(p=>p.remainingMinor>0):[];
 return {options,selected:options.length===1?options[0].id:options.some(p=>p.id===selected)?selected:''};
}
// A failed read must never turn an acknowledged write into a retryable write.
export async function readAfterRefund(recipe,row,kind,always=false){
 if(!always&&kind!=='refund')return {row,refreshNeeded:false};
 try{return {row:await recipe.read(),refreshNeeded:false};}
 catch{return {row,refreshNeeded:true};}
}
