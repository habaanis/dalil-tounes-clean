import {normalizeServiceLabels,type ServiceLabels} from './businessServiceLabels';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BoutiqueProduct } from '../components/boutique/BoutiqueInteractive';

export const businessServicesPilotScopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export const businessServicesPilotBuildEnabled=import.meta.env.VITE_BUSINESS_SERVICES_PILOT!=='false';
export type PilotCatalogue={products:BoutiqueProduct[];services:BoutiqueProduct[];labels?:ServiceLabels};
const missingColumn=(code:string|undefined)=>code==='42703'||code==='PGRST204';

// Only the approved pilot uses the typed read. Non-pilot readers remain unchanged.
// A missing column is the expected pre-migration case; other errors never fall back
// to the untyped catalogue, which might accidentally expose a service as a product.
export async function readBusinessServicesPilotCatalogue(client:SupabaseClient,scopeId:string,limit=100,signal?:AbortSignal):Promise<PilotCatalogue|null>{
 if(scopeId!==businessServicesPilotScopeId)return null;
 let query=client.from('dalil_boutique_products')
   .select('id,title,description,category,image_url,mode,currency,price,approved_at,updated_at,catalogue_kind')
   .eq('entreprise_id',scopeId).eq('status','approved').eq('catalogue_kind','product').lte('approved_at',new Date().toISOString())
   .order('position',{ascending:true}).limit(limit);
 if(signal)query=query.abortSignal(signal);
 const result=await query;
 if(signal?.aborted)throw new DOMException('Lecture annulée','AbortError');
 if(result.error){if(missingColumn(result.error.code))return null;throw Error('Catalogue unavailable');}
 const products:BoutiqueProduct[]=[],services:BoutiqueProduct[]=[];
 let serviceVisible=false;
 let labels:ServiceLabels={};
 if(businessServicesPilotBuildEnabled){
   let flagsQuery=client.from('entreprise').select('id,business_services_available,business_services_enabled')
     .eq('id',scopeId).eq('approved',true).eq('statut_publication','Publié').eq('statut_validation','publie');
   if(signal)flagsQuery=flagsQuery.abortSignal(signal);
   const flags=await flagsQuery.maybeSingle();
   if(signal?.aborted)throw new DOMException('Lecture annulée','AbortError');
   serviceVisible=!flags.error&&flags.data?.id===scopeId&&flags.data.business_services_available===true&&flags.data.business_services_enabled===true;
 }
 if(serviceVisible){
   try{
     let labelsQuery=client.from('dalil_business_services_labels').select('locale,label').eq('scope_id',scopeId);
     if(signal)labelsQuery=labelsQuery.abortSignal(signal);
     const labelRows=await labelsQuery;
     if(!labelRows.error)labels=normalizeServiceLabels(labelRows.data);
   }catch{/* Default labels keep existing authorized services usable. */}
   if(signal?.aborted)throw new DOMException('Lecture annulée','AbortError');
 }
 let serviceRows:typeof result.data=[];
 if(serviceVisible){
   let serviceQuery=client.rpc('dalil_public_services',{p_scope:scopeId,p_limit:limit});
   if(signal)serviceQuery=serviceQuery.abortSignal(signal);
   const serviceResult=await serviceQuery;
   if(signal?.aborted)throw new DOMException('Lecture annulée','AbortError');
   if(!serviceResult.error&&Array.isArray(serviceResult.data))serviceRows=serviceResult.data;
 }
 const seen=new Set<string>();
 for(const item of [...(result.data??[]),...(serviceRows??[])]){
   if(typeof item.id!=='string'||seen.has(item.id)||typeof item.title!=='string'||!item.title.trim()
      ||(!(item.catalogue_kind==='service'&&item.image_url===null)&&(typeof item.image_url!=='string'||!item.image_url.startsWith('https://')))
      ||(item.mode!=='order'&&item.mode!=='quote')||item.currency!=='TND'
      ||typeof item.approved_at!=='string'||!Number.isFinite(Date.parse(item.approved_at))||Date.parse(item.approved_at)>Date.now())continue;
   const price=typeof item.price==='number'&&Number.isFinite(item.price)&&item.price>0?item.price:undefined;
   if(item.mode==='order'&&price===undefined)continue;
   if(item.catalogue_kind!=='product'&&item.catalogue_kind!=='service')continue;
   seen.add(item.id);
   const product:BoutiqueProduct={id:item.id,title:item.title,description:typeof item.description==='string'?item.description:'',category:typeof item.category==='string'?item.category.trim():'',imageUrl:item.image_url??'',mode:item.mode,currency:'TND',price,approvedAt:item.approved_at,updatedAt:typeof item.updated_at==='string'?item.updated_at:undefined};
   if(item.catalogue_kind==='product')products.push(product);
   else if(serviceVisible)services.push(product);
 }
 return {products,services,labels};
}
