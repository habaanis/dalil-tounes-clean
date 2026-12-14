// Candidate only; not installed in the production functions directory.
// A future deployment requires verify_jwt=true and explicit owner authorization.
import {probeHandler} from './probe.mjs';
const names=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','AIRTABLE_BASE_ID','AIRTABLE_TOKEN','RESEND_API_KEY','DALIL_ESSENTIAL_CRON_SECRET','DALIL_ESSENTIAL_RECEIPT_SECRET','DALIL_ESSENTIAL_RESERVATION_ENABLED','DALIL_ESSENTIAL_PUBLICATION_ENABLED','DALIL_ESSENTIAL_AUTOMATIONS_VERIFIED','DALIL_ESSENTIAL_DIRECTORY_UI_VERIFIED','DALIL_ESSENTIAL_EMAIL_ENABLED','DALIL_ESSENTIAL_RECEIPT_ENABLED'];
Deno.serve(probeHandler(Object.fromEntries(names.map(name=>[name,Deno.env.get(name)]))));
