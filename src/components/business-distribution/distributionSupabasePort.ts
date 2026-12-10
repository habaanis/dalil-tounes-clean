import type {SupabaseClient} from '@supabase/supabase-js';
import {createBusinessConnectStore} from '../../lib/businessConnectStore.mjs';
import {DistributionError, object, rows, type DistributionPort, type Command, type Resource} from './distributionGateway';
import type {Identity} from './distributionAccess';

// Candidate interface for the EXISTING authenticated host client. No service key,
// no new client, no connection to the other market, no test token or fixture.
// The three RPCs have a fixture-only SQL candidate; none is deployed. Until provisioned and authorized,
// their errors fail closed. Every RPC must recheck scope, user and pilot on server.
export function createSupabaseDistributionPort(identity:Identity,getClient:()=>SupabaseClient|Promise<SupabaseClient>):DistributionPort {
  const prefix=identity.market==='FR'?'lienora':'dalil';
  const brand=identity.market==='FR'?'Lienora France':'Dalil Tounes';
  const verifyScope=(scope:string)=>{if(scope!==identity.scopeId)throw new DistributionError('denied');};
  const scopeColumn=identity.market==='FR'?'profile_id':'entreprise_id';
  const get=async()=>await getClient();
  const rpc=async(name:string,args:Record<string,unknown>)=>{
    const {data,error}=await (await get()).rpc(prefix+'_distribution_'+name,args);
    if(error)throw new DistributionError(error.code==='42501'||error.code==='PGRST301'||error.code==='PGRST303'?'denied':error.code==='40001'?'conflict':error.code==='0A000'?'not-connected':'unavailable');
    return data as unknown;
  };
  return {
    async currentUser(){const {data,error}=await (await get()).auth.getUser();if(error||!data?.user)return null;return {id:data.user.id,anonymous:data.user.is_anonymous!==false};},
    async access(scope){verifyScope(scope);return rpc('access',{p_scope:scope});},
    async read(scope,resource:Resource){verifyScope(scope);return rpc('read',{p_scope:scope,p_resource:resource});},
    async command(scope,command:Command){verifyScope(scope);return rpc('command',{p_scope:scope,p_command:command});},
    async sourceProducts(scope){
      verifyScope(scope);const client=await get();const out:{id:string;title:string;description:string}[]=[];let last='';
      // Actual approved-product table and scope column from both existing Boutique managers.
      // Read only: no product, description or price is duplicated into a new catalogue.
      while(true){
        let query=client.from(prefix+'_boutique_products').select('id,title,description,status,catalogue_kind,approved_at,'+scopeColumn).eq(scopeColumn,scope).eq('status','approved').eq('catalogue_kind','product').lte('approved_at',new Date().toISOString()).order('id',{ascending:true}).limit(250);
        if(last)query=query.gt('id',last);
        const {data,error}=await query;if(error)throw new DistributionError('unavailable');
        const batch=rows(data);if(!batch.length)break;
        for(const row of batch){if(row[scopeColumn]!==scope||row.status!=='approved'||row.catalogue_kind!=='product'||typeof row.approved_at!=='string'||!Number.isFinite(Date.parse(row.approved_at))||Date.parse(row.approved_at)>Date.now()||typeof row.id!=='string'||row.id<=last||typeof row.title!=='string')throw new DistributionError('invalid');last=row.id;out.push({id:row.id,title:row.title,description:typeof row.description==='string'?row.description:''});}
        if(out.length>50000)throw new DistributionError('unavailable');
      }return out;
    },
    async sourceContacts(scope){
      verifyScope(scope);const store=createBusinessConnectStore(await get(),brand,identity.ownerId,scope);
      const result=object(await store.load());if(result.available!==true||result.writable!==true)throw new DistributionError('denied');
      return rows(result.contacts).map(c=>({id:c.id,name:c.name,company:c.company,kind:c.kind}));
    }
  };
}
