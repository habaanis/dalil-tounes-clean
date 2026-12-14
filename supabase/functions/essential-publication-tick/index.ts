import {createEssentialRuntime} from '../_shared/essential-workflow/essentialRuntime.ts';
Deno.serve(createEssentialRuntime({
 enabled:Deno.env.get('DALIL_ESSENTIAL_PUBLICATION_ENABLED')==='true',
 automationVerified:Deno.env.get('DALIL_ESSENTIAL_AUTOMATIONS_VERIFIED')==='true',
 directoryUiVerified:Deno.env.get('DALIL_ESSENTIAL_DIRECTORY_UI_VERIFIED')==='true',
 emailEnabled:Deno.env.get('DALIL_ESSENTIAL_EMAIL_ENABLED')==='true',
 manualPilotId:Deno.env.get('DALIL_ESSENTIAL_MANUAL_PILOT_ID'),
 secret:Deno.env.get('DALIL_ESSENTIAL_CRON_SECRET')??'',
 serviceKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',anonKey:Deno.env.get('SUPABASE_ANON_KEY')??'',
 airtableToken:Deno.env.get('AIRTABLE_TOKEN')??'',resendKey:Deno.env.get('RESEND_API_KEY')??''
}));
