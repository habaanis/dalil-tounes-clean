begin;
create table emploi_contact_private.devices (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 endpoint text unique not null, p256dh text not null, auth_key text not null,
 consent_at timestamptz not null default now()
);
create table emploi_contact_private.deliveries (
 id uuid primary key default gen_random_uuid(), device_id uuid not null references emploi_contact_private.devices on delete cascade,
 contact_id uuid not null, event_type text not null, available_at timestamptz not null default now(),
 attempts integer not null default 0, lease uuid, sent_at timestamptz,
 unique(device_id,contact_id,event_type),foreign key(contact_id,event_type) references emploi_contact_private.events on delete cascade
);
create function emploi_contact_private.schedule_delivery() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into emploi_contact_private.deliveries(device_id,contact_id,event_type)
 select id,new.contact_id,new.event_type from emploi_contact_private.devices where owner_id=new.recipient_id;
 return new;
end $$;
create trigger schedule_after_event after insert on emploi_contact_private.events for each row execute function emploi_contact_private.schedule_delivery();
create function public.emploi_contact_device(p_owner uuid,p_op text,p_endpoint text,p_key text,p_auth text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,0));
 if p_op='subscribe' then
  if not exists(select from emploi_contact_private.devices where owner_id=p_owner and endpoint=p_endpoint)
   and (select count(*) from emploi_contact_private.devices where owner_id=p_owner)>=10 then raise exception 'device limit'; end if;
  insert into emploi_contact_private.devices(owner_id,endpoint,p256dh,auth_key) values(p_owner,p_endpoint,p_key,p_auth)
  on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key
  where devices.owner_id=excluded.owner_id;
  if not found then raise exception 'device unavailable'; end if;
 elsif p_op='unsubscribe' then
  delete from emploi_contact_private.devices where owner_id=p_owner and endpoint=p_endpoint;
 elsif p_op<>'status' then raise exception 'invalid action';
 end if;
 return exists(select from emploi_contact_private.devices where owner_id=p_owner and endpoint=p_endpoint);
end $$;
create function public.emploi_contact_reserve() returns table(delivery_id uuid,lease_id uuid,endpoint text,p256dh text,auth_key text,event_type text)
language sql security definer set search_path='' as $$
 with batch as (select q.id from emploi_contact_private.deliveries q where q.sent_at is null and q.attempts<4 and q.available_at<=now() order by q.available_at limit 10 for update skip locked),
 claimed as (update emploi_contact_private.deliveries q set attempts=attempts+1,lease=gen_random_uuid(),available_at=now()+interval '10 minutes' from batch where q.id=batch.id returning q.*)
 select q.id,q.lease,d.endpoint,d.p256dh,d.auth_key,q.event_type from claimed q join emploi_contact_private.devices d on d.id=q.device_id
$$;
create function public.emploi_contact_finish(p_id uuid,p_lease uuid,p_outcome text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_outcome='gone' then
  delete from emploi_contact_private.devices where id=(select device_id from emploi_contact_private.deliveries where id=p_id and lease=p_lease);
 elsif p_outcome='sent' then
  update emploi_contact_private.deliveries set sent_at=now(),lease=null where id=p_id and lease=p_lease;
 end if;
end $$;
revoke all on function emploi_contact_private.schedule_delivery() from public,anon,authenticated;
revoke all on function public.emploi_contact_device(uuid,text,text,text,text),public.emploi_contact_reserve(),public.emploi_contact_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.emploi_contact_device(uuid,text,text,text,text),public.emploi_contact_reserve(),public.emploi_contact_finish(uuid,uuid,text) to service_role;
commit;
