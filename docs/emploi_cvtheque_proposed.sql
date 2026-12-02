-- CVtheque Dalil Tounes. Apply only after review; no Airtable, no data backfill.
begin;
alter table public.candidates add column if not exists talent_publish_requested boolean not null default false;
alter table public.candidates add column if not exists talent_consent_at timestamptz;
alter table public.candidates add column if not exists education_level text;
alter table public.emploi_public_talents add column if not exists education_level text;
alter table public.emploi_public_talents add column if not exists availability text;

create or replace function public.dalil_talent_consent_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  -- Managed profiles are never exposed via the old candidate view.
  if new.talent_publish_requested then
    new.visibility := 'private';
    if TG_OP = 'INSERT' then new.talent_consent_at := now();
    elsif not old.talent_publish_requested then new.talent_consent_at := now();
    else new.talent_consent_at := old.talent_consent_at;
    end if;
  else new.talent_consent_at := null;
  end if;
  if new.education_level is not null and new.education_level not in ('none','vocational','secondary','bac','bac2','licence','master','doctorate','other') then
    raise exception 'Invalid education level' using errcode='22023';
  end if;
  if new.talent_publish_requested and (new.created_by is null or nullif(btrim(new.category),'') is null or nullif(btrim(new.city),'') is null or nullif(btrim(new.full_name),'') is null or (nullif(btrim(new.email),'') is null and nullif(btrim(new.phone),'') is null) or coalesce(new.experience_years,-1) not between 0 and 80) then
    raise exception 'Incomplete profile' using errcode='22023';
  end if;
  return new;
end $$;
revoke all on function public.dalil_talent_consent_guard() from public, anon, authenticated;
drop trigger if exists dalil_talent_consent_guard on public.candidates;
create trigger dalil_talent_consent_guard before insert or update on public.candidates for each row execute function public.dalil_talent_consent_guard();

-- Existing owner policy and withdrawal trigger remain in place.
create unique index if not exists dalil_candidates_single_owner on public.candidates(created_by) where created_by is not null;
create policy dalil_talent_admin_read on public.candidates for select to authenticated using ((select public.dalil_registration_is_admin()));
grant select on public.emploi_public_talents to anon, authenticated;
revoke truncate, trigger, references on public.emploi_public_talents from anon, authenticated;
revoke truncate, trigger, references on public.candidates from anon, authenticated;
revoke insert, update on public.emploi_public_talents from anon, authenticated;
-- Administration is deliberately checked in the function; lock the source profile so an edit and approval cannot race.
create or replace function public.dalil_talent_publish(p_id uuid, p_reviewed_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.candidates%rowtype;
begin
  if (select auth.uid()) is null or not public.dalil_registration_is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
  select * into c from public.candidates where id=p_id for update;
  if not found or c.created_by is null or not c.talent_publish_requested or c.talent_consent_at is null then raise exception 'Consent required' using errcode='22023'; end if;
  if c.updated_at is distinct from p_reviewed_at then raise exception 'Profile changed since review' using errcode='22023'; end if;
  if coalesce(c.experience_years,-1) not between 0 and 80 or nullif(btrim(c.category),'') is null or nullif(btrim(c.city),'') is null then raise exception 'Incomplete profile' using errcode='22023'; end if;
  insert into public.emploi_public_talents(id,city,category,skills,experience_years,languages,desired_contracts,education_level,availability,updated_at,consent_at,approved_at)
  values(c.id,c.city,c.category,coalesce(c.skills,'{}'),c.experience_years,coalesce(c.languages,'{}'),coalesce(c.desired_contracts,'{}'),c.education_level,c.availability,now(),c.talent_consent_at,now())
  on conflict (id) do update set city=excluded.city,category=excluded.category,skills=excluded.skills,experience_years=excluded.experience_years,languages=excluded.languages,desired_contracts=excluded.desired_contracts,education_level=excluded.education_level,availability=excluded.availability,updated_at=excluded.updated_at,consent_at=excluded.consent_at,approved_at=excluded.approved_at;
end $$;
revoke all on function public.dalil_talent_publish(uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.dalil_talent_publish(uuid,timestamptz) to authenticated;
create policy dalil_talent_admin_withdraw on public.emploi_public_talents for delete to authenticated using ((select public.dalil_registration_is_admin()));

create table public.emploi_talent_contacts (
 id uuid primary key default gen_random_uuid(),
 candidate_id uuid not null references public.candidates(id) on delete cascade,
 recruiter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 company text not null check (char_length(btrim(company)) between 2 and 180),
 email text not null check (char_length(email) between 5 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 message text not null check (char_length(btrim(message)) between 10 and 2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected','accepted','declined')),
 created_at timestamptz not null default now(),
 unique(candidate_id,recruiter_id)
);
alter table public.emploi_talent_contacts enable row level security;
revoke all on public.emploi_talent_contacts from public, anon, authenticated;
grant select on public.emploi_talent_contacts to authenticated;
grant insert(candidate_id,company,email,message) on public.emploi_talent_contacts to authenticated;
grant update(status) on public.emploi_talent_contacts to authenticated;
create policy dalil_contacts_create on public.emploi_talent_contacts for insert to authenticated with check (
 recruiter_id=(select auth.uid()) and status='pending' and lower(email)=lower(coalesce((select auth.jwt())->>'email','')) and exists(select 1 from public.emploi_public_talents t where t.id=candidate_id)
);
create policy dalil_contacts_read on public.emploi_talent_contacts for select to authenticated using (
 recruiter_id=(select auth.uid()) or (select public.dalil_registration_is_admin()) or
 (status in ('approved','accepted','declined') and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=(select auth.uid())))
);
create policy dalil_contacts_admin_update on public.emploi_talent_contacts for update to authenticated using ((select public.dalil_registration_is_admin()) and status='pending') with check ((select public.dalil_registration_is_admin()) and status in ('approved','rejected'));
create policy dalil_contacts_candidate_update on public.emploi_talent_contacts for update to authenticated using (status='approved' and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=(select auth.uid()))) with check (status in ('accepted','declined') and exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=(select auth.uid())));
create or replace function public.dalil_talent_contact_transition()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status='pending' and new.status in ('approved','rejected') and public.dalil_registration_is_admin() then return new; end if;
  if old.status='approved' and new.status in ('accepted','declined') and exists (select 1 from public.candidates c where c.id=old.candidate_id and c.created_by=(select auth.uid())) then return new; end if;
  raise exception 'Invalid status transition' using errcode='42501';
end $$;
revoke all on function public.dalil_talent_contact_transition() from public, anon, authenticated;
create trigger dalil_talent_contact_transition before update on public.emploi_talent_contacts for each row execute function public.dalil_talent_contact_transition();
create index emploi_talent_contacts_candidate_idx on public.emploi_talent_contacts(candidate_id);
create index emploi_talent_contacts_recruiter_idx on public.emploi_talent_contacts(recruiter_id);
create index emploi_talent_contacts_status_idx on public.emploi_talent_contacts(status);

-- Only one PDF per authenticated account, no anonymous downloads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('dalil-candidate-cv','dalil-candidate-cv',false,2097152,array['application/pdf']) on conflict (id) do nothing;
create policy dalil_cv_owner_read on storage.objects for select to authenticated using (bucket_id='dalil-candidate-cv' and (name=(select auth.uid())::text || '/cv.pdf' or (select public.dalil_registration_is_admin())));
create policy dalil_cv_owner_insert on storage.objects for insert to authenticated with check (bucket_id='dalil-candidate-cv' and name=(select auth.uid())::text || '/cv.pdf');
create policy dalil_cv_owner_update on storage.objects for update to authenticated using (bucket_id='dalil-candidate-cv' and name=(select auth.uid())::text || '/cv.pdf') with check (bucket_id='dalil-candidate-cv' and name=(select auth.uid())::text || '/cv.pdf');
create policy dalil_cv_owner_delete on storage.objects for delete to authenticated using (bucket_id='dalil-candidate-cv' and name=(select auth.uid())::text || '/cv.pdf');
commit;
