import type {SupabaseClient} from '@supabase/supabase-js';
import type {CommunicationsBrand} from './businessCommunicationsContacts.mjs';
import type {CampaignCommand} from '../components/business-communications/BusinessCommunicationsCampaignPanel';
import type {ReminderPermissionCommand} from './businessCommunicationsReminderClient.mjs';
import type {ManualPrepare} from '../components/business-communications/BusinessCommunicationsManualPanel';
import type {OrderResultsCommand} from './businessCommunicationsOrderResults.mjs';
export type EmailInvitationCommand=(input:{contactId:string;language:'fr'|'en'|'ar'})=>Promise<Readonly<{status:'invitation-ready';url:string;sent:false;deliveryVerified:false}>>;
export function createCommunicationsPilotClient(input:{brand:CommunicationsBrand;scopeId:string;ownerId:string;apiOrigin:string;browserOrigin:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;enabled?:boolean;allowLoopback?:boolean;fetchImpl?:typeof fetch}):Readonly<{campaignCommand:CampaignCommand;reminderCommand:ReminderPermissionCommand;orderResultsCommand:OrderResultsCommand;prepareManual:ManualPrepare;issueEmailInvitation:EmailInvitationCommand}>;
