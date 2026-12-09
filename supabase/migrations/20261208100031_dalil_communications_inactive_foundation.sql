begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or to_regnamespace('dalil_communications_internal') is not null or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'dalil_communications_%') or exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where n.nspname='public' and f.proname like 'dalil_communications_%') then raise exception 'Communications foundation target not clean'; end if;
 if to_regclass('public.dalil_business_connect_pilots') is null or to_regclass('public.dalil_business_connect_contacts') is null or to_regclass('public.professional_profile_access') is null then raise exception 'Business Connect dependencies missing'; end if;
end $preflight$;
-- Source: recette-stockage/10-schema-candidat.sql (9e14dcc38c3b16727a99b8d5d543ff06c40d4040)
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

-- Source: recette-liens/10-campaign-links.sql (ddddc3627c1b1c05af2a1a6ed8b345cb107b7839)
create table dalil_communications_internal.campaign_links (
 code text primary key check(code ~ '^[A-Za-z0-9_-]{12}$'),
 scope_id text references public.dalil_communications_pilots(scope_id) on delete set null,
 owner_id uuid references auth.users(id) on delete set null,
 target_id text not null check(target_id ~ '^(showcase|catalogue|(product|service):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'),
 label text not null check(char_length(btrim(label)) between 1 and 80 and char_length(label)<=80),
 redirect_count bigint not null default 0 check(redirect_count between 0 and 1000000000000),
 created_at timestamptz not null default clock_timestamp(), revoked_at timestamptz
);
create index on dalil_communications_internal.campaign_links(owner_id,scope_id,created_at desc);
alter table dalil_communications_internal.campaign_links enable row level security;
revoke all on dalil_communications_internal.campaign_links from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.campaign_links to service_role;
grant insert(code,scope_id,owner_id,target_id,label) on dalil_communications_internal.campaign_links to service_role;
grant update(revoked_at,redirect_count) on dalil_communications_internal.campaign_links to service_role;
create function dalil_communications_internal.prevent_campaign_reactivation() returns trigger language plpgsql security invoker set search_path='' as $f$
begin
 if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then raise exception 'campaign already revoked'; end if;
 return new;
end $f$;
create trigger campaign_no_reactivation before update of revoked_at on dalil_communications_internal.campaign_links for each row execute function dalil_communications_internal.prevent_campaign_reactivation();
create function dalil_communications_internal.campaign_eligible(p_owner uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from public.professional_profile_access a where a.user_id=p_owner and a.entreprise_id=p_scope)
 and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=p_scope and p.enabled)
 and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.enabled);
$f$;
create function dalil_communications_internal.create_campaign_link(p_code text,p_scope text,p_owner uuid,p_target text,p_label text) returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if p_scope is null or p_owner is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:campaign:'||p_scope::text,0));
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 if (select count(*) from dalil_communications_internal.campaign_links where owner_id=p_owner and scope_id=p_scope)>=200
 or (select count(*) from dalil_communications_internal.campaign_links where scope_id=p_scope and revoked_at is null)>=50 then return false; end if;
 insert into dalil_communications_internal.campaign_links(code,scope_id,owner_id,target_id,label) values(p_code,p_scope,p_owner,p_target,p_label) on conflict(code) do nothing;
 return found;
end $f$;
create function dalil_communications_internal.revoke_campaign_link(p_code text,p_scope text,p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 update dalil_communications_internal.campaign_links set revoked_at=coalesce(revoked_at,clock_timestamp()) where code=p_code and owner_id=p_owner and scope_id=p_scope;
 return found;
end $f$;
revoke all on function dalil_communications_internal.prevent_campaign_reactivation(),dalil_communications_internal.campaign_eligible(uuid,text),dalil_communications_internal.create_campaign_link(text,text,uuid,text,text),dalil_communications_internal.revoke_campaign_link(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.prevent_campaign_reactivation(),dalil_communications_internal.campaign_eligible(uuid,text),dalil_communications_internal.create_campaign_link(text,text,uuid,text,text),dalil_communications_internal.revoke_campaign_link(text,text,uuid) to service_role;
-- Private aggregate of generated redirects, without visitor identifiers.
create function dalil_communications_internal.record_campaign_redirect(p_code text,p_scope text,p_owner uuid,p_target text)
returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if p_scope is null or p_owner is null or not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 update dalil_communications_internal.campaign_links set redirect_count=redirect_count+1
 where code=p_code and scope_id=p_scope and owner_id=p_owner and target_id=p_target and revoked_at is null and redirect_count<1000000000000;
 return found;
end $f$;
create function dalil_communications_internal.prevent_counter_rewrite() returns trigger language plpgsql security invoker set search_path='' as $f$
begin
 if old.revoked_at is not null or new.revoked_at is not null or new.redirect_count<>old.redirect_count+1 then raise exception 'invalid redirect counter change'; end if;
 return new;
end $f$;
create trigger campaign_counter_increment_only before update of redirect_count on dalil_communications_internal.campaign_links for each row execute function dalil_communications_internal.prevent_counter_rewrite();
revoke all on function dalil_communications_internal.record_campaign_redirect(text,text,uuid,text),dalil_communications_internal.prevent_counter_rewrite() from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.record_campaign_redirect(text,text,uuid,text),dalil_communications_internal.prevent_counter_rewrite() to service_role;

-- Source: recette-autorisations/10-cycle-consentement.sql (9fa6b18ea864b56da695e935a97972f8a9082863)
alter table dalil_communications_internal.consent_events alter column recorded_at set default clock_timestamp();
create table dalil_communications_internal.consent_challenges (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete restrict,
 contact_id uuid references public.dalil_business_connect_contacts(id) on delete set null,
 channel text not null check(channel in ('email','whatsapp')),
 destination_key text not null check(destination_key ~ '^[0-9a-f]{64}$'),
 notice_version text not null check(char_length(notice_version) between 1 and 100),
 confirm_hash text not null unique check(confirm_hash ~ '^[0-9a-f]{64}$'),
 withdraw_hash text not null unique check(withdraw_hash ~ '^[0-9a-f]{64}$'),
 requested_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default (clock_timestamp()+interval '15 minutes'),
 confirmed_at timestamptz,
 withdrawn_at timestamptz,
 check(confirm_hash<>withdraw_hash),
 check(expires_at>requested_at)
);
create index on dalil_communications_internal.consent_challenges(scope_id,channel,destination_key,requested_at desc);
create index on dalil_communications_internal.consent_challenges(scope_id,requested_at desc);
alter table dalil_communications_internal.consent_challenges enable row level security;
revoke all on table dalil_communications_internal.consent_challenges from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.consent_challenges to service_role;
grant insert(scope_id,contact_id,channel,destination_key,notice_version,confirm_hash,withdraw_hash) on dalil_communications_internal.consent_challenges to service_role;
grant update(confirmed_at,withdrawn_at) on dalil_communications_internal.consent_challenges to service_role;
-- Both functions that grant or withdraw lock the same destination; issuing additionally
-- locks the scope for a bounded daily quota. No client-callable or SECURITY DEFINER RPC.
create function dalil_communications_internal.start_consent_challenge(p_scope text,p_contact uuid,p_channel text,p_key text,p_notice text,p_confirm text,p_withdraw text)
returns boolean language plpgsql security invoker set search_path='' as $flow$
begin
 if p_scope is null or p_contact is null or p_channel is null or p_channel not in ('email','whatsapp')
 or coalesce(p_key,'') !~ '^[0-9a-f]{64}$' or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$'
 or coalesce(p_withdraw,'') !~ '^[0-9a-f]{64}$' or p_confirm=p_withdraw or p_notice is null or char_length(btrim(p_notice)) not between 1 and 100 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:scope:'||p_scope::text,0));
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||p_scope::text||':'||p_channel||':'||p_key,0));
 if not exists(select 1 from public.dalil_business_connect_pilots where scope_id=p_scope and enabled)
 or not exists(select 1 from public.dalil_communications_pilots where scope_id=p_scope and enabled)
 or not exists(select 1 from public.dalil_business_connect_contacts where id=p_contact and scope_id=p_scope) then return false; end if;
 if (select count(*) from dalil_communications_internal.consent_challenges where scope_id=p_scope and requested_at>clock_timestamp()-interval '24 hours')>=100
 or (select count(*) from dalil_communications_internal.consent_challenges where scope_id=p_scope and channel=p_channel and destination_key=p_key and requested_at>clock_timestamp()-interval '24 hours')>=3 then return false; end if;
 insert into dalil_communications_internal.consent_challenges(scope_id,contact_id,channel,destination_key,notice_version,confirm_hash,withdraw_hash)
 values(p_scope,p_contact,p_channel,p_key,p_notice,p_confirm,p_withdraw);
 return true;
end $flow$;
create function dalil_communications_internal.confirm_consent_challenge(p_confirm text,p_current_key text,p_notice text,p_explicit boolean)
returns boolean language plpgsql security invoker set search_path='' as $flow$
declare q dalil_communications_internal.consent_challenges%rowtype; last_denial timestamptz;
begin
 if p_explicit is distinct from true or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$' or coalesce(p_current_key,'') !~ '^[0-9a-f]{64}$' or p_notice is null then return false; end if;
 select * into q from dalil_communications_internal.consent_challenges where confirm_hash=p_confirm;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||q.scope_id::text||':'||q.channel||':'||q.destination_key,0));
 select * into q from dalil_communications_internal.consent_challenges where confirm_hash=p_confirm for update;
 if not found or q.confirmed_at is not null or q.withdrawn_at is not null or q.contact_id is null or q.expires_at<=clock_timestamp()
 or q.notice_version<>p_notice or q.destination_key<>p_current_key then return false; end if;
 if not exists(select 1 from public.dalil_business_connect_pilots where scope_id=q.scope_id and enabled)
 or not exists(select 1 from public.dalil_communications_pilots where scope_id=q.scope_id and enabled)
 or not exists(select 1 from public.dalil_business_connect_contacts where id=q.contact_id and scope_id=q.scope_id) then return false; end if;
 select max(recorded_at) into last_denial from dalil_communications_internal.consent_events where scope_id=q.scope_id and channel=q.channel and destination_key=q.destination_key and status in ('refused','revoked');
 if last_denial is not null and last_denial>=q.requested_at then return false; end if;
 insert into dalil_communications_internal.consent_events(scope_id,contact_id,channel,destination_key,status,source,notice_version,proof_id,explicit,reconsent,expires_at)
 values(q.scope_id,q.contact_id,q.channel,q.destination_key,'allowed','double-opt-in',q.notice_version,q.id::text||':confirm',true,last_denial is not null,clock_timestamp()+interval '180 days');
 update dalil_communications_internal.consent_challenges set confirmed_at=clock_timestamp() where id=q.id;
 return true;
end $flow$;
create function dalil_communications_internal.withdraw_consent_challenge(p_withdraw text)
returns boolean language plpgsql security invoker set search_path='' as $flow$
declare q dalil_communications_internal.consent_challenges%rowtype;
begin
 if coalesce(p_withdraw,'') !~ '^[0-9a-f]{64}$' then return false; end if;
 select * into q from dalil_communications_internal.consent_challenges where withdraw_hash=p_withdraw;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||q.scope_id::text||':'||q.channel||':'||q.destination_key,0));
 select * into q from dalil_communications_internal.consent_challenges where withdraw_hash=p_withdraw for update;
 if not found then return false; end if;
 -- A previously used withdrawal link remains effective if a later grant exists.
 if q.withdrawn_at is not null and not exists(select 1 from dalil_communications_internal.consent_events
  where scope_id=q.scope_id and channel=q.channel and destination_key=q.destination_key and status='allowed' and recorded_at>q.withdrawn_at) then return true; end if;
 -- Refusal must work even when paused, after confirmation expiry or after contact deletion.
 insert into dalil_communications_internal.consent_events(scope_id,contact_id,channel,destination_key,status,source,notice_version,proof_id,explicit,reconsent)
 values(q.scope_id,case when exists(select 1 from public.dalil_business_connect_contacts where id=q.contact_id and scope_id=q.scope_id) then q.contact_id else null end,q.channel,q.destination_key,'revoked','opt-out',q.notice_version,q.id::text||':withdraw',true,false);
 update dalil_communications_internal.consent_challenges set withdrawn_at=clock_timestamp() where id=q.id;
 return true;
end $flow$;
revoke all on function dalil_communications_internal.start_consent_challenge(text,uuid,text,text,text,text,text),dalil_communications_internal.confirm_consent_challenge(text,text,text,boolean),dalil_communications_internal.withdraw_consent_challenge(text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.start_consent_challenge(text,uuid,text,text,text,text,text),dalil_communications_internal.confirm_consent_challenge(text,text,text,boolean),dalil_communications_internal.withdraw_consent_challenge(text) to service_role;

-- Source: recette-autorisations/50-request-limits.sql (9f793bbdf64852c047fd82ed09f228ddf26b75ea)
create table dalil_communications_internal.request_limits(
 bucket text primary key check(bucket in ('public-links','professional','recipient-consent')),
 window_start timestamptz not null,
 used integer not null check(used between 1 and 120 and (bucket<>'professional' or used<=60))
);
alter table dalil_communications_internal.request_limits enable row level security;
revoke all on dalil_communications_internal.request_limits from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.request_limits to service_role;
grant insert(bucket,window_start,used),update(window_start,used) on dalil_communications_internal.request_limits to service_role;
create function dalil_communications_internal.take_request_slot(p_bucket text) returns boolean
language plpgsql volatile security invoker set search_path='' as $f$
declare v_window timestamptz:=date_trunc('minute',statement_timestamp()); v_limit integer;
begin
 if p_bucket in ('public-links','recipient-consent') then v_limit:=120;
 elsif p_bucket='professional' then v_limit:=60;
 else return false;end if;
 insert into dalil_communications_internal.request_limits as existing(bucket,window_start,used)
 values(p_bucket,v_window,1)
 on conflict(bucket) do update set window_start=excluded.window_start,
 used=case when existing.window_start<excluded.window_start then 1 else existing.used+1 end
 where existing.window_start<excluded.window_start
 or (existing.window_start=excluded.window_start and existing.used<v_limit);
 return found;
end $f$;
revoke all on function dalil_communications_internal.take_request_slot(text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.take_request_slot(text) to service_role;
-- Hard release interlock: no enabled pilot until a distinct reviewed activation migration.
alter table public.dalil_communications_pilots add constraint communications_release_hold check (not enabled);
do $postflight$ begin
 if exists(select 1 from public.dalil_communications_pilots) then raise exception 'Unexpected pilot rows'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and ((n.nspname='public' and c.relname like 'dalil_communications_%') or n.nspname='dalil_communications_internal') and not c.relrowsecurity) then raise exception 'Missing RLS'; end if;
 if has_schema_privilege('anon','dalil_communications_internal','USAGE') or has_schema_privilege('authenticated','dalil_communications_internal','USAGE') or exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where ((n.nspname='public' and f.proname like 'dalil_communications_%') or n.nspname='dalil_communications_internal') and has_function_privilege('anon',f.oid,'EXECUTE')) then raise exception 'Unexpected client privilege'; end if;
end $postflight$;
commit;