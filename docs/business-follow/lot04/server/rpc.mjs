// Adapter for an already server-authenticated, brand-specific Supabase RPC client.
// This does not instantiate a client or expose the service key.
export function createFollowerRpc({brand,rpc}) {
 const prefix=brand==='Dalil Tounes'?'dalil':brand==='Lienora France'?'lienora':null;
 if(!prefix||typeof rpc!=='function')throw new Error('invalid-rpc');
 async function call(name,args){const {data,error}=await rpc(prefix+'_follow_'+name,args);if(error||!data||typeof data.status!=='string')throw new Error('rpc-unconfirmed');return data;}
 return {
  start:({scope,channel,dk,id,digest,envelope,notice,locale,withdraw})=>call('start',{p_scope:scope,p_channel:channel,p_key:dk,p_id:id,p_digest:digest,p_envelope:envelope,p_notice:notice,p_locale:locale,p_withdraw:withdraw}),
  cancel:({scope,channel,dk,id})=>call('cancel',{p_scope:scope,p_channel:channel,p_key:dk,p_id:id}),
  confirm:({scope,channel,dk,id,digest,withdraw})=>call('confirm',{p_scope:scope,p_channel:channel,p_key:dk,p_id:id,p_digest:digest,p_withdraw:withdraw}),
  withdraw:({digest})=>call('withdraw',{p_digest:digest}),
  summary:({scope})=>call('summary',{p_scope:scope})
 };
}
