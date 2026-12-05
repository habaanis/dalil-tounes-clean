// Guest gateway must remain closed until the live-mode migration and explicit launch.
import {createClient} from 'npm:@supabase/supabase-js@2.57.4';
import {createAgendaGuestHandler} from './guest-gateway-handler.mjs';
const url=Deno.env.get('SUPABASE_URL')??'';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const enabled=url.replace(/\/$/,'')==='https://kmvjegbtroksjqaqliyv.supabase.co'&&!!key;
const db=enabled?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
Deno.serve(createAgendaGuestHandler({enabled,origin:'https://app.dalil-tounes.com',dispatch:async(input:Record<string,unknown>)=>db?await db.rpc('dalil_agenda_guest_dispatch',{p_input:input}):{data:null,error:{code:'unavailable'}}}));
