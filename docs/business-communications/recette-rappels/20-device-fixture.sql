-- Mirror ONLY the existing Agenda device table in the disposable Auth database.
do $$begin if current_database()<>'communications_auth_test' then raise exception 'not an Auth fixture database'; end if; end$$;
create schema business_agenda_private;
create table business_agenda_private.agenda_push_devices (
 id uuid primary key default gen_random_uuid(),
 entreprise_id text not null references public.dalil_business_connect_pilots(scope_id),
 user_id uuid not null references auth.users(id),
 endpoint text not null unique check(length(endpoint) between 15 and 1599),
 p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{87}$'),
 auth text not null check(auth ~ '^[A-Za-z0-9_-]{22}$')
);
alter table business_agenda_private.agenda_push_devices enable row level security;
revoke all on schema business_agenda_private from public,anon,authenticated;
revoke all on business_agenda_private.agenda_push_devices from public,anon,authenticated,service_role;
grant usage on schema business_agenda_private to service_role;
grant select on business_agenda_private.agenda_push_devices to service_role;
