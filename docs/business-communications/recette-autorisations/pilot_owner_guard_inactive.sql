-- REVIEW CANDIDATE ONLY - NOT A VERSIONED MIGRATION.
-- Exact four DDL statements exercised in the disposable PostgreSQL recipe.
-- Do not apply to a hosted database without the separately authorized migration.
-- The absolute communications_release_hold remains intact.
alter table public.dalil_communications_pilots add column pilot_owner_id uuid;
alter table public.dalil_communications_pilots add constraint communications_asa_scope_owner_guard check (not enabled or (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id is not null));
create policy communications_pilot_owner_guard on public.dalil_communications_pilots as restrictive for select to authenticated using (scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and pilot_owner_id=(select auth.uid()));
create or replace function dalil_communications_internal.campaign_eligible(p_owner uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from public.professional_profile_access a where a.user_id=p_owner and a.entreprise_id=p_scope)
 and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=p_scope and p.enabled)
 and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p.enabled and p.pilot_owner_id=p_owner);
$f$;
