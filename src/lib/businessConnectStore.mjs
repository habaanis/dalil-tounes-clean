// The authenticated client is supplied by the existing professional account.
const tablePrefix = {'Dalil Tounes':'dalil','Lienora France':'lienora'};
const checkResult = result => {
  if (result.error) {
    if (result.error.code==='23505') throw Error('duplicate');
    if (result.error.code==='42501') throw Error('unauthorized');
    throw Error('unconfirmed');
  }
  return result.data;
};
const fields = contact => ({
  name:contact.name.trim(), company:contact.company.trim(), phone:contact.phone.trim(),
  email:contact.email.trim(), kind:contact.kind, note:contact.note.trim(),
  follow_up:contact.followUp || null
});
const asContact = row => ({id:row.id,name:row.name,company:row.company,phone:row.phone,email:row.email,kind:row.kind,note:row.note,followUp:row.follow_up || ''});
export function createBusinessConnectStore(client, brand, ownerId, scopeId) {
  const prefix=tablePrefix[brand];
  if (!prefix || !ownerId || !scopeId) throw Error('unauthorized');
  const pilots=prefix+'_business_connect_pilots';
  const contacts=prefix+'_business_connect_contacts';
  const inbox=prefix+'_business_connect_inbox';
  const guard=async()=> {
    const {data,error}=await client.auth.getUser();
    if(error || data?.user?.id!==ownerId || data.user.is_anonymous===true) throw Error('unauthorized');
  };
  const access=async()=>checkResult(await client.from(pilots).select('enabled').eq('scope_id',scopeId).maybeSingle());
  const authorize=async(write=false)=>{
    await guard();
    const pilot=await access();
    if(!pilot || (write && pilot.enabled!==true)) throw Error('unauthorized');
  };
  return {
    async load() {
      await guard();
      const pilot=await access();
      if(!pilot)return {available:false,writable:false,contacts:[],incoming:[]};
      const found=[];
      let last='';
      while(true) {
        let q=client.from(contacts).select('id,name,company,phone,email,kind,note,follow_up').eq('scope_id',scopeId).order('id',{ascending:true}).limit(250);
        if(last)q=q.gt('id',last);
        const page=checkResult(await q);
        if(!Array.isArray(page))throw Error('unconfirmed');
        if(!page.length)break;
        const next=page[page.length-1].id;
        if(!next || next<=last)throw Error('unconfirmed');
        found.push(...page.map(asContact)); last=next;
        if(found.length>50000)throw Error('unconfirmed');
      }
      const pending=checkResult(await client.from(inbox).select('id,name,company,phone,email,received_at').eq('scope_id',scopeId).order('received_at',{ascending:false}).limit(200));
      if(!Array.isArray(pending))throw Error('unconfirmed');
      const incoming=pending.map(row=>({id:row.id,name:row.name,company:row.company,phone:row.phone,email:row.email,receivedAt:row.received_at}));
      await guard();
      const current=await access();
      return current ? {available:true,writable:current.enabled===true,contacts:found,incoming} : {available:false,writable:false,contacts:[],incoming:[]};
    },
    async save(contact,editing) {
      await authorize(true);
      const query=editing
        ? client.from(contacts).update(fields(contact)).eq('scope_id',scopeId).eq('id',contact.id)
        : client.from(contacts).insert({scope_id:scopeId,id:contact.id,...fields(contact)});
      const row=checkResult(await query.select('id').maybeSingle());
      if(row?.id!==contact.id)throw Error('unconfirmed');
    },
    async importContacts(rows) {
      if(!Array.isArray(rows) || rows.length===0 || rows.length>5000)throw Error('unconfirmed');
      await authorize(true);
      // One INSERT statement, not an upsert. Any constraint failure rolls back the batch.
      checkResult(await client.from(contacts).insert(rows.map(contact=>({scope_id:scopeId,id:contact.id,...fields(contact)}))));
    },
    async acceptRequest(id) {
      await authorize(true);
      const accepted=checkResult(await client.rpc(prefix+'_bc_accept',{p_scope:scopeId,p_request:id}));
      if(typeof accepted!=='string'||!accepted)throw Error('unconfirmed');
    },
    async refuseRequest(id) {
      await authorize();
      const row=checkResult(await client.from(inbox).delete().eq('scope_id',scopeId).eq('id',id).select('id').maybeSingle());
      if(row?.id!==id)throw Error('unconfirmed');
    },
    async remove(id) {
      await authorize();
      const row=checkResult(await client.from(contacts).delete().eq('scope_id',scopeId).eq('id',id).select('id').maybeSingle());
      if(row?.id!==id)throw Error('unconfirmed');
    }
  };
}
