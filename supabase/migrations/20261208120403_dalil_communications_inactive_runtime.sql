begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if current_database()<>'postgres' or not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))') or exists(select 1 from public.dalil_communications_pilots) then raise exception 'Communications release hold missing or pilot data present';end if;
 if exists(select 1 from pg_roles where rolname in ('dalil_hosted_reminder_registrar','dalil_reminder_registrar')) or to_regclass('dalil_communications_internal.reminder_optins') is not null or to_regclass('dalil_communications_internal.registration_proofs') is not null or exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where n.nspname='public' and f.proname like 'dalil_communications_worker_%') then raise exception 'Runtime target not clean';end if;
 if not has_schema_privilege('service_role','auth','USAGE') or has_table_privilege('service_role','auth.sessions','SELECT') or not (select bool_and(has_column_privilege(current_user,'auth.sessions',x,'SELECT WITH GRANT OPTION')) from unnest(array['id','user_id','not_after']) x) then raise exception 'Managed Auth grants unexpected';end if;
end $preflight$;
-- Source: recette-rappels/10-daily-reminders.sql (2fad906dabfa26ff78f4d83bb58499ea160776be)
create table dalil_communications_internal.reminder_optins(
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 device_id uuid not null,
 session_id uuid not null,
 enabled boolean not null default false,
 consented_at timestamptz not null default clock_timestamp(),
 primary key(scope_id,owner_id,device_id),
 unique(device_id)
);
create table dalil_communications_internal.reminder_daily_claims(
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 device_id uuid not null,
 market_day date not null,
 state text not null default 'claimed' check(state in ('claimed','dispatching','accepted','failed','unknown','gone','rate_limited','skipped')),
 claimed_at timestamptz not null default clock_timestamp(),
 unique(scope_id,owner_id,device_id,market_day)
);
alter table dalil_communications_internal.reminder_optins enable row level security;
alter table dalil_communications_internal.reminder_daily_claims enable row level security;
revoke all on dalil_communications_internal.reminder_optins,dalil_communications_internal.reminder_daily_claims from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.reminder_optins,dalil_communications_internal.reminder_daily_claims to service_role;
grant insert(scope_id,owner_id,device_id,market_day),update(state) on dalil_communications_internal.reminder_daily_claims to service_role;
-- Only a future verified registration gateway may write opt-ins. Fixture administration sets them for tests.
-- Hosted: existing auth USAGE verified; no grant on managed schema.
grant select(id,user_id,not_after) on auth.sessions to service_role;
grant select(id,scope_id,owner_id,reminder_date,reminder_done) on public.dalil_communications_drafts to service_role;
grant select(draft_id,contact_id) on public.dalil_communications_draft_recipients to service_role;
grant select(id,scope_id,owner_id,contact_id,stage,reminder_date,reminder_done) on public.dalil_communications_opportunities to service_role;
-- Hosted: existing read permission verified; no duplicate grant.

create function dalil_communications_internal.reminder_market_day() returns date language sql stable security invoker set search_path='' as $f$
 select (statement_timestamp() at time zone 'Africa/Tunis')::date
$f$;
create function dalil_communications_internal.reminder_due_count(p_scope text,p_owner uuid) returns integer
language sql stable security invoker set search_path='' as $f$
 select case when dalil_communications_internal.campaign_eligible(p_owner,p_scope) then
 (select count(*) from public.dalil_communications_drafts d
  where d.scope_id=p_scope and d.owner_id=p_owner and not d.reminder_done and d.reminder_date<=dalil_communications_internal.reminder_market_day()
  and exists(select 1 from public.dalil_communications_draft_recipients r join public.dalil_business_connect_contacts c on c.id=r.contact_id and c.scope_id=p_scope where r.draft_id=d.id)
  and not exists(select 1 from public.dalil_communications_draft_recipients r join public.dalil_business_connect_contacts c on c.id=r.contact_id where r.draft_id=d.id and c.scope_id<>p_scope))
 +
 (select count(*) from public.dalil_communications_opportunities o join public.dalil_business_connect_contacts c on c.id=o.contact_id and c.scope_id=p_scope
  where o.scope_id=p_scope and o.owner_id=p_owner and o.stage not in ('won','lost') and not o.reminder_done and o.reminder_date<=dalil_communications_internal.reminder_market_day())
 +
 (select count(*) from public.dalil_business_connect_contacts c where c.scope_id=p_scope and c.follow_up<=dalil_communications_internal.reminder_market_day())
 else 0 end::integer
$f$;
create function dalil_communications_internal.reminder_device_allowed(p_scope text,p_owner uuid,p_device uuid) returns boolean
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.campaign_eligible(p_owner,p_scope) and exists(
  select 1 from dalil_communications_internal.reminder_optins o join auth.sessions a on a.id=o.session_id and a.user_id=o.owner_id
  where o.scope_id=p_scope and o.owner_id=p_owner and o.device_id=p_device and o.enabled
  and o.consented_at<=statement_timestamp() and (a.not_after is null or a.not_after>statement_timestamp()))
$f$;
create function dalil_communications_internal.claim_daily_reminder(p_scope text,p_owner uuid,p_device uuid) returns uuid
language plpgsql security invoker set search_path='' as $f$
declare v_id uuid;
begin
 if not dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,p_device)
 or dalil_communications_internal.reminder_due_count(p_scope,p_owner)<=0 then return null; end if;
 insert into dalil_communications_internal.reminder_daily_claims(scope_id,owner_id,device_id,market_day)
 values(p_scope,p_owner,p_device,dalil_communications_internal.reminder_market_day())
 on conflict(scope_id,owner_id,device_id,market_day) do nothing returning id into v_id;
 return v_id;
end $f$;
create function dalil_communications_internal.prepare_daily_reminder(p_id uuid) returns integer
language sql stable security invoker set search_path='' as $f$
 select coalesce((select dalil_communications_internal.reminder_due_count(q.scope_id,q.owner_id)
  from dalil_communications_internal.reminder_daily_claims q where q.id=p_id and q.state='claimed'
  and q.market_day=dalil_communications_internal.reminder_market_day() and q.claimed_at>statement_timestamp()-interval '5 minutes'
  and dalil_communications_internal.reminder_device_allowed(q.scope_id,q.owner_id,q.device_id)),0)
$f$;
create function dalil_communications_internal.ack_daily_reminder(p_id uuid,p_state text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 if p_state is null or p_state not in ('accepted','failed','unknown','gone','rate_limited','skipped') then return false; end if;
 update dalil_communications_internal.reminder_daily_claims set state=p_state where id=p_id and (state='dispatching' or (state='claimed' and p_state in ('unknown','skipped','failed')));
 return found;
end $f$;
revoke all on function dalil_communications_internal.reminder_market_day(),dalil_communications_internal.reminder_due_count(text,uuid),dalil_communications_internal.reminder_device_allowed(text,uuid,uuid),dalil_communications_internal.claim_daily_reminder(text,uuid,uuid),dalil_communications_internal.prepare_daily_reminder(uuid),dalil_communications_internal.ack_daily_reminder(uuid,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.reminder_market_day(),dalil_communications_internal.reminder_due_count(text,uuid),dalil_communications_internal.reminder_device_allowed(text,uuid,uuid),dalil_communications_internal.claim_daily_reminder(text,uuid,uuid),dalil_communications_internal.prepare_daily_reminder(uuid),dalil_communications_internal.ack_daily_reminder(uuid,text) to service_role;
-- Atomically reserve a single delivery attempt, using the current session/device binding.
-- The worker resolves the existing private registration before this transition.
create function dalil_communications_internal.begin_daily_reminder_delivery(p_id uuid,p_scope text,p_owner uuid,p_device uuid,p_session uuid) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 update dalil_communications_internal.reminder_daily_claims q set state='dispatching'
 where q.id=p_id and q.scope_id=p_scope and q.owner_id=p_owner and q.device_id=p_device
 and q.state='claimed' and q.market_day=dalil_communications_internal.reminder_market_day()
 and q.claimed_at>statement_timestamp()-interval '5 minutes'
 and dalil_communications_internal.reminder_device_allowed(q.scope_id,q.owner_id,q.device_id)
 and exists(select 1 from dalil_communications_internal.reminder_optins o where o.scope_id=q.scope_id and o.owner_id=q.owner_id and o.device_id=q.device_id and o.session_id=p_session and o.enabled)
 and dalil_communications_internal.reminder_due_count(q.scope_id,q.owner_id)>0;
 return found;
end $f$;
revoke all on function dalil_communications_internal.begin_daily_reminder_delivery(uuid,text,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.begin_daily_reminder_delivery(uuid,text,uuid,uuid,uuid) to service_role;

-- Source: recette-rappels/35-hosted-device-optin.sql (af8dd6abe6de40bb5ecf28a4e2da0964eb5452e8)
create role dalil_hosted_reminder_registrar nologin noinherit nobypassrls;
grant usage on schema dalil_communications_internal to dalil_hosted_reminder_registrar;
alter table dalil_communications_internal.reminder_optins add column if not exists registration_hash text check(registration_hash ~ '^[a-f0-9]{64}$');
alter table dalil_communications_internal.reminder_optins add column if not exists notice_version text check(notice_version='communications-reminders-v1');
alter table dalil_communications_internal.reminder_optins add column registration_proof_id uuid;

create table dalil_communications_internal.registration_proofs (
 device_id uuid primary key,
 proof_id uuid not null unique default gen_random_uuid(),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 registration_hash text not null check(registration_hash ~ '^[a-f0-9]{64}$'),
 enabled boolean not null,
 issued_at timestamptz not null,
 expires_at timestamptz not null check(expires_at=issued_at+interval '30 seconds')
);
create table dalil_communications_internal.registration_confirmations (
 device_id uuid primary key references dalil_communications_internal.reminder_optins(device_id) on delete cascade,
 proof_id uuid not null unique,
 confirmed_at timestamptz not null default clock_timestamp()
);
alter table dalil_communications_internal.registration_proofs enable row level security;
alter table dalil_communications_internal.registration_confirmations enable row level security;
revoke all on dalil_communications_internal.registration_proofs,dalil_communications_internal.registration_confirmations from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant select on dalil_communications_internal.registration_proofs to service_role,dalil_hosted_reminder_registrar;
grant insert(device_id,proof_id,scope_id,owner_id,session_id,registration_hash,enabled,issued_at,expires_at),update(proof_id,scope_id,owner_id,session_id,registration_hash,enabled,issued_at,expires_at) on dalil_communications_internal.registration_proofs to service_role;
grant delete on dalil_communications_internal.registration_proofs to dalil_hosted_reminder_registrar;
create policy hosted_proof_read on dalil_communications_internal.registration_proofs for select to dalil_hosted_reminder_registrar using (expires_at>clock_timestamp());
create policy hosted_proof_consume on dalil_communications_internal.registration_proofs for delete to dalil_hosted_reminder_registrar using (expires_at>clock_timestamp());
grant select,insert(device_id,proof_id),update(proof_id,confirmed_at) on dalil_communications_internal.registration_confirmations to service_role;
grant select on dalil_communications_internal.reminder_optins to dalil_hosted_reminder_registrar;
grant insert(scope_id,owner_id,device_id,session_id,enabled,registration_hash,notice_version,registration_proof_id),update(session_id,enabled,registration_hash,notice_version,registration_proof_id) on dalil_communications_internal.reminder_optins to dalil_hosted_reminder_registrar;
create policy hosted_optin_read on dalil_communications_internal.reminder_optins for select to dalil_hosted_reminder_registrar using(true);
create policy hosted_optin_insert on dalil_communications_internal.reminder_optins for insert to dalil_hosted_reminder_registrar with check(registration_proof_id is not null);
create policy hosted_optin_update on dalil_communications_internal.reminder_optins for update to dalil_hosted_reminder_registrar using(true) with check(registration_proof_id is not null);

create or replace function dalil_communications_internal.reminder_registration_hash(p_endpoint text,p_key text,p_auth text) returns text
language sql immutable strict security invoker set search_path='' as $f$
 select encode(sha256(convert_to(jsonb_build_array(p_endpoint,p_key,p_auth)::text,'UTF8')),'hex')
$f$;
revoke all on function dalil_communications_internal.reminder_registration_hash(text,text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function dalil_communications_internal.reminder_registration_hash(text,text,text) to service_role;

-- Only the trusted session-checking server may issue a short-lived, exact device proof.
-- One outstanding proof per device. No raw endpoint, key, credential or token is stored.
create function dalil_communications_internal.issue_reminder_registration_proof(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_notice text) returns uuid
language plpgsql security invoker set search_path='' as $f$
declare v_device uuid; v_proof uuid:=gen_random_uuid(); v_now timestamptz;
begin
 if p_enabled is null or p_notice is distinct from 'communications-reminders-v1'
 or p_endpoint is null or length(p_endpoint)>=1600 or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|webpush\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)/[^[:space:]#]+$'
 or coalesce(p_key,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth,'') !~ '^[A-Za-z0-9_-]{22}$' then return null;end if;
 select d.id into v_device from business_agenda_private.agenda_push_devices d where d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth;
 if v_device is null then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('communications-reminder-device:'||v_device::text,0));
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope)
 or not exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>clock_timestamp()))
 or not exists(select 1 from business_agenda_private.agenda_push_devices d where d.id=v_device and d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth) then return null;end if;
 v_now:=clock_timestamp();
 insert into dalil_communications_internal.registration_proofs(device_id,proof_id,scope_id,owner_id,session_id,registration_hash,enabled,issued_at,expires_at)
 values(v_device,v_proof,p_scope,p_owner,p_session,dalil_communications_internal.reminder_registration_hash(p_endpoint,p_key,p_auth),p_enabled,v_now,v_now+interval '30 seconds')
 on conflict(device_id) do update set proof_id=excluded.proof_id,scope_id=excluded.scope_id,owner_id=excluded.owner_id,session_id=excluded.session_id,registration_hash=excluded.registration_hash,enabled=excluded.enabled,issued_at=excluded.issued_at,expires_at=excluded.expires_at;
 return v_proof;
end $f$;

-- Enforce consumption on EVERY registrar write, including a direct table write.
-- The registrar cannot manufacture a proof or change its contents. Admin-only fixture writes
-- do not grant eligibility: they lack the separate matching server confirmation.
create function dalil_communications_internal.consume_registration_guard() returns trigger
language plpgsql security invoker set search_path='' as $f$
declare v_issued timestamptz;
begin
 if current_user='postgres' then return new;end if;
 if current_user<>'dalil_hosted_reminder_registrar' then raise exception 'registration writer denied' using errcode='42501';end if;
 if tg_op='UPDATE' and (new.device_id is distinct from old.device_id or new.scope_id is distinct from old.scope_id or new.owner_id is distinct from old.owner_id) then raise exception 'registration binding changed' using errcode='42501';end if;
 if new.notice_version is distinct from 'communications-reminders-v1' then raise exception 'registration notice invalid' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('communications-reminder-device:'||new.device_id::text,0));
 delete from dalil_communications_internal.registration_proofs q where q.device_id=new.device_id and q.proof_id=new.registration_proof_id
 and q.scope_id=new.scope_id and q.owner_id=new.owner_id and q.session_id=new.session_id and q.registration_hash=new.registration_hash and q.enabled=new.enabled
 and q.expires_at>clock_timestamp() returning q.issued_at into v_issued;
 if not found then raise exception 'registration proof missing or expired' using errcode='42501';end if;
 if tg_op='UPDATE' and v_issued<=old.consented_at then raise exception 'registration proof superseded' using errcode='42501';end if;
 new.consented_at:=v_issued;return new;
end $f$;
create trigger hosted_registration_guard before insert or update on dalil_communications_internal.reminder_optins for each row execute function dalil_communications_internal.consume_registration_guard();

create function dalil_communications_internal.consume_reminder_registration_proof(p_scope text,p_proof uuid) returns boolean
language plpgsql security invoker set search_path='' as $f$
declare q dalil_communications_internal.registration_proofs%rowtype;
begin
 select * into q from dalil_communications_internal.registration_proofs where proof_id=p_proof and scope_id=p_scope;
 if not found then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('communications-reminder-device:'||q.device_id::text,0));
 select * into q from dalil_communications_internal.registration_proofs where proof_id=p_proof and scope_id=p_scope and expires_at>clock_timestamp();
 if not found then return false;end if;
 update dalil_communications_internal.reminder_optins o set session_id=q.session_id,enabled=q.enabled,registration_hash=q.registration_hash,notice_version='communications-reminders-v1',registration_proof_id=q.proof_id
 where o.device_id=q.device_id and o.scope_id=q.scope_id and o.owner_id=q.owner_id and o.consented_at<q.issued_at;
 if found then return true;end if;
 if exists(select 1 from dalil_communications_internal.reminder_optins o where o.device_id=q.device_id) then return false;end if;
 insert into dalil_communications_internal.reminder_optins(scope_id,owner_id,device_id,session_id,enabled,registration_hash,notice_version,registration_proof_id)
 values(q.scope_id,q.owner_id,q.device_id,q.session_id,q.enabled,q.registration_hash,'communications-reminders-v1',q.proof_id);
 return true;
end $f$;

-- Consent is ineligible between the registrar write and this second live validation.
-- Revocation, lost rights, expiry or key rotation in the intervening window fails closed.
create function dalil_communications_internal.confirm_reminder_registration(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_proof uuid) returns boolean
language plpgsql security invoker set search_path='' as $f$
declare v_device uuid;
begin
 select d.id into v_device from business_agenda_private.agenda_push_devices d where d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth;
 if v_device is null or p_enabled is null or p_proof is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('communications-reminder-device:'||v_device::text,0));
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope)
 or not exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>clock_timestamp()))
 or not exists(select 1 from business_agenda_private.agenda_push_devices d join dalil_communications_internal.reminder_optins o on o.device_id=d.id and o.scope_id=d.entreprise_id and o.owner_id=d.user_id
 where d.id=v_device and d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth
 and o.session_id=p_session and o.enabled=p_enabled and o.registration_proof_id=p_proof and o.notice_version='communications-reminders-v1'
 and o.registration_hash=dalil_communications_internal.reminder_registration_hash(p_endpoint,p_key,p_auth) and o.consented_at>clock_timestamp()-interval '30 seconds') then return false;end if;
 insert into dalil_communications_internal.registration_confirmations(device_id,proof_id) values(v_device,p_proof)
 on conflict(device_id) do update set proof_id=excluded.proof_id,confirmed_at=clock_timestamp();
 return true;
end $f$;

create or replace function dalil_communications_internal.reminder_device_allowed(p_scope text,p_owner uuid,p_device uuid) returns boolean
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.campaign_eligible(p_owner,p_scope) and exists(
 select 1 from dalil_communications_internal.reminder_optins o join auth.sessions u on u.id=o.session_id and u.user_id=o.owner_id
 join business_agenda_private.agenda_push_devices d on d.id=o.device_id and d.entreprise_id=o.scope_id and d.user_id=o.owner_id
 join dalil_communications_internal.registration_confirmations c on c.device_id=o.device_id and c.proof_id=o.registration_proof_id
 where o.scope_id=p_scope and o.owner_id=p_owner and o.device_id=p_device and o.enabled
 and o.notice_version='communications-reminders-v1' and o.registration_hash=dalil_communications_internal.reminder_registration_hash(d.endpoint,d.p256dh,d.auth)
 and o.consented_at<=statement_timestamp() and (u.not_after is null or u.not_after>statement_timestamp()))
$f$;
create function dalil_communications_internal.hosted_reminder_optin_status(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from business_agenda_private.agenda_push_devices d join dalil_communications_internal.reminder_optins o on o.device_id=d.id
 where d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth
 and o.session_id=p_session and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,d.id))
$f$;
create or replace function dalil_communications_internal.read_reminder_device(p_scope text,p_owner uuid,p_device uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','scopeId',d.entreprise_id,'ownerId',d.user_id,'deviceId',d.id,'sessionId',o.session_id,'active',true,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)
 from business_agenda_private.agenda_push_devices d join dalil_communications_internal.reminder_optins o on o.device_id=d.id
 where d.id=p_device and o.session_id=p_session and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,p_device)
$f$;

revoke all on function dalil_communications_internal.issue_reminder_registration_proof(text,uuid,uuid,text,text,text,boolean,text),dalil_communications_internal.consume_registration_guard(),dalil_communications_internal.consume_reminder_registration_proof(text,uuid),dalil_communications_internal.confirm_reminder_registration(text,uuid,uuid,text,text,text,boolean,uuid),dalil_communications_internal.hosted_reminder_optin_status(text,uuid,uuid,text,text,text),dalil_communications_internal.read_reminder_device(text,uuid,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function dalil_communications_internal.issue_reminder_registration_proof(text,uuid,uuid,text,text,text,boolean,text),dalil_communications_internal.confirm_reminder_registration(text,uuid,uuid,text,text,text,boolean,uuid),dalil_communications_internal.hosted_reminder_optin_status(text,uuid,uuid,text,text,text),dalil_communications_internal.read_reminder_device(text,uuid,uuid,uuid) to service_role;
grant execute on function dalil_communications_internal.consume_reminder_registration_proof(text,uuid) to dalil_hosted_reminder_registrar;

-- Source: recette-resultats/10-boutique-results.sql (dc4261f1f91fe78ca83a2136ed75528a7f84918e)
create function dalil_communications_internal.read_boutique_results(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when dalil_communications_internal.campaign_eligible(p_owner,p_scope)
 and exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>statement_timestamp()))
 then (select jsonb_build_object(
   'quotes',count(*) filter(where kind='quote'),
   'orders',count(*) filter(where kind='order'),
   'completedOrders',count(*) filter(where kind='order' and status='completed'))
 from public.dalil_boutique_customer_orders
 where entreprise_id=p_scope and created_at>=statement_timestamp()-interval '30 days' and created_at<=statement_timestamp()
 and merchant_removed_at is null and deleted_at is null) else null end
$f$;
revoke all on function dalil_communications_internal.read_boutique_results(text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.read_boutique_results(text,uuid,uuid) to service_role;

-- Source: recette-liens/30-publication-reader.sql (9a3b2a92486440687a452df365cdda040acce099)
-- Proposed, NOT applied in production. Read only the single scope_id column; do not grant EXECUTE on the existing private service reader or change its ACL.
grant select(scope_id) on business_services_private.dalil_pilot_allowlist to service_role;
create function dalil_communications_internal.read_campaign_publication(p_scope text,p_owner uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $f$
declare v_identifier text;v_products jsonb;v_services jsonb;
begin
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return null; end if;
 select case when btrim(b.slug_court) ~* '^[a-z0-9-]+$' then btrim(b.slug_court)
             when btrim(b.slug) ~* '^[a-z0-9-]+$' then btrim(b.slug)
             else btrim(b.id) end
 into v_identifier from public.entreprise b where b.id=p_scope and b.approved is true
 and b.statut_publication='Publié' and b.statut_validation='publie' and b.cv_business_status='published';
 if v_identifier is null or v_identifier !~* '^[a-z0-9][a-z0-9-]{0,159}$' then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'currency',p.currency,'approvedAt',p.approved_at) order by p."position",p.id),'[]'::jsonb)
 into v_products from (select id,title,currency,approved_at,mode,price,image_url,"position" from public.dalil_boutique_products
 where entreprise_id=p_scope and catalogue_kind='product' and status='approved' and approved_at<=statement_timestamp()
 order by "position",id limit 100) p
 where char_length(btrim(p.title)) between 1 and 200 and char_length(p.title)<=200 and p.currency='TND'
 and p.image_url like 'https://%' and (p.mode='quote' or (p.mode='order' and p.price>0 and p.price::text not in ('NaN','Infinity','-Infinity')));
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'currency',p.currency,'approvedAt',p.approved_at) order by p."position",p.id),'[]'::jsonb)
 into v_services from (
 select p.id,p.title,p.currency,p.approved_at,p.mode,p.price,p.image_url,p."position"
 from public.dalil_boutique_products p join public.entreprise b on b.id=p.entreprise_id
 join business_services_private.dalil_pilot_allowlist a on a.scope_id=b.id
 where p.entreprise_id=p_scope and p.catalogue_kind='service' and p.status='approved' and p.approved_at<=statement_timestamp()
 and b.approved is true and b.statut_publication='Publié' and b.statut_validation='publie'
 and b.business_services_available is true and b.business_services_enabled is true
 order by p."position",p.id limit 100) p
 where char_length(btrim(p.title)) between 1 and 200 and char_length(p.title)<=200 and p.currency='TND'
 and (p.image_url is null or p.image_url like 'https://%') and p.approved_at<=statement_timestamp()
 and (p.mode='quote' or (p.mode='order' and p.price>0 and p.price::text not in ('NaN','Infinity','-Infinity')));
 return jsonb_build_object('eligible',true,'profile',jsonb_build_object('brand','Dalil Tounes','scopeId',p_scope::text,'identifier',v_identifier,'published',true),'catalogue',jsonb_build_object('products',v_products,'services',v_services));
end $f$;

-- Recheck the same public snapshot immediately before incrementing. Never accept a browser snapshot.
create function dalil_communications_internal.record_published_campaign_redirect(p_code text,p_scope text,p_owner uuid,p_target text,p_snapshot jsonb) returns boolean
language plpgsql security invoker set search_path='' as $f$
declare v_current jsonb;
begin
 v_current:=dalil_communications_internal.read_campaign_publication(p_scope,p_owner);
 if v_current is null or p_snapshot is null or v_current is distinct from p_snapshot then return false; end if;
 if not coalesce(p_target='showcase'
  or (p_target='catalogue' and jsonb_array_length(v_current->'catalogue'->'products')>0)
  or exists(select 1 from jsonb_array_elements(v_current->'catalogue'->'products') x where 'product:'||(x->>'id')=p_target)
  or exists(select 1 from jsonb_array_elements(v_current->'catalogue'->'services') x where 'service:'||(x->>'id')=p_target),false) then return false; end if;
 return dalil_communications_internal.record_campaign_redirect(p_code,p_scope,p_owner,p_target);
end $f$;
revoke all on function dalil_communications_internal.read_campaign_publication(text,uuid),dalil_communications_internal.record_published_campaign_redirect(text,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.read_campaign_publication(text,uuid),dalil_communications_internal.record_published_campaign_redirect(text,text,uuid,text,jsonb) to service_role;

-- Source: recette-autorisations/60-pilot-runtime.sql (744dd871eab5fe23937328ec52a3d09cda34d4c3)
create function dalil_communications_internal.pilot_session_active(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.campaign_eligible(p_owner,p_scope) and exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>statement_timestamp()))
$f$;
create function dalil_communications_internal.pilot_campaign_find(p_scope text,p_code text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','code',c.code,'scopeId',c.scope_id::text,'ownerId',c.owner_id,'targetId',c.target_id,'label',c.label,'active',c.revoked_at is null,'redirectCount',c.redirect_count)
 from dalil_communications_internal.campaign_links c where c.scope_id=p_scope and c.code=p_code
$f$;
create function dalil_communications_internal.pilot_campaign_list(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then
 (select coalesce(jsonb_agg(dalil_communications_internal.pilot_campaign_find(p_scope,c.code) order by c.created_at desc,c.code),'[]'::jsonb) from dalil_communications_internal.campaign_links c where c.scope_id=p_scope and c.owner_id=p_owner) else null end
$f$;
create function dalil_communications_internal.pilot_campaign_change(p_scope text,p_owner uuid,p_session uuid,p_operation text,p_code text,p_target text,p_label text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 if not dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then return false;end if;
 if p_operation='create' then return dalil_communications_internal.create_campaign_link(p_code,p_scope,p_owner,p_target,p_label);
 elsif p_operation='revoke' then return dalil_communications_internal.revoke_campaign_link(p_code,p_scope,p_owner);end if;
 return false;
end $f$;
-- Only the configured scope is enumerated. No endpoint, credentials, contacts or content in the batch.
create function dalil_communications_internal.pilot_due_reminders(p_scope text,p_limit integer) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select coalesce(jsonb_agg(jsonb_build_object('brand','Dalil Tounes','scopeId',q.scope_id::text,'ownerId',q.owner_id,'deviceId',q.device_id,'sessionId',q.session_id) order by q.consented_at,q.device_id),'[]'::jsonb)
 from (select o.scope_id,o.owner_id,o.device_id,o.session_id,o.consented_at
 from dalil_communications_internal.reminder_optins o where o.scope_id=p_scope and o.enabled and p_limit between 1 and 5
 and dalil_communications_internal.reminder_device_allowed(o.scope_id,o.owner_id,o.device_id)
 and dalil_communications_internal.reminder_due_count(o.scope_id,o.owner_id)>0
 and not exists(select 1 from dalil_communications_internal.reminder_daily_claims c where c.scope_id=o.scope_id and c.owner_id=o.owner_id and c.device_id=o.device_id and c.market_day=dalil_communications_internal.reminder_market_day())
 order by o.consented_at,o.device_id limit greatest(0,least(coalesce(p_limit,0),5))) q
$f$;
-- Reserve a single attempt against the exact subscription read by the worker.
create function dalil_communications_internal.pilot_begin_reminder(p_id uuid,p_scope text,p_owner uuid,p_device uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 update dalil_communications_internal.reminder_daily_claims c set state='dispatching'
 where c.id=p_id and c.scope_id=p_scope and c.owner_id=p_owner and c.device_id=p_device and c.state='claimed'
 and c.market_day=dalil_communications_internal.reminder_market_day() and c.claimed_at>statement_timestamp()-interval '5 minutes'
 and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,p_device)
 and dalil_communications_internal.reminder_due_count(p_scope,p_owner)>0
 and exists(select 1 from dalil_communications_internal.reminder_optins o join business_agenda_private.agenda_push_devices d on d.id=o.device_id and d.entreprise_id=o.scope_id and d.user_id=o.owner_id
 where o.scope_id=p_scope and o.owner_id=p_owner and o.device_id=p_device and o.session_id=p_session and o.enabled
 and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth
 and o.registration_hash=dalil_communications_internal.reminder_registration_hash(p_endpoint,p_key,p_auth));
 return found;
end $f$;
revoke all on function dalil_communications_internal.pilot_session_active(text,uuid,uuid),dalil_communications_internal.pilot_campaign_find(text,text),dalil_communications_internal.pilot_campaign_list(text,uuid,uuid),dalil_communications_internal.pilot_campaign_change(text,uuid,uuid,text,text,text,text),dalil_communications_internal.pilot_due_reminders(text,integer),dalil_communications_internal.pilot_begin_reminder(uuid,text,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.pilot_session_active(text,uuid,uuid),dalil_communications_internal.pilot_campaign_find(text,text),dalil_communications_internal.pilot_campaign_list(text,uuid,uuid),dalil_communications_internal.pilot_campaign_change(text,uuid,uuid,text,text,text,text),dalil_communications_internal.pilot_due_reminders(text,integer),dalil_communications_internal.pilot_begin_reminder(uuid,text,uuid,uuid,uuid,text,text,text) to service_role;

-- Source: recette-autorisations/70-manual-runtime.sql (e757f2ab1c2fc16d7254b5f8edb8f671aa1ad6c4)
grant select(id,scope_id,owner_id,revision,channel,purpose,title,body) on public.dalil_communications_drafts to service_role;
grant select(draft_id,contact_id) on public.dalil_communications_draft_recipients to service_role;
-- Hosted: existing read permission verified; no duplicate grant.
-- Hosted: existing read permission verified; no duplicate grant.

create function dalil_communications_internal.pilot_manual_base(p_scope text,p_owner uuid,p_session uuid,p_draft uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object(
 'draft',jsonb_build_object('id',d.id,'scopeId',d.scope_id::text,'ownerId',d.owner_id,'revision',d.revision,'channel',d.channel,'purpose',d.purpose,'title',d.title,'body',d.body,'contactIds',jsonb_build_array(c.id)),
 'contact',jsonb_build_object('brand','Dalil Tounes','scopeId',c.scope_id::text,'id',c.id,'email',case when d.channel='email' then c.email end,'phone',case when d.channel='whatsapp' then c.phone end))
 from public.dalil_communications_drafts d
 join public.dalil_communications_draft_recipients r on r.draft_id=d.id
 join public.dalil_business_connect_contacts c on c.id=r.contact_id and c.scope_id=d.scope_id
 where d.id=p_draft and d.scope_id=p_scope and d.owner_id=p_owner and d.purpose='marketing'
 and d.channel in ('email','whatsapp') and dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session)
 and (select count(*) from public.dalil_communications_draft_recipients x where x.draft_id=d.id)=1
$f$;
-- The private caller computes the keyed destination from the first read; all evidence,
-- current draft/coordinate and challenge are re-read in one consistent SQL statement.
create function dalil_communications_internal.pilot_manual_snapshot(p_scope text,p_owner uuid,p_session uuid,p_draft uuid,p_key text,p_coordinate text,p_notice text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 with b as (select dalil_communications_internal.pilot_manual_base(p_scope,p_owner,p_session,p_draft) as value),
 relevant as (
  select e.* from dalil_communications_internal.consent_events e,b
  where e.scope_id=p_scope and e.channel=b.value->'draft'->>'channel' and e.destination_key=p_key
  order by e.recorded_at,e.id limit 10001
 ), evidence as (
 select count(*) as n,coalesce(jsonb_agg(jsonb_build_object('id',e.id,'brand','Dalil Tounes','scope',e.scope_id::text,'contactId',e.contact_id,'channel',e.channel,'destinationKey',e.destination_key,'status',e.status,'purpose',e.purpose,'source',e.source,'noticeVersion',e.notice_version,'proofId',e.proof_id,'explicit',e.explicit,'reconsent',e.reconsent,'at',e.recorded_at,'expiresAt',e.expires_at) order by e.recorded_at,e.id),'[]'::jsonb) as events from relevant e
 ), proof as (
 select jsonb_build_object('id',q.id,'confirmed',true,'scopeId',q.scope_id::text,'contactId',q.contact_id,'channel',q.channel,'destinationKey',q.destination_key,'noticeVersion',q.notice_version) as value
 from dalil_communications_internal.consent_challenges q join relevant e on e.proof_id=q.id::text||':confirm',b
 where q.scope_id=p_scope and q.contact_id::text=b.value->'contact'->>'id'
 and q.channel=b.value->'draft'->>'channel' and q.destination_key=p_key and q.notice_version=p_notice
 and q.confirmed_at is not null and e.status='allowed' and e.source='double-opt-in' and e.explicit
 and e.contact_id=q.contact_id and e.expires_at>statement_timestamp() and e.notice_version=p_notice
 order by e.recorded_at desc,e.id limit 1
 )
 select b.value||jsonb_build_object('evidence',jsonb_build_object('complete',true,'destinationKey',p_key,'events',evidence.events),'challenge',(select value from proof))
 from b,evidence where b.value is not null and evidence.n<=10000 and p_key ~ '^[0-9a-f]{64}$'
 and length(p_coordinate) between 1 and 254 and length(p_notice) between 1 and 100
 and p_coordinate=case when b.value->'draft'->>'channel'='email' then b.value->'contact'->>'email' else b.value->'contact'->>'phone' end
$f$;
-- Withdrawal deliberately does not depend on a valid professional session or enabled pilot.
create function dalil_communications_internal.pilot_manual_challenge(p_scope text,p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('id',q.id,'confirmed',true,'withdrawHash',q.withdraw_hash)
 from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.id=p_id and q.confirmed_at is not null
$f$;
create function dalil_communications_internal.pilot_withdraw_descriptor(p_scope text,p_digest text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('businessName',coalesce(nullif(left(btrim(b.nom),120),''),'Professionnel associe a ce lien'),'channel',q.channel,'noticeVersion',q.notice_version,'available',true)
 from dalil_communications_internal.consent_challenges q left join public.entreprise b on b.id=q.scope_id
 where q.scope_id=p_scope and q.withdraw_hash=p_digest and p_digest ~ '^[0-9a-f]{64}$'
$f$;
create function dalil_communications_internal.pilot_withdraw_consent(p_scope text,p_digest text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 if not exists(select 1 from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.withdraw_hash=p_digest) then return false;end if;
 return dalil_communications_internal.withdraw_consent_challenge(p_digest);
end $f$;
revoke all on function dalil_communications_internal.pilot_manual_base(text,uuid,uuid,uuid),dalil_communications_internal.pilot_manual_snapshot(text,uuid,uuid,uuid,text,text,text),dalil_communications_internal.pilot_manual_challenge(text,uuid),dalil_communications_internal.pilot_withdraw_descriptor(text,text),dalil_communications_internal.pilot_withdraw_consent(text,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.pilot_manual_base(text,uuid,uuid,uuid),dalil_communications_internal.pilot_manual_snapshot(text,uuid,uuid,uuid,text,text,text),dalil_communications_internal.pilot_manual_challenge(text,uuid),dalil_communications_internal.pilot_withdraw_descriptor(text,text),dalil_communications_internal.pilot_withdraw_consent(text,text) to service_role;

-- Source: recette-rappels/40-hosted-worker-rpc.sql (1a2e415458ec229f285007ff074750f8dd16ede6)
create function public.dalil_communications_worker_due(p_scope text,p_limit integer) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.pilot_due_reminders(p_scope,p_limit)
$f$;
create function public.dalil_communications_worker_claim(p_scope text,p_owner uuid,p_device uuid) returns uuid
language sql security invoker set search_path='' as $f$
 select dalil_communications_internal.claim_daily_reminder(p_scope,p_owner,p_device)
$f$;
create function public.dalil_communications_worker_read(p_scope text,p_owner uuid,p_device uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.read_reminder_device(p_scope,p_owner,p_device,p_session)
$f$;
create function public.dalil_communications_worker_begin(p_id uuid,p_scope text,p_owner uuid,p_device uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql security invoker set search_path='' as $f$
 select dalil_communications_internal.pilot_begin_reminder(p_id,p_scope,p_owner,p_device,p_session,p_endpoint,p_key,p_auth)
$f$;
create function public.dalil_communications_worker_ack(p_scope text,p_id uuid,p_state text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when exists(select 1 from dalil_communications_internal.reminder_daily_claims where id=p_id and scope_id=p_scope)
 then dalil_communications_internal.ack_daily_reminder(p_id,p_state) else false end
$f$;
revoke all on function public.dalil_communications_worker_due(text,integer),public.dalil_communications_worker_claim(text,uuid,uuid),public.dalil_communications_worker_read(text,uuid,uuid,uuid),public.dalil_communications_worker_begin(uuid,text,uuid,uuid,uuid,text,text,text),public.dalil_communications_worker_ack(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.dalil_communications_worker_due(text,integer),public.dalil_communications_worker_claim(text,uuid,uuid),public.dalil_communications_worker_read(text,uuid,uuid,uuid),public.dalil_communications_worker_begin(uuid,text,uuid,uuid,uuid,text,text,text),public.dalil_communications_worker_ack(text,uuid,text) to service_role;
notify pgrst,'reload schema';
do $postflight$ begin
 if exists(select 1 from public.dalil_communications_pilots) or exists(select 1 from dalil_communications_internal.reminder_optins) or exists(select 1 from dalil_communications_internal.registration_proofs) or exists(select 1 from dalil_communications_internal.registration_confirmations) or exists(select 1 from dalil_communications_internal.reminder_daily_claims) then raise exception 'Unexpected data';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and ((n.nspname='public' and c.relname like 'dalil_communications_%') or n.nspname='dalil_communications_internal') and not c.relrowsecurity) then raise exception 'Missing RLS';end if;
 if has_schema_privilege('dalil_hosted_reminder_registrar','auth','USAGE') or has_schema_privilege('dalil_hosted_reminder_registrar','business_agenda_private','USAGE') or has_schema_privilege('anon','dalil_communications_internal','USAGE') or has_schema_privilege('authenticated','dalil_communications_internal','USAGE') or pg_has_role('service_role','dalil_hosted_reminder_registrar','MEMBER') or pg_has_role('authenticated','dalil_hosted_reminder_registrar','MEMBER') or exists(select 1 from pg_roles where rolname='dalil_hosted_reminder_registrar' and (rolcanlogin or rolbypassrls or rolinherit)) then raise exception 'Unexpected registrar privileges';end if;
 if has_table_privilege('service_role','auth.sessions','SELECT') or not (select bool_and(has_column_privilege('service_role','auth.sessions',x,'SELECT')) from unnest(array['id','user_id','not_after']) x) then raise exception 'Session grant unexpected';end if;
 if has_any_column_privilege('service_role','dalil_communications_internal.reminder_optins','INSERT') or has_any_column_privilege('service_role','dalil_communications_internal.reminder_optins','UPDATE') or has_table_privilege('dalil_hosted_reminder_registrar','dalil_communications_internal.registration_confirmations','SELECT') or has_table_privilege('dalil_hosted_reminder_registrar','dalil_communications_internal.reminder_daily_claims','SELECT') or has_function_privilege('service_role','dalil_communications_internal.consume_reminder_registration_proof(text,uuid)','EXECUTE') or has_function_privilege('dalil_hosted_reminder_registrar','dalil_communications_internal.confirm_reminder_registration(text,uuid,uuid,text,text,text,boolean,uuid)','EXECUTE') then raise exception 'Role separation failure';end if;
 if exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where ((n.nspname='public' and f.proname like 'dalil_communications_%') or n.nspname='dalil_communications_internal') and has_function_privilege('anon',f.oid,'EXECUTE')) or exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where n.nspname='public' and f.proname like 'dalil_communications_worker_%' and (has_function_privilege('authenticated',f.oid,'EXECUTE') or not has_function_privilege('service_role',f.oid,'EXECUTE'))) then raise exception 'Unexpected RPC privilege';end if;
end $postflight$;
set local role service_role;
do $smoke$ begin
 if dalil_communications_internal.pilot_session_active(null::text,null::uuid,null::uuid) is distinct from false or public.dalil_communications_worker_due(null::text,1) is distinct from '[]'::jsonb then raise exception 'Inactive server smoke failed';end if;
end $smoke$;
reset role;
commit;