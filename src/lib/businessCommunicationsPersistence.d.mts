import type {SupabaseClient} from '@supabase/supabase-js';
import type {CommunicationsBrand} from './businessCommunicationsContacts.mjs';
import type {Draft,Opportunity,Stage,Channel,Purpose} from './businessCommunicationsWorkspace.mjs';
type SavedDraft=Draft&{revision:number;incomplete:boolean};
type SavedOpportunity=Opportunity&{revision:number};
type HistoryRow={id:string;draft_id:string|null;opportunity_id:string|null;event:'draft-created'|'draft-updated'|'opportunity-created'|'opportunity-updated';revision:number;occurred_at:string};
type Versioned={id:string;revision:number};
type CommonChanges={title?:string;reminderDate?:string|null;reminderDone?:boolean};
export function createCommunicationsPersistence(input:{client:SupabaseClient;brand:CommunicationsBrand;ownerId:string;scopeId:string;enabled?:boolean}):{
load():Promise<{drafts:SavedDraft[];opportunities:SavedOpportunity[];history:HistoryRow[]}>;
createDraft(input:{id:string;contactIds:string[];title:string;body:string;channel:Channel;purpose:Purpose;reminderDate?:string|null}):Promise<string>;
createOpportunity(input:{id:string;contactId:string;title:string;stage:Stage;reminderDate?:string|null}):Promise<Versioned>;
updateDraft(input:Versioned&{changes:CommonChanges&{body?:string}}):Promise<Versioned>;
updateOpportunity(input:Versioned&{changes:CommonChanges&{stage?:Stage}}):Promise<Versioned>;
};
