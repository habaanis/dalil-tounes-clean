export type QuoteAction='create'|'edit'|'prepare'|'accept'|'refuse';
export type QuoteLine={description:string;quantity:string;unitPrice:string};
export type QuoteFields={contactId:string;title:string;expiresOn:string;lines:QuoteLine[];discountPercent:string};
export type QuoteRow={id:string;scope_id:string;contact_id:string;title:string;expires_on:string;discount_percent:string;lines:QuoteLine[];currency:'EUR'|'TND';revision:number;status:'draft'|'prepared'|'accepted'|'refused';subtotal_minor:number;discount_minor:number;net_minor:number;environment:'simulation';can_issue:false;can_transmit:false};
export type QuoteCommand={operationId:string;action:QuoteAction;quoteId:string|null;revision:number|null;fields:QuoteFields|{mockConsent:true}|Record<string,never>};
export type QuoteSnapshot={contactId:string;rows:QuoteRow[];ready:boolean;busy:boolean;pending:{operationId:string;action:QuoteAction}|null;error:string|null};
export type QuoteRegister={market:'fr'|'tn';currency:'EUR'|'TND';instanceKey:string;snapshot:()=>QuoteSnapshot;load:(id:string)=>Promise<QuoteSnapshot>;submit:(action:QuoteAction,id:string|null,fields?:QuoteFields|{mockConsent:true})=>Promise<string>;retry:()=>Promise<string>;conceal:()=>boolean;subscribe:(listener:(snapshot:QuoteSnapshot)=>void)=>()=>void};
export function createQuoteRegister(options:{market:'fr'|'tn';scopeId:string;client:{list:(contactId:string)=>Promise<unknown>;command:(command:QuoteCommand)=>Promise<unknown>};makeId?:()=>string}):QuoteRegister;
