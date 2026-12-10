// Local simulation-only controller; all transport is injected.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const clone=v=>JSON.parse(JSON.stringify(v));
export function createConversionRegister({quote,client,makeId=()=>crypto.randomUUID()}={}){
 if(!quote||!uuid(quote.id)||!uuid(quote.scope_id)||!uuid(quote.contact_id)||quote.status!=='accepted'||quote.environment!=='simulation'||quote.can_issue!==false||quote.can_transmit!==false||!['EUR','TND'].includes(quote.currency)||!Number.isSafeInteger(quote.net_minor)||quote.net_minor<=0||!Number.isSafeInteger(quote.revision)||quote.revision<1||typeof client?.read!=='function'||typeof client?.command!=='function')throw Error('INVALID_CONFIG');
 const q=clone(quote);let order=null,ready=false,busy=false,pending=null,error=null,closed=false;const listeners=new Set();
 const snapshot=()=>clone({order,ready,busy,pending:pending?pending.action:null,error});
 const notify=()=>{if(!closed)for(const l of listeners){try{l(snapshot());}catch{/* UI cannot modify controller */}}};
 function valid(o){if(!o||!uuid(o.id)||o.scope_id!==q.scope_id||o.quote_id!==q.id||o.contact_id!==q.contact_id||o.quote_revision!==q.revision||o.currency!==q.currency||o.net_minor!==q.net_minor||o.environment!=='simulation'||o.can_issue!==false||o.can_transmit!==false||!(o.invoice_id===null||uuid(o.invoice_id)))throw Error('INVALID_RESPONSE');return clone({id:o.id,scope_id:o.scope_id,quote_id:o.quote_id,contact_id:o.contact_id,quote_revision:o.quote_revision,currency:o.currency,net_minor:o.net_minor,invoice_id:o.invoice_id,environment:'simulation',can_issue:false,can_transmit:false});}
 async function read(){ready=false;order=null;const r=await client.read(q.id);order=r===null?null:valid(r);ready=true;}
 async function load(){if(closed||busy||pending)throw Error('BLOCKED');busy=true;ready=false;error=null;notify();try{await read();}catch{error='READ_FAILED';throw Error(error);}finally{busy=false;notify();}return snapshot();}
 async function execute(){busy=true;ready=false;order=null;error=null;const c=pending;notify();try{
  let a;try{a=await client.command(clone(c));}catch{throw Error('UNCONFIRMED');}
  if(a?.ok===false&&['STALE_OR_CONCURRENT','INVALID_COMMAND'].includes(a.code)){pending=null;error=a.code;try{await read();}catch{ready=false;}throw Error(error);}
  if(a?.ok!==true||a.environment!=='simulation'||a.canIssue!==false||a.canTransmit!==false||typeof a.replayed!=='boolean')throw Error('UNCONFIRMED');
  const ack=valid(a.order);if((c.action==='invoice')!==Boolean(ack.invoice_id))throw Error('UNCONFIRMED');
  // Clear a confirmed operation before independent read; never replay it for a read failure.
  pending=null;try{await read();if(!order||order.id!==ack.id||(ack.invoice_id!==null&&order.invoice_id!==ack.invoice_id))throw Error();}catch{ready=false;order=null;error='READ_FAILED_AFTER_ACK';throw Error(error);}return snapshot();
 }catch{if(!error)error='UNCONFIRMED';throw Error(error);}finally{busy=false;notify();}}
 async function submit(action,dueOn,confirm){if(closed||busy||pending||!ready||confirm!==true||!['order','invoice'].includes(action)|| (action==='order'?(order!==null||dueOn!==null):(!order||order.invoice_id!==null||!date(dueOn))))throw Error('BLOCKED');const operationId=makeId();if(!uuid(operationId))throw Error('INVALID_CONFIG');pending={operationId,action,quoteId:q.id,revision:q.revision,dueOn,confirmSimulation:true};return execute();}
 async function retry(){if(closed||busy||!pending)throw Error('BLOCKED');return execute();}
 function subscribe(l){if(typeof l!=='function'||closed)throw Error('INVALID_CONFIG');listeners.add(l);return ()=>listeners.delete(l);}
 function close(){closed=true;listeners.clear();ready=false;order=null;}
 return Object.freeze({snapshot,load,submit,retry,subscribe,close});
}
