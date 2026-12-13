import type { Approval } from './essentialApproval.ts';
const fields={name:'fld6THJJqQmeAXvFC',city:'fld5PSio3tJcGzxXE',phone:'fldG7OTBoQPDY8Apt',category:'fldIIcE1DPdcwm40B',page:'fld4CGEZ8oLqMsdvx',place:'fldRa1cMKbVsFxS9m',rating:'fld7mmvwcs20mnhcU',reviews:'fldBT4Ekl75NBpYnz',approved:'fldXnmgyyySVC5E3z',validation:'fldCMVfHSQAijXP7e',publication:'fldujEM2z37bTh635',plan:'fldJX9MHc7QYdx1Pg',request:'fldUZNXsLk2TauE27'} as const;
const categories=new Set(['Artisanal & Terroir','Commerce & Matériaux','Services à la personne','Artisans & BTP','Automobile','Medical','Beauté & Bien-être','Alimentation ','Education & Formation','Transport & Logistique','Informatique & Télécom','agence architecture']);
const pages=new Set(['commerces & magasins','services citoyens','entreprises ','santé','éducation']);
export function draftFields(a:Approval):Record<string,unknown>{
 const d=a.draft; if(d.categorie.length!==1||d.liste_pages.length!==1)throw Error('classification');
 const c=d.categorie[0]==='Alimentation'?'Alimentation ':d.categorie[0]; const p=d.liste_pages[0]==='entreprises'?'entreprises ':d.liste_pages[0];
 if(!categories.has(c)||!pages.has(p)||d.approved!==false||d.statut_publication!=='Brouillon'||d.is_premium!==false||d.cv_business_status!=='none'||!/^[-\w]+$/.test(a.placeId)||!/^\+216\d{8}$/.test(d.telephone)||!d.nom.trim()||!d.ville.trim()||!Number.isFinite(d['Note Google Globale'])||d['Note Google Globale']<4||d['Note Google Globale']>5||!Number.isInteger(d['Compteur Avis Google'])||d['Compteur Avis Google']<5)throw Error('invalid_draft');
 return {[fields.name]:d.nom,[fields.city]:d.ville,[fields.phone]:d.telephone,[fields.category]:[c],[fields.page]:[p],[fields.place]:a.placeId,[fields.rating]:d['Note Google Globale'],[fields.reviews]:d['Compteur Avis Google'],[fields.approved]:false,[fields.validation]:'terminer la saisi',[fields.publication]:'Brouillon',[fields.plan]:'Présence essentielle',[fields.request]:a.requestId};
}
export type AirtableRow={id:string;fields:Record<string,unknown>};
export interface DraftTransport{findExact(requestId:string):Promise<AirtableRow[]>;findConflicts(a:Approval):Promise<AirtableRow[]>;createPrivate(fields:Record<string,unknown>):Promise<AirtableRow>;read(id:string):Promise<AirtableRow>}
const rec=/^rec[A-Za-z0-9]{14}$/;
export function verifyDraft(row:AirtableRow,a:Approval):boolean{
 if(!rec.test(row.id)||row.id===a.sourceAirtableId)return false;
 const expected=draftFields(a);return Object.entries(expected).every(([k,v])=>k===fields.approved?(row.fields[k]===false||row.fields[k]===undefined):JSON.stringify(row.fields[k])===JSON.stringify(v));
}
// Caller must hold a durable lease; transport must search all pages and fail closed.
// This adapter is deliberately incapable of publishing or emailing.
export async function reconcileDraft(a:Approval,t:DraftTransport):Promise<AirtableRow>{
 const payload=draftFields(a);const found=await t.findExact(a.requestId);if(found.length>1)throw Error('duplicate_marker');
 const conflicts=await t.findConflicts(a);if(conflicts.some(r=>r.id!==found[0]?.id))throw Error('duplicate_business');
 const row=found[0]??await t.createPrivate(payload);const verified=await t.read(row.id);if(verified.id!==row.id||!verifyDraft(verified,a))throw Error('draft_unconfirmed');return verified;
}
