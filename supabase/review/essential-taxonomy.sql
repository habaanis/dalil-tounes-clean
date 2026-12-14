-- Candidate for isolated review only. NOT a hosted migration.
-- Do not apply to production until the pilot, full RLS tests and owner approval.
begin;
create table public.dalil_category_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (char_length(slug) between 1 and 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label_fr text not null check (char_length(btrim(label_fr)) between 1 and 180 and label_fr !~ '[[:cntrl:]]'),
  label_ar text check (label_ar is null or (char_length(btrim(label_ar)) between 1 and 180 and label_ar !~ '[[:cntrl:]]')),
  legacy_value text check (legacy_value is null or (char_length(legacy_value) <= 500 and legacy_value !~ '[[:cntrl:]]')),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (
    label_ar is not null
    and lower(btrim(label_fr)) not in ('category','type','{}')
    and left(btrim(label_fr),1) not in ('{','[')
    and (legacy_value is null or (lower(btrim(legacy_value)) not in ('category','type','{}') and left(btrim(legacy_value),1) not in ('{','[')))
  )),
  unique (id,status),
  unique (slug)
);
create unique index dalil_category_pages_fr_unique on public.dalil_category_pages (lower(regexp_replace(btrim(label_fr),'[[:space:]]+',' ','g')));
create unique index dalil_category_pages_ar_unique on public.dalil_category_pages (lower(regexp_replace(btrim(label_ar),'[[:space:]]+',' ','g'))) where label_ar is not null;

create table public.dalil_business_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (char_length(slug) between 1 and 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label_fr text not null check (char_length(btrim(label_fr)) between 1 and 180 and label_fr !~ '[[:cntrl:]]'),
  label_ar text check (label_ar is null or (char_length(btrim(label_ar)) between 1 and 180 and label_ar !~ '[[:cntrl:]]')),
  legacy_value text check (legacy_value is null or (char_length(legacy_value) <= 500 and legacy_value !~ '[[:cntrl:]]')),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (
    label_ar is not null
    and lower(btrim(label_fr)) not in ('category','type','{}')
    and left(btrim(label_fr),1) not in ('{','[')
    and (legacy_value is null or (lower(btrim(legacy_value)) not in ('category','type','{}') and left(btrim(legacy_value),1) not in ('{','[')))
  )),
  unique (id,status),
  page_id uuid not null references public.dalil_category_pages(id) on delete restrict,
  required_parent_status text generated always as (case when status='published' then 'published'::text else null end) stored,
  foreign key (page_id,required_parent_status) references public.dalil_category_pages(id,status) on update restrict on delete restrict,
  unique (page_id,slug)
);
create unique index dalil_business_categories_fr_unique on public.dalil_business_categories (page_id, lower(regexp_replace(btrim(label_fr),'[[:space:]]+',' ','g')));
create unique index dalil_business_categories_ar_unique on public.dalil_business_categories (page_id, lower(regexp_replace(btrim(label_ar),'[[:space:]]+',' ','g'))) where label_ar is not null;

create table public.dalil_business_subcategories (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (char_length(slug) between 1 and 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label_fr text not null check (char_length(btrim(label_fr)) between 1 and 180 and label_fr !~ '[[:cntrl:]]'),
  label_ar text check (label_ar is null or (char_length(btrim(label_ar)) between 1 and 180 and label_ar !~ '[[:cntrl:]]')),
  legacy_value text check (legacy_value is null or (char_length(legacy_value) <= 500 and legacy_value !~ '[[:cntrl:]]')),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (
    label_ar is not null
    and lower(btrim(label_fr)) not in ('category','type','{}')
    and left(btrim(label_fr),1) not in ('{','[')
    and (legacy_value is null or (lower(btrim(legacy_value)) not in ('category','type','{}') and left(btrim(legacy_value),1) not in ('{','[')))
  )),
  unique (id,status),
  category_id uuid not null references public.dalil_business_categories(id) on delete restrict,
  required_parent_status text generated always as (case when status='published' then 'published'::text else null end) stored,
  foreign key (category_id,required_parent_status) references public.dalil_business_categories(id,status) on update restrict on delete restrict,
  unique (category_id,slug)
);
create unique index dalil_business_subcategories_fr_unique on public.dalil_business_subcategories (category_id, lower(regexp_replace(btrim(label_fr),'[[:space:]]+',' ','g')));
create unique index dalil_business_subcategories_ar_unique on public.dalil_business_subcategories (category_id, lower(regexp_replace(btrim(label_ar),'[[:space:]]+',' ','g'))) where label_ar is not null;
create table public.dalil_taxonomy_import_review (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('airtable','supabase_legacy')),
  kind text not null check (kind in ('page','category','subcategory')),
  raw_value text not null check (char_length(raw_value) between 1 and 500 and octet_length(raw_value)<=2000 and btrim(raw_value)<>'' and raw_value !~ '[[:cntrl:]]'),
  normalization_key text generated always as (lower(regexp_replace(btrim(raw_value),'[[:space:]]+',' ','g'))) stored,
  review_status text not null default 'pending' check (review_status in ('pending','reviewed','ignored')),
  notes text not null default '' check (char_length(notes)<=500 and notes !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  unique(source,kind,raw_value)
);
-- Only new relations are affected. Remove all direct default grants, including
-- historical integration roles; never change privileges on legacy relations.
do $acl$
declare r record;
begin
  for r in
    select c.oid::regclass as relation, a.grantee, pg_get_userbyid(a.grantee) as role_name
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
    where n.nspname='public' and c.relname in ('dalil_category_pages','dalil_business_categories','dalil_business_subcategories','dalil_taxonomy_import_review') and a.grantee<>c.relowner
  loop
    execute format('revoke all privileges on table %s from %s',r.relation,case when r.grantee=0 then 'PUBLIC' else quote_ident(r.role_name) end);
  end loop;
end
$acl$;
create function public.dalil_taxonomy_touch() returns trigger
language plpgsql security invoker set search_path='' as $touch$
begin
  new.version:=old.version+1;
  new.updated_at:=now();
  return new;
end
$touch$;
revoke all on function public.dalil_taxonomy_touch() from public,anon,authenticated,service_role;
alter table public.dalil_category_pages enable row level security;
grant select on public.dalil_category_pages to anon,authenticated;
grant insert (slug,label_fr,label_ar,legacy_value,sort_order,status) on public.dalil_category_pages to authenticated;
grant update (label_fr,label_ar,sort_order,status) on public.dalil_category_pages to authenticated;
create policy dalil_category_pages_published on public.dalil_category_pages for select to anon,authenticated using (status='published');
create policy dalil_category_pages_admin_read on public.dalil_category_pages for select to authenticated using ((select public.dalil_registration_is_admin()));
create policy dalil_category_pages_admin_insert on public.dalil_category_pages for insert to authenticated with check ((select public.dalil_registration_is_admin()));
create policy dalil_category_pages_admin_update on public.dalil_category_pages for update to authenticated using ((select public.dalil_registration_is_admin())) with check ((select public.dalil_registration_is_admin()));
create trigger dalil_category_pages_touch before update on public.dalil_category_pages for each row execute function public.dalil_taxonomy_touch();

alter table public.dalil_business_categories enable row level security;
grant select on public.dalil_business_categories to anon,authenticated;
grant insert (slug,label_fr,label_ar,legacy_value,sort_order,status,page_id) on public.dalil_business_categories to authenticated;
grant update (label_fr,label_ar,sort_order,status) on public.dalil_business_categories to authenticated;
create policy dalil_business_categories_published on public.dalil_business_categories for select to anon,authenticated using (status='published');
create policy dalil_business_categories_admin_read on public.dalil_business_categories for select to authenticated using ((select public.dalil_registration_is_admin()));
create policy dalil_business_categories_admin_insert on public.dalil_business_categories for insert to authenticated with check ((select public.dalil_registration_is_admin()));
create policy dalil_business_categories_admin_update on public.dalil_business_categories for update to authenticated using ((select public.dalil_registration_is_admin())) with check ((select public.dalil_registration_is_admin()));
create trigger dalil_business_categories_touch before update on public.dalil_business_categories for each row execute function public.dalil_taxonomy_touch();

alter table public.dalil_business_subcategories enable row level security;
grant select on public.dalil_business_subcategories to anon,authenticated;
grant insert (slug,label_fr,label_ar,legacy_value,sort_order,status,category_id) on public.dalil_business_subcategories to authenticated;
grant update (label_fr,label_ar,sort_order,status) on public.dalil_business_subcategories to authenticated;
create policy dalil_business_subcategories_published on public.dalil_business_subcategories for select to anon,authenticated using (status='published');
create policy dalil_business_subcategories_admin_read on public.dalil_business_subcategories for select to authenticated using ((select public.dalil_registration_is_admin()));
create policy dalil_business_subcategories_admin_insert on public.dalil_business_subcategories for insert to authenticated with check ((select public.dalil_registration_is_admin()));
create policy dalil_business_subcategories_admin_update on public.dalil_business_subcategories for update to authenticated using ((select public.dalil_registration_is_admin())) with check ((select public.dalil_registration_is_admin()));
create trigger dalil_business_subcategories_touch before update on public.dalil_business_subcategories for each row execute function public.dalil_taxonomy_touch();
alter table public.dalil_taxonomy_import_review enable row level security;
grant select on public.dalil_taxonomy_import_review to authenticated;
grant insert (source,kind,raw_value) on public.dalil_taxonomy_import_review to authenticated;
grant update (review_status,notes) on public.dalil_taxonomy_import_review to authenticated;
create policy taxonomy_import_admin_read on public.dalil_taxonomy_import_review for select to authenticated using ((select public.dalil_registration_is_admin()));
create policy taxonomy_import_admin_insert on public.dalil_taxonomy_import_review for insert to authenticated with check ((select public.dalil_registration_is_admin()));
create policy taxonomy_import_admin_update on public.dalil_taxonomy_import_review for update to authenticated using ((select public.dalil_registration_is_admin())) with check ((select public.dalil_registration_is_admin()));
commit;
