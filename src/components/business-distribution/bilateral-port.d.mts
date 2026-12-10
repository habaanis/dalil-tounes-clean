import type {SupabaseClient} from '@supabase/supabase-js';
import type {Identity} from './distributionAccess';
export type BilateralView={linkId:string;side:'producer'|'recipient';state:'verified'|'offered'|'accepted'|'revoked';version:number;live:boolean;peerName:string|null;productTitle:string|null;offerVersion:number|null;terms:{currency:'TND';priceMinor:number;minimumUnits:number;version:number}|null};
export type BilateralAction={kind:'set-offer';price:string;minimum:string}|{kind:'invite'|'accept'|'revoke'};
export type BilateralPort={read():Promise<BilateralView>;execute(view:BilateralView,action:BilateralAction):Promise<void>};
export class BilateralError extends Error{code:string;}
export function parseBilateralView(identity:Identity,v:unknown):BilateralView;
export function bilateralActions(v:BilateralView):BilateralAction['kind'][];
export function buildBilateralAction(v:BilateralView,action:BilateralAction):Record<string,unknown>;
export function createBilateralPort(identity:Identity,getClient:()=>SupabaseClient|Promise<SupabaseClient>):BilateralPort;
