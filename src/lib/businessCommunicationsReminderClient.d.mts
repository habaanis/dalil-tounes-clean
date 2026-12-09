export type ReminderSubscription={endpoint:string;p256dh:string;auth:string};
export type ReminderSubscriptionReader=()=>Promise<ReminderSubscription|null>;
export type ReminderPermissionRequest=({operation:'status'}|{operation:'set';enabled:boolean;noticeVersion:'communications-reminders-v1'})&ReminderSubscription&{scopeId:string};
export type ReminderPermissionCommand=(request:ReminderPermissionRequest)=>Promise<unknown>;
type Input={scopeId:string;command:ReminderPermissionCommand;readSubscription:ReminderSubscriptionReader};
export function readReminderPermission(input:Input):Promise<boolean|null>;
export function saveReminderPermission(input:Input&{enabled:boolean}):Promise<boolean>;

import type {SupabaseClient} from '@supabase/supabase-js';
export function readExistingReminderSubscription(env?:typeof globalThis):Promise<ReminderSubscription|null>;
export function createReminderPermissionCommand(input:{brand:'Dalil Tounes'|'Lienora France';scopeId:string;ownerId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;enabled?:boolean}):ReminderPermissionCommand;
