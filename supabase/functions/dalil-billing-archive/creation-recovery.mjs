// A local journal stores ONE opaque operation id, never quote fields, identity tokens, or amounts.
// A read-only receipt is the only evidence for automatic clearing. No write is replayed on startup.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const blocked=()=>({ok:false,code:'UNCONFIRMED',environment:'simulation',canIssue:false,canTransmit:false});
export function createBrowserCreationJournal({market,scopeId,ownerId,storage,locks}={}){
 if(!['fr','tn'].includes(market)||!uuid(scopeId)||!uuid(ownerId)||typeof storage?.getItem!=='function'||typeof storage?.setItem!=='function'||typeof storage?.removeItem!=='function'||typeof locks?.request!=='function')throw Error('RECOVERY_UNAVAILABLE');
 const key=`billing-preview:creation:v1:${market}:${scopeId}:${ownerId}`;
 return Object.freeze({run:fn=>locks.request(key,{mode:'exclusive'},()=>fn({
  read(){const v=storage.getItem(key);if(v!==null&&!uuid(v))throw Error('RECOVERY_UNAVAILABLE');return v;},
  save(id){if(!uuid(id))throw Error('RECOVERY_UNAVAILABLE');storage.setItem(key,id);if(storage.getItem(key)!==id)throw Error('RECOVERY_UNAVAILABLE');},
  clear(id){if(storage.getItem(key)!==id)throw Error('RECOVERY_UNAVAILABLE');storage.removeItem(key);if(storage.getItem(key)!==null)throw Error('RECOVERY_UNAVAILABLE');}
 }))});
}
export function createRecoverableQuoteClient({client,journal,contactId}={}){
 if(!uuid(contactId)||typeof client?.list!=='function'||typeof client?.command!=='function'||typeof client?.creationStatus!=='function'||typeof journal?.run!=='function')throw Error('RECOVERY_UNAVAILABLE');
 return Object.freeze({
  async list(id){if(id!==contactId)throw Error('UNAVAILABLE');return journal.run(async j=>{
   const pending=j.read();if(pending!==null&&!uuid(pending))throw Error('RECOVERY_UNAVAILABLE');
   if(pending===null)return client.list(id);
   const receipt=await client.creationStatus(pending);
   if(receipt?.status!=='committed'||!uuid(receipt.quoteId))throw Error('RECOVERY_REQUIRED');
   const rows=await client.list(id);
   if(!Array.isArray(rows)||!rows.some(r=>r?.id===receipt.quoteId&&r.contact_id===contactId&&r.environment==='simulation'&&r.can_issue===false&&r.can_transmit===false))throw Error('RECOVERY_REQUIRED');
   j.clear(pending);return rows;
  });},
  async command(c){try{return await journal.run(async j=>{
   const pending=j.read();if(pending!==null&&!uuid(pending))return blocked();
   if(c?.action!=='create'){if(pending!==null)return blocked();return client.command(c);}
   if(!uuid(c.operationId)||c.fields?.contactId!==contactId)return blocked();
   if(pending!==null&&pending!==c.operationId)return blocked();
   if(pending===null)j.save(c.operationId);
   // Only the register's explicit same-id retry can resend; opening/listing never invokes command.
   const ack=await client.command(c);
   // A definite rejection of the first attempt rolled back the SQL transaction.
   // A later rejection never proves an earlier uncertain attempt did not commit.
   if(pending===null&&ack?.ok===false&&['INVALID_COMMAND','STALE_OR_CONCURRENT'].includes(ack.code))j.clear(c.operationId);
   return ack;
  });}catch{return blocked();}}
 });
}
