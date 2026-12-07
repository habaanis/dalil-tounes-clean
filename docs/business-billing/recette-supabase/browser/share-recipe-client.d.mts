import type {Scope} from './draft-http-client.mjs';
export type ShareStatus='prepared'|'shared'|'accepted'|'refused'|'expired'|'revoked'|'superseded';
export type ShareSummary={shareId:string;revision:number;status:ShareStatus;expiresAt:number;sharedAt:string|null;responseAt:string|null;environment:'simulation';canIssue:false;canTransmit:false};
export type ShareView={title:string;lines:{description:string;quantity:string;unitPrice:string}[];discountPercent:string;amounts:{lines:{description:string;quantity:string;unitPriceMinor:number;grossMinor:number}[];subtotalMinor:number;discountMinor:number;netMinor:number};currency:'EUR'|'TND';revision:number;status:'shared'|'accepted'|'refused';expiresAt:number;responseAt:string|null;environment:'simulation';canIssue:false;canTransmit:false};
export type PreparedShare={summary:ShareSummary;link:string;code:string};
export type ShareRecipeClient={prepare(id:string,revision:number):Promise<PreparedShare>;status(id:string):Promise<ShareSummary[]>;markShared(id:string,shareId:string,confirmed:boolean):Promise<ShareSummary>;revoke(id:string,shareId:string):Promise<ShareSummary>;view(token:string,code:string):Promise<ShareView>;respond(token:string,code:string,revision:number,decision:'accepted'|'refused',confirmed:boolean):Promise<ShareView>};
export function recipientLink(origin:string,token:string):string;
export function extractRecipientToken(hash:string):string|null;
export function createShareRecipeClient(input:{origin:string;brand:'tn'|'fr';scope?:Scope;getSession?:()=>string|null|Promise<string|null>;fetcher?:typeof fetch}):ShareRecipeClient;
