-- Execute only on an isolated test database after 01-schema.sql.
-- These assertions are not a replacement for end-to-end payment tests.
begin;
do $$
declare t text; r text; f regprocedure;
begin
 foreach t in array array['dalil_booklet_catalog','dalil_booklet_editions','dalil_booklet_orders','dalil_booklet_revocations','dalil_booklet_receipts'] loop
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then raise exception 'RLS missing on %',t; end if;
  foreach r in array array['anon','authenticated'] loop
   if has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Unexpected client grant % on %',r,t; end if;
  end loop;
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'dalil_booklet_%' loop
  if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') then raise exception 'Unexpected client RPC grant %',f; end if;
 end loop;
 if exists(select 1 from storage.buckets where id='dalil-travel-booklets' and public) then raise exception 'Bucket is public'; end if;
 if exists(select 1 from public.dalil_booklet_catalog where sales_enabled or stripe_enabled or transfer_enabled) then raise exception 'Sales must default to closed'; end if;
end $$;
rollback;
