-- Hosted candidate, replaces 30-device-optin.sql, never apply both in production.
-- Requires 10-daily-reminders.sql, existing Agenda registration and minimal service-role session read.
-- Does NOT grant the new role access to auth, Agenda, public ACLs, or worker claims.
-- Legacy fixture is retained for regression tests; unconfirmed opt-ins are ineligible.
begin;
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
commit;
