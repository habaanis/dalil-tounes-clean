-- CANDIDAT DE RECETTE UNIQUEMENT. Aucun envoi, aucune migration de production.
-- Réutilisation du service worker et des clés VAPID existants lors du raccordement.
-- Consentement distinct : ne jamais importer automatiquement les abonnements boutique/agenda.
begin;
do $guard$ begin
 if current_database()<>'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if;
end $guard$;
create table dalil_opportunities_pilot.push_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into dalil_opportunities_pilot.push_settings values(true,false);
create table dalil_opportunities_pilot.push_devices (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references dalil_opportunities_pilot.wallets(scope_id),
 user_id uuid not null,
 endpoint text unique,
 p256dh text,
 auth text,
 language text not null check(language in ('fr','ar','en','it','ru')),
 consent_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 check((revoked_at is null and endpoint is not null and p256dh is not null and auth is not null)
    or (revoked_at is not null and endpoint is null and p256dh is null and auth is null))
);
create table dalil_opportunities_pilot.push_queue (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 scope_id text not null,
 device_id uuid not null references dalil_opportunities_pilot.push_devices(id),
 state text not null default 'pending' check(state in ('pending','claimed','retry','sent','unknown','failed','skipped','gone')),
 attempts integer not null default 0 check(attempts between 0 and 3),
 next_at timestamptz not null default clock_timestamp(),
 claim_token uuid,
 claim_until timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,
 unique(request_id,device_id),
 foreign key(request_id,scope_id) references dalil_opportunities_pilot.invitations(request_id,scope_id),
 check((state='claimed')=(claim_token is not null and claim_until is not null))
);
create index opportunities_push_ready on dalil_opportunities_pilot.push_queue(next_at,id) where state in ('pending','retry');
alter table dalil_opportunities_pilot.push_settings enable row level security;
alter table dalil_opportunities_pilot.push_devices enable row level security;
alter table dalil_opportunities_pilot.push_queue enable row level security;

-- Only the public VAPID key is returned, never the existing private key.
create function dalil_opportunities_pilot.push_config(actor uuid,scope text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare k text;
begin
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 if not exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 or not exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled)
 or not exists(select 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in)
 then return jsonb_build_object('enabled',false); end if;
 select c.vapid_public_key into k from public.dalil_push_config c where c.id=1;
 if k is null or k !~ '^[A-Za-z0-9_-]{87}
-- The gateway must derive actor from Auth.getUser, not the client body.
create function dalil_opportunities_pilot.push_subscribe(actor uuid,scope text,endpoint_input text,key_input text,auth_input text,locale text,consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare old dalil_opportunities_pilot.push_devices%rowtype;
begin
 perform dalil_opportunities_pilot.require_enabled();
 perform 1 from dalil_opportunities_pilot.push_settings where singleton and enabled for share;
 if not found then raise exception 'push_disabled'; end if;
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for update;
 if not found then raise exception 'ineligible'; end if;
 if consent is distinct from true then raise exception 'consent_required'; end if;
 if endpoint_input is null or char_length(endpoint_input)>1599 or endpoint_input !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|webpush[.]push[.]apple[.]com|[a-zA-Z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]#]+$'
 or key_input is null or key_input !~ '^[A-Za-z0-9_-]{87}$' or auth_input is null or auth_input !~ '^[A-Za-z0-9_-]{22}$'
 or locale is null or locale not in ('fr','ar','en','it','ru') then raise exception 'invalid_device'; end if;
 -- Lock endpoint across scopes: never silently transfer a shared browser to another account.
 perform pg_advisory_xact_lock(hashtextextended(endpoint_input,20261204));
 select * into old from dalil_opportunities_pilot.push_devices where endpoint=endpoint_input for update;
 if found then
  if old.user_id<>actor or old.scope_id<>scope then raise exception 'device_conflict'; end if;
  if old.p256dh<>key_input or old.auth<>auth_input then
   -- Cancel pending deliveries tied to the previous consent/device keys.
   update dalil_opportunities_pilot.push_devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp() where id=old.id;
  else
   update dalil_opportunities_pilot.push_devices set language=locale where id=old.id;
   return 'already_subscribed';
  end if;
 end if;
 if (select count(*) from dalil_opportunities_pilot.push_devices where scope_id=scope and user_id=actor and revoked_at is null)>=5 then raise exception 'device_limit'; end if;
 insert into dalil_opportunities_pilot.push_devices(scope_id,user_id,endpoint,p256dh,auth,language)
 values(scope,actor,endpoint_input,key_input,auth_input,locale);
 return 'subscribed';
end $f$;

-- Revocation remains possible if the pilot is stopped or the account suspended.
-- Delete only opportunity consent/credentials, never a browser subscription or order/agenda registration.
create function dalil_opportunities_pilot.push_unsubscribe(actor uuid,scope text,endpoint_input text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 update dalil_opportunities_pilot.push_devices set revoked_at=clock_timestamp(),endpoint=null,p256dh=null,auth=null
 where user_id=actor and scope_id=scope and endpoint=endpoint_input and revoked_at is null;
 return 'unsubscribed';
end $f$;

create function dalil_opportunities_pilot.push_status(actor uuid,scope text,endpoint_input text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 return exists(select 1 from dalil_opportunities_pilot.push_devices d where d.scope_id=scope and d.user_id=actor and d.endpoint=endpoint_input and d.revoked_at is null);
end $f$;

-- Source of truth: the existing invitation, not another lead or notification feed.
-- No retroactive burst: only unread invitations created after explicit consent and within 24h.
create function dalil_opportunities_pilot.push_eligible(at_time timestamptz)
returns table(request_id uuid,scope_id text,device_id uuid)
language sql stable security invoker set search_path=pg_catalog as $f$
 select i.request_id,i.scope_id,d.id
 from dalil_opportunities_pilot.invitations i
 join dalil_opportunities_pilot.requests r on r.id=i.request_id
 join dalil_opportunities_pilot.wallets w on w.scope_id=i.scope_id
 join dalil_opportunities_pilot.push_devices d on d.scope_id=i.scope_id
 join public.professional_profile_access a on a.user_id=d.user_id and a.entreprise_id=d.scope_id
 join public.entreprise e on e.id=d.scope_id
 join public.dalil_business_connect_pilots b on b.scope_id=d.scope_id
 where exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 and exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled)
 and r.status='approved' and r.withdrawn_at is null and r.expires_at>at_time
 and i.read_at is null and i.invited_at>=d.consent_at and i.invited_at>at_time-interval '24 hours'
 and d.revoked_at is null and w.enabled and w.opted_in and b.enabled
 and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended'
$f$;

create function dalil_opportunities_pilot.push_tick() returns integer
language plpgsql security invoker set search_path=pg_catalog as $f$
declare inserted integer; t timestamptz:=clock_timestamp();
begin
 -- Abandoned claims are ambiguous: don't send them twice.
 update dalil_opportunities_pilot.push_queue set state='unknown',claim_token=null,claim_until=null,resolved_at=t
 where state='claimed' and claim_until<=t;
 update dalil_opportunities_pilot.push_queue q set state='skipped',resolved_at=t
 where q.state in ('pending','retry') and not exists(select 1 from dalil_opportunities_pilot.push_eligible(t) e
 where (e.request_id,e.scope_id,e.device_id)=(q.request_id,q.scope_id,q.device_id));
 insert into dalil_opportunities_pilot.push_queue(request_id,scope_id,device_id)
 select e.request_id,e.scope_id,e.device_id from dalil_opportunities_pilot.push_eligible(t) e
 where not exists(select 1 from dalil_opportunities_pilot.push_queue q where q.request_id=e.request_id and q.device_id=e.device_id)
 order by e.request_id,e.device_id limit 50 on conflict(request_id,device_id) do nothing;
 get diagnostics inserted=row_count; return inserted;
end $f$;

create function dalil_opportunities_pilot.push_claim() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare picked uuid; result jsonb; t timestamptz:=clock_timestamp();
begin
 select q.id into picked from dalil_opportunities_pilot.push_queue q
 join dalil_opportunities_pilot.push_eligible(t) e using(request_id,scope_id,device_id)
 where q.state in ('pending','retry') and q.attempts<3 and q.next_at<=t
 order by q.next_at,q.id limit 1 for update of q skip locked;
 if not found then return null; end if;
 update dalil_opportunities_pilot.push_queue q set state='claimed',attempts=q.attempts+1,claim_token=gen_random_uuid(),claim_until=t+interval '90 seconds'
 where q.id=picked returning jsonb_build_object('id',q.id,'claim',q.claim_token) into result;
 return result;
end $f$;

-- Immediately before transport, recheck consent, account, read state and expiry.
-- Only this server-only function returns device keys, never request contact information.
create function dalil_opportunities_pilot.push_prepare(delivery uuid,claim uuid) returns jsonb
language sql security invoker set search_path=pg_catalog as $f$
 select jsonb_build_object('id',q.id,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth,'language',d.language)
 from dalil_opportunities_pilot.push_queue q join dalil_opportunities_pilot.push_eligible(clock_timestamp()) e using(request_id,scope_id,device_id)
 join dalil_opportunities_pilot.push_devices d on d.id=q.device_id
 where q.id=delivery and q.claim_token=claim and q.state='claimed' and q.claim_until>clock_timestamp()
$f$;

create function dalil_opportunities_pilot.push_ack(delivery uuid,claim uuid,outcome text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunities_pilot.push_queue%rowtype; next_state text; t timestamptz:=clock_timestamp();
begin
 if outcome is null or outcome not in ('sent','rate_limited','unknown','failed','gone','skipped') then raise exception 'invalid_outcome'; end if;
 select * into q from dalil_opportunities_pilot.push_queue x where x.id=delivery and x.claim_token=claim and x.state='claimed' and x.claim_until>t for update;
 if not found then return false; end if;
 next_state:=case when outcome='rate_limited' and q.attempts<3 then 'retry' when outcome='rate_limited' then 'failed' else outcome end;
 update dalil_opportunities_pilot.push_queue set state=next_state,claim_token=null,claim_until=null,
 next_at=t+make_interval(mins=>q.attempts),resolved_at=case when next_state='retry' then null else t end where id=delivery;
 if outcome='gone' then
  update dalil_opportunities_pilot.push_devices set revoked_at=t,endpoint=null,p256dh=null,auth=null where id=q.device_id and revoked_at is null;
 end if;
 return true;
end $f$;
revoke all on all tables in schema dalil_opportunities_pilot from public,anon,authenticated;
revoke all on all functions in schema dalil_opportunities_pilot from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema dalil_opportunities_pilot to service_role;
grant execute on all functions in schema dalil_opportunities_pilot to service_role;
commit;
 then return jsonb_build_object('enabled',false); end if;
 return jsonb_build_object('enabled',true,'publicKey',k);
end $f$;

-- Independent explicit consent for one real browser subscription.
-- The gateway must derive actor from Auth.getUser, not the client body.
create function dalil_opportunities_pilot.push_subscribe(actor uuid,scope text,endpoint_input text,key_input text,auth_input text,locale text,consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare old dalil_opportunities_pilot.push_devices%rowtype;
begin
 perform dalil_opportunities_pilot.require_enabled();
 perform 1 from dalil_opportunities_pilot.push_settings where singleton and enabled for share;
 if not found then raise exception 'push_disabled'; end if;
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for update;
 if not found then raise exception 'ineligible'; end if;
 if consent is distinct from true then raise exception 'consent_required'; end if;
 if endpoint_input is null or char_length(endpoint_input)>1599 or endpoint_input !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|webpush[.]push[.]apple[.]com|[a-zA-Z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]#]+$'
 or key_input is null or key_input !~ '^[A-Za-z0-9_-]{87}$' or auth_input is null or auth_input !~ '^[A-Za-z0-9_-]{22}$'
 or locale is null or locale not in ('fr','ar','en','it','ru') then raise exception 'invalid_device'; end if;
 -- Lock endpoint across scopes: never silently transfer a shared browser to another account.
 perform pg_advisory_xact_lock(hashtextextended(endpoint_input,20261204));
 select * into old from dalil_opportunities_pilot.push_devices where endpoint=endpoint_input for update;
 if found then
  if old.user_id<>actor or old.scope_id<>scope then raise exception 'device_conflict'; end if;
  if old.p256dh<>key_input or old.auth<>auth_input then
   -- Cancel pending deliveries tied to the previous consent/device keys.
   update dalil_opportunities_pilot.push_devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp() where id=old.id;
  else
   update dalil_opportunities_pilot.push_devices set language=locale where id=old.id;
   return 'already_subscribed';
  end if;
 end if;
 if (select count(*) from dalil_opportunities_pilot.push_devices where scope_id=scope and user_id=actor and revoked_at is null)>=5 then raise exception 'device_limit'; end if;
 insert into dalil_opportunities_pilot.push_devices(scope_id,user_id,endpoint,p256dh,auth,language)
 values(scope,actor,endpoint_input,key_input,auth_input,locale);
 return 'subscribed';
end $f$;

-- Revocation remains possible if the pilot is stopped or the account suspended.
-- Delete only opportunity consent/credentials, never a browser subscription or order/agenda registration.
create function dalil_opportunities_pilot.push_unsubscribe(actor uuid,scope text,endpoint_input text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 update dalil_opportunities_pilot.push_devices set revoked_at=clock_timestamp(),endpoint=null,p256dh=null,auth=null
 where user_id=actor and scope_id=scope and endpoint=endpoint_input and revoked_at is null;
 return 'unsubscribed';
end $f$;

create function dalil_opportunities_pilot.push_status(actor uuid,scope text,endpoint_input text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 return exists(select 1 from dalil_opportunities_pilot.push_devices d where d.scope_id=scope and d.user_id=actor and d.endpoint=endpoint_input and d.revoked_at is null);
end $f$;

-- Source of truth: the existing invitation, not another lead or notification feed.
-- No retroactive burst: only unread invitations created after explicit consent and within 24h.
create function dalil_opportunities_pilot.push_eligible(at_time timestamptz)
returns table(request_id uuid,scope_id text,device_id uuid)
language sql stable security invoker set search_path=pg_catalog as $f$
 select i.request_id,i.scope_id,d.id
 from dalil_opportunities_pilot.invitations i
 join dalil_opportunities_pilot.requests r on r.id=i.request_id
 join dalil_opportunities_pilot.wallets w on w.scope_id=i.scope_id
 join dalil_opportunities_pilot.push_devices d on d.scope_id=i.scope_id
 join public.professional_profile_access a on a.user_id=d.user_id and a.entreprise_id=d.scope_id
 join public.entreprise e on e.id=d.scope_id
 join public.dalil_business_connect_pilots b on b.scope_id=d.scope_id
 where exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 and exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled)
 and r.status='approved' and r.withdrawn_at is null and r.expires_at>at_time
 and i.read_at is null and i.invited_at>=d.consent_at and i.invited_at>at_time-interval '24 hours'
 and d.revoked_at is null and w.enabled and w.opted_in and b.enabled
 and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended'
$f$;

create function dalil_opportunities_pilot.push_tick() returns integer
language plpgsql security invoker set search_path=pg_catalog as $f$
declare inserted integer; t timestamptz:=clock_timestamp();
begin
 -- Abandoned claims are ambiguous: don't send them twice.
 update dalil_opportunities_pilot.push_queue set state='unknown',claim_token=null,claim_until=null,resolved_at=t
 where state='claimed' and claim_until<=t;
 update dalil_opportunities_pilot.push_queue q set state='skipped',resolved_at=t
 where q.state in ('pending','retry') and not exists(select 1 from dalil_opportunities_pilot.push_eligible(t) e
 where (e.request_id,e.scope_id,e.device_id)=(q.request_id,q.scope_id,q.device_id));
 insert into dalil_opportunities_pilot.push_queue(request_id,scope_id,device_id)
 select e.request_id,e.scope_id,e.device_id from dalil_opportunities_pilot.push_eligible(t) e
 where not exists(select 1 from dalil_opportunities_pilot.push_queue q where q.request_id=e.request_id and q.device_id=e.device_id)
 order by e.request_id,e.device_id limit 50 on conflict(request_id,device_id) do nothing;
 get diagnostics inserted=row_count; return inserted;
end $f$;

create function dalil_opportunities_pilot.push_claim() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare picked uuid; result jsonb; t timestamptz:=clock_timestamp();
begin
 select q.id into picked from dalil_opportunities_pilot.push_queue q
 join dalil_opportunities_pilot.push_eligible(t) e using(request_id,scope_id,device_id)
 where q.state in ('pending','retry') and q.attempts<3 and q.next_at<=t
 order by q.next_at,q.id limit 1 for update of q skip locked;
 if not found then return null; end if;
 update dalil_opportunities_pilot.push_queue q set state='claimed',attempts=q.attempts+1,claim_token=gen_random_uuid(),claim_until=t+interval '90 seconds'
 where q.id=picked returning jsonb_build_object('id',q.id,'claim',q.claim_token) into result;
 return result;
end $f$;

-- Immediately before transport, recheck consent, account, read state and expiry.
-- Only this server-only function returns device keys, never request contact information.
create function dalil_opportunities_pilot.push_prepare(delivery uuid,claim uuid) returns jsonb
language sql security invoker set search_path=pg_catalog as $f$
 select jsonb_build_object('id',q.id,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth,'language',d.language)
 from dalil_opportunities_pilot.push_queue q join dalil_opportunities_pilot.push_eligible(clock_timestamp()) e using(request_id,scope_id,device_id)
 join dalil_opportunities_pilot.push_devices d on d.id=q.device_id
 where q.id=delivery and q.claim_token=claim and q.state='claimed' and q.claim_until>clock_timestamp()
$f$;

create function dalil_opportunities_pilot.push_ack(delivery uuid,claim uuid,outcome text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunities_pilot.push_queue%rowtype; next_state text; t timestamptz:=clock_timestamp();
begin
 if outcome is null or outcome not in ('sent','rate_limited','unknown','failed','gone','skipped') then raise exception 'invalid_outcome'; end if;
 select * into q from dalil_opportunities_pilot.push_queue x where x.id=delivery and x.claim_token=claim and x.state='claimed' and x.claim_until>t for update;
 if not found then return false; end if;
 next_state:=case when outcome='rate_limited' and q.attempts<3 then 'retry' when outcome='rate_limited' then 'failed' else outcome end;
 update dalil_opportunities_pilot.push_queue set state=next_state,claim_token=null,claim_until=null,
 next_at=t+make_interval(mins=>q.attempts),resolved_at=case when next_state='retry' then null else t end where id=delivery;
 if outcome='gone' then
  update dalil_opportunities_pilot.push_devices set revoked_at=t,endpoint=null,p256dh=null,auth=null where id=q.device_id and revoked_at is null;
 end if;
 return true;
end $f$;
revoke all on all tables in schema dalil_opportunities_pilot from public,anon,authenticated;
revoke all on all functions in schema dalil_opportunities_pilot from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema dalil_opportunities_pilot to service_role;
grant execute on all functions in schema dalil_opportunities_pilot to service_role;
commit;
