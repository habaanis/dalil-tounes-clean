import {reservationPorts,reserveHandler} from './essentialAdminReserve.ts';
const anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const airtable=Deno.env.get('AIRTABLE_TOKEN')||'';
// Keep closed until the complete operational pipeline has been reviewed and authorized.
const enabled=(Deno.env.get('DALIL_ESSENTIAL_RESERVATION_ENABLED')??'').trim()==='true';
console.info('[essential-reserve-diag] boot', enabled ? 'reservation_enabled' : 'reservation_disabled');
Deno.serve(reserveHandler(reservationPorts(anon,service,airtable),enabled));
