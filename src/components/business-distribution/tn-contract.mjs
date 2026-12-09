// Tunisia: text business scope, UUID owner, millimes; basis points remain hundredths of one percent.
export function isTunisiaIdentity(v){
 return !!v&&v.market==='TN'&&typeof v.ownerId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v.ownerId)&&typeof v.scopeId==='string'&&v.scopeId.length>0&&v.scopeId.length<=200&&v.scopeId===v.scopeId.trim()&&!/[\u0000-\u001f\u007f]/.test(v.scopeId);
}
export function parseDecimalMinor(raw,scale=1000){
 if(typeof raw!=='string'||(scale!==100&&scale!==1000))throw Error('invalid');
 const digits=scale===1000?3:2;
 const pattern=new RegExp('^\\d{1,11}(?:[.,]\\d{1,'+digits+'})?$');
 if(!pattern.test(raw))throw Error('invalid');
 const [whole,fraction='']=raw.replace(',','.').split('.');
 const n=Number(whole)*scale+Number(fraction.padEnd(digits,'0'));
 if(!Number.isSafeInteger(n))throw Error('invalid');
 return n;
}
