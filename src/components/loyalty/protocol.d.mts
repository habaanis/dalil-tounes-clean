export type Action='purchase'|'reward';
export type Mode='purchases'|'points'|'spend';
export type CardView={title:string;reward:string;mode:Mode;currency:'TND';target_units:number;balance:number;review_required:boolean;reward_available:boolean};
export type Link={business:string;token:string};
export type Challenge={payload:string;expires_at:string};
export interface Transport { issue(card:string,signal?:AbortSignal):Promise<{token:string;expires_at:string}>; revoke(card:string,signal?:AbortSignal):Promise<boolean>; read(business:string,token:string,signal?:AbortSignal):Promise<CardView>; challenge(business:string,token:string,action:Action,signal?:AbortSignal):Promise<Challenge>; consume(business:string,payload:string,order:string|null,confirmed:boolean,signal?:AbortSignal):Promise<{balance:number;action:Action;replayed:boolean}>; }
export function parseQR(value:string):{action:Action;token:string}|null;
export function parseLink(fragment:string):Link|null;
export function units(value:number,mode:Mode,locale?:string):string;
export function parseCard(data:unknown):CardView;
