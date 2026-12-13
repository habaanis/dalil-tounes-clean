import type {State} from './essentialPublicationFlow.ts';
import {businessQueryTerms,rankBusinessSearchRows} from './businessSearchRelevance.ts';
import {cleanSearchTerm,extractFrenchName} from './textNormalization.ts';
// Same anonymous directory data path as Businesses.tsx (selected result and name search).
// This proves eligibility and exact row retrieval, NOT a DOM observation. The release
// flag must remain off until a real browser recipe on the exact candidate has passed.
const endpoint='https://kmvjegbtroksjqaqliyv.supabase.co/rest/v1/entreprise';
const columns='id, id_airtable, nom, sous_categories_texte, sous_categories_clean, categorie, gouvernorat, ville, adresse, telephone, email, site_web, description, a_propos, services, image_url, logo_url, statut_abonnement, cv_business_status, cv_business_published_at, "mots cles recherche", keywords_fr, search_text, "Lien Instagram", "lien facebook", "Lien TikTok", "Lien LinkedIn", "Lien YouTube", lien_x, horaires_ok, statut_carte, "Note Google Globale", "Compteur Avis Google", name_ar, name_en, name_it, name_ru, description_ar, description_en, description_it, description_ru, slug, approved, statut_publication, formule_commerciale, is_premium';
const fields=['nom','name_ar','description','description_ar','sous_categories_texte','sous_categories_clean','services','keywords_fr','search_text','ville','gouvernorat'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const norm=(s:unknown)=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():'';
export async function proveDirectorySearch(s:State,anon:string,releaseVerified:boolean,f:typeof fetch=fetch):Promise<boolean>{
 if(releaseVerified!==true||!anon||!s.enterpriseId||!uuid.test(s.enterpriseId)||!s.airtableId)return false;
 const name=extractFrenchName(s.approval.draft.nom).trim();
 const terms=businessQueryTerms(cleanSearchTerm(name));
 if(name.length<2||!terms.length||terms.some(t=>!t.replace(/[%_]/g,'').trim()))return false;
 const match=(row:Record<string,unknown>)=>row.id===s.enterpriseId&&row.id_airtable===s.airtableId&&norm(row.nom)===norm(s.approval.draft.nom)&&norm(row.ville)===norm(s.approval.draft.ville)&&row.cv_business_status==='none'&&norm(row.statut_abonnement)==='gratuit'&&row.approved===true&&row.statut_publication==='Publié'&&row.formule_commerciale==='Présence essentielle'&&row.is_premium===false;
 const read=async(withSearch:boolean)=>{
  const u=new URL(endpoint);u.searchParams.set('select',columns);
  if(!withSearch)u.searchParams.set('id','eq.'+s.enterpriseId);
  u.searchParams.set('nom','not.is.null');u.searchParams.append('nom','neq.');
  u.searchParams.set('or','(statut_publication.is.null,statut_publication.eq.Publié)');
  if(withSearch)u.searchParams.append('or','('+terms.flatMap(t=>fields.map(k=>`${k}.ilike.%${t.replace(/[%_]/g,'')}%`)).join(',')+')');
  u.searchParams.set('order','cv_business_status.desc.nullslast,"Compteur Avis Google".desc.nullslast,nom.asc,id.asc');
  const rows:Record<string,unknown>[]=[];const seen=new Set<string>();
  // Paginate the public name search, not just an ID-filtered approximation.
  // A bounded scan fails closed instead of claiming visibility from incomplete data.
  const size=withSearch?200:2;
  for(let page=0;page<(withSearch?25:1);page++){
   u.searchParams.set('limit',String(size));u.searchParams.set('offset',String(page*size));
   const r=await f(u,{headers:{apikey:anon,Authorization:`Bearer ${anon}`,Accept:'application/json','Cache-Control':'no-cache'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(r.status!==200)throw Error('directory_search_unavailable');const batch:unknown=await r.json();
   if(!Array.isArray(batch)||batch.length>size)throw Error('invalid_directory_search');
   for(const v of batch){if(!v||typeof v!=='object'||Array.isArray(v)||typeof v.id!=='string'||seen.has(v.id))throw Error('invalid_directory_row');seen.add(v.id);rows.push(v);}
   if(batch.length<size)return rows;
  }
  throw Error('directory_search_limit');
 };
 try {const exact=await read(false);if(exact.length!==1||!match(exact[0]))return false;const search=await read(true);return rankBusinessSearchRows(search,name).some(match);}catch{return false;}
}
