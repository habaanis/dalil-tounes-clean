import type {SupabaseClient} from '@supabase/supabase-js';
export const opportunityHostedEnabled=import.meta.env.VITE_BUSINESS_OPPORTUNITIES_HOSTED==='true';
export const opportunityHostedScope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export type OpportunityClient=()=>SupabaseClient|Promise<SupabaseClient>;
export async function opportunityAction<T>(getClient:OpportunityClient,action:string,fields:Record<string,unknown>={},ownerId?:string):Promise<T>{
 const client=await getClient();
 const session=await client.auth.getSession();
 const token=session.data.session?.access_token;
 if(session.error||!token)throw Error('unauthorized');
 const verified=await client.auth.getUser(token);
 if(verified.error||!verified.data.user||verified.data.user.is_anonymous!==false||(ownerId&&verified.data.user.id!==ownerId))throw Error('unauthorized');
 const result=await client.functions.invoke('dalil-opportunities-release',{body:{action,...fields},headers:{Authorization:'Bearer '+token}});
 if(result.error||result.data?.code!=='ok'||!Object.prototype.hasOwnProperty.call(result.data,'data'))throw Error('unconfirmed');
 return result.data.data as T;
}
