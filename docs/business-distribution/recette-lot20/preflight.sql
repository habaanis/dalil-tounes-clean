-- Read-only pre-installation diagnostic. No business rows, credentials, or personal data.
BEGIN READ ONLY;
with expected(s,t,c,typ) as (values ('public','entreprise','id','text'),
('public','professional_profile_access','entreprise_id','text'),
('public','professional_profile_access','user_id','uuid'),
('public','dalil_business_connect_pilots','scope_id','text'),
('public','dalil_business_connect_pilots','enabled','bool'),
('public','dalil_business_connect_contacts','scope_id','text'),
('public','dalil_business_connect_contacts','id','uuid'),
('public','dalil_business_connect_contacts','name','text'),
('public','dalil_business_connect_contacts','company','text'),
('public','dalil_business_connect_contacts','kind','text'),
('public','dalil_boutique_products','entreprise_id','text'),
('public','dalil_boutique_products','id','uuid'),
('public','dalil_boutique_products','title','text'),
('public','dalil_boutique_products','description','text'),
('public','dalil_boutique_products','status','text'),
('public','dalil_boutique_products','approved_at','timestamptz'),
('public','dalil_boutique_products','catalogue_kind','text'),
('public','entreprise','approved','bool'),
('public','entreprise','statut_publication','text'),
('public','entreprise','statut_validation','text'),
('auth','users','id','uuid'),
('auth','users','is_anonymous','bool'),
('auth','users','deleted_at','timestamptz'),
('auth','users','banned_until','timestamptz'),
('auth','sessions','id','uuid'),
('auth','sessions','user_id','uuid'),
('auth','sessions','not_after','timestamptz')), checks as (
select 'column:'||e.s||'.'||e.t||'.'||e.c as check_name,coalesce(i.udt_name=e.typ,false) as ok from expected e left join information_schema.columns i on i.table_schema=e.s and i.table_name=e.t and i.column_name=e.c
union all select 'schema:distribution_private absent',not exists(select 1 from pg_namespace where nspname='distribution_private')
union all select 'rpc:namespace available',not exists(select 1 from pg_proc f join pg_namespace n on n.oid=f.pronamespace where n.nspname='public' and left(f.proname,length('dalil_distribution_'))='dalil_distribution_')
union all select 'trigger:name available',not exists(select 1 from pg_trigger tg join pg_class t on t.oid=tg.tgrelid join pg_namespace n on n.oid=t.relnamespace where n.nspname='public' and t.relname in ('entreprise','professional_profile_access','dalil_business_connect_pilots','dalil_business_connect_contacts','dalil_boutique_products') and tg.tgname in ('outlet_grant_changed','outlet_connect_changed','outlet_profile_changed','outlet_product_changed','outlet_contact_changed'))
union all select 'function:auth.uid',to_regprocedure('auth.uid()') is not null
union all select 'function:auth.jwt',to_regprocedure('auth.jwt()') is not null
union all select 'function:gen_random_uuid',to_regprocedure('gen_random_uuid()') is not null
union all select 'role:anon',exists(select 1 from pg_roles where rolname='anon')
union all select 'role:authenticated',exists(select 1 from pg_roles where rolname='authenticated')
union all select 'role:service_role',exists(select 1 from pg_roles where rolname='service_role')
union all select 'rls:'||c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('professional_profile_access','dalil_business_connect_pilots','dalil_business_connect_contacts','dalil_boutique_products')
union all select 'auth.users:id unique',exists(select 1 from pg_constraint k where k.conrelid='auth.users'::regclass and k.contype='p' and k.conkey=array[(select attnum from pg_attribute where attrelid='auth.users'::regclass and attname='id')]::smallint[])
) select check_name,ok from checks order by check_name;
ROLLBACK;
