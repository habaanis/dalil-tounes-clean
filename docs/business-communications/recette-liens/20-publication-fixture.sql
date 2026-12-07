-- Minimal publication mirror, disposable Auth database only. Never copy real customers or catalogue.
do $$begin if current_database()<>'communications_auth_test' then raise exception 'not an Auth fixture database'; end if; end$$;
create table public.entreprise(id text primary key,slug text,slug_court text,approved boolean not null default false,statut_publication text,statut_validation text,cv_business_status text,business_services_available boolean not null default false,business_services_enabled boolean not null default false);
create table public.dalil_boutique_products(id uuid primary key,entreprise_id text not null references public.entreprise(id),title text,currency text,approved_at timestamptz,status text,catalogue_kind text,mode text,price numeric,image_url text,"position" integer not null default 0);
create schema business_services_private;
create table business_services_private.dalil_pilot_allowlist(scope_id text primary key references public.entreprise(id));
alter table public.entreprise enable row level security;
alter table public.dalil_boutique_products enable row level security;
alter table business_services_private.dalil_pilot_allowlist enable row level security;
revoke all on public.entreprise,public.dalil_boutique_products,business_services_private.dalil_pilot_allowlist from public,anon,authenticated,service_role;
grant usage on schema business_services_private to service_role;
grant select on public.entreprise,public.dalil_boutique_products to service_role;
-- Actual hosted privileges: service_role cannot execute the underlying private services reader or read the allowlist.
-- Fixture mirror of the observed public services reader: same scope, flags, allowlist, publication and limit.
create function business_services_private.dalil_read_services(p_scope text,p_limit integer,p_owner boolean)
returns table(id uuid,title text,currency text,approved_at timestamptz,mode text,price numeric,image_url text,"position" integer)
language sql stable security invoker set search_path='' as $f$
 select p.id,p.title,p.currency,p.approved_at,p.mode,p.price,p.image_url,p."position"
 from public.dalil_boutique_products p join public.entreprise b on b.id=p.entreprise_id
 join business_services_private.dalil_pilot_allowlist a on a.scope_id=b.id
 where p_owner is false and p.entreprise_id=p_scope and p.catalogue_kind='service' and p.status='approved' and p.approved_at<=now()
 and b.approved and b.statut_publication='Publié' and b.statut_validation='publie'
 and b.business_services_available and b.business_services_enabled
 order by p."position",p.id limit greatest(0,least(coalesce(p_limit,100),100))
$f$;
revoke all on function business_services_private.dalil_read_services(text,integer,boolean) from public,anon,authenticated,service_role;
create function public.dalil_public_services(p_scope text,p_limit integer default 100)
returns table(id uuid,title text,currency text,approved_at timestamptz,mode text,price numeric,image_url text,"position" integer)
language sql stable security invoker set search_path='' as $f$
 select * from business_services_private.dalil_read_services(p_scope,p_limit,false)
$f$;
revoke all on function public.dalil_public_services(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.dalil_public_services(text,integer) to service_role;
