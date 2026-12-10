// Client-side candidate for the existing professional preview. Transport is injected.
// No persistence, network, fiscal action or privileged credentials are introduced here.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const statuses=['draft','prepared','accepted','refused'];
const copy=v=>JSON.parse(JSON.stringify(v));
const fail=code=>{throw Error(code);};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function validateRow(r,scope,currency,contact){
 if(!obj(r)||!uuid(r.id)||r.scope_id!==scope||r.contact_id!==contact||r.currency!==currency||r.environment!=='simulation'||r.can_issue!==false||r.can_transmit!==false||!statuses.includes(r.status)||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>1000000||typeof r.title!=='string'||!r.title.trim()||r.title.length>180||typeof r.expires_on!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.expires_on)||typeof r.discount_percent!=='string'||!Array.isArray(r.lines)||r.lines.length<1||r.lines.length>100||r.lines.some(l=>!obj(l)||typeof l.description!=='string'||typeof l.quantity!=='string'||typeof l.unitPrice!=='string')||![r.subtotal_minor,r.discount_minor,r.net_minor].every(n=>Number.isSafeInteger(n)&&n>=0)||r.subtotal_minor-r.discount_minor!==r.net_minor)fail('INVALID_RESPONSE');
 return copy({id:r.id,scope_id:r.scope_id,contact_id:r.contact_id,title:r.title,expires_on:r.expires_on,discount_percent:r.discount_percent,lines:r.lines.map(l=>({description:l.description,quantity:l.quantity,unitPrice:l.unitPrice})),currency:r.currency,revision:r.revision,status:r.status,subtotal_minor:r.subtotal_minor,discount_minor:r.discount_minor,net_minor:r.net_minor,environment:r.environment,can_issue:false,can_transmit:false});
}
let instanceCounter=0;
export function createQuoteRegister({market,scopeId,client,makeId=()=>crypto.randomUUID()}={}){
 if(!['fr','tn'].includes(market)||!uuid(scopeId)||typeof client?.list!=='function'||typeof client?.command!=='function'||typeof makeId!=='function')fail('INVALID_CONFIG');
 const currency=market==='fr'?'EUR':'TND';let contactId='',rows=[],ready=false,busy=false,pending=null,error=null,hideRequested=false;const listeners=new Set();
 const snapshot=()=>copy({contactId,rows,ready,busy,pending:pending?{operationId:pending.operationId,action:pending.action}:null,error});
 const notify=()=>{for(const listener of listeners){try{listener(snapshot());}catch{/* UI cannot alter operation state */}}};
 function finish(){busy=false;if(hideRequested){ready=false;rows=[];hideRequested=false;}notify();}
 async function read(){ready=false;rows=[];const response=await client.list(contactId);if(!Array.isArray(response)||response.length>100)fail('INVALID_RESPONSE');const next=response.map(r=>validateRow(r,scopeId,currency,contactId));if(new Set(next.map(r=>r.id)).size!==next.length)fail('INVALID_RESPONSE');rows=next;ready=true;}
 async function load(id){if(busy||pending||!uuid(id))fail('BLOCKED');busy=true;contactId=id;error=null;ready=false;rows=[];notify();try{await read();}catch(e){error=e?.message==='RECOVERY_REQUIRED'?'RECOVERY_REQUIRED':'READ_FAILED';throw Error(error);}finally{finish();}return snapshot();}
 async function execute(){busy=true;error=null;ready=false;rows=[];const cmd=pending;notify();try{
  let ack;try{ack=await client.command(copy(cmd));}catch{fail('UNCONFIRMED');}
  if(ack?.ok===false&&['INVALID_COMMAND','STALE_OR_CONCURRENT'].includes(ack.code)){pending=null;error=ack.code;try{await read();}catch{ready=false;}throw Error(error);}
  if(ack?.ok!==true||ack.environment!=='simulation'||ack.canIssue!==false||ack.canTransmit!==false||typeof ack.replayed!=='boolean')fail('UNCONFIRMED');
  const q=validateRow(ack.quote,scopeId,currency,contactId);const expected={create:'draft',edit:'draft',prepare:'prepared',accept:'accepted',refuse:'refused'}[cmd.action];
  if(q.status!==expected||q.revision!==(cmd.action==='create'?1:cmd.revision+1)||(cmd.quoteId!==null&&q.id!==cmd.quoteId))fail('UNCONFIRMED');
  // An acknowledged operation is never retried because of a subsequent read failure.
  pending=null;try{await read();const current=rows.find(r=>r.id===q.id);if(!current||current.revision<q.revision)fail('INVALID_RESPONSE');}catch(e){ready=false;rows=[];error=e?.message==='RECOVERY_REQUIRED'?'RECOVERY_REQUIRED':'READ_FAILED_AFTER_ACK';throw Error(error);}return q.id;
 }catch{if(!error)error='UNCONFIRMED';throw Error(error);}finally{finish();}}
 async function submit(action,quoteId,fields){if(busy||pending||!ready||!['create','edit','prepare','accept','refuse'].includes(action))fail('BLOCKED');const q=rows.find(r=>r.id===quoteId);if(action==='create'?quoteId!==null:!q)fail('INVALID_COMMAND');if(action==='edit'||action==='prepare'){if(q.status!=='draft')fail('INVALID_COMMAND');}if(['accept','refuse'].includes(action)&&q.status!=='prepared')fail('INVALID_COMMAND');
  let body;if(['create','edit'].includes(action)){if(!obj(fields)||fields.contactId!==contactId||!Array.isArray(fields.lines)||fields.lines.length<1||fields.lines.length>100)fail('INVALID_COMMAND');body=copy({contactId,title:fields.title,expiresOn:fields.expiresOn,lines:fields.lines.map(l=>({description:l.description,quantity:l.quantity,unitPrice:l.unitPrice})),discountPercent:fields.discountPercent});}else if(action==='prepare'){body={};}else{if(fields?.mockConsent!==true)fail('INVALID_COMMAND');body={mockConsent:true};}
  const operationId=makeId();if(!uuid(operationId))fail('INVALID_CONFIG');pending={operationId,action,quoteId,revision:q?.revision??null,fields:body};return execute();}
 async function retry(){if(busy||!pending)fail('BLOCKED');return execute();}
 function conceal(){if(busy){hideRequested=true;return false;}ready=false;rows=[];notify();return true;}
 function subscribe(listener){if(typeof listener!=='function')fail('INVALID_CONFIG');listeners.add(listener);return ()=>{listeners.delete(listener);};}
 return Object.freeze({market,currency,instanceKey:String(++instanceCounter),snapshot,load,submit,retry,conceal,subscribe});
}
