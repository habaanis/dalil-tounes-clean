import {approveEssential,proposeClassification,type Source,type Review,type Approval,type Classification} from './essentialApproval.ts';
import {parseEssentialAdminList} from './essentialAdminList.ts';
import type {DraftTransport} from './essentialAirtableAdapter.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sectors=['Artisanat','Commerce','Services aux particuliers','Bâtiment et travaux','Automobile','Santé','Beauté et bien-être','Restauration et alimentation','Éducation et formation','Transport et logistique','Informatique et numérique','Profession libérale'];
export const allowedPairs=sectors.map(proposeClassification).filter((p):p is Classification=>p!==null);
export type Input={requestId:string;review:Review};
export interface Ports {
 authenticate(token:string):Promise<string|null>;
 load(token:string,id:string):Promise<unknown>;
 airtable:Pick<DraftTransport,'findConflicts'|'findExact'>;
 directoryConflict(a:Approval):Promise<boolean>;
 now():string;
}
function obj(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v)}
export function parseInput(v:unknown):Input|null{
 if(!obj(v)||Object.keys(v).sort().join(',')!=='requestId,review'||typeof v.requestId!=='string'||!uuid.test(v.requestId)||!obj(v.review))return null;
 const r=v.review,g=r.google,c=r.classification;
 if(Object.keys(r).sort().join(',')!=='classification,google,identityChecked,publicPhoneConfirmed,sourceVersion'||typeof r.sourceVersion!=='string'||!/^([a-f0-9]{64})$/.test(r.sourceVersion)||!obj(c)||Object.keys(c).sort().join(',')!=='category,page'||typeof c.category!=='string'||typeof c.page!=='string'||r.identityChecked!==true||r.publicPhoneConfirmed!==true||!obj(g)||Object.keys(g).sort().join(',')!=='checkedAt,placeId,rating,reviewCount'||typeof g.placeId!=='string'||typeof g.rating!=='number'||typeof g.reviewCount!=='number'||typeof g.checkedAt!=='string')return null;
 return {requestId:v.requestId,review:{sourceVersion:r.sourceVersion,classification:{category:c.category,page:c.page},identityChecked:true,publicPhoneConfirmed:true,google:{placeId:g.placeId,rating:g.rating,reviewCount:g.reviewCount,checkedAt:g.checkedAt}}};
}
export type Verification = {ok:true;approval:Approval}|{ok:false;status:number;reason:string};
export async function verifyApproval(token:string,body:unknown,p:Ports):Promise<Verification>{
 const fail=(status:number,reason:string):Verification=>({ok:false,status,reason});
 let stage='authenticate';
 try{
  const adminId=await p.authenticate(token);if(!adminId||!uuid.test(adminId))return fail(403,'admin_required');
  const input=parseInput(body);if(!input)return fail(400,'invalid_review');
  stage='load_source';const rows=parseEssentialAdminList(await p.load(token,input.requestId));
  if(!rows||rows.length!==1||rows[0].id!==input.requestId)return fail(404,'request_unconfirmed');
  const s=rows[0]; const source:Source={...s,type_demande:'inscription_entreprise',source_page:'inscription-entreprise',pack_type:null,submission_lang:s.submission_lang??'fr'};
  // Preliminary validation only; duplicate evidence is evaluated immediately below.
  const a=approveEssential(source,input.review,{adminVerified:true,adminId,receiptStored:true,duplicateCheck:'clear',allowedPairs,checkedAt:p.now()});
  if(!a.ok)return fail(409,a.reason);
  stage='duplicate_checks';const [markers,conflicts,dbConflict]=await Promise.all([p.airtable.findExact(a.approval.requestId),p.airtable.findConflicts(a.approval),p.directoryConflict(a.approval)]);
  if(markers.length||conflicts.length||dbConflict)return fail(409,'duplicate_review');
  // Recheck identity, role and snapshot after provider reads. No reservation or write.
  stage='recheck_authority';const fresh=parseEssentialAdminList(await p.load(token,input.requestId));
  if(await p.authenticate(token)!==adminId||!fresh||fresh.length!==1||fresh[0].id!==input.requestId||fresh[0].snapshotVersion!==s.snapshotVersion)return fail(409,'authority_or_source_changed');
  return {ok:true,approval:a.approval};
 }catch{console.warn('[essential-reserve-diag] verification_failed',stage);return fail(503,'verification_unavailable')}
}

export async function preflight(token:string,body:unknown,p:Ports):Promise<{status:number;body:Record<string,unknown>}>{
 const r=await verifyApproval(token,body,p);
 if(!r.ok)return {status:r.status,body:{ok:false,reason:r.reason}};
 const a=r.approval;
 return {status:200,body:{ok:true,previewOnly:true,requestId:a.requestId,category:a.draft.categorie[0],page:a.draft.liste_pages[0],publication:'Brouillon',approved:false}};
}
