import type { DirectoryReadTransport, DirectoryRow } from './essentialDirectoryProof.ts';
const ref='kmvjegbtroksjqaqliyv';
const endpoint=`https://${ref}.supabase.co/rest/v1/entreprise`;
const rec=/^rec[A-Za-z0-9]{14}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const columns='id,id_airtable,nom,ville,telephone,categorie,liste_pages,"Note Google Globale","Compteur Avis Google",formule_commerciale,statut_abonnement,cv_business_status,is_premium,approved,statut_publication,statut_validation';
// Only the existing project's legacy JWT keys are supported by this candidate.
// This local claim check prevents accidental swapping, NOT JWT authentication;
// Supabase independently verifies the signature and role on each request.
function assertKey(key:string,role:'anon'|'service_role'){
 try { const parts=key.split('.'); if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))throw Error();
  const claims=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(claims.role!==role||claims.ref!==ref)throw Error();
 } catch {throw Error('wrong_project_or_key_role');}
}
export class EssentialDirectoryHttp implements DirectoryReadTransport{
 private readonly staffKey:string; private readonly anonKey:string; private readonly fetcher:typeof fetch;
 constructor(staffKey:string,anonKey:string,fetcher:typeof fetch=fetch){assertKey(staffKey,'service_role');assertKey(anonKey,'anon');this.staffKey=staffKey;this.anonKey=anonKey;this.fetcher=fetcher;}
 private async read(filter:'id_airtable'|'id',id:string,key:string,select:string):Promise<DirectoryRow[]>{
  const u=new URL(endpoint);u.searchParams.set(filter,`eq.${id}`);u.searchParams.set('select',select);u.searchParams.set('limit','2');
  const res=await this.fetcher(u,{method:'GET',headers:{apikey:key,Authorization:`Bearer ${key}`,Accept:'application/json','Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(res.status!==200)throw Error('directory_read_failed');
  const rows:unknown=await res.json();
  if(!Array.isArray(rows)||rows.length>2||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||r[filter]!==id||typeof r.id!=='string'))throw Error('directory_invalid_response');
  return rows as DirectoryRow[];
 }
 async staffByAirtableId(id:string){if(!rec.test(id))throw Error('invalid_airtable_id');return this.read('id_airtable',id,this.staffKey,columns);}
 async anonymousById(id:string){if(!uuid.test(id))throw Error('invalid_enterprise_id');return this.read('id',id,this.anonKey,'id');}
}
