import type { SupabaseClient } from '@supabase/supabase-js';
export const businessAgendaPilotScopeId:string;
export type AgendaPilotClient=()=>SupabaseClient|Promise<SupabaseClient>;
export type Capability={id:string;token:string};
export function callAgendaPilot(getClient:AgendaPilotClient,ownerId:string,scopeId:string,input:Record<string,unknown>):Promise<unknown>;
export function verifyAgendaPilot(getClient:AgendaPilotClient,ownerId:string|undefined,scopeId:string|undefined,enabled:boolean):Promise<boolean>;
export function makePilotCapability():Capability;
export function parsePilotCapability(code:string):Capability|null;
