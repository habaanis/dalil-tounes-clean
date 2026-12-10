export type Kind='payment'|'credit'|'refund';
export interface Row { reference:string;due_on:string;total_minor:number;paid_minor:number;credit_minor:number;refunded_minor:number;revision:number;balance_minor:number;refundable_minor:number }
export interface ConfirmedPayment {id:string;amountMinor:number;remainingMinor:number}
export interface Pending {invoiceId:string;operationId:string;kind:Kind;amountMinor:number;originalPaymentId:string|null}
export interface Pdp {invoice:string;credit:string;reviewRequired:boolean}
export interface PdpDocument {kind: 'invoice'|'credit';reference:string;buyerInvoiceId:string;bytes:number;sha256:string}
export interface Client {historyEnabled?:boolean;read:(id:string)=>Promise<unknown>;record:(command:Pending)=>Promise<unknown>;download:(id:string)=>Promise<Blob>;reminders:()=>Promise<unknown>;pdpStatus:()=>Promise<unknown>;pdpDocuments:()=>Promise<unknown>;pdpDownload:(kind:PdpDocument['kind'])=>Promise<Blob>}
export interface ConnectedRecipe {read:()=>Promise<Row>;submit:(kind:Kind,value:string,originalPaymentId?:string|null)=>Promise<Row>;retry:()=>Promise<Row>;download:()=>Promise<Blob>;reminders:()=>Promise<number>;pdpStatus:()=>Promise<Pdp>;pdpDocuments:()=>Promise<PdpDocument[]>;pdpDownload:(kind:PdpDocument['kind'])=>Promise<Blob>;snapshot:()=>{row:Row|null;pending:Pending|null;busy:boolean;closed:boolean;payments:readonly ConfirmedPayment[]};close:()=>void}
export const recipeIds:Readonly<{scopeId:string;invoiceId:string;documentId:string}>;
export function parseRecipeAmount(value:string):number;
export function createConnectedRecipe(options:{client:Client;makeId?:()=>string}):ConnectedRecipe;
export function createRecipeTransport(options:{origin:string;fetchImpl?:typeof fetch}):(body:unknown)=>Promise<Response>;
