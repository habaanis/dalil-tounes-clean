-- CANDIDATE ONLY. Execute after schema-candidate.sql, in an isolated test database.
-- The public QR gateway is NOT part of this script. Only the server may receive requests.
-- No activation, no public write access, no marketing opt-in.
begin;
create table public.dalil_business_connect_inbox (
  scope_id text not null references public.dalil_business_connect_pilots(scope_id) on delete restrict,
  id uuid not null,
  name text not null check (char_length(name)<=150),
  company text not null check (char_length(company)<=150),
  phone text not null check (char_length(phone)<=150),
  email text not null check (char_length(email)<=254),
  notice_version text not null check (notice_version='bc-recontact-v1'),
  received_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '30 days'),
  primary key(scope_id,id),
  check (btrim(name)<>'' or btrim(company)<>''),
  check (btrim(phone)<>'' or btrim(email)<>''),
  check (phone='' or (phone ~ '^\+?[0-9 ().-]+$' and regexp_replace(regexp_replace(phone,'[^0-9+]','','g'),'^00','+') ~ '^\+?[0-9]{5,18}$')),
  check (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
create index dalil_bc_inbox_received on public.dalil_business_connect_inbox(scope_id,received_at,id);
-- Non-personal random request IDs prevent replay even after acceptance/refusal.
create table public.dalil_business_connect_receipts (
  scope_id text not null references public.dalil_business_connect_pilots(scope_id) on delete restrict,
  id uuid not null,
  created_at timestamptz not null default now(),
  primary key(scope_id,id)
);
create index dalil_bc_receipt_created on public.dalil_business_connect_receipts(scope_id,created_at);
-- Minimal immutable provenance, not proof of identity or marketing consent.
-- It is tied to the contact and automatically erased when that contact is deleted.
create table public.dalil_business_connect_origins (
  contact_id uuid primary key references public.dalil_business_connect_contacts(id) on delete cascade,
  scope_id text not null references public.dalil_business_connect_pilots(scope_id) on delete restrict,
  request_id uuid not null,
  received_at timestamptz not null,
  notice_version text not null check (notice_version='bc-recontact-v1'),
  unique(scope_id,request_id)
);
alter table public.dalil_business_connect_origins enable row level security;
revoke all on public.dalil_business_connect_origins from public,anon,authenticated;
grant select on public.dalil_business_connect_origins to authenticated;
grant insert (contact_id,scope_id,request_id,received_at,notice_version) on public.dalil_business_connect_origins to authenticated;
grant select on public.dalil_business_connect_origins to service_role;
create policy bc_origin_owner_read on public.dalil_business_connect_origins for select to authenticated using (
  exists(select 1 from public.dalil_business_connect_contacts c where c.id=dalil_business_connect_origins.contact_id and c.scope_id=dalil_business_connect_origins.scope_id)
);
create policy bc_origin_verified_insert on public.dalil_business_connect_origins for insert to authenticated with check (
  exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_origins.scope_id and p.enabled)
  and exists(
    select 1 from public.dalil_business_connect_inbox r
    join public.dalil_business_connect_contacts c on c.scope_id=r.scope_id and c.name=r.name and c.company=r.company and c.phone=r.phone and c.email=r.email
    where r.scope_id=dalil_business_connect_origins.scope_id
      and r.id=dalil_business_connect_origins.request_id
      and r.received_at=dalil_business_connect_origins.received_at
      and r.notice_version=dalil_business_connect_origins.notice_version
      and c.id=dalil_business_connect_origins.contact_id
  )
);
alter table public.dalil_business_connect_inbox enable row level security;
alter table public.dalil_business_connect_receipts enable row level security;
revoke all on public.dalil_business_connect_inbox,public.dalil_business_connect_receipts from public,anon,authenticated;
grant select,delete on public.dalil_business_connect_inbox to authenticated;
grant select,insert,delete on public.dalil_business_connect_inbox,public.dalil_business_connect_receipts to service_role;
create policy bc_inbox_owner_read on public.dalil_business_connect_inbox for select to authenticated using (
  expires_at>now() and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true'
  and exists(select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_inbox.scope_id)
  and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_inbox.scope_id)
);
create policy bc_inbox_owner_delete on public.dalil_business_connect_inbox for delete to authenticated using (
  expires_at>now() and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')<>'true'
  and exists(select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_business_connect_inbox.scope_id)
  and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_business_connect_inbox.scope_id)
);
-- The gateway must still validate the published profile, trusted anti-abuse challenge,
-- and displayed notice before calling this server-only function.
create function public.dalil_bc_receive(p_scope text,p_request uuid,p_name text,p_company text,p_phone text,p_email text,p_agreed boolean,p_notice text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_scope is null or p_request is null or p_agreed is distinct from true or p_notice is distinct from 'bc-recontact-v1' then
    raise exception 'invalid_request' using errcode='22023';
  end if;
  -- Serialize intake for this profile, including quota checks.
  perform 1 from public.dalil_business_connect_pilots where scope_id=p_scope and enabled for update;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  if exists(select 1 from public.dalil_business_connect_receipts where scope_id=p_scope and id=p_request) then return true; end if;
  if (select count(*) from public.dalil_business_connect_receipts where scope_id=p_scope and created_at>now()-interval '24 hours')>=50
    or (select count(*) from public.dalil_business_connect_inbox where scope_id=p_scope and expires_at>now())>=200 then
    raise exception 'intake_limit' using errcode='P0001';
  end if;
  insert into public.dalil_business_connect_receipts(scope_id,id) values(p_scope,p_request);
  insert into public.dalil_business_connect_inbox(scope_id,id,name,company,phone,email,notice_version)
  values(p_scope,p_request,btrim(coalesce(p_name,'')),btrim(coalesce(p_company,'')),btrim(coalesce(p_phone,'')),btrim(coalesce(p_email,'')),p_notice);
  return true;
end $$;
revoke all on function public.dalil_bc_receive(text,uuid,text,text,text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.dalil_bc_receive(text,uuid,text,text,text,text,boolean,text) to service_role;
-- Acceptance, minimal provenance and inbox deletion form one transaction. No definer privileges.
create function public.dalil_bc_accept(p_scope text,p_request uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare req public.dalil_business_connect_inbox%rowtype;
        contact_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'unauthorized' using errcode='42501'; end if;
  select * into req from public.dalil_business_connect_inbox where scope_id=p_scope and id=p_request and expires_at>now();
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  insert into public.dalil_business_connect_contacts(scope_id,name,company,phone,email,kind)
    values(req.scope_id,req.name,req.company,req.phone,req.email,'prospect') returning id into contact_id;
  insert into public.dalil_business_connect_origins(contact_id,scope_id,request_id,received_at,notice_version)
    values(contact_id,req.scope_id,req.id,req.received_at,req.notice_version);
  delete from public.dalil_business_connect_inbox where scope_id=p_scope and id=p_request and expires_at>now();
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  return contact_id;
end $$;
revoke all on function public.dalil_bc_accept(text,uuid) from public,anon,service_role;
grant execute on function public.dalil_bc_accept(text,uuid) to authenticated;
-- Run through an authorized maintenance job; never expose to browser.
create function public.dalil_bc_purge_expired()
returns void language plpgsql security invoker set search_path='' as $$
begin
  delete from public.dalil_business_connect_inbox where expires_at<=now();
  delete from public.dalil_business_connect_receipts where created_at<=now()-interval '30 days'
    and not exists(select 1 from public.dalil_business_connect_inbox r where r.scope_id=dalil_business_connect_receipts.scope_id and r.id=dalil_business_connect_receipts.id);
end $$;
revoke all on function public.dalil_bc_purge_expired() from public,anon,authenticated;
grant execute on function public.dalil_bc_purge_expired() to service_role;
commit;
