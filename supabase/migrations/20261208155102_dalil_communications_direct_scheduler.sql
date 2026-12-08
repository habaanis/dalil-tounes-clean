begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or current_setting('cron.timezone',true)<>'GMT' or current_setting('cron.use_background_workers',true)<>'off' or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))') or exists(select 1 from public.dalil_communications_pilots) then raise exception 'Unexpected deployment state';end if;
 if exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled) or exists(select 1 from dalil_communications_internal.hosted_worker_capability) or exists(select 1 from cron.job where jobname like '%communications%') or exists(select 1 from pg_extension where extname='http') or to_regnamespace('dalil_communications_http') is not null then raise exception 'Direct scheduler target not clean';end if;
end $preflight$;
-- Dedicated extension schema; no changes to pg_net, Auth or existing schedules.
create schema dalil_communications_http;
revoke all on schema dalil_communications_http from public,anon,authenticated,service_role,authenticator,dalil_hosted_reminder_registrar;
create extension http with schema dalil_communications_http version '1.6';
create function dalil_communications_internal.hosted_reminder_http_private() returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='http' and e.extversion='1.6' and n.nspname='dalil_communications_http')
 and not exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator','dalil_hosted_reminder_registrar']) r(role_name) where has_schema_privilege(r.role_name,'dalil_communications_http','USAGE') or has_schema_privilege(r.role_name,'dalil_communications_http','CREATE'))
$f$;
-- Same fixed-scope issuance logic, but only on the private synchronous HTTPS transport.
-- Source issuer: f1b038c4c67e9c27879b4d6e054adfba353c789a.
create or replace function dalil_communications_internal.issue_hosted_reminder_capability() returns text
language plpgsql security invoker set search_path='' as $f$
declare c dalil_communications_internal.hosted_reminder_control%rowtype; t text; local_time time;
begin
 if not dalil_communications_internal.hosted_reminder_open() or not dalil_communications_internal.hosted_reminder_http_private() then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-communications-hosted-worker',0));
 select * into c from dalil_communications_internal.hosted_reminder_control where singleton;
 local_time:=(statement_timestamp() at time zone 'Africa/Tunis')::time;
 if not dalil_communications_internal.hosted_reminder_open() or not dalil_communications_internal.hosted_reminder_http_private() or local_time<c.starts or local_time>=c.ends
 or jsonb_array_length(dalil_communications_internal.pilot_due_reminders(c.scope_id,1))=0
 or exists(select 1 from dalil_communications_internal.hosted_worker_capability where singleton and consumed_at is null and expires_at>clock_timestamp()) then return null;end if;
 t:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into dalil_communications_internal.hosted_worker_capability(singleton,token_hash,expires_at,consumed_at)
 values(true,encode(sha256(convert_to(t,'UTF8')),'hex'),clock_timestamp()+interval '75 seconds',null)
 on conflict(singleton) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,consumed_at=null;
 return t;
end $f$;
-- Retire the asynchronous route even if shared queue permissions later change.
create or replace function dalil_communications_internal.hosted_reminder_schedule_tick() returns bigint
language sql stable security invoker set search_path='' as $f$ select null::bigint $f$;
-- This function never returns content, credentials, subscription details or network errors.
create function dalil_communications_internal.hosted_reminder_direct_request(p_token text) returns integer
language plpgsql security invoker set search_path='' as $f$
declare response dalil_communications_http.http_response;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not dalil_communications_internal.hosted_reminder_http_private() then return null;end if;
 perform dalil_communications_http.http_reset_curlopt();
 if dalil_communications_http.http_set_curlopt('CURLOPT_TIMEOUT_MS','45000') is distinct from true
 or dalil_communications_http.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS','4000') is distinct from true
 or dalil_communications_http.http_set_curlopt('CURLOPT_SSL_VERIFYPEER','1') is distinct from true
 or dalil_communications_http.http_set_curlopt('CURLOPT_SSL_VERIFYHOST','2') is distinct from true then raise exception 'HTTP configuration unavailable';end if;
 select * into response from dalil_communications_http.http(row('POST','https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-communications-reminder-worker',array[dalil_communications_http.http_header('x-communications-worker-token',p_token)],'application/json','{}')::dalil_communications_http.http_request);
 if response.status=200 and (response.content::jsonb->>'status') not in ('ran','outside-window') then return null;end if;
 return response.status;
exception when others then return null;
end $f$;
-- pg_cron executes a top-level CALL in its own libpq session.
-- Commit the hashed one-use authorization BEFORE the worker is called.
-- The raw capability exists only in this procedure's local variable, never in the queue or job text.
-- The second transaction never holds the issuance advisory lock.
create procedure dalil_communications_internal.run_hosted_reminders_direct()
language plpgsql security invoker as $p$
declare t text; result_code integer;
begin
 perform pg_catalog.set_config('search_path','',true);
 t:=dalil_communications_internal.issue_hosted_reminder_capability();
 commit;
 if t is null then return;end if;
 perform pg_catalog.set_config('search_path','',true);
 if not dalil_communications_internal.hosted_reminder_open() or not dalil_communications_internal.hosted_reminder_http_private() then return;end if;
 result_code:=dalil_communications_internal.hosted_reminder_direct_request(t);
 t:=null;
 if result_code is distinct from 200 then raise exception 'Communications worker delivery unconfirmed; no retry of capability';end if;
end $p$;
revoke all on function dalil_communications_internal.hosted_reminder_http_private(),dalil_communications_internal.hosted_reminder_direct_request(text),dalil_communications_internal.issue_hosted_reminder_capability(),dalil_communications_internal.hosted_reminder_schedule_tick() from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
revoke all on procedure dalil_communications_internal.run_hosted_reminders_direct() from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
-- Create the permanent job, but leave it paused until its no-send verification.
do $install$ declare job_id bigint;begin
 select cron.schedule('dalil-communications-reminders','*/5 7-8 * * *','call dalil_communications_internal.run_hosted_reminders_direct();') into job_id;
 perform cron.alter_job(job_id,active:=false);
end $install$;
do $postflight$ begin
 if not dalil_communications_internal.hosted_reminder_http_private() or dalil_communications_internal.hosted_reminder_open() or dalil_communications_internal.issue_hosted_reminder_capability() is not null or dalil_communications_internal.hosted_reminder_schedule_tick() is not null then raise exception 'Direct scheduler not safely inactive';end if;
 if (select count(*) from cron.job where jobname='dalil-communications-reminders' and not active and schedule='*/5 7-8 * * *' and command='call dalil_communications_internal.run_hosted_reminders_direct();' and username=current_user and database=current_database())<>1 then raise exception 'Unexpected permanent cron configuration';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role','dalil_hosted_reminder_registrar']) r where has_function_privilege(r,'dalil_communications_internal.hosted_reminder_direct_request(text)','EXECUTE') or has_function_privilege(r,'dalil_communications_internal.run_hosted_reminders_direct()','EXECUTE')) then raise exception 'Unexpected network privileges';end if;
 if dalil_communications_internal.hosted_reminder_direct_request(repeat('0',64)) is distinct from 403 then raise exception 'Direct worker denial smoke failed';end if;
 if exists(select 1 from dalil_communications_internal.hosted_worker_capability) or exists(select 1 from dalil_communications_internal.reminder_daily_claims) or exists(select 1 from dalil_communications_internal.reminder_optins) or exists(select 1 from public.dalil_communications_pilots) then raise exception 'Unexpected communications data';end if;
end $postflight$;
commit;