-- Disposable Auth fixture only, NOT a production migration or registration endpoint.
-- Source: the existing authorized manual workspace, not a second contact book.
begin;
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
grant usage on schema auth to service_role;
grant select(id,user_id,not_after) on auth.sessions to service_role;
grant select(id,scope_id,owner_id,reminder_date,reminder_done) on public.dalil_communications_drafts to service_role;
grant select(draft_id,contact_id) on public.dalil_communications_draft_recipients to service_role;
grant select(id,scope_id,owner_id,contact_id,stage,reminder_date,reminder_done) on public.dalil_communications_opportunities to service_role;
grant select(id,scope_id,follow_up) on public.dalil_business_connect_contacts to service_role;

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
commit;
