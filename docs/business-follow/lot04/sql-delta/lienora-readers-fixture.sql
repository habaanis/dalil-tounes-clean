-- Disposable test fixture: only the columns required from the historical registry.
create schema lienora_communications_internal;
revoke all on schema lienora_communications_internal from public,anon,authenticated;
grant usage on schema lienora_communications_internal to service_role;
create table lienora_communications_internal.consent_events (
 scope_id uuid not null, channel text not null, destination_key text not null,
 status text not null, purpose text not null, recorded_at timestamptz not null
);
alter table lienora_communications_internal.consent_events enable row level security;
revoke all on lienora_communications_internal.consent_events from public,anon,authenticated;
grant select on lienora_communications_internal.consent_events to service_role;
