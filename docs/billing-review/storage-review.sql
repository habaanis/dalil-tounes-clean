-- LOT 61 REVIEW ONLY (requires separately reviewed exact-contact candidate): not an installed migration. Do not run until the owner of storage.objects
-- authorizes a dedicated policy change, real Auth/Storage tests and separate activation approval.
-- This draft is read-only for authenticated users. No uploads, public URLs, listing or signed URLs.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $$ begin
 if current_setting('dalil.billing_storage_review',true) is distinct from 'approved-after-review' then
  raise exception 'Separate storage review required';
 end if;
 if not exists(select 1 from pg_constraint where conrelid='dalil_billing_internal.dalil_billing_preview_pilots'::regclass and conname='billing_foundation_sealed' and convalidated and pg_get_constraintdef(oid)='CHECK (false)')
 or exists(select 1 from dalil_billing_internal.dalil_billing_preview_pilots) then raise exception 'Foundation not sealed'; end if;
 if not exists(select 1 from storage.buckets where id='dalil-billing-preview' and public is false) then raise exception 'Private bucket missing'; end if;
 if not exists(select 1 from information_schema.columns where table_schema='dalil_billing_internal' and table_name='dalil_billing_preview_pilots' and column_name='allowed_contact_id' and is_nullable='NO') then raise exception 'Exact-contact candidate missing'; end if;
 if to_regprocedure('storage.allow_any_operation(text[])') is null then raise exception 'Storage operation helper missing'; end if;
end $$;
create function dalil_billing_internal.dalil_billing_document_allowed(p_name text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); claims jsonb:=auth.jwt(); sid uuid;
begin
 if actor is null or claims->>'role' is distinct from 'authenticated' or claims->>'is_anonymous' is distinct from 'false'
 or coalesce(claims->>'session_id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 or coalesce(claims->>'exp','') !~ '^[0-9]{1,12}$'
 or p_name is null or length(p_name)>80 then return false; end if;
 if (claims->>'exp')::bigint<=extract(epoch from statement_timestamp()) then return false; end if;
 sid:=(claims->>'session_id')::uuid;
 return exists(select 1 from dalil_billing_internal.dalil_billing_preview_documents d
 join dalil_billing_internal.dalil_billing_preview_pilots p on p.scope_id=d.scope_id
 join public.professional_profile_access a on a.entreprise_id=p.entreprise_id and a.user_id=actor
 join public.dalil_business_connect_pilots c on c.scope_id=p.entreprise_id
 join public.dalil_business_connect_contacts fixture on fixture.id=p.allowed_contact_id and fixture.scope_id=p.entreprise_id
 join auth.users u on u.id=actor join auth.sessions s on s.user_id=u.id and s.id=sid
 where d.object_name=p_name and p.allowed_user_id=actor and p.enabled and c.enabled
 and fixture.name='RECETTE FACTURATION - CONTACT FICTIF' and fixture.email='billing-preview@example.invalid' and fixture.phone=''
 and u.is_anonymous is false and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())
 and (s.not_after is null or s.not_after>statement_timestamp()));
end $$;
revoke all on function dalil_billing_internal.dalil_billing_document_allowed(text) from public,anon,authenticated,service_role,authenticator;
-- Grants/policies below must be reviewed as a single transaction with an authorized Storage owner.
-- No grants on financial tables or other private functions. The seal remains in place.
grant usage on schema dalil_billing_internal to authenticated;
grant execute on function dalil_billing_internal.dalil_billing_document_allowed(text) to authenticated;
create policy dalil_billing_document_read on storage.objects as permissive for select to authenticated using
 (case when bucket_id='dalil-billing-preview' then storage.allow_any_operation(array['object.get_authenticated_info','object.get_authenticated']) and dalil_billing_internal.dalil_billing_document_allowed(name) else false end);
create policy dalil_billing_document_read_guard on storage.objects as restrictive for select to authenticated using
 (case when bucket_id='dalil-billing-preview' then storage.allow_any_operation(array['object.get_authenticated_info','object.get_authenticated']) and dalil_billing_internal.dalil_billing_document_allowed(name) else true end);
create policy dalil_billing_document_anon_guard on storage.objects as restrictive for select to anon using (bucket_id is distinct from 'dalil-billing-preview');
create policy dalil_billing_document_no_insert on storage.objects as restrictive for insert to anon,authenticated with check (bucket_id is distinct from 'dalil-billing-preview');
create policy dalil_billing_document_no_update on storage.objects as restrictive for update to anon,authenticated using (bucket_id is distinct from 'dalil-billing-preview') with check (bucket_id is distinct from 'dalil-billing-preview');
create policy dalil_billing_document_no_delete on storage.objects as restrictive for delete to anon,authenticated using (bucket_id is distinct from 'dalil-billing-preview');
-- This is NOT a complete activation migration. Verify default and inherited privileges,
-- test all existing buckets, no grants to the old bridge, no direct data access.
do $$ begin
 if exists(select 1 from (values ('anon'),('authenticated'),('service_role'),('authenticator')) as r(role_name)
 where has_function_privilege(role_name,'public.dalil_billing_port_request(text,text,jsonb)','EXECUTE')
 or has_function_privilege(role_name,'dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)','EXECUTE')
 or exists(select 1 from pg_class c where c.relnamespace='dalil_billing_internal'::regnamespace and c.relkind in ('r','v') and (has_table_privilege(role_name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(role_name,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))) then raise exception 'Unexpected financial access'; end if;
 if exists(select 1 from pg_proc f where f.pronamespace='dalil_billing_internal'::regnamespace and f.oid<>'dalil_billing_internal.dalil_billing_document_allowed(text)'::regprocedure and has_function_privilege('authenticated',f.oid,'EXECUTE')) then raise exception 'Unexpected private function grant'; end if;
 if exists(select 1 from dalil_billing_internal.dalil_billing_preview_pilots) then raise exception 'Unexpected pilot'; end if;
end $$;
-- Deliberate rollback: this file is a review draft only. Do not substitute COMMIT until authorized and tested.
rollback;
