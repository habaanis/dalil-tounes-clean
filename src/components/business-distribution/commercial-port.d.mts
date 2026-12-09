import type {SupabaseClient} from '@supabase/supabase-js';
import type {Identity} from './distributionAccess';
export type Domain='trade'|'deposit'|'agency'|'referral'|'outlet';
export type CommercialPort={read(name:'trades'|'trade'|'deposits'|'agency'|'referrals'|'outlets',options?:{linkId?:string;depositId?:string|null}):Promise<unknown>;execute(domain:Domain,command:Record<string,unknown>):Promise<unknown>};
export class CommercialPortError extends Error{code:string;}
export function createCommercialPort(identity:Identity,getClient:()=>SupabaseClient|Promise<SupabaseClient>):CommercialPort;
export function readPublicOutlets(client:SupabaseClient,market:'FR'|'TN',scopeId:string,productId:string):Promise<Array<{name:string;address:string;latitude:number;longitude:number}>>;
