-- Dedicated REST fixture: never apply to a real project.
do $$begin if current_database()<>'communications_test' then raise exception 'not a fixture database'; end if; end$$;
create role communications_fixture_authenticator login noinherit nosuperuser nocreatedb nocreaterole password 'rest-fixture-only';
grant anon,authenticated to communications_fixture_authenticator;
grant usage on schema public to anon,authenticated;
insert into public.dalil_communications_pilots(scope_id,enabled) values ('00000000-0000-4000-8000-000000000011',true),('00000000-0000-4000-8000-000000000022',true);
