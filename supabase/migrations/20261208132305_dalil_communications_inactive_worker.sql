begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))') or exists(select 1 from public.dalil_communications_pilots) then raise exception 'Release hold missing or pilot data present';end if;
 if to_regclass('dalil_communications_internal.hosted_reminder_control') is not null or to_regclass('dalil_communications_internal.hosted_worker_capability') is not null or exists(select 1 from cron.job where jobname like '%communications%') then raise exception 'Worker target not clean';end if;
end $preflight$;
-- Exact tested source f1b038c4c67e9c27879b4d6e054adfba353c789a
create table dalil_communications_internal.hosted_reminder_control(
 singleton boolean primary key default true check(singleton),
 scope_id text not null references public.dalil_business_connect_pilots(scope_id) on delete restrict check(scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'),
 enabled boolean not null default false,
 worker_enabled boolean not null default false,
 schedule_enabled boolean not null default false,
 starts time not null default '08:00' check(extract(second from starts)=0),
 ends time not null default '10:00' check(extract(second from ends)=0 and ends<time '24:00'),
 check(starts<ends)
);
insert into dalil_communications_internal.hosted_reminder_control(scope_id) values('36f84b99-2c37-47d1-91ba-4c35cda8c1af');
create table dalil_communications_internal.hosted_worker_capability(
 singleton boolean primary key default true check(singleton),
 token_hash text not null check(token_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null,
 consumed_at timestamptz
);
alter table dalil_communications_internal.hosted_reminder_control enable row level security;
alter table dalil_communications_internal.hosted_worker_capability enable row level security;
revoke all on dalil_communications_internal.hosted_reminder_control,dalil_communications_internal.hosted_worker_capability from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant select on dalil_communications_internal.hosted_reminder_control,dalil_communications_internal.hosted_worker_capability to service_role;
grant update(consumed_at) on dalil_communications_internal.hosted_worker_capability to service_role;
create function dalil_communications_internal.hosted_reminder_open() returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from dalil_communications_internal.hosted_reminder_control c join public.dalil_communications_pilots p on p.scope_id=c.scope_id
 join public.dalil_business_connect_pilots b on b.scope_id=c.scope_id where c.singleton and c.enabled and c.worker_enabled and c.schedule_enabled and p.enabled and b.enabled)
$f$;
-- A readable/writable shared pg_net queue is not an acceptable transport for credentials.
-- Never revoke existing extension permissions or bypass this check automatically.
create function dalil_communications_internal.hosted_reminder_queue_private() returns boolean language sql stable security invoker set search_path='' as $f$
 select to_regclass('net.http_request_queue') is not null and not exists(
 select 1 from unnest(array['anon','authenticated']) r(role_name)
 where has_schema_privilege(r.role_name,'net','USAGE') and (
 has_any_column_privilege(r.role_name,'net.http_request_queue','SELECT') or has_any_column_privilege(r.role_name,'net.http_request_queue','INSERT')
 or has_any_column_privilege(r.role_name,'net.http_request_queue','UPDATE') or has_table_privilege(r.role_name,'net.http_request_queue','DELETE,TRUNCATE')))
$f$;
-- Scope, window and all flags are controlled in the database, never in the request.
create function public.dalil_communications_worker_consume(p_token text) returns jsonb
language plpgsql security invoker set search_path='' as $f$
declare c dalil_communications_internal.hosted_reminder_control%rowtype;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or not dalil_communications_internal.hosted_reminder_open() then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-communications-hosted-worker',0));
 if not dalil_communications_internal.hosted_reminder_open() then return null;end if;
 update dalil_communications_internal.hosted_worker_capability set consumed_at=clock_timestamp()
 where singleton and consumed_at is null and expires_at>clock_timestamp() and token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 if not found then return null;end if;
 select * into c from dalil_communications_internal.hosted_reminder_control where singleton;
 return jsonb_build_object('scopeId',c.scope_id::text,'start',to_char(c.starts,'HH24:MI'),'end',to_char(c.ends,'HH24:MI'));
end $f$;
-- Admin-only capability generation; cron calls it only after the queue ACL preflight.
create function dalil_communications_internal.issue_hosted_reminder_capability() returns text
language plpgsql security invoker set search_path='' as $f$
declare c dalil_communications_internal.hosted_reminder_control%rowtype; t text; local_time time;
begin
 if not dalil_communications_internal.hosted_reminder_open() or not dalil_communications_internal.hosted_reminder_queue_private() then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-communications-hosted-worker',0));
 select * into c from dalil_communications_internal.hosted_reminder_control where singleton;
 local_time:=(statement_timestamp() at time zone 'Africa/Tunis')::time;
 if not dalil_communications_internal.hosted_reminder_open() or not dalil_communications_internal.hosted_reminder_queue_private() or local_time<c.starts or local_time>=c.ends
 or jsonb_array_length(dalil_communications_internal.pilot_due_reminders(c.scope_id,1))=0
 or exists(select 1 from dalil_communications_internal.hosted_worker_capability where singleton and consumed_at is null and expires_at>clock_timestamp()) then return null;end if;
 t:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into dalil_communications_internal.hosted_worker_capability(singleton,token_hash,expires_at,consumed_at)
 values(true,encode(sha256(convert_to(t,'UTF8')),'hex'),clock_timestamp()+interval '75 seconds',null)
 on conflict(singleton) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at,consumed_at=null;
 return t;
end $f$;
create function dalil_communications_internal.hosted_reminder_schedule_tick() returns bigint
language plpgsql security invoker set search_path='' as $f$
declare t text; request_id bigint;
begin
 if not dalil_communications_internal.hosted_reminder_queue_private() then return null;end if;
 t:=dalil_communications_internal.issue_hosted_reminder_capability();
 if t is null then return null;end if;
 select net.http_post(url:='https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-communications-reminder-worker',body:='{}'::jsonb,
 headers:=jsonb_build_object('Content-Type','application/json','x-communications-worker-token',t),timeout_milliseconds:=45000) into request_id;
 return request_id;
end $f$;
revoke all on function dalil_communications_internal.hosted_reminder_open(),dalil_communications_internal.hosted_reminder_queue_private(),dalil_communications_internal.issue_hosted_reminder_capability(),dalil_communications_internal.hosted_reminder_schedule_tick(),public.dalil_communications_worker_consume(text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function dalil_communications_internal.hosted_reminder_open(),public.dalil_communications_worker_consume(text) to service_role;
notify pgrst,'reload schema';
do $postflight$ begin
 if (select count(*) from dalil_communications_internal.hosted_reminder_control)<>1 or exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled) or exists(select 1 from dalil_communications_internal.hosted_worker_capability) or exists(select 1 from public.dalil_communications_pilots) then raise exception 'Unsafe activation';end if;
 if dalil_communications_internal.hosted_reminder_open() is distinct from false or dalil_communications_internal.hosted_reminder_queue_private() is distinct from false then raise exception 'Unexpected control state';end if;
 if dalil_communications_internal.hosted_reminder_schedule_tick() is not null or exists(select 1 from cron.job where jobname like '%communications%') then raise exception 'Unexpected scheduling';end if;
 if has_function_privilege('anon','public.dalil_communications_worker_consume(text)','EXECUTE') or has_function_privilege('authenticated','public.dalil_communications_worker_consume(text)','EXECUTE') or has_function_privilege('service_role','dalil_communications_internal.issue_hosted_reminder_capability()','EXECUTE') then raise exception 'Worker separation failed';end if;
end $postflight$;
set local role service_role;
do $smoke$ begin
 if public.dalil_communications_worker_consume(repeat('0',64)) is not null then raise exception 'Inactive capability accepted';end if;
end $smoke$;
reset role;
commit;