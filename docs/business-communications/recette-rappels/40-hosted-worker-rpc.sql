-- Isolated candidate only: apply after the validated communications schema, opt-in and runtime.
-- No activation, fixture records, cron installation, secrets or production migration.
begin;
create function public.dalil_communications_worker_due(p_scope text,p_limit integer) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.pilot_due_reminders(p_scope,p_limit)
$f$;
create function public.dalil_communications_worker_claim(p_scope text,p_owner uuid,p_device uuid) returns uuid
language sql security invoker set search_path='' as $f$
 select dalil_communications_internal.claim_daily_reminder(p_scope,p_owner,p_device)
$f$;
create function public.dalil_communications_worker_read(p_scope text,p_owner uuid,p_device uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.read_reminder_device(p_scope,p_owner,p_device,p_session)
$f$;
create function public.dalil_communications_worker_begin(p_id uuid,p_scope text,p_owner uuid,p_device uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql security invoker set search_path='' as $f$
 select dalil_communications_internal.pilot_begin_reminder(p_id,p_scope,p_owner,p_device,p_session,p_endpoint,p_key,p_auth)
$f$;
create function public.dalil_communications_worker_ack(p_scope text,p_id uuid,p_state text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when exists(select 1 from dalil_communications_internal.reminder_daily_claims where id=p_id and scope_id=p_scope)
 then dalil_communications_internal.ack_daily_reminder(p_id,p_state) else false end
$f$;
revoke all on function public.dalil_communications_worker_due(text,integer),public.dalil_communications_worker_claim(text,uuid,uuid),public.dalil_communications_worker_read(text,uuid,uuid,uuid),public.dalil_communications_worker_begin(uuid,text,uuid,uuid,uuid,text,text,text),public.dalil_communications_worker_ack(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.dalil_communications_worker_due(text,integer),public.dalil_communications_worker_claim(text,uuid,uuid),public.dalil_communications_worker_read(text,uuid,uuid,uuid),public.dalil_communications_worker_begin(uuid,text,uuid,uuid,uuid,text,text,text),public.dalil_communications_worker_ack(text,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
