-- Candidate for isolated PostgreSQL review only. NOT a production migration.
-- Requires verified existing Business Connect tables and owner ACL.
-- No activation, no transport, no use of production credentials.
begin;
create schema dalil_communications_internal;
revoke all on schema dalil_communications_internal from public,anon,authenticated,service_role;

create table public.dalil_communications_pilots (
 scope_id text primary key references public.dalil_business_connect_pilots(scope_id) on delete restrict,
 enabled boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.dalil_communications_drafts (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete restrict,
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 100),
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 channel text not null check(channel in ('email','whatsapp')),
 purpose text not null check(purpose in ('marketing','request')),
 reminder_date date,
 reminder_done boolean not null default false,
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(not reminder_done or reminder_date is not null)
);
create table public.dalil_communications_draft_recipients (
 draft_id uuid not null references public.dalil_communications_drafts(id) on delete cascade,
 contact_id uuid not null references public.dalil_business_connect_contacts(id) on delete cascade,
 primary key(draft_id,contact_id)
);
create table public.dalil_communications_opportunities (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete restrict,
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 contact_id uuid not null references public.dalil_business_connect_contacts(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 100),
 stage text not null default 'new' check(stage in ('new','interested','meeting','quote','negotiation','won','loyal','lost')),
 reminder_date date,
 reminder_done boolean not null default false,
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(not reminder_done or reminder_date is not null)
);
create table public.dalil_communications_history (
 id uuid primary key default gen_random_uuid(),
 draft_id uuid references public.dalil_communications_drafts(id) on delete cascade,
 opportunity_id uuid references public.dalil_communications_opportunities(id) on delete cascade,
 event text not null check(event in ('draft-created','draft-updated','opportunity-created','opportunity-updated')),
 revision integer not null check(revision>0),
 occurred_at timestamptz not null default now(),
 check ((draft_id is not null and opportunity_id is null and event in ('draft-created','draft-updated')) or
 (opportunity_id is not null and draft_id is null and event in ('opportunity-created','opportunity-updated')))
);
-- The consent evidence table is not exposed to browser clients.
-- destination_key is a server-generated keyed HMAC, never a raw address/number.
-- A trusted acquisition workflow is still required; no grant is inferred from this schema.
create table dalil_communications_internal.consent_events (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete restrict,
 contact_id uuid references public.dalil_business_connect_contacts(id) on delete set null,
 channel text not null check(channel in ('email','whatsapp','push')),
 destination_key text not null check(destination_key ~ '^[0-9a-f]{64}$'),
 status text not null check(status in ('allowed','refused','revoked')),
 purpose text not null default 'marketing' check(purpose='marketing'),
 source text not null check(source in ('double-opt-in','verified-explicit','opt-out')),
 notice_version text not null check(char_length(notice_version) between 1 and 100),
 proof_id text not null check(char_length(proof_id) between 1 and 200),
 explicit boolean not null default false,
 reconsent boolean not null default false,
 recorded_at timestamptz not null default now(),
 expires_at timestamptz,
 check(status<>'allowed' or (explicit and source in ('double-opt-in','verified-explicit') and expires_at is not null and expires_at>recorded_at)),
 check(status='allowed' or not reconsent)
);
create index on public.dalil_communications_drafts(scope_id,owner_id,created_at desc);
create index on public.dalil_communications_draft_recipients(contact_id);
create index on public.dalil_communications_opportunities(scope_id,owner_id,contact_id);
create index on public.dalil_communications_history(draft_id,occurred_at desc);
create index on public.dalil_communications_history(opportunity_id,occurred_at desc);
create index on dalil_communications_internal.consent_events(scope_id,channel,destination_key,recorded_at desc);

alter table public.dalil_communications_pilots enable row level security;
revoke all on table public.dalil_communications_pilots from public,anon,authenticated,service_role;
alter table public.dalil_communications_drafts enable row level security;
revoke all on table public.dalil_communications_drafts from public,anon,authenticated,service_role;
alter table public.dalil_communications_draft_recipients enable row level security;
revoke all on table public.dalil_communications_draft_recipients from public,anon,authenticated,service_role;
alter table public.dalil_communications_opportunities enable row level security;
revoke all on table public.dalil_communications_opportunities from public,anon,authenticated,service_role;
alter table public.dalil_communications_history enable row level security;
revoke all on table public.dalil_communications_history from public,anon,authenticated,service_role;
alter table dalil_communications_internal.consent_events enable row level security;
revoke all on table dalil_communications_internal.consent_events from public,anon,authenticated,service_role;

grant select on public.dalil_communications_pilots to authenticated;
grant select,insert,update on public.dalil_communications_pilots to service_role;
grant select,delete on public.dalil_communications_drafts to authenticated;
grant insert(id,scope_id,title,body,channel,purpose,reminder_date) on public.dalil_communications_drafts to authenticated;
grant update(title,body,reminder_date,reminder_done) on public.dalil_communications_drafts to authenticated;
grant select,insert(draft_id,contact_id) on public.dalil_communications_draft_recipients to authenticated;
grant select,delete on public.dalil_communications_opportunities to authenticated;
grant insert(id,scope_id,contact_id,title,stage,reminder_date) on public.dalil_communications_opportunities to authenticated;
grant update(title,stage,reminder_date,reminder_done) on public.dalil_communications_opportunities to authenticated;
grant select on public.dalil_communications_history to authenticated;
grant usage on schema dalil_communications_internal to service_role;
grant select on dalil_communications_internal.consent_events to service_role;
grant insert(id,scope_id,contact_id,channel,destination_key,status,purpose,source,notice_version,proof_id,explicit,reconsent,expires_at) on dalil_communications_internal.consent_events to service_role;

create policy communications_pilot_read on public.dalil_communications_pilots for select to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_pilots.scope_id));
create policy communications_read on public.dalil_communications_drafts for select to authenticated using (dalil_communications_drafts.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_drafts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled));
create policy communications_insert on public.dalil_communications_drafts for insert to authenticated with check (dalil_communications_drafts.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_drafts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled));
create policy communications_update on public.dalil_communications_drafts for update to authenticated using (dalil_communications_drafts.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_drafts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled)) with check (dalil_communications_drafts.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_drafts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled));
create policy communications_delete on public.dalil_communications_drafts for delete to authenticated using (dalil_communications_drafts.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_drafts.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_drafts.scope_id and p.enabled));
create policy communications_read on public.dalil_communications_opportunities for select to authenticated using (dalil_communications_opportunities.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_opportunities.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_business_connect_contacts k where k.id=dalil_communications_opportunities.contact_id and k.scope_id=dalil_communications_opportunities.scope_id));
create policy communications_insert on public.dalil_communications_opportunities for insert to authenticated with check (dalil_communications_opportunities.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_opportunities.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_business_connect_contacts k where k.id=dalil_communications_opportunities.contact_id and k.scope_id=dalil_communications_opportunities.scope_id));
create policy communications_update on public.dalil_communications_opportunities for update to authenticated using (dalil_communications_opportunities.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_opportunities.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_business_connect_contacts k where k.id=dalil_communications_opportunities.contact_id and k.scope_id=dalil_communications_opportunities.scope_id)) with check (dalil_communications_opportunities.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_opportunities.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_business_connect_contacts k where k.id=dalil_communications_opportunities.contact_id and k.scope_id=dalil_communications_opportunities.scope_id));
create policy communications_delete on public.dalil_communications_opportunities for delete to authenticated using (dalil_communications_opportunities.owner_id=(select auth.uid()) and (select auth.uid()) is not null and coalesce((select auth.jwt()->>'is_anonymous'),'false')='false' and exists (select 1 from public.professional_profile_access a where a.user_id=(select auth.uid()) and a.entreprise_id=dalil_communications_opportunities.scope_id) and exists (select 1 from public.dalil_business_connect_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_communications_pilots p where p.scope_id=dalil_communications_opportunities.scope_id and p.enabled) and exists (select 1 from public.dalil_business_connect_contacts k where k.id=dalil_communications_opportunities.contact_id and k.scope_id=dalil_communications_opportunities.scope_id));
create policy communications_recipient_read on public.dalil_communications_draft_recipients for select to authenticated using (
 exists(select 1 from public.dalil_communications_drafts d join public.dalil_business_connect_contacts k on k.id=dalil_communications_draft_recipients.contact_id and k.scope_id=d.scope_id where d.id=dalil_communications_draft_recipients.draft_id)
);
create policy communications_recipient_insert on public.dalil_communications_draft_recipients for insert to authenticated with check (
 exists(select 1 from public.dalil_communications_drafts d join public.dalil_business_connect_contacts k on k.id=dalil_communications_draft_recipients.contact_id and k.scope_id=d.scope_id where d.id=dalil_communications_draft_recipients.draft_id)
);
create policy communications_history_read on public.dalil_communications_history for select to authenticated using (
 exists(select 1 from public.dalil_communications_drafts d where d.id=dalil_communications_history.draft_id)
 or exists(select 1 from public.dalil_communications_opportunities o where o.id=dalil_communications_history.opportunity_id)
);

-- Invoker trigger: serializes recipient insertion against its parent draft.
-- Prevent direct inserts from bypassing the 50-person cap or individual-request rule.
create function dalil_communications_internal.limit_recipients() returns trigger language plpgsql security invoker set search_path='' as $$
declare v_purpose text; v_count integer; v_scope text;
begin
 select d.purpose,d.scope_id into v_purpose,v_scope from public.dalil_communications_drafts d where d.id=new.draft_id for update;
 if not found or not exists(select 1 from public.dalil_business_connect_contacts k where k.id=new.contact_id and k.scope_id=v_scope) then
  raise exception 'recipient unavailable' using errcode='42501';
 end if;
 select count(*) into v_count from public.dalil_communications_draft_recipients r where r.draft_id=new.draft_id;
 if v_count>=50 or (v_purpose='request' and v_count>=1) then raise exception 'recipient limit' using errcode='23514'; end if;
 return new;
end $$;
create trigger communications_limit_recipients before insert on public.dalil_communications_draft_recipients for each row execute function dalil_communications_internal.limit_recipients();

create function dalil_communications_internal.set_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.revision=old.revision+1; new.updated_at=statement_timestamp();
 if tg_table_name='dalil_communications_opportunities' then
  if new.stage in ('won','lost') and new.reminder_date is not null then new.reminder_done=true; end if;
 end if;
 return new;
end $$;
create trigger communications_revision before update on public.dalil_communications_drafts for each row execute function dalil_communications_internal.set_revision();
create trigger communications_revision before update on public.dalil_communications_opportunities for each row execute function dalil_communications_internal.set_revision();
-- Private, trigger-only definer for server-generated history; no client EXECUTE or INSERT.
-- Verifies actor, immutable owner, and exact table; no dynamic SQL.
create function dalil_communications_internal.record_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid()<>new.owner_id or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception 'actor unavailable' using errcode='42501';
 end if;
 if tg_table_schema<>'public' then raise exception 'invalid source'; end if;
 if tg_table_name='dalil_communications_drafts' then
  insert into public.dalil_communications_history(draft_id,event,revision) values(new.id,case when tg_op='INSERT' then 'draft-created' else 'draft-updated' end,new.revision);
 elsif tg_table_name='dalil_communications_opportunities' then
  insert into public.dalil_communications_history(opportunity_id,event,revision) values(new.id,case when tg_op='INSERT' then 'opportunity-created' else 'opportunity-updated' end,new.revision);
 else raise exception 'invalid source'; end if;
 return new;
end $$;
create trigger communications_history after insert or update on public.dalil_communications_drafts for each row execute function dalil_communications_internal.record_history();
create trigger communications_history after insert or update on public.dalil_communications_opportunities for each row execute function dalil_communications_internal.record_history();
revoke all on function dalil_communications_internal.limit_recipients(),dalil_communications_internal.set_revision(),dalil_communications_internal.record_history() from public,anon,authenticated,service_role;

-- A trusted evidence writer still cannot attach a grant to an unrelated contact.
-- This private trigger runs only on INSERT; contact deletion may null the FK.
create function dalil_communications_internal.validate_consent_scope() returns trigger language plpgsql security definer set search_path='' as $consent$
begin
 if tg_table_schema<>'dalil_communications_internal' or tg_table_name<>'consent_events' or tg_op<>'INSERT' then raise exception 'invalid source'; end if;
 if new.status='allowed' and new.contact_id is null then raise exception 'contact required' using errcode='23514'; end if;
 if new.contact_id is not null and not exists(select 1 from public.dalil_business_connect_contacts k where k.id=new.contact_id and k.scope_id=new.scope_id) then raise exception 'contact scope mismatch' using errcode='23514'; end if;
 return new;
end $consent$;
create trigger communications_consent_scope before insert on dalil_communications_internal.consent_events for each row execute function dalil_communications_internal.validate_consent_scope();
revoke all on function dalil_communications_internal.validate_consent_scope() from public,anon,authenticated,service_role;

-- Atomic group creation. A retried UUID returns the existing identical draft only.
-- No elevated privilege and no arbitrary owner, timestamps, state, or proof arguments.
create function public.dalil_communications_create_draft(p_id uuid,p_scope text,p_title text,p_body text,p_channel text,p_purpose text,p_contact_ids uuid[],p_reminder_date date default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare existing public.dalil_communications_drafts%rowtype; actual uuid[]; wanted uuid[];
begin
 if p_id is null or coalesce(cardinality(p_contact_ids),0) not between 1 and 50
 or array_position(p_contact_ids,null) is not null
 or (p_purpose='request' and cardinality(p_contact_ids)<>1)
 or (select count(distinct x) from unnest(p_contact_ids) x)<>cardinality(p_contact_ids) then
  raise exception 'invalid selection' using errcode='22023';
 end if;
 select array_agg(x order by x) into wanted from unnest(p_contact_ids) x;
 insert into public.dalil_communications_drafts(id,scope_id,title,body,channel,purpose,reminder_date)
 values(p_id,p_scope,p_title,p_body,p_channel,p_purpose,p_reminder_date)
 on conflict(id) do nothing;
 if found then
  insert into public.dalil_communications_draft_recipients(draft_id,contact_id) select p_id,x from unnest(wanted) x;
 else
  select * into existing from public.dalil_communications_drafts where id=p_id;
  select array_agg(contact_id order by contact_id) into actual from public.dalil_communications_draft_recipients where draft_id=p_id;
  if not found or existing.id is null or existing.scope_id is distinct from p_scope or existing.title is distinct from p_title
   or existing.body is distinct from p_body or existing.channel is distinct from p_channel or existing.purpose is distinct from p_purpose
   or existing.reminder_date is distinct from p_reminder_date or actual is distinct from wanted then
    raise exception 'draft conflict' using errcode='22023';
  end if;
 end if;
 return p_id;
end $$;
revoke all on function public.dalil_communications_create_draft(uuid,text,text,text,text,text,uuid[],date) from public,anon,authenticated,service_role;
grant execute on function public.dalil_communications_create_draft(uuid,text,text,text,text,text,uuid[],date) to authenticated;
commit;
