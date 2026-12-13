import { tunisianPhone, type Approval } from './essentialApproval.ts';
import { verifyDraft, type AirtableRow } from './essentialAirtableAdapter.ts';
import type { Event } from './essentialPublicationFlow.ts';

// Read-only gate. Neither this module nor its transport may create or publish.
// A positive public REST result is not proof of actual directory UI rendering.
export type DirectoryRow = Record<string, unknown>;
export interface DirectoryReadTransport {
  staffByAirtableId(id: string): Promise<DirectoryRow[]>;
  anonymousById(id: string): Promise<DirectoryRow[]>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const norm = (v: unknown) => typeof v === 'string' ? v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase() : '';
function exactSingle(v: unknown, expected: string): boolean {
  return Array.isArray(v) && v.length === 1 && norm(v[0]) === norm(expected);
}
function proofIdentity(a: Approval, row: DirectoryRow, airtableId: string): boolean {
  return typeof row.id === 'string' && uuid.test(row.id) && row.id_airtable === airtableId &&
    norm(row.nom) === norm(a.draft.nom) && norm(row.ville) === norm(a.draft.ville) &&
    typeof row.telephone === 'string' && tunisianPhone(row.telephone) === a.draft.telephone &&
    exactSingle(row.categorie,a.draft.categorie[0]) && exactSingle(row.liste_pages,a.draft.liste_pages[0]) &&
    Number(row['Note Google Globale']) === a.draft['Note Google Globale'] &&
    Number(row['Compteur Avis Google']) === a.draft['Compteur Avis Google'] &&
    row.formule_commerciale === 'Présence essentielle' && norm(row.statut_abonnement) === 'gratuit' &&
    row.cv_business_status === 'none' && row.is_premium === false;
}
export async function verifySyncedPrivateDraft(a: Approval, airtable: AirtableRow, directory: DirectoryReadTransport): Promise<Extract<Event,{kind:'synced_draft'}>> {
  if (!verifyDraft(airtable,a)) throw Error('airtable_draft_unconfirmed');
  const rows = await directory.staffByAirtableId(airtable.id);
  if (!Array.isArray(rows) || rows.length !== 1) throw Error('directory_link_ambiguous');
  const row=rows[0];
  if (!proofIdentity(a,row,airtable.id) || row.approved !== false || row.statut_publication !== 'Brouillon' || row.statut_validation !== 'terminer la saisi') throw Error('directory_draft_unconfirmed');
  const id=row.id as string;
  const anonymous=await directory.anonymousById(id);
  if (!Array.isArray(anonymous) || anonymous.length !== 0) throw Error('draft_visible_or_unconfirmed');
  return {kind:'synced_draft',airtableId:airtable.id,enterpriseId:id,approved:false,publication:'Brouillon',anonymousVisible:false};
}
// Used only for inspection after a separately authorized publication.
export async function inspectPublicDirectory(a: Approval, airtableId: string, enterpriseId: string, directory: DirectoryReadTransport): Promise<{anonymousVisible:true; directoryVisible:false}> {
  const rows=await directory.staffByAirtableId(airtableId);
  if (!Array.isArray(rows) || rows.length!==1) throw Error('directory_link_ambiguous');
  const row=rows[0];
  if (!proofIdentity(a,row,airtableId) || row.id!==enterpriseId || row.approved!==true || row.statut_publication!=='Publié' || !['publie','terminer la saisi'].includes(String(row.statut_validation))) throw Error('publication_unconfirmed');
  const visible=await directory.anonymousById(enterpriseId);
  if (!Array.isArray(visible)||visible.length!==1||visible[0].id!==enterpriseId) throw Error('anonymous_publication_unconfirmed');
  return {anonymousVisible:true,directoryVisible:false};
}
