-- CANDIDATE ONLY. Not an automatically applied migration.
-- Verified target: Dalil Tounes. Never apply to the other brand.
-- Apply and test in an isolated database, then generate a migration with Supabase CLI.
-- No activation records are inserted by this script.
begin;
create table public.dalil_business_connect_pilots (
  scope_id text primary key references public.entreprise(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.dalil_business_connect_contacts (
  id uuid primary key default gen_random_uuid(),
  scope_id text not null references public.dalil_business_connect_pilots(scope_id) on delete restrict,
  name text not null default '' check (char_length(name)<=150),
  company text not null default '' check (char_length(company)<=150),
  phone text not null default '' check (char_length(phone)<=150),
  email text not null default '' check (char_length(email)<=254),
  kind text not null default 'client' check (kind in ('client','prospect','partner','supplier')),
  note text not null default '' check (char_length(note)<=2000),
  follow_up date,
  created_at timestamptz not null default now(),
  check (btrim(name)<>'' or btrim(company)<>''),
  check (btrim(phone)<>'' or btrim(email)<>''),
  check (phone='' or (phone ~ '^\+?[0-9 ().-]+$' and regexp_replace(regexp_replace(phone,'[^0-9+]','','g'),'^00','+') ~ '^\+?[0-9]{5,18}$')),
  check (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
create index dalil_bc_scope_id on public.dalil_business_connect_contacts(scope_id,id);
create unique index dalil_bc_phone_unique on public.dalil_business_connect_contacts(scope_id,regexp_replace(regexp_replace(phone,'[^0-9+]','','g'),'^00','+')) where phone<>'';
create unique index dalil_bc_email_unique on public.dalil_business_connect_contacts(scope_id,lower(btrim(email))) where email<>'';
alter table public.dalil_business_connect_pilots enable row level security;
alter table public.dalil_business_connect_contacts enable row level security;
revoke all on public.dalil_business_connect_pilots,public.dalil_business_connect_contacts from public,anon,authenticated;
grant select on public.dalil_business_connect_pilots to authenticated;
grant select,delete on public.dalil_business_connect_contacts to authenticated;
grant insert (id,scope_id,name,company,phone,email,kind,note,follow_up) on public.dalil_business_connect_contacts to authenticated;
grant update (name,company,phone,email,kind,note,follow_up) on public.dalil_business_connect_contacts to authenticated;
grant select,insert,update,delete on public.dalil_business_connect_pilots,public.dalil_business_connect_contacts to service_role;
create policy bc_owner_pilot_read on public.dalil_business_connect_pilots for select to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_pilots.scope_id));
create policy bc_owner_read on public.dalil_business_connect_contacts for select to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id));
create policy bc_owner_insert on public.dalil_business_connect_contacts for insert to authenticated with check ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id and p.enabled));
create policy bc_owner_update on public.dalil_business_connect_contacts for update to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id and p.enabled)) with check ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id and p.enabled));
create policy bc_owner_delete on public.dalil_business_connect_contacts for delete to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_contacts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_contacts.scope_id));
-- Deliberately keep read/export/delete available after the pilot is paused, as long as
-- the professional still has verified ownership. Do not remove the pilot row to pause.
-- No SECURITY DEFINER functions, public writes, or service credentials in the client.
commit;
