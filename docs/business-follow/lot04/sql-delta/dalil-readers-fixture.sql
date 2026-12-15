-- Disposable test fixture: only the columns required from the historical registry.
create schema dalil_communications_internal;
revoke all on schema dalil_communications_internal from public,anon,authenticated;
grant usage on schema dalil_communications_internal to service_role;
create table dalil_communications_internal.consent_events (
 scope_id text not null, channel text not null, destination_key text not null,
 status text not null, purpose text not null, recorded_at timestamptz not null
);
alter table dalil_communications_internal.consent_events enable row level security;
revoke all on dalil_communications_internal.consent_events from public,anon,authenticated;
grant select on dalil_communications_internal.consent_events to service_role;
