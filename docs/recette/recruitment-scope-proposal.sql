-- PROPOSITION DE RECETTE LOCALE, NON MIGRATION. Ne pas executer sur un projet heberge.
-- The owner grant is the eligibility authority; no automatic plan assignment or historical backfill.
begin;
create table public.dalil_recruitment_access (
  user_id uuid not null,
  entreprise_id text not null,
  granted_at timestamptz not null default now(),
  primary key(user_id,entreprise_id),
  foreign key(user_id,entreprise_id)
    references public.professional_profile_access(user_id,entreprise_id) on delete cascade
);
alter table public.dalil_recruitment_access enable row level security;
revoke all on public.dalil_recruitment_access from public,anon,authenticated;
grant select on public.dalil_recruitment_access to authenticated;
grant select,insert,update,delete on public.dalil_recruitment_access to service_role;
create policy dalil_recruitment_access_self on public.dalil_recruitment_access for select to authenticated
  using (user_id=(select auth.uid()));

alter table public.suggestions_entreprises add column recruitment_entreprise_id text;
alter table public.emploi_talent_contacts add column recruitment_entreprise_id text;
create index dalil_scoped_offer_history on public.suggestions_entreprises
  (requester_user_id,recruitment_entreprise_id,created_at desc) where recruitment_entreprise_id is not null;
create index dalil_scoped_contact_history on public.emploi_talent_contacts
  (recruiter_id,recruitment_entreprise_id,created_at desc) where recruitment_entreprise_id is not null;

create schema dalil_recruitment_private;
revoke all on schema dalil_recruitment_private from public,anon,authenticated;
grant usage on schema dalil_recruitment_private to authenticated;

-- Existing anonymous/public intake remains possible with a NULL scope. Only the verified Edge intake
-- can create a scoped offer; a client cannot attach or change the scope of any historical row.
create function dalil_recruitment_private.guard_offer_scope() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.recruitment_entreprise_id is distinct from old.recruitment_entreprise_id
      or (old.recruitment_entreprise_id is not null and new.requester_user_id is not null
        and new.requester_user_id is distinct from old.requester_user_id) then
      raise exception 'Immutable recruitment scope' using errcode='42501';
    end if;
    return new;
  end if;
  if new.recruitment_entreprise_id is null then return new; end if;
  if current_user <> 'service_role' or new.requester_user_id is null
    or new.source_page is distinct from 'emploi'
    or new.secteur is distinct from 'Demande publication offre emploi'
    or not exists(select 1 from public.dalil_recruitment_access g
      where g.user_id=new.requester_user_id and g.entreprise_id=new.recruitment_entreprise_id) then
    raise exception 'Recruitment scope denied' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function dalil_recruitment_private.guard_offer_scope() from public,anon,authenticated;
create trigger dalil_recruitment_offer_scope before insert or update on public.suggestions_entreprises
for each row execute function dalil_recruitment_private.guard_offer_scope();

-- Preserve the existing talent RLS, uniqueness, daily limit and notifications.
-- Additional restrictive gate applies only to scoped new requests.
create policy dalil_contacts_scoped_create on public.emploi_talent_contacts as restrictive
for insert to authenticated with check (
  recruitment_entreprise_id is null or exists(select 1 from public.dalil_recruitment_access g
    where g.user_id=(select auth.uid()) and g.entreprise_id=emploi_talent_contacts.recruitment_entreprise_id)
);
create function dalil_recruitment_private.guard_contact_scope() returns trigger
language plpgsql security invoker set search_path='' as $$
declare business_name text;
begin
  if tg_op='UPDATE' then
    if new.recruitment_entreprise_id is distinct from old.recruitment_entreprise_id
      or (old.recruitment_entreprise_id is not null and
       (new.recruiter_id is distinct from old.recruiter_id or new.candidate_id is distinct from old.candidate_id
        or new.company is distinct from old.company or new.email is distinct from old.email
        or new.message is distinct from old.message or new.created_at is distinct from old.created_at
        or new.id is distinct from old.id)) then
      raise exception 'Immutable recruitment scope' using errcode='42501';
    end if;
    return new;
  end if;
  if new.recruitment_entreprise_id is null then return new; end if;
  if new.recruiter_id is distinct from (select auth.uid()) or not exists(
    select 1 from public.dalil_recruitment_access g where g.user_id=(select auth.uid())
      and g.entreprise_id=new.recruitment_entreprise_id) then
    raise exception 'Recruitment scope denied' using errcode='42501';
  end if;
  select btrim(e.nom) into business_name from public.entreprise e where e.id=new.recruitment_entreprise_id;
  if business_name is null or char_length(business_name) not between 2 and 180 then
    raise exception 'Business name unavailable' using errcode='42501';
  end if;
  new.company=business_name;
  return new;
end $$;
revoke all on function dalil_recruitment_private.guard_contact_scope() from public,anon,authenticated;
create trigger dalil_recruitment_contact_scope before insert or update on public.emploi_talent_contacts
for each row execute function dalil_recruitment_private.guard_contact_scope();

-- Definer is deliberately kept in a non-exposed schema. Return only the four safe history fields,
-- not administrative notes, raw applications, candidate contact details or historical unscoped rows.
create function dalil_recruitment_private.workspace(p_entreprise_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := auth.uid(); business_name text;
begin
  if uid is null or not exists(select 1 from public.dalil_recruitment_access g
      join public.professional_profile_access a using(user_id,entreprise_id)
      where g.user_id=uid and g.entreprise_id=p_entreprise_id) then
    return jsonb_build_object('eligible',false);
  end if;
  select btrim(e.nom) into business_name from public.entreprise e where e.id=p_entreprise_id;
  if business_name is null or char_length(business_name) not between 2 and 180 then
    return jsonb_build_object('eligible',false);
  end if;
  return jsonb_build_object('eligible',true,'companyName',business_name,
    'offers',coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from (
      select s.id,s.titre_demande as title,s.statut as status,s.created_at
      from public.suggestions_entreprises s where s.requester_user_id=uid
      and s.recruitment_entreprise_id=p_entreprise_id and s.source_page='emploi'
      and s.secteur='Demande publication offre emploi'
      order by s.created_at desc,s.id limit 100) o),'[]'::jsonb),
    'contacts',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from (
      select t.id,t.candidate_id,t.status,t.created_at
      from public.emploi_talent_contacts t where t.recruiter_id=uid
      and t.recruitment_entreprise_id=p_entreprise_id
      order by t.created_at desc,t.id limit 100) c),'[]'::jsonb));
end $$;
revoke all on function dalil_recruitment_private.workspace(text) from public,anon,authenticated;
grant execute on function dalil_recruitment_private.workspace(text) to authenticated;
create function public.dalil_recruitment_workspace(p_entreprise_id text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select dalil_recruitment_private.workspace(p_entreprise_id)
$$;
revoke all on function public.dalil_recruitment_workspace(text) from public,anon,authenticated;
grant execute on function public.dalil_recruitment_workspace(text) to authenticated;
-- No grants seeded. No UPDATE or backfill of old offers/contacts. No publication.
commit;
