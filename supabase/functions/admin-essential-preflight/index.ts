import {createHandler,createPorts} from './essentialAdminHttp.ts';
const anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const airtable=Deno.env.get('AIRTABLE_TOKEN')||'';
Deno.serve(createHandler(createPorts(anon,service,airtable)));
