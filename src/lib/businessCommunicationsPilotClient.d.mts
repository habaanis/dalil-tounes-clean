import type {SupabaseClient} from '@supabase/supabase-js';
import type {CommunicationsBrand} from './businessCommunicationsContacts.mjs';
import type {CampaignCommand} from '../components/business-communications/BusinessCommunicationsCampaignPanel';
import type {ReminderPermissionCommand} from './businessCommunicationsReminderClient.mjs';
import type {ManualPrepare} from '../components/business-communications/BusinessCommunicationsManualPanel';
import type {OrderResultsCommand} from './businessCommunicationsOrderResults.mjs';
export function createCommunicationsPilotClient(input:{brand:CommunicationsBrand;scopeId:string;ownerId:string;apiOrigin:string;browserOrigin:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;enabled?:boolean;allowLoopback?:boolean;fetchImpl?:typeof fetch}):Readonly<{campaignCommand:CampaignCommand;reminderCommand:ReminderPermissionCommand;orderResultsCommand:OrderResultsCommand;prepareManual:ManualPrepare}>;
