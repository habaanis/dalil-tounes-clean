-- Candidate only, after 10-schema-candidat.sql, never apply to production as-is.
-- Privileged service calls require a trusted recipient-intake and transport, not browser claims.
begin;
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
commit;
