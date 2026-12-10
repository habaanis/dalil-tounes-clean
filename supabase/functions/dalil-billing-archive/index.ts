// Edge deployment candidate; bundle the sibling .mjs modules. No deployment here.
import { archiveHandler } from './archive-http.mjs';
const get=(name:string)=>{const x=Deno.env.get(name);if(!x)throw Error('Missing server configuration');return x;};
Deno.serve(archiveHandler({base:get('SUPABASE_URL'),anon:get('SUPABASE_ANON_KEY'),service:get('SUPABASE_SERVICE_ROLE_KEY'),market:'tn',profile:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',origin:'https://app.dalil-tounes.com'}));
