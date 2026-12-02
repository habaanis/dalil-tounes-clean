begin;
-- Direct introductions: only authenticated recruiters, validated profile and one request per recruiter/profile.
alter table public.emploi_talent_contacts alter column status set default 'approved';
alter policy dalil_contacts_create on public.emploi_talent_contacts with check (
 recruiter_id=(select auth.uid()) and status='approved'
 and lower(email)=lower(coalesce((select auth.jwt())->>'email',''))
 and exists(select 1 from public.emploi_public_talents t where t.id=candidate_id)
 and not exists(select 1 from public.candidates c where c.id=candidate_id and c.created_by=(select auth.uid()))
);
create or replace function public.dalil_talent_contact_daily_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.recruiter_id is distinct from (select auth.uid()) then
  raise exception 'Invalid recruiter' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.recruiter_id::text,0));
 if (select count(*) from public.emploi_talent_contacts c where c.recruiter_id=new.recruiter_id and c.created_at >= now()-interval '24 hours') >= 10 then
  raise exception 'Daily contact limit reached' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function public.dalil_talent_contact_daily_limit() from public, anon, authenticated;
create trigger dalil_talent_contact_daily_limit before insert on public.emploi_talent_contacts for each row execute function public.dalil_talent_contact_daily_limit();
commit;
