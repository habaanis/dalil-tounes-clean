begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or exists(select 1 from public.dalil_communications_pilots) or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))') or exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled) or exists(select 1 from cron.job where jobname='dalil-communications-reminders' and active) or to_regprocedure('public.dalil_communications_boutique_results(text,uuid,uuid)') is not null then raise exception 'Unexpected release state';end if;
end $preflight$;
-- Tested candidate blob aad10fd19beca82dc882848544edd8b4d55d9a61
create function public.dalil_communications_boutique_results(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.read_boutique_results(p_scope,p_owner,p_session) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_boutique_results(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_boutique_results(text,uuid,uuid) to service_role;
notify pgrst,'reload schema';
do $postflight$ declare f oid:='public.dalil_communications_boutique_results(text,uuid,uuid)'::regprocedure;begin
 if exists(select 1 from pg_proc where oid=f and prosecdef) or not has_function_privilege('service_role',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute') or has_function_privilege('dalil_hosted_reminder_registrar',f,'execute') then raise exception 'Unexpected RPC permissions';end if;
end $postflight$;
set local role service_role;
do $smoke$ begin
 if public.dalil_communications_boutique_results('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null) is not null or public.dalil_communications_boutique_results('11111111-1111-4111-8111-111111111111',null,null) is not null then raise exception 'Inactive RPC returned data';end if;
end $smoke$;
reset role;
commit;