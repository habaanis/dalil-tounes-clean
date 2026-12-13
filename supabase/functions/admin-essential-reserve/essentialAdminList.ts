export type EssentialAdminRow={id:string;nom_entreprise:string;ville:string|null;secteur:string|null;statut:string;telephone:string|null;email:string|null;message:string|null;airtable_record_id:string|null;synced_to_airtable:boolean;snapshotVersion:string;submission_lang:string|null;created_at:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nullable=(v:unknown):v is string|null=>v===null||typeof v==='string';
export function parseEssentialAdminList(input:unknown):EssentialAdminRow[]|null {
 if(!input||typeof input!=='object')return null;
 const list=input as {dossiers?:unknown;limit?:unknown};
 if(!Array.isArray(list.dossiers)||typeof list.limit!=='number'||!Number.isInteger(list.limit)||list.limit<1||list.limit>100||list.dossiers.length>list.limit)return null;
 const ids=new Set<string>(); const result:EssentialAdminRow[]=[];
 for(const row of list.dossiers){
  if(!row||typeof row!=='object'||row.type_demande!=='inscription_entreprise'||row.source_page!=='inscription-entreprise'||!(row.pack_type===null||row.pack_type==='')||typeof row.id!=='string'||!uuid.test(row.id)||ids.has(row.id)||typeof row.nom_entreprise!=='string'||typeof row.statut!=='string'||typeof row.snapshotVersion!=='string'||!/^[a-f0-9]{64}$/.test(row.snapshotVersion)||!['ville','secteur','telephone','email','message','airtable_record_id','submission_lang','created_at'].every(k=>nullable(row[k]))||!(typeof row.synced_to_airtable==='boolean'||row.synced_to_airtable===null))return null;
  ids.add(row.id);result.push({id:row.id,nom_entreprise:row.nom_entreprise,ville:row.ville,secteur:row.secteur,statut:row.statut,telephone:row.telephone,email:row.email,message:row.message,airtable_record_id:row.airtable_record_id,synced_to_airtable:row.synced_to_airtable===true,snapshotVersion:row.snapshotVersion,submission_lang:row.submission_lang,created_at:row.created_at});
 }
 return result;
}
