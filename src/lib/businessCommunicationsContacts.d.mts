import type { SupabaseClient } from '@supabase/supabase-js';
export type CommunicationsBrand = 'Dalil Tounes' | 'Lienora France';
export type CommunicationsContact = {id:string;name:string;company:string;kind:string;followUp:string};
export type CommunicationsAction = {id:string;due:string;priority:'overdue'|'today';source:'business-connect'};
export type CommunicationsContext = {available:boolean;writable:boolean;contacts:CommunicationsContact[];actions:CommunicationsAction[];marketingReady:false};
export function contactContext(input:{data:unknown;scope:string;today:string}):CommunicationsContext;
export function loadCommunicationsContactContext(input:{client:SupabaseClient;brand:CommunicationsBrand;ownerId:string;scopeId:string;instant:string}):Promise<CommunicationsContext>;
