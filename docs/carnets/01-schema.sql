-- DALIL TOUNES / Carnets. Draft for a separate database test environment.
-- DO NOT run on production before the test suite, release approval and private asset upload.
begin;
create table public.dalil_booklet_catalog (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null,
  eur_amount integer not null check (eur_amount > 0),
  tnd_amount integer not null check (tnd_amount > 0),
  stripe_price_id text,
  sales_enabled boolean not null default false,
  stripe_enabled boolean not null default false,
  transfer_enabled boolean not null default false
);
create table public.dalil_booklet_editions (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.dalil_booklet_catalog(slug),
  version text not null,
  published_at timestamptz not null,
  available boolean not null default false,
  html_path text not null unique check (html_path ~ '^[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+\.html$'),
  pdf_path text not null unique check (pdf_path ~ '^[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+\.pdf$'),
  unique(slug,version)
);
create index dalil_booklet_editions_release on public.dalil_booklet_editions(slug,published_at desc);
create table public.dalil_booklet_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  slug text not null references public.dalil_booklet_catalog(slug),
  method text not null check (method in ('stripe','transfer')),
  amount integer not null check(amount > 0),
  currency text not null,
  status text not null default 'pending' check(status in ('pending','paid','cancelled','refunded','disputed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updates_until timestamptz,
  purchased_edition uuid references public.dalil_booklet_editions(id),
  stripe_price_id text,
  stripe_session_id text unique,
  stripe_payment_intent text unique,
  transfer_reference text unique,
  verified_by uuid references auth.users(id),
  verified_event text unique,
  email_first_attempt_at timestamptz,
  email_sent_at timestamptz,
  email_provider_id text,
  check ((email_sent_at is null) = (email_provider_id is null)),
  check ((method='stripe' and currency='eur' and stripe_price_id is not null) or (method='transfer' and currency='tnd')),
  check (status <> 'paid' or (paid_at is not null and updates_until is not null and purchased_edition is not null)),
  check (paid_at is null or updates_until >= paid_at)
);
create unique index dalil_booklet_one_open_order on public.dalil_booklet_orders(user_id,slug) where status in ('pending','paid');
create index dalil_booklet_owner on public.dalil_booklet_orders(user_id,created_at desc);
create table public.dalil_booklet_receipts (
  order_id uuid primary key references public.dalil_booklet_orders(id) on delete cascade,
  channel text not null check (channel in ('biat','d17')),
  mime_type text not null check (mime_type in ('image/jpeg','image/png','application/pdf')),
  content bytea not null check (octet_length(content) between 8 and 1500000),
  submitted_at timestamptz not null default now()
);
alter table public.dalil_booklet_receipts enable row level security;
revoke all on public.dalil_booklet_receipts from public,anon,authenticated;
grant select,insert on public.dalil_booklet_receipts to service_role;
create table public.dalil_booklet_revocations (
  payment_intent text primary key,
  reason text not null check(reason in ('refunded','disputed')),
  event_id text not null unique,
  created_at timestamptz not null default now()
);
-- Browser roles have no table grants or policies, including for writes and TRUNCATE.
alter table public.dalil_booklet_catalog enable row level security;
alter table public.dalil_booklet_editions enable row level security;
alter table public.dalil_booklet_orders enable row level security;
alter table public.dalil_booklet_revocations enable row level security;
revoke all on public.dalil_booklet_catalog,public.dalil_booklet_editions,public.dalil_booklet_orders,public.dalil_booklet_revocations from public,anon,authenticated;
grant select,insert,update on public.dalil_booklet_catalog,public.dalil_booklet_editions,public.dalil_booklet_orders,public.dalil_booklet_revocations to service_role;
insert into public.dalil_booklet_catalog(slug,title,eur_amount,tnd_amount)
values ('route-des-ksour','La route des ksour',490,9900);
-- Private files; clients cannot directly use an existing broad storage policy for this bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('dalil-travel-booklets','dalil-travel-booklets',false,20971520,array['application/pdf','text/html']);
create policy dalil_booklet_storage_server_only on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'dalil-travel-booklets') with check (bucket_id <> 'dalil-travel-booklets');

create function public.dalil_booklet_create_order(p_user_id uuid,p_slug text,p_method text)
returns public.dalil_booklet_orders language plpgsql security invoker set search_path='' as $$
declare c public.dalil_booklet_catalog%rowtype; o public.dalil_booklet_orders%rowtype;
begin
  if p_user_id is null or p_method not in ('stripe','transfer') then raise exception 'invalid_order'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text || ':' || p_slug,0));
  select * into c from public.dalil_booklet_catalog where slug=p_slug and sales_enabled;
  if not found or (p_method='stripe' and (not c.stripe_enabled or c.stripe_price_id is null))
    or (p_method='transfer' and not c.transfer_enabled)
    or not exists(select 1 from public.dalil_booklet_editions e where e.slug=p_slug and e.available and e.published_at<=now())
  then raise exception 'sales_closed'; end if;
  select * into o from public.dalil_booklet_orders where user_id=p_user_id and slug=p_slug and status in ('pending','paid') for update;
  if found then
    if o.status='pending' and o.method<>p_method then raise exception 'existing_pending_order'; end if;
    return o;
  end if;
  insert into public.dalil_booklet_orders(user_id,slug,method,amount,currency,stripe_price_id)
  values(p_user_id,p_slug,p_method,case when p_method='stripe' then c.eur_amount else c.tnd_amount end,
    case when p_method='stripe' then 'eur' else 'tnd' end,case when p_method='stripe' then c.stripe_price_id end)
  returning * into o;
  return o;
end $$;

create function public.dalil_booklet_attach_stripe(p_order_id uuid,p_session_id text)
returns public.dalil_booklet_orders language plpgsql security invoker set search_path='' as $$
declare o public.dalil_booklet_orders%rowtype;
begin
  if p_session_id is null or p_session_id !~ '^cs_[A-Za-z0-9_]+$' then raise exception 'invalid_session'; end if;
  update public.dalil_booklet_orders set stripe_session_id=p_session_id
  where id=p_order_id and method='stripe' and status in ('pending','paid') and (stripe_session_id is null or stripe_session_id=p_session_id)
  returning * into o;
  if not found then raise exception 'session_conflict'; end if;
  return o;
end $$;

create function public.dalil_booklet_cancel_pending(p_order_id uuid,p_session_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.dalil_booklet_orders set status='cancelled',stripe_session_id=p_session_id
  where id=p_order_id and method='stripe' and status='pending' and (stripe_session_id is null or stripe_session_id=p_session_id);
  return found;
end $$;

-- Serialize against manual approval. A retry preserves the original item and timestamp.
create function public.dalil_booklet_submit_receipt(
  p_user_id uuid,p_order_id uuid,p_channel text,p_mime_type text,p_content bytea
)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.dalil_booklet_orders where id=p_order_id and user_id=p_user_id
    and method='transfer' and status='pending' for update;
  if not found then raise exception 'receipt_order_unavailable'; end if;
  insert into public.dalil_booklet_receipts(order_id,channel,mime_type,content)
  values(p_order_id,p_channel,p_mime_type,p_content)
  on conflict (order_id) do nothing;
  return true;
end $$;
revoke all on function public.dalil_booklet_submit_receipt(uuid,uuid,text,text,bytea) from public,anon,authenticated;
grant execute on function public.dalil_booklet_submit_receipt(uuid,uuid,text,text,bytea) to service_role;

-- Atomic confirmation. Browser parameters are never forwarded directly to this function.
create function public.dalil_booklet_mark_paid(p_order_id uuid,p_method text,p_amount integer,p_currency text,
  p_reference text,p_payment_intent text,p_actor uuid,p_paid_at timestamptz,p_event_id text)
returns public.dalil_booklet_orders language plpgsql security invoker set search_path='' as $$
declare o public.dalil_booklet_orders%rowtype; e public.dalil_booklet_editions%rowtype; rev text;
begin
  if p_method='stripe' then
    if p_payment_intent is null or p_payment_intent !~ '^pi_[A-Za-z0-9_]+$' then raise exception 'invalid_stripe_confirmation'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stripe:'||p_payment_intent,0));
  end if;
  select * into o from public.dalil_booklet_orders where id=p_order_id for update;
  if not found or o.method is distinct from p_method or o.amount is distinct from p_amount or o.currency is distinct from p_currency then raise exception 'payment_mismatch'; end if;
  if p_paid_at is null or p_paid_at < o.created_at - interval '5 minutes' or p_paid_at > now() + interval '5 minutes' then raise exception 'invalid_paid_at'; end if;
  if p_method='stripe' then
    if p_reference is null or p_reference !~ '^cs_[A-Za-z0-9_]+$' or p_payment_intent is null or p_payment_intent !~ '^pi_[A-Za-z0-9_]+$'
      or p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9_]+$' or (o.stripe_session_id is not null and o.stripe_session_id<>p_reference)
      or (o.stripe_payment_intent is not null and o.stripe_payment_intent<>p_payment_intent)
    then raise exception 'invalid_stripe_confirmation'; end if;
    -- The intent lock was acquired before the order lock.
    select reason into rev from public.dalil_booklet_revocations where payment_intent=p_payment_intent;
  elsif p_method='transfer' then
    if p_actor is null or p_reference is null or length(p_reference)<6 or length(p_reference)>120 or p_payment_intent is not null then raise exception 'invalid_transfer_confirmation'; end if;
    if not exists(select 1 from public.admins a where a.id=p_actor and a.role in ('admin','super_admin')) then raise exception 'admin_required'; end if;
    if o.transfer_reference is not null and o.transfer_reference<>p_reference then raise exception 'transfer_reference_conflict'; end if;
    if not exists(select 1 from public.dalil_booklet_receipts r where r.order_id=o.id) then raise exception 'receipt_required'; end if;
  else raise exception 'invalid_method'; end if;
  if o.status in ('refunded','disputed') then return o; end if;
  if rev is not null then
    update public.dalil_booklet_orders set status=rev,stripe_session_id=p_reference,stripe_payment_intent=p_payment_intent
    where id=o.id returning * into o;
    return o;
  end if;
  if o.status='paid' then
    if (p_method='stripe' and (o.stripe_session_id<>p_reference or o.stripe_payment_intent<>p_payment_intent))
      or (p_method='transfer' and o.transfer_reference<>p_reference) then raise exception 'duplicate_payment_conflict'; end if;
    return o;
  end if;
  if o.status<>'pending' then raise exception 'order_not_pending'; end if;
  select * into e from public.dalil_booklet_editions where slug=o.slug and available and published_at<=p_paid_at order by published_at desc,id desc limit 1;
  if not found then raise exception 'edition_missing'; end if;
  update public.dalil_booklet_orders set status='paid',paid_at=p_paid_at,updates_until=p_paid_at+interval '12 months',
    purchased_edition=e.id, stripe_session_id=case when p_method='stripe' then p_reference end,
    stripe_payment_intent=case when p_method='stripe' then p_payment_intent end,
    verified_event=case when p_method='stripe' then p_event_id end,
    transfer_reference=case when p_method='transfer' then p_reference end,
    verified_by=case when p_method='transfer' then p_actor end
  where id=o.id returning * into o;
  return o;
end $$;

-- A durable record keeps an ambiguous provider response separate from payment status.
-- Resend keeps an idempotency key for 24 hours. Never blindly replay beyond that window.
create function public.dalil_booklet_transfer_email(p_order_id uuid,p_provider_id text default null)
returns public.dalil_booklet_orders language plpgsql security invoker set search_path='' as $$
declare o public.dalil_booklet_orders%rowtype;
begin
  select * into o from public.dalil_booklet_orders
  where id=p_order_id and method='transfer' and status='paid' for update;
  if not found or o.email_sent_at is not null then return o; end if;
  if p_provider_id is null then
    update public.dalil_booklet_orders set email_first_attempt_at=coalesce(email_first_attempt_at,now())
    where id=p_order_id returning * into o;
  elsif o.email_first_attempt_at is not null and length(p_provider_id) between 1 and 200 then
    update public.dalil_booklet_orders set email_sent_at=now(),email_provider_id=p_provider_id
    where id=p_order_id returning * into o;
  end if;
  return o;
end $$;
revoke all on function public.dalil_booklet_transfer_email(uuid,text) from public,anon,authenticated;
grant execute on function public.dalil_booklet_transfer_email(uuid,text) to service_role;

create function public.dalil_booklet_revoke_stripe(p_payment_intent text,p_reason text,p_event_id text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_payment_intent is null or p_payment_intent !~ '^pi_[A-Za-z0-9_]+$' or p_reason not in ('refunded','disputed')
    or p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9_]+$' then raise exception 'invalid_revocation'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stripe:'||p_payment_intent,0));
  insert into public.dalil_booklet_revocations(payment_intent,reason,event_id) values(p_payment_intent,p_reason,p_event_id)
  on conflict(payment_intent) do nothing;
  update public.dalil_booklet_orders set status=(select reason from public.dalil_booklet_revocations where payment_intent=p_payment_intent)
  where method='stripe' and stripe_payment_intent=p_payment_intent and status in ('pending','paid');
  return true;
end $$;

-- Entitlement is checked for the authenticated buyer and an available edition.
-- No public file path is accepted from a request. Purchased editions do not expire.
create function public.dalil_booklet_eligible_file(p_user_id uuid,p_slug text)
returns table(version text,html_path text,pdf_path text) language sql stable security invoker set search_path='' as $$
  select e.version,e.html_path,e.pdf_path
  from public.dalil_booklet_orders o
  join public.dalil_booklet_editions initial on initial.id=o.purchased_edition and initial.slug=o.slug
  join public.dalil_booklet_editions e on e.slug=o.slug
  where o.user_id=p_user_id and o.slug=p_slug and o.status='paid'
    and e.available and e.published_at>=initial.published_at and e.published_at<=least(o.updates_until,now())
    and not exists(select 1 from public.dalil_booklet_revocations r where r.payment_intent=o.stripe_payment_intent)
  order by e.published_at desc,e.id desc limit 1
$$;
revoke all on function public.dalil_booklet_create_order(uuid,text,text),
  public.dalil_booklet_attach_stripe(uuid,text),
  public.dalil_booklet_cancel_pending(uuid,text),
  public.dalil_booklet_mark_paid(uuid,text,integer,text,text,text,uuid,timestamptz,text),
  public.dalil_booklet_revoke_stripe(text,text,text),
  public.dalil_booklet_eligible_file(uuid,text) from public,anon,authenticated;
grant execute on function public.dalil_booklet_create_order(uuid,text,text),
  public.dalil_booklet_attach_stripe(uuid,text),
  public.dalil_booklet_cancel_pending(uuid,text),
  public.dalil_booklet_mark_paid(uuid,text,integer,text,text,text,uuid,timestamptz,text),
  public.dalil_booklet_revoke_stripe(text,text,text),
  public.dalil_booklet_eligible_file(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
