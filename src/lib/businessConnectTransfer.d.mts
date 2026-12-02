export type TransferKind = 'client' | 'prospect' | 'partner' | 'supplier';
export type TransferDraft = {name:string;company:string;phone:string;email:string;kind:TransferKind;note:string;followUp:string};
export type TransferColumns = Record<'name'|'first'|'last'|'company'|'phone'|'email'|'kind'|'note'|'followUp',number>;
export type ContactCsv = {headers:string[];rows:string[][];delimiter:string};
export type TransferRow = {rowNumber:number;draft:TransferDraft;status:'valid'|'invalid'|'duplicate';reason:string};
export function parseContactCsv(input:string):ContactCsv;
export function guessContactColumns(headers:string[]):TransferColumns;
export function prepareContactImport(data:ContactCsv,columns:TransferColumns,existing:readonly Pick<TransferDraft,'phone'|'email'>[],defaultKind?:TransferKind):TransferRow[];
export function makeContactVCard(contacts:readonly Pick<TransferDraft,'name'|'company'|'phone'|'email'>[]):string;
