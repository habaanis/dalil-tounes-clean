import {isEssentialRequest, type EssentialMessageContext} from './essentialRegistrationMessages.ts';

// Pure domain code. None of these booleans is a browser authorization mechanism.
// A future authenticated server transaction must derive and lock all evidence.
export type Source = EssentialMessageContext & {
  statut: string; ville: string | null; secteur: string | null;
  telephone: string | null; airtable_record_id: string | null;
  synced_to_airtable: boolean; snapshotVersion: string;
};
export type Classification = {category: string; page: string};
// Proposed pairs observed in the production directory on 2026-12-13.
// A proposal never substitutes for the administrator's choice.
const proposals: Readonly<Record<string, Classification>> = {
  'Artisanat': {category:'Artisanal & Terroir',page:'commerces & magasins'},
  'Commerce': {category:'Commerce & Matériaux',page:'commerces & magasins'},
  'Services aux particuliers': {category:'Services à la personne',page:'services citoyens'},
  'Bâtiment et travaux': {category:'Artisans & BTP',page:'entreprises'},
  'Profession libérale': {category:'agence architecture',page:'entreprises'},
  'Automobile': {category:'Automobile',page:'entreprises'},
  'Santé': {category:'Medical',page:'santé'},
  'Beauté et bien-être': {category:'Beauté & Bien-être',page:'commerces & magasins'},
  'Restauration et alimentation': {category:'Alimentation',page:'commerces & magasins'},
  'Éducation et formation': {category:'Education & Formation',page:'éducation'},
  'Transport et logistique': {category:'Transport & Logistique',page:'entreprises'},
  'Informatique et numérique': {category:'Informatique & Télécom',page:'entreprises'},
};
export function proposeClassification(sector:string|null):Classification|null {
  const p = sector && Object.hasOwn(proposals,sector) ? proposals[sector] : null;
  return p ? {...p} : null;
}
export function tunisianPhone(raw:string|null):string|null {
  if(typeof raw!=='string' || !/^[+0-9 ().-]+$/.test(raw)) return null;
  const x=raw.replace(/[ ().-]/g,'');
  if(/^[0-9]{8}$/.test(x)) return `+216${x}`;
  if(/^\+216[0-9]{8}$/.test(x)) return x;
  if(/^00216[0-9]{8}$/.test(x)) return `+${x.slice(2)}`;
  if(/^216[0-9]{8}$/.test(x)) return `+${x}`;
  return null;
}
const uuid=(x:unknown):x is string=>typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const rec=(x:unknown):x is string=>typeof x==='string' && /^rec[A-Za-z0-9]{14}$/.test(x);
function clean(x:unknown,max:number):string|null {
  if(typeof x!=='string'||/[\x00-\x1f\x7f]/.test(x))return null;
  const s=x.trim().replace(/\s+/g,' ');return s.length>=2&&s.length<=max?s:null;
}
export type Review = {
  sourceVersion:string; classification:Classification; publicPhoneConfirmed:boolean;
  // Google evidence is from a reviewer or a separately verified source, never guessed.
  google: {placeId:string;rating:number;reviewCount:number;checkedAt:string}|null;
  identityChecked:boolean;
};
export type ServerEvidence = {
  adminVerified:boolean; adminId:string|null; receiptStored:boolean;
  // Must cover BOTH databases, including archived/private matches and concurrent reservations.
  duplicateCheck:'clear'|'matches'|'unavailable';
  allowedPairs: readonly Classification[]; checkedAt:string;
};
export type Draft = {
  nom:string;ville:string;telephone:string;categorie:string[];liste_pages:string[];
  'Note Google Globale':number;'Compteur Avis Google':number;
  approved:false;statut_validation:'terminer la saisi';statut_publication:'Brouillon';
  cv_business_status:'none';is_premium:false;
};
export type Approval = {requestId:string;sourceVersion:string;adminId:string;approvedAt:string;sourceAirtableId:string;placeId:string;draft:Draft;key:string};
export type ApprovalResult = {ok:true;approval:Approval}|{ok:false;reason:string};
export function approveEssential(source:Source,review:Review,e:ServerEvidence):ApprovalResult {
  const reject=(reason:string):ApprovalResult=>({ok:false,reason});
  if(e.adminVerified!==true||!uuid(e.adminId))return reject('admin_required');
  if(!isEssentialRequest(source)||!uuid(source.id)||source.statut!=='en_attente')return reject('not_eligible');
  if(e.receiptStored!==true||source.synced_to_airtable!==true||!rec(source.airtable_record_id))return reject('receipt_or_airtable_unconfirmed');
  if(!source.snapshotVersion||source.snapshotVersion!==review.sourceVersion)return reject('stale_review');
  if(e.duplicateCheck!=='clear')return reject(e.duplicateCheck==='matches'?'duplicate_review':'duplicate_check_unavailable');
  const name=clean(source.nom_entreprise,160),city=clean(source.ville,100),phone=tunisianPhone(source.telephone);
  if(!name||!city||!phone||review.publicPhoneConfirmed!==true||review.identityChecked!==true)return reject('incomplete_or_unconfirmed');
  if(!e.allowedPairs.some(p=>p.category===review.classification?.category&&p.page===review.classification?.page))return reject('classification_review');
  const g=review.google;const now=Date.parse(e.checkedAt),then=Date.parse(g?.checkedAt??'');
  if(!g||!clean(g.placeId,250)||!/^[A-Za-z0-9_-]+$/.test(g.placeId)||!Number.isFinite(g.rating)||g.rating<4||g.rating>5||!Number.isInteger(g.reviewCount)||g.reviewCount<5||!Number.isFinite(now)||!Number.isFinite(then)||then>now||now-then>7*86400000)return reject('google_review_required');
  return {ok:true,approval:{requestId:source.id,sourceVersion:source.snapshotVersion,adminId:e.adminId,approvedAt:e.checkedAt,sourceAirtableId:source.airtable_record_id,placeId:g.placeId,key:`dalil-essential/${source.id}/approval/v1`,draft:{nom:name,ville:city,telephone:phone,categorie:[review.classification.category],liste_pages:[review.classification.page],'Note Google Globale':g.rating,'Compteur Avis Google':g.reviewCount,approved:false,statut_validation:'terminer la saisi',statut_publication:'Brouillon',cv_business_status:'none',is_premium:false}}};
}
