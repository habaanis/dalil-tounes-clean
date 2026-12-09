-- Candidate only; run after the isolated reminder and Agenda-registration fixtures.
-- No public route, production migration, direct browser access or network.
begin;
create role dalil_reminder_registrar nologin noinherit nobypassrls;
grant usage on schema dalil_communications_internal,business_agenda_private,auth to dalil_reminder_registrar;
grant select(user_id,entreprise_id) on public.professional_profile_access to dalil_reminder_registrar;
grant select(scope_id,enabled) on public.dalil_business_connect_pilots,public.dalil_communications_pilots to dalil_reminder_registrar;
grant select(id,user_id,not_after) on auth.sessions to dalil_reminder_registrar;
grant select(id,entreprise_id,user_id,endpoint,p256dh,auth) on business_agenda_private.agenda_push_devices to dalil_reminder_registrar;
-- Only the separately authenticated, private registration gateway may use this role.
-- The worker's service_role is NOT a member and cannot directly enable notifications.
create policy reminder_registrar_acl_read on public.professional_profile_access for select to dalil_reminder_registrar using(true);
create policy reminder_registrar_connect_read on public.dalil_business_connect_pilots for select to dalil_reminder_registrar using(true);
create policy reminder_registrar_pilot_read on public.dalil_communications_pilots for select to dalil_reminder_registrar using(true);
create policy reminder_registrar_session_read on auth.sessions for select to dalil_reminder_registrar using(true);
create policy reminder_registrar_device_read on business_agenda_private.agenda_push_devices for select to dalil_reminder_registrar using(true);
grant execute on function dalil_communications_internal.campaign_eligible(uuid,text) to dalil_reminder_registrar;

-- Bind the separate communications consent to the exact existing subscription and live Auth session.
-- Existing unbound consent cannot send. No raw subscription credentials are copied.
alter table dalil_communications_internal.reminder_optins add column registration_hash text check(registration_hash ~ '^[a-f0-9]{64}$');
alter table dalil_communications_internal.reminder_optins add column notice_version text check(notice_version='communications-reminders-v1');
grant select on dalil_communications_internal.reminder_optins to dalil_reminder_registrar;
grant insert(scope_id,owner_id,device_id,session_id,enabled,registration_hash,notice_version),update(session_id,enabled,registration_hash,notice_version,consented_at) on dalil_communications_internal.reminder_optins to dalil_reminder_registrar;
create policy reminder_registrar_select on dalil_communications_internal.reminder_optins for select to dalil_reminder_registrar using(true);
create policy reminder_registrar_insert on dalil_communications_internal.reminder_optins for insert to dalil_reminder_registrar with check(true);
create policy reminder_registrar_update on dalil_communications_internal.reminder_optins for update to dalil_reminder_registrar using(true) with check(true);

create function dalil_communications_internal.reminder_registration_hash(p_endpoint text,p_key text,p_auth text) returns text
language sql immutable strict security invoker set search_path='' as $f$
 select encode(sha256(convert_to(jsonb_build_array(p_endpoint,p_key,p_auth)::text,'UTF8')),'hex')
$f$;
revoke all on function dalil_communications_internal.reminder_registration_hash(text,text,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.reminder_registration_hash(text,text,text) to service_role,dalil_reminder_registrar;

create or replace function dalil_communications_internal.reminder_device_allowed(p_scope text,p_owner uuid,p_device uuid) returns boolean
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.campaign_eligible(p_owner,p_scope) and exists(
 select 1 from dalil_communications_internal.reminder_optins o join auth.sessions u on u.id=o.session_id and u.user_id=o.owner_id
 join business_agenda_private.agenda_push_devices d on d.id=o.device_id and d.entreprise_id=o.scope_id and d.user_id=o.owner_id
 where o.scope_id=p_scope and o.owner_id=p_owner and o.device_id=p_device and o.enabled
 and o.notice_version='communications-reminders-v1'
 and o.registration_hash=dalil_communications_internal.reminder_registration_hash(d.endpoint,d.p256dh,d.auth)
 and o.consented_at<=statement_timestamp() and (u.not_after is null or u.not_after>statement_timestamp()))
$f$;
grant execute on function dalil_communications_internal.reminder_device_allowed(text,uuid,uuid) to dalil_reminder_registrar;

create function dalil_communications_internal.set_reminder_optin(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_notice text) returns boolean
language plpgsql security invoker set search_path='' as $f$
declare d business_agenda_private.agenda_push_devices%rowtype;
begin
 if p_enabled is null or p_notice is distinct from 'communications-reminders-v1'
 or p_endpoint is null or length(p_endpoint)>=1600 or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|webpush\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)/[^[:space:]#]+$'
 or coalesce(p_key,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth,'') !~ '^[A-Za-z0-9_-]{22}$'
 or not dalil_communications_internal.campaign_eligible(p_owner,p_scope)
 or not exists(select 1 from auth.sessions u where u.id=p_session and u.user_id=p_owner and (u.not_after is null or u.not_after>statement_timestamp())) then return false; end if;
 select * into d from business_agenda_private.agenda_push_devices where entreprise_id=p_scope and user_id=p_owner and endpoint=p_endpoint and p256dh=p_key and auth=p_auth;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('communications-reminder-device:'||d.id::text,0));
 insert into dalil_communications_internal.reminder_optins(scope_id,owner_id,device_id,session_id,enabled,registration_hash,notice_version)
 values(p_scope,p_owner,d.id,p_session,p_enabled,dalil_communications_internal.reminder_registration_hash(d.endpoint,d.p256dh,d.auth),p_notice)
 on conflict(device_id) do update set session_id=excluded.session_id,enabled=excluded.enabled,registration_hash=excluded.registration_hash,notice_version=excluded.notice_version,consented_at=clock_timestamp()
 where reminder_optins.scope_id=p_scope and reminder_optins.owner_id=p_owner;
 return found;
end $f$;

create function dalil_communications_internal.reminder_optin_status(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from business_agenda_private.agenda_push_devices d join dalil_communications_internal.reminder_optins o on o.device_id=d.id
 where d.entreprise_id=p_scope and d.user_id=p_owner and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth
 and o.session_id=p_session and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,d.id))
$f$;

-- Worker-only reader: return existing subscription, never expose it through the browser gateway.
create function dalil_communications_internal.read_reminder_device(p_scope text,p_owner uuid,p_device uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','scopeId',d.entreprise_id,'ownerId',d.user_id,'deviceId',d.id,'sessionId',o.session_id,'active',true,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth)
 from business_agenda_private.agenda_push_devices d join dalil_communications_internal.reminder_optins o on o.device_id=d.id
 where d.id=p_device and o.session_id=p_session and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,p_device)
$f$;
revoke all on function dalil_communications_internal.set_reminder_optin(text,uuid,uuid,text,text,text,boolean,text),dalil_communications_internal.reminder_optin_status(text,uuid,uuid,text,text,text),dalil_communications_internal.read_reminder_device(text,uuid,uuid,uuid) from public,anon,authenticated,service_role,dalil_reminder_registrar;
grant execute on function dalil_communications_internal.set_reminder_optin(text,uuid,uuid,text,text,text,boolean,text),dalil_communications_internal.reminder_optin_status(text,uuid,uuid,text,text,text) to dalil_reminder_registrar;
grant execute on function dalil_communications_internal.read_reminder_device(text,uuid,uuid,uuid) to service_role;
commit;
