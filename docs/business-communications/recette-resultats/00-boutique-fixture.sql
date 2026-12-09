-- Disposable Auth database only. Minimal mirror of verified production column names/types, never real customer data.
do $$begin if current_database()<>'communications_auth_test' then raise exception 'not an Auth fixture database'; end if; end$$;
create table public.dalil_boutique_customer_orders(
 id uuid primary key, entreprise_id text not null,
 kind text not null check(kind in ('order','quote')),
 status text not null check(status in ('received','in_progress','confirmed','completed','rejected','cancelled')),
 created_at timestamptz not null, archived_at timestamptz, merchant_removed_at timestamptz, deleted_at timestamptz
);
alter table public.dalil_boutique_customer_orders enable row level security;
revoke all on public.dalil_boutique_customer_orders from public,anon,authenticated,service_role;
grant select(entreprise_id,kind,status,created_at,merchant_removed_at,deleted_at) on public.dalil_boutique_customer_orders to service_role;
