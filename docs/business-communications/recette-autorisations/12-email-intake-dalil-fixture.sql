-- Disposable fixture only, after the exact storage, consent-cycle and limiter sources.
-- Run on a newly created local database, never on a hosted or existing database.
do $$begin if current_database()<>'dalil_email_invite_fixture' then raise exception 'not a disposable fixture';end if;end$$;
create role authenticator nologin noinherit;
create role dalil_hosted_reminder_registrar nologin noinherit;
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
alter table public.dalil_business_connect_contacts add column email text;
create table public.entreprise(id text primary key,nom text not null);
alter table public.entreprise enable row level security;
grant select on auth.sessions,public.entreprise,public.professional_profile_access,public.dalil_business_connect_pilots to service_role;
grant select,update on public.dalil_business_connect_contacts to service_role;
alter table public.dalil_communications_pilots add constraint communications_release_hold check(not enabled);
create schema cron;
create table cron.job(jobname text primary key,active boolean not null);
insert into cron.job values('dalil-communications-reminders',false);
create table dalil_communications_internal.hosted_reminder_control(enabled boolean not null,worker_enabled boolean not null,schedule_enabled boolean not null);
insert into dalil_communications_internal.hosted_reminder_control values(false,false,false);
insert into auth.sessions values
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',null),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',null),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',clock_timestamp()-interval '1 hour');
insert into public.entreprise values('00000000-0000-4000-8000-000000000011','Entreprise fictive A'),('00000000-0000-4000-8000-000000000022','Entreprise fictive B');
update public.dalil_business_connect_contacts set email=case id when '10000000-0000-4000-8000-000000000001' then 'one@example.invalid' when '10000000-0000-4000-8000-000000000002' then 'two@example.invalid' when '10000000-0000-4000-8000-000000000003' then 'foreign@example.invalid' else null end;
create schema recipe;
grant usage on schema recipe to service_role;
create function recipe.ok(v boolean,label text) returns void language plpgsql security invoker set search_path='' as $$begin if v is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end$$;
revoke all on function recipe.ok(boolean,text) from public;
grant execute on function recipe.ok(boolean,text) to service_role;
