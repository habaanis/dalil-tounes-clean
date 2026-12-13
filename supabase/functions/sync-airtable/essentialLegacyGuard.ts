// Server-only guard for the legacy Airtable import. No writes or network by itself.
type RecordRow = {id:string;fields:Record<string,unknown>};
type Rpc = (name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>;
const recordId=/^rec[A-Za-z0-9]{14}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const first=(f:Record<string,unknown>,keys:string[])=>keys.map(k=>f[k]).find(x=>typeof x==='string'&&x.trim()) as string|undefined;
export async function excludeManagedEssential<T extends RecordRow>(records:T[],rpc:Rpc):Promise<{records:T[];excluded:number}>{
 const seen=new Set<string>(); const protectedIds=new Set<string>();
 for(const row of records){if(!recordId.test(row.id)||seen.has(row.id)||!row.fields||typeof row.fields!=='object'||Array.isArray(row.fields))throw Error('essential_guard_invalid_record');seen.add(row.id);}
 for(let i=0;i<records.length;i+=100){
  const batch=records.slice(i,i+100), ids=new Set(batch.map(r=>r.id));
  const payload=batch.map(r=>{const f=r.fields, marker=f.registration_requests;return {id:r.id,marker:typeof marker==='string'&&uuid.test(marker.trim())?marker.trim().toLowerCase():null,name:first(f,['nom','Nom','Nom entreprise',"Nom de l'entreprise","Nom de l’entreprise"])??null,city:first(f,['ville','Ville'])??null,phone:first(f,['telephone','telephone1','Téléphone','Telephone'])??null,phone2:first(f,['telephone2','telephone 2','Téléphone 2','Telephone 2'])??null,plan:typeof f['Formule commerciale']==='string'?f['Formule commerciale']:null,publication:typeof f['Statut de publication']==='string'?f['Statut de publication']:null,validation:typeof f.statut_validation==='string'?f.statut_validation:null,approved:f.approved===true};});
  const {data,error}=await rpc('dalil_essential_legacy_exclusions',{p_records:payload});
  if(error||!Array.isArray(data)||data.some(id=>typeof id!=='string'||!ids.has(id))||new Set(data).size!==data.length)throw Error('essential_guard_unavailable');
  for(const id of data)protectedIds.add(id);
 }
 return {records:records.filter(r=>!protectedIds.has(r.id)),excluded:protectedIds.size};
}
