-- Only for disposable database communications_auth_test. Never run on hosted database.
do $$begin if current_database()<>'communications_auth_test' then raise exception 'not an Auth fixture database'; end if; end$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin login noinherit password 'auth-fixture-only';
create schema auth authorization supabase_auth_admin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
grant usage on schema public,extensions to supabase_auth_admin;
grant usage on schema auth to anon,authenticated,service_role;
alter role supabase_auth_admin set search_path=auth,extensions,public;
