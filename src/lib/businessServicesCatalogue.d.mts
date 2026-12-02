export type CatalogueKind = 'product' | 'service';
export type CatalogueDraft = { title: string; description: string; category: string; kind: CatalogueKind; mode: 'order' | 'quote'; price: string };
export function splitBusinessCatalogue<T extends {id:string; kind?:CatalogueKind; published?:boolean}>(items: readonly T[], servicesEnabled: boolean): {products:T[];services:T[]};
export function normalizeServiceDraft(draft:CatalogueDraft): {title:string;description:string;category:string;kind:CatalogueKind;mode:'order'|'quote';price?:number}|null;

export type PublishedCatalogueRecord = {id:string; scopeId:string; status:string; approvedAt?:string|null; kind?:CatalogueKind; mode:'order'|'quote'; price?:number|null};
export function readPublishedCatalogue<T extends PublishedCatalogueRecord>(rows:readonly T[],scopeId:string,servicesEnabled:boolean,now?:number):{products:(T & {published:true})[];services:(T & {published:true})[]};
