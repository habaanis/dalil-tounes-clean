import type {QuoteRow} from './quote-register.mjs';
export type ConversionOrder={id:string;scope_id:string;quote_id:string;contact_id:string;quote_revision:number;currency:'EUR'|'TND';net_minor:number;invoice_id:string|null;environment:'simulation';can_issue:false;can_transmit:false};
export type ConversionCommand={operationId:string;action:'order'|'invoice';quoteId:string;revision:number;dueOn:string|null;confirmSimulation:true};
export type ConversionClient={read:(quoteId:string)=>Promise<unknown>;command:(command:ConversionCommand)=>Promise<unknown>};
export type ConversionSnapshot={order:ConversionOrder|null;ready:boolean;busy:boolean;pending:'order'|'invoice'|null;error:string|null};
export type ConversionRegister={snapshot:()=>ConversionSnapshot;load:()=>Promise<ConversionSnapshot>;submit:(action:'order'|'invoice',dueOn:string|null,confirm:boolean)=>Promise<ConversionSnapshot>;retry:()=>Promise<ConversionSnapshot>;subscribe:(listener:(snapshot:ConversionSnapshot)=>void)=>()=>void;close:()=>void};
export function createConversionRegister(options:{quote:QuoteRow;client:ConversionClient;makeId?:()=>string}):ConversionRegister;
