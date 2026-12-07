import type {Brand, PreviewLine, PreviewQuote} from './billing-preview-session.mjs';
export type Scope={brand:Brand;ownerId:string;profileId:string};
export type Draft=PreviewQuote&{title:string;expiresAt:number;lines:PreviewLine[];discountPercent:string;sourceRequestId:string|null;brand:Brand;currency:'EUR'|'TND';status:'draft';canIssue:false;canTransmit:false};
export type Sources={scope:Scope;currency:'EUR'|'TND';contacts:{id:string;label:string;company:string}[];requests:{id:string;title:string;quantity:string;currency:'EUR'|'TND'}[];complete:boolean|null};
export type DraftFields={title:string;expiresAt:number;lines:PreviewLine[];discountPercent:string};
export type DraftRecipeClient={newOperationId?():string;sources():Promise<Sources>;create(input:{selection:{requestId:string|null;contactId:string;confirmed:boolean};fields:DraftFields;operationId:string}):Promise<Draft>;edit(input:{draftId:string;expectedRevision:number;fields:DraftFields;operationId:string}):Promise<Draft>;read(id:string):Promise<Draft>;history(id:string):Promise<Draft[]>;list(contactId:string):Promise<Draft[]>};
export function createDraftRecipeClient(input:{origin:string;getSession:()=>string|null|Promise<string|null>;scope:Scope;fetcher?:typeof fetch}):DraftRecipeClient;
