begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table public.dalil_communications_pilots in access exclusive mode;
do $preflight$ begin
 if current_database()<>'postgres'
 or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))')
 or exists(select 1 from public.dalil_communications_pilots)
 or exists(select 1 from cron.job where jobname='dalil-communications-reminders' and active)
 or exists(select 1 from dalil_communications_internal.email_invitations)
 or exists(select 1 from dalil_communications_internal.consent_challenges)
 or exists(select 1 from information_schema.columns where table_schema='public' and table_name='dalil_communications_pilots' and column_name='pilot_owner_id')
 then raise exception 'Unexpected pilot state; no change'; end if;
end $preflight$;

alter table public.dalil_communications_pilots add column pilot_owner_id uuid;
alter table public.dalil_communications_pilots add constraint communications_asa_scope_owner_guard check (not enabled or (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id is not null));
create policy communications_pilot_owner_guard on public.dalil_communications_pilots as restrictive for select to authenticated using (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id=(select auth.uid()));
create or replace function dalil_communications_internal.campaign_eligible(p_owner uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from public.professional_profile_access a where a.user_id=p_owner and a.entreprise_id=p_scope)
 and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=p_scope and p.enabled)
 and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p.enabled and p.pilot_owner_id=p_owner);
$f$;

do $postflight$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))')
 or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_asa_scope_owner_guard' and convalidated)
 or not exists(select 1 from pg_policies where schemaname='public' and tablename='dalil_communications_pilots' and policyname='communications_pilot_owner_guard' and permissive='RESTRICTIVE')
 or not (select relrowsecurity from pg_class where oid='public.dalil_communications_pilots'::regclass)
 or has_table_privilege('authenticated','public.dalil_communications_pilots','insert,update,delete')
 or has_table_privilege('anon','public.dalil_communications_pilots','select,insert,update,delete')
 or has_function_privilege('anon','dalil_communications_internal.campaign_eligible(uuid,text)','execute')
 or has_function_privilege('authenticated','dalil_communications_internal.campaign_eligible(uuid,text)','execute')
 or not has_function_privilege('service_role','dalil_communications_internal.campaign_eligible(uuid,text)','execute')
 or exists(select 1 from public.dalil_communications_pilots)
 or exists(select 1 from cron.job where jobname='dalil-communications-reminders' and active)
 then raise exception 'Unexpected guard result; rollback'; end if;
end $postflight$;
commit;