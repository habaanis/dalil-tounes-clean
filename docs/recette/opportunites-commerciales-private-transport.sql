-- Test Web Push prive, une notification fictive par appareil avec consentement.
-- Ce schema distinct ne remplace ni la recette vierge ni le moteur commercial.
-- Aucun contact, demande metier, credit, cle VAPID ou appareil Agenda/Boutique copie.
begin;
do $guard$
begin
 if current_database() not in ('postgres','dalil_opportunities_recipe')
 or to_regclass('public.professional_profile_access') is null
 or to_regclass('public.dalil_business_connect_pilots') is null
 or to_regclass('public.entreprise') is null
 or to_regclass('public.dalil_push_config') is null
 or to_regnamespace('dalil_opportunity_transport_trial') is not null
 then raise exception 'private_transport_trial_preconditions'; end if;
end $guard$;
create schema dalil_opportunity_transport_trial;
revoke all on schema dalil_opportunity_transport_trial from public,anon,authenticated;
grant usage on schema dalil_opportunity_transport_trial to service_role;
alter default privileges in schema dalil_opportunity_transport_trial revoke execute on functions from public;

create table dalil_opportunity_transport_trial.settings (
 singleton boolean primary key default true check(singleton),
 scope_id text,
 enabled boolean not null default false,
 expires_at timestamptz,
 check(not enabled or (scope_id is not null and expires_at is not null))
);
insert into dalil_opportunity_transport_trial.settings(singleton) values(true);
create table dalil_opportunity_transport_trial.members (
 actor uuid primary key,
 scope_id text not null
);
create table dalil_opportunity_transport_trial.devices (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references dalil_opportunity_transport_trial.members(actor),
 scope_id text not null,
 endpoint_hash text unique not null,
 endpoint text, p256dh text, auth text,
 language text not null check(language in ('fr','ar','en','it','ru')),
 consent_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 check((revoked_at is null and endpoint is not null and p256dh is not null and auth is not null) or
 (revoked_at is not null and endpoint is null and p256dh is null and auth is null))
);
create table dalil_opportunity_transport_trial.deliveries (
 id uuid primary key default gen_random_uuid(),
 device_id uuid unique not null references dalil_opportunity_transport_trial.devices(id),
 state text not null default 'pending' check(state in ('pending','claimed','sent','skipped','gone','failed','unknown','rate_limited')),
 ready_at timestamptz not null default clock_timestamp()+interval '60 seconds',
 deadline timestamptz not null default clock_timestamp()+interval '10 minutes',
 claim uuid, claim_until timestamptz, resolved_at timestamptz,
 check((state='claimed')=(claim is not null and claim_until is not null))
);
create table dalil_opportunity_transport_trial.worker_tokens (
 digest text primary key,
 expires_at timestamptz not null
);
alter table dalil_opportunity_transport_trial.settings enable row level security;
alter table dalil_opportunity_transport_trial.members enable row level security;
alter table dalil_opportunity_transport_trial.devices enable row level security;
alter table dalil_opportunity_transport_trial.deliveries enable row level security;
alter table dalil_opportunity_transport_trial.worker_tokens enable row level security;

create function dalil_opportunity_transport_trial.allowed(p_actor uuid,p_scope text) returns boolean
language sql stable security invoker set search_path=pg_catalog as $f$
 select exists(
 select 1 from dalil_opportunity_transport_trial.settings s
 join dalil_opportunity_transport_trial.members m on m.scope_id=s.scope_id
 join public.professional_profile_access a on a.user_id=m.actor and a.entreprise_id=m.scope_id
 join public.entreprise e on e.id=m.scope_id
 join public.dalil_business_connect_pilots b on b.scope_id=m.scope_id
 where s.singleton and s.enabled and s.expires_at>statement_timestamp()
 and m.actor=p_actor and m.scope_id=p_scope and e.approved is true
 and coalesce(e.cv_business_status,'')<>'suspended' and b.enabled)
$f$;

-- Same four push actions as the existing client, no other business action accepted.
create function public.dalil_opportunity_trial_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare a uuid; s text; ep text; eh text; pubkey text;
 d dalil_opportunity_transport_trial.devices%rowtype;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 if p_action not in ('push_config','push_status','push_subscribe','push_unsubscribe') then raise exception 'forbidden'; end if;
 if jsonb_array_length(p_args)<>(case p_action when 'push_config' then 2 when 'push_subscribe' then 7 else 3 end) then raise exception 'invalid_input'; end if;
 a:=(p_args->>0)::uuid;s:=p_args->>1;
 -- Revocation is independent of pilot expiry; it only clears the caller's own subscription.
 if p_action='push_unsubscribe' then
  update dalil_opportunity_transport_trial.devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp()
  where actor=a and scope_id=s and endpoint=p_args->>2 and revoked_at is null;
  return jsonb_build_array(jsonb_build_object('result','unsubscribed'));
 end if;
 if not dalil_opportunity_transport_trial.allowed(a,s) then
  if p_action='push_config' then return '[{"result":{"enabled":false}}]'::jsonb; end if;
  raise exception 'forbidden';
 end if;
 if p_action='push_config' then
  select vapid_public_key into pubkey from public.dalil_push_config where id=1;
  if pubkey is null or pubkey !~ '^[A-Za-z0-9_-]{87}$' then return '[{"result":{"enabled":false}}]'::jsonb; end if;
  return jsonb_build_array(jsonb_build_object('result',jsonb_build_object('enabled',true,'publicKey',pubkey)));
 end if;
 ep:=p_args->>2;
 if ep is null or char_length(ep)>1599 or ep !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|webpush[.]push[.]apple[.]com|[a-zA-Z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]#]+$' then raise exception 'invalid_device'; end if;
 if p_action='push_status' then
  return jsonb_build_array(jsonb_build_object('result',exists(select 1 from dalil_opportunity_transport_trial.devices where actor=a and scope_id=s and endpoint=ep and revoked_at is null)));
 end if;
 if p_args->6 is distinct from 'true'::jsonb then raise exception 'consent_required'; end if;
 if coalesce(p_args->>3,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_args->>4,'') !~ '^[A-Za-z0-9_-]{22}$' or coalesce(p_args->>5,'') not in ('fr','ar','en','it','ru') then raise exception 'invalid_device'; end if;
 -- Serialize enrolment per actor and per endpoint. A revoked endpoint never transfers accounts.
 perform pg_advisory_xact_lock(hashtextextended(a::text,20261205));
 eh:=encode(sha256(convert_to(ep,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(eh,20261205));
 select * into d from dalil_opportunity_transport_trial.devices where endpoint_hash=eh for update;
 if found then
  if d.actor<>a or d.scope_id<>s then raise exception 'device_conflict'; end if;
  if d.revoked_at is not null then
   -- This is a one-shot test: do not schedule another test on re-enrolment.
   raise exception 'device_limit';
  end if;
  if d.p256dh<>p_args->>3 or d.auth<>p_args->>4 then raise exception 'device_conflict'; end if;
  return '[{"result":"already_subscribed"}]'::jsonb;
 end if;
 if (select count(*) from dalil_opportunity_transport_trial.devices where actor=a)>=2 then raise exception 'device_limit'; end if;
 insert into dalil_opportunity_transport_trial.devices(actor,scope_id,endpoint_hash,endpoint,p256dh,auth,language)
 values(a,s,eh,ep,p_args->>3,p_args->>4,p_args->>5) returning * into d;
 insert into dalil_opportunity_transport_trial.deliveries(device_id) values(d.id);
 return '[{"result":"subscribed"}]'::jsonb;
end $f$;

-- Reuses the existing delivery coordinator's tick/claim/prepare/ack contract.
create function public.dalil_opportunity_trial_worker_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunity_transport_trial.deliveries%rowtype; ans jsonb; outcome text;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 if p_action='push_tick' and jsonb_array_length(p_args)=0 then
  update dalil_opportunity_transport_trial.deliveries set state='unknown',claim=null,claim_until=null,resolved_at=clock_timestamp()
  where state='claimed' and claim_until<=clock_timestamp();
  update dalil_opportunity_transport_trial.deliveries del set state='skipped',resolved_at=clock_timestamp()
  from dalil_opportunity_transport_trial.devices d where del.device_id=d.id and del.state='pending'
   and (del.deadline<=clock_timestamp() or d.revoked_at is not null or not dalil_opportunity_transport_trial.allowed(d.actor,d.scope_id));
  return '0'::jsonb;
 elsif p_action='push_claim' and jsonb_array_length(p_args)=0 then
  select x.* into q from dalil_opportunity_transport_trial.deliveries x join dalil_opportunity_transport_trial.devices d on d.id=x.device_id
  where x.state='pending' and x.ready_at<=clock_timestamp() and x.deadline>clock_timestamp() and d.revoked_at is null
  and dalil_opportunity_transport_trial.allowed(d.actor,d.scope_id) order by x.ready_at,x.id limit 1 for update of x skip locked;
  if not found then return 'null'::jsonb; end if;
  update dalil_opportunity_transport_trial.deliveries set state='claimed',claim=gen_random_uuid(),claim_until=clock_timestamp()+interval '30 seconds'
  where id=q.id returning * into q;
  return jsonb_build_object('id',q.id,'claim',q.claim);
 elsif p_action='push_prepare' and jsonb_array_length(p_args)=2 then
  select jsonb_build_object('id',x.id,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth,'language',d.language) into ans
  from dalil_opportunity_transport_trial.deliveries x join dalil_opportunity_transport_trial.devices d on d.id=x.device_id
  where x.id=(p_args->>0)::uuid and x.claim=(p_args->>1)::uuid and x.state='claimed'
  and x.claim_until>clock_timestamp() and x.deadline>clock_timestamp() and d.revoked_at is null
  and dalil_opportunity_transport_trial.allowed(d.actor,d.scope_id);
  return coalesce(ans,'null'::jsonb);
 elsif p_action='push_ack' and jsonb_array_length(p_args)=3 then
  outcome:=p_args->>2;
  if outcome not in ('sent','skipped','gone','failed','unknown','rate_limited') then raise exception 'invalid_input'; end if;
  update dalil_opportunity_transport_trial.deliveries set state=outcome,claim=null,claim_until=null,resolved_at=clock_timestamp()
  where id=(p_args->>0)::uuid and claim=(p_args->>1)::uuid and state='claimed' returning * into q;
  if not found then return 'false'::jsonb; end if;
  if outcome='gone' then
   update dalil_opportunity_transport_trial.devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp() where id=q.device_id;
  end if;
  return 'true'::jsonb;
 end if;
 raise exception 'invalid_input';
end $f$;

-- Server issues a short-lived, single-use token only for a pending eligible test.
-- No stored permanent secret and no scheduler installed by this migration.
create function public.dalil_opportunity_trial_issue_token() returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare token text;
begin
 delete from dalil_opportunity_transport_trial.worker_tokens where expires_at<=clock_timestamp();
 if not exists(select 1 from dalil_opportunity_transport_trial.deliveries q join dalil_opportunity_transport_trial.devices d on d.id=q.device_id
 where q.state='pending' and q.ready_at<=clock_timestamp() and q.deadline>clock_timestamp()
 and d.revoked_at is null and dalil_opportunity_transport_trial.allowed(d.actor,d.scope_id)) then return null; end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into dalil_opportunity_transport_trial.worker_tokens values(encode(sha256(convert_to(token,'UTF8')),'hex'),clock_timestamp()+interval '60 seconds');
 return token;
end $f$;
create function public.dalil_opportunity_trial_consume_token(p_token text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then return false; end if;
 delete from dalil_opportunity_transport_trial.worker_tokens where digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') and expires_at>clock_timestamp();
 return found;
end $f$;
revoke all on all tables in schema dalil_opportunity_transport_trial from public,anon,authenticated,service_role;
revoke all on all functions in schema dalil_opportunity_transport_trial from public,anon,authenticated,service_role;
grant select,insert,update,delete on all tables in schema dalil_opportunity_transport_trial to service_role;
grant execute on all functions in schema dalil_opportunity_transport_trial to service_role;
revoke all on function public.dalil_opportunity_trial_dispatch(text,jsonb),public.dalil_opportunity_trial_worker_dispatch(text,jsonb),public.dalil_opportunity_trial_issue_token(),public.dalil_opportunity_trial_consume_token(text) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunity_trial_dispatch(text,jsonb),public.dalil_opportunity_trial_worker_dispatch(text,jsonb),public.dalil_opportunity_trial_issue_token(),public.dalil_opportunity_trial_consume_token(text) to service_role;
commit;
