-- Only the isolated PostgreSQL fixture created by test-business-connect-rls.sql.
\set ON_ERROR_STOP on
do $$ begin
  if current_database()<>'business_connect_test' or to_regclass('public.dalil_business_connect_origins') is null
    or not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls)
    or (select count(*) from public.entreprise)<>3
    or not exists(select 1 from public.professional_profile_access where user_id='11111111-1111-4111-8111-111111111111' and entreprise_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
  then raise exception 'Not the disposable Business Connect fixture'; end if;
end $$;
create role bc_fixture_authenticator login noinherit password 'local-fixture-only';
grant anon, authenticated, service_role to bc_fixture_authenticator;
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),auth.jwt()->>'sub')::uuid
$$;
delete from public.dalil_business_connect_contacts;
delete from public.dalil_business_connect_inbox;
delete from public.dalil_business_connect_receipts;
update public.dalil_business_connect_pilots set enabled=true;
insert into public.dalil_business_connect_contacts(scope_id,name,email)
values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Contact autre pro fictif','other-owner@example.test');
-- Actual REST access via PostgREST; only fictional profiles exist.
grant select on public.entreprise to service_role;
