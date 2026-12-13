-- RECIPE ONLY: synthetic database with representative legacy policies.
-- Run exclusively in a fresh disposable PostgreSQL instance; not a Supabase migration.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
 select jsonb_build_object('email',current_setting('request.jwt.claim.email',true))
$$;
create table auth.users(id uuid primary key);
create table public.entreprise(id text primary key,nom text);
create table public.professional_profile_access(
 user_id uuid references auth.users(id) on delete cascade, entreprise_id text not null,
 primary key(user_id,entreprise_id));
alter table public.professional_profile_access enable row level security;
create policy own_grants on public.professional_profile_access for select to authenticated using(user_id=auth.uid());
grant select on public.professional_profile_access to authenticated,service_role;
grant select on public.entreprise to authenticated,service_role;
create table public.suggestions_entreprises(
 id uuid primary key, requester_user_id uuid references auth.users(id) on delete set null,
 source_page text, secteur text, titre_demande text, statut text, created_at timestamptz not null default now(), message text);
alter table public.suggestions_entreprises enable row level security;
create policy legacy_public_intake on public.suggestions_entreprises for insert to anon,authenticated with check(true);
grant insert on public.suggestions_entreprises to anon,authenticated;
grant select,insert,update,delete on public.suggestions_entreprises to service_role;
create table public.candidates(id uuid primary key,created_by uuid references auth.users(id),published boolean);
alter table public.candidates enable row level security;
create policy own_candidate on public.candidates for select to authenticated using(created_by=auth.uid());
grant select on public.candidates to authenticated;
create view public.emploi_public_talents as select id from public.candidates where published;
grant select on public.emploi_public_talents to authenticated;
create table public.emploi_talent_contacts(
 id uuid primary key default gen_random_uuid(),candidate_id uuid not null references public.candidates(id),
 recruiter_id uuid not null default auth.uid() references auth.users(id),
 company text not null check(length(btrim(company)) between 2 and 180),
 email text not null, message text not null check(length(btrim(message)) between 10 and 2000),
 status text not null default 'approved' check(status in ('pending','approved','rejected','accepted','declined')),
 created_at timestamptz not null default now(),unique(candidate_id,recruiter_id));
alter table public.emploi_talent_contacts enable row level security;
grant select,insert,update on public.emploi_talent_contacts to authenticated;
create policy legacy_create on public.emploi_talent_contacts for insert to authenticated with check(
 recruiter_id=auth.uid() and status='approved' and lower(email)=lower(auth.jwt()->>'email')
 and exists(select 1 from public.emploi_public_talents t where t.id=candidate_id)
 and not exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=auth.uid()));
create policy legacy_read on public.emploi_talent_contacts for select to authenticated using(
 recruiter_id=auth.uid() or (status in ('approved','accepted','declined')
 and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=auth.uid())));
create policy legacy_candidate_response on public.emploi_talent_contacts for update to authenticated using(
 status='approved' and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=auth.uid()))
 with check(status in ('accepted','declined') and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=auth.uid()));
create function public.fixture_daily_limit() returns trigger language plpgsql set search_path='' as $$
begin
 if new.recruiter_id is distinct from auth.uid() then raise exception 'Invalid recruiter' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.recruiter_id::text,0));
 if (select count(*) from public.emploi_talent_contacts where recruiter_id=new.recruiter_id and created_at>=now()-interval '24 hours')>=10 then
  raise exception 'Daily contact limit reached' using errcode='P0001';
 end if;
 return new;
end $$;
create trigger legacy_daily_limit before insert on public.emploi_talent_contacts for each row execute function public.fixture_daily_limit();
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.entreprise values ('business-a','Atelier A'),('business-b','Atelier B'),('business-c','Atelier C');
insert into public.professional_profile_access values
 ('00000000-0000-4000-8000-000000000001','business-a'),('00000000-0000-4000-8000-000000000001','business-b'),
 ('00000000-0000-4000-8000-000000000002','business-c');
insert into public.candidates values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000003',true),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000003',true),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001',true),
 ('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000003',false);
insert into public.suggestions_entreprises(id,requester_user_id,source_page,secteur,titre_demande,statut,message) values
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','Ancienne demande','Nouveau','legacy confidential');
