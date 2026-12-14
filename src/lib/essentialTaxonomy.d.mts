export type TaxonomyKind = 'page' | 'category' | 'subcategory';
export type TaxonomyStatus = 'draft' | 'published' | 'archived';
export interface TaxonomyDraft { slug:string;label_fr:string;label_ar:string;legacy_value:string|null;sort_order:number;status:TaxonomyStatus }
export interface StagedChoice {source:'airtable';kind:TaxonomyKind;raw_value:string}
export function normalizationKey(value:string):string;
export function taxonomySlug(value:string):string;
export function parseTaxonomyImport(input:string):StagedChoice[];
export function validateTaxonomyDraft(row:TaxonomyDraft):boolean;
