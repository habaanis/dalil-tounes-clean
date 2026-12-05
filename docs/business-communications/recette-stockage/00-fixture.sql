-- Fictional dependencies for a fresh, disposable PostgreSQL instance only.
-- Reproduce the observed types and access rules, not a full Supabase installation.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
grant usage on schema auth to anon,authenticated,service_role;
grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
create table public.professional_profile_access(user_id uuid not null,entreprise_id text not null,primary key(user_id,entreprise_id));
create table public.dalil_business_connect_pilots(scope_id text primary key,enabled boolean not null);
create table public.dalil_business_connect_contacts(id uuid primary key,scope_id text not null references public.dalil_business_connect_pilots(scope_id),name text not null);
alter table public.professional_profile_access enable row level security;
alter table public.dalil_business_connect_pilots enable row level security;
alter table public.dalil_business_connect_contacts enable row level security;
grant select on public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_business_connect_contacts to authenticated;
create policy fixture_acl on public.professional_profile_access for select to authenticated using(user_id=auth.uid());
create policy fixture_pilot on public.dalil_business_connect_pilots for select to authenticated using((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_pilots.scope_id));
create policy fixture_contacts on public.dalil_business_connect_contacts for select to authenticated using((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id));
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.professional_profile_access values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011'),('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022'),('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000011');
insert into public.dalil_business_connect_pilots values ('00000000-0000-4000-8000-000000000011',true),('00000000-0000-4000-8000-000000000022',true);
insert into public.dalil_business_connect_contacts values ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','Fictif A'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011','Fictif B'),('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000022','Fictif C');
insert into public.dalil_business_connect_contacts select md5('fictional-contact-'||i)::uuid,'00000000-0000-4000-8000-000000000011','Fictif '||i from generate_series(1,51) i;
