\set ON_ERROR_STOP on
-- Run ONLY against a fresh, disposable PostgreSQL instance named business_connect_test.
-- This fixture has no customer data and no Supabase/production credentials.
do $$ begin
  if current_database() <> 'business_connect_test' or to_regclass('public.entreprise') is not null or exists(select 1 from pg_namespace where nspname='auth') then
    raise exception 'Refusing to run outside the isolated fixture database';
  end if;
end $$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
grant usage on schema auth,public to anon,authenticated,service_role;
grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
create table public.entreprise(id text primary key);
create table public.professional_profile_access(user_id uuid not null,entreprise_id text not null,primary key(user_id,entreprise_id));
alter table public.professional_profile_access enable row level security;
grant select on public.professional_profile_access to authenticated;
create policy fixture_self_read on public.professional_profile_access for select to authenticated using (user_id=(select auth.uid()));
insert into public.entreprise values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.professional_profile_access values
('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
('33333333-3333-4333-8333-333333333333','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
\ir ../docs/business-connect/schema-candidate.sql
insert into public.dalil_business_connect_pilots(scope_id,enabled) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
insert into public.dalil_business_connect_contacts(scope_id,name,phone,email) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Demo A','+21620000001','a@example.test'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Demo B','+21620000001','b@example.test');
set role anon;
do $$ begin
  begin perform count(*) from public.dalil_business_connect_contacts; raise exception 'anon read unexpectedly allowed'; exception when insufficient_privilege then null; end;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Anon','anon@example.test'); raise exception 'anon write unexpectedly allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select set_config('request.jwt.claims','{"is_anonymous":false}',false);
do $$ declare n integer; begin
  if (select count(*) from public.dalil_business_connect_contacts)<>1 then raise exception 'owner read scope failed'; end if;
  if (select count(*) from public.dalil_business_connect_pilots)<>1 then raise exception 'pilot read scope failed'; end if;
  insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','New','new@example.test');
  update public.dalil_business_connect_contacts set note='Edited' where email='new@example.test';
  get diagnostics n=row_count; if n<>1 then raise exception 'own update failed'; end if;
  update public.dalil_business_connect_contacts set note='Cross' where scope_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  get diagnostics n=row_count; if n<>0 then raise exception 'cross update allowed'; end if;
  delete from public.dalil_business_connect_contacts where scope_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  get diagnostics n=row_count; if n<>0 then raise exception 'cross delete allowed'; end if;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Cross','cross@example.test'); raise exception 'cross insert allowed'; exception when insufficient_privilege then null; end;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Not active','inactive@example.test'); raise exception 'inactive insert allowed'; exception when insufficient_privilege then null; end;
  begin insert into public.dalil_business_connect_pilots(scope_id,enabled) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',true); raise exception 'self activation allowed'; exception when insufficient_privilege then null; end;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,phone) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Duplicate','00216 20 000 001'); raise exception 'duplicate phone allowed'; exception when unique_violation then null; end;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Duplicate','A@EXAMPLE.TEST'),('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Atomic','atomic@example.test'); raise exception 'duplicate email allowed'; exception when unique_violation then null; end;
  if exists(select 1 from public.dalil_business_connect_contacts where email='atomic@example.test') then raise exception 'import not atomic'; end if;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Invalid','not-an-email'); raise exception 'invalid email allowed'; exception when check_violation then null; end;
  delete from public.dalil_business_connect_contacts where email='new@example.test';
  get diagnostics n=row_count; if n<>1 then raise exception 'own delete failed'; end if;
end $$;
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
do $$ begin if (select count(*) from public.dalil_business_connect_contacts)<>0 then raise exception 'anonymous JWT read allowed'; end if; end $$;
select set_config('request.jwt.claims','{"is_anonymous":false}',false);
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$ begin
  if (select count(*) from public.dalil_business_connect_contacts)<>1 or not exists(select 1 from public.dalil_business_connect_contacts where email='b@example.test') then raise exception 'second owner scope failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
do $$ begin
  if (select count(*) from public.dalil_business_connect_contacts)<>2 then raise exception 'multi-establishment membership failed'; end if;
  begin update public.dalil_business_connect_contacts set scope_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' where email='a@example.test'; raise exception 'contact transfer allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.dalil_business_connect_pilots set enabled=false where scope_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ declare n integer; begin
  if (select count(*) from public.dalil_business_connect_contacts)<>1 then raise exception 'paused read/export denied'; end if;
  update public.dalil_business_connect_contacts set note='Blocked' where email='a@example.test';
  get diagnostics n=row_count; if n<>0 then raise exception 'paused update allowed'; end if;
  begin insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Paused','paused@example.test'); raise exception 'paused insert allowed'; exception when insufficient_privilege then null; end;
  delete from public.dalil_business_connect_contacts where email='a@example.test';
  get diagnostics n=row_count; if n<>1 then raise exception 'paused delete denied'; end if;
end $$;
reset role;
insert into public.dalil_business_connect_contacts(scope_id,name,email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Revocation fixture','revoked@example.test');
delete from public.professional_profile_access where user_id='11111111-1111-4111-8111-111111111111' and entreprise_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role authenticated;
do $$ begin
 if (select count(*) from public.dalil_business_connect_contacts)<>0 or (select count(*) from public.dalil_business_connect_pilots)<>0 then raise exception 'revoked membership still has access'; end if;
end $$;
reset role;
\echo 'Business Connect: isolated PostgreSQL RLS, constraints and atomic import checks passed.'
\ir test-business-connect-inbox.sql
\ir test-business-connect-public-guard.sql
