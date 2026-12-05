export type ShareBrand='Dalil Tounes'|'Lienora France';
export type ShareOption={id:string;kind:'showcase'|'catalogue'|'product'|'service';title:string;target:'showcase'|'catalogue'|'product';url:string};
export type ShareProfile={brand:ShareBrand;scopeId:string;identifier:string;published:boolean};
export type ShareCatalogue={products:unknown[];services:unknown[]}|null;
export function publishedShareOptions(input:{brand:ShareBrand;scopeId:string;profile:ShareProfile|null;catalogue:ShareCatalogue;instant:string}):ShareOption[];
export function readPublishedShareOptions(input:{brand:ShareBrand;scopeId:string;instant:string;verifyAccess:()=>Promise<void>;readProfile:()=>Promise<ShareProfile|null>;readCatalogue:()=>Promise<ShareCatalogue>}):Promise<ShareOption[]>;
export function revalidatedShareOption(previous:ShareOption|null,options:ShareOption[]):ShareOption|null;
