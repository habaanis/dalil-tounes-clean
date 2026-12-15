-- Exclusively for the disposable local PostgreSQL container.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
-- Mimic broad public default function grants to verify explicit revocation.
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
