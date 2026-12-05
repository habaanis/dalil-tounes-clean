import type { SupabaseClient } from '@supabase/supabase-js';
import { readBusinessServicesPilotCatalogue, businessServicesPilotScopeId } from './businessServicesPublic';
import { businessConnectPilotScopeId } from '../components/business-connect/BusinessConnectAccount';
import { readPublishedShareOptions, type ShareBrand, type ShareProfile } from './businessCommunicationsSharing.mjs';
import { getClientAppIdentifier } from './clientAppUrl';
// Read-only candidate. The original owner session and existing RLS remain authoritative.
export async function loadPublishedCommunicationsShares({client,brand,ownerId,scopeId}:{client:SupabaseClient;brand:ShareBrand;ownerId:string;scopeId:string}){
 const market:ShareBrand='Dalil Tounes';
 if(brand!==market||scopeId!==businessConnectPilotScopeId||scopeId!==businessServicesPilotScopeId||!ownerId)throw Error('unauthorized');
 const instant=new Date().toISOString();
 const verifyAccess=async()=>{
  const auth=await client.auth.getUser();
  if(auth.error||auth.data.user?.id!==ownerId||auth.data.user.is_anonymous===true)throw Error('unauthorized');
  const pilot=await client.from('dalil_business_connect_pilots').select('enabled').eq('scope_id',scopeId).maybeSingle();
  if(pilot.error||pilot.data?.enabled!==true)throw Error('unauthorized');
 };
 const readProfile=async():Promise<ShareProfile|null>=>{
  const result=await client.from('entreprise').select('id,slug,slug_court,approved,statut_publication,statut_validation,cv_business_status').eq('id',scopeId).eq('approved',true).eq('statut_publication','Publié').eq('statut_validation','publie').eq('cv_business_status','published').maybeSingle();
  if(result.error)throw Error('unavailable');
  const row=result.data;
  if(!row||row.id!==scopeId||row.approved!==true||row.statut_publication!=='Publié'||row.statut_validation!=='publie'||row.cv_business_status!=='published')return null;
  const identifier=getClientAppIdentifier({id:row.id,slug:row.slug,slug_court:row.slug_court});
  return {brand:market,scopeId,identifier,published:true};
 };
 return readPublishedShareOptions({brand,scopeId,instant,verifyAccess,readProfile,readCatalogue:()=>readBusinessServicesPilotCatalogue(client,scopeId,100)});
}
