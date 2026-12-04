-- File de livraison privée des mises en relation. Aucune inscription aux alertes d'offres.
begin;
create schema if not exists emploi_contact_private;
revoke all on schema emploi_contact_private from public, anon, authenticated;
create table emploi_contact_private.events (
  contact_id uuid not null references public.emploi_talent_contacts(id) on delete cascade,
  event_type text not null check (event_type in ('request','accepted','declined')),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contact_id, event_type)
);
revoke all on emploi_contact_private.events from public, anon, authenticated;
create function emploi_contact_private.enqueue_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare candidate_owner uuid;
begin
  if new.status = 'approved' then
    select c.created_by into candidate_owner from public.candidates c where c.id = new.candidate_id;
    if candidate_owner is not null then
      insert into emploi_contact_private.events(contact_id,event_type,recipient_id)
      values(new.id,'request',candidate_owner) on conflict do nothing;
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'approved' and new.status in ('accepted','declined') then
    insert into emploi_contact_private.events(contact_id,event_type,recipient_id)
    values(new.id,new.status,new.recruiter_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function emploi_contact_private.enqueue_event() from public, anon, authenticated;
create trigger emploi_contact_notify_create after insert on public.emploi_talent_contacts
for each row when (new.status='approved') execute function emploi_contact_private.enqueue_event();
create trigger emploi_contact_notify_change after update of status on public.emploi_talent_contacts
for each row when (old.status is distinct from new.status) execute function emploi_contact_private.enqueue_event();
commit;
