begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or exists(select 1 from public.dalil_communications_pilots) or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))') or exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled) or exists(select 1 from cron.job where jobname='dalil-communications-reminders' and active) or exists(select 1 from pg_roles where rolname='dalil_hosted_reminder_registrar' and rolcanlogin) or exists(select 1 from pg_proc pr join pg_namespace n on n.oid=pr.pronamespace where n.nspname='public' and pr.proname like 'dalil_communications_reminder_%') then raise exception 'Unexpected release state';end if;
end $preflight$;
-- Exact tested candidate ac12ba4f0c434c03e73de15ad52c9b372d61bc01
create function public.dalil_communications_reminder_session(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) else false end $f$;
revoke all on function public.dalil_communications_reminder_session(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_session(text,uuid,uuid) to service_role;
create function public.dalil_communications_reminder_access(p_scope text,p_owner uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.campaign_eligible(p_owner,p_scope) else false end $f$;
revoke all on function public.dalil_communications_reminder_access(text,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_access(text,uuid) to service_role;
create function public.dalil_communications_reminder_rate(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then dalil_communications_internal.take_request_slot('professional') else false end $f$;
revoke all on function public.dalil_communications_reminder_rate(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_rate(text,uuid,uuid) to service_role;
create function public.dalil_communications_reminder_status(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.hosted_reminder_optin_status(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth) else false end $f$;
revoke all on function public.dalil_communications_reminder_status(text,uuid,uuid,text,text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_status(text,uuid,uuid,text,text,text) to service_role;
create function public.dalil_communications_reminder_issue(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_notice text) returns uuid
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.issue_reminder_registration_proof(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth,p_enabled,p_notice) else null::uuid end $f$;
revoke all on function public.dalil_communications_reminder_issue(text,uuid,uuid,text,text,text,boolean,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_issue(text,uuid,uuid,text,text,text,boolean,text) to service_role;
create function public.dalil_communications_reminder_confirm(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_proof uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.confirm_reminder_registration(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth,p_enabled,p_proof) else false end $f$;
revoke all on function public.dalil_communications_reminder_confirm(text,uuid,uuid,text,text,text,boolean,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_confirm(text,uuid,uuid,text,text,text,boolean,uuid) to service_role;
notify pgrst,'reload schema';
do $postflight$ begin
 if (select count(*) from pg_proc pr join pg_namespace n on n.oid=pr.pronamespace where n.nspname='public' and pr.proname like 'dalil_communications_reminder_%')<>6 then raise exception 'RPC count mismatch';end if;
 if exists(select 1 from pg_proc pr join pg_namespace n on n.oid=pr.pronamespace where n.nspname='public' and pr.proname like 'dalil_communications_reminder_%' and (pr.prosecdef or not has_function_privilege('service_role',pr.oid,'EXECUTE') or has_function_privilege('anon',pr.oid,'EXECUTE') or has_function_privilege('authenticated',pr.oid,'EXECUTE') or has_function_privilege('dalil_hosted_reminder_registrar',pr.oid,'EXECUTE'))) then raise exception 'RPC permissions mismatch';end if;
end $postflight$;
set local role service_role;
do $smoke$ begin
 if public.dalil_communications_reminder_session('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null) is distinct from false or public.dalil_communications_reminder_access('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null) is distinct from false or public.dalil_communications_reminder_rate('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null) is distinct from false or public.dalil_communications_reminder_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null,null,null,null) is distinct from false or public.dalil_communications_reminder_issue('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null,null,null,null,true,'communications-reminders-v1') is not null or public.dalil_communications_reminder_confirm('36f84b99-2c37-47d1-91ba-4c35cda8c1af',null,null,null,null,null,true,null) is distinct from false then raise exception 'Inactive RPC denied smoke failed';end if;
end $smoke$;
reset role;
do $safe$ begin
 if exists(select 1 from dalil_communications_internal.registration_proofs) or exists(select 1 from dalil_communications_internal.reminder_optins) or exists(select 1 from dalil_communications_internal.registration_confirmations) or exists(select 1 from dalil_communications_internal.reminder_daily_claims) then raise exception 'Unexpected data';end if;
end $safe$;
commit;