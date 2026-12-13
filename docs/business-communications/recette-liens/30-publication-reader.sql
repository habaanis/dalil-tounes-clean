-- Private candidate; not a production migration. Reuse observed published-profile and catalogue rules.
begin;
-- Proposed, NOT applied in production. Read only the single scope_id column; do not grant EXECUTE on the existing private service reader or change its ACL.
grant select(scope_id) on business_services_private.dalil_pilot_allowlist to service_role;
create function dalil_communications_internal.read_campaign_publication(p_scope text,p_owner uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $f$
declare v_identifier text;v_products jsonb;v_services jsonb;
begin
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return null; end if;
 select case when btrim(b.slug_court) ~* '^[a-z0-9-]+$' then btrim(b.slug_court)
             when btrim(b.slug) ~* '^[a-z0-9-]+$' then btrim(b.slug)
             else btrim(b.id) end
 into v_identifier from public.entreprise b where b.id=p_scope and b.approved is true
 and b.statut_publication='Publié' and b.statut_validation='publie' and b.cv_business_status='published';
 if v_identifier is null or v_identifier !~* '^[a-z0-9][a-z0-9-]{0,159}$' then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'currency',p.currency,'approvedAt',p.approved_at) order by p."position",p.id),'[]'::jsonb)
 into v_products from (select id,title,currency,approved_at,mode,price,image_url,"position" from public.dalil_boutique_products
 where entreprise_id=p_scope and catalogue_kind='product' and status='approved' and approved_at<=statement_timestamp()
 order by "position",id limit 100) p
 where char_length(btrim(p.title)) between 1 and 200 and char_length(p.title)<=200 and p.currency='TND'
 and p.image_url like 'https://%' and (p.mode='quote' or (p.mode='order' and p.price>0 and p.price::text not in ('NaN','Infinity','-Infinity')));
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'currency',p.currency,'approvedAt',p.approved_at) order by p."position",p.id),'[]'::jsonb)
 into v_services from (
 select p.id,p.title,p.currency,p.approved_at,p.mode,p.price,p.image_url,p."position"
 from public.dalil_boutique_products p join public.entreprise b on b.id=p.entreprise_id
 join business_services_private.dalil_pilot_allowlist a on a.scope_id=b.id
 where p.entreprise_id=p_scope and p.catalogue_kind='service' and p.status='approved' and p.approved_at<=statement_timestamp()
 and b.approved is true and b.statut_publication='Publié' and b.statut_validation='publie'
 and b.business_services_available is true and b.business_services_enabled is true
 order by p."position",p.id limit 100) p
 where char_length(btrim(p.title)) between 1 and 200 and char_length(p.title)<=200 and p.currency='TND'
 and (p.image_url is null or p.image_url like 'https://%') and p.approved_at<=statement_timestamp()
 and (p.mode='quote' or (p.mode='order' and p.price>0 and p.price::text not in ('NaN','Infinity','-Infinity')));
 return jsonb_build_object('eligible',true,'profile',jsonb_build_object('brand','Dalil Tounes','scopeId',p_scope::text,'identifier',v_identifier,'published',true),'catalogue',jsonb_build_object('products',v_products,'services',v_services));
end $f$;

-- Recheck the same public snapshot immediately before incrementing. Never accept a browser snapshot.
create function dalil_communications_internal.record_published_campaign_redirect(p_code text,p_scope text,p_owner uuid,p_target text,p_snapshot jsonb) returns boolean
language plpgsql security invoker set search_path='' as $f$
declare v_current jsonb;
begin
 v_current:=dalil_communications_internal.read_campaign_publication(p_scope,p_owner);
 if v_current is null or p_snapshot is null or v_current is distinct from p_snapshot then return false; end if;
 if not coalesce(p_target='showcase'
  or (p_target='catalogue' and jsonb_array_length(v_current->'catalogue'->'products')>0)
  or exists(select 1 from jsonb_array_elements(v_current->'catalogue'->'products') x where 'product:'||(x->>'id')=p_target)
  or exists(select 1 from jsonb_array_elements(v_current->'catalogue'->'services') x where 'service:'||(x->>'id')=p_target),false) then return false; end if;
 return dalil_communications_internal.record_campaign_redirect(p_code,p_scope,p_owner,p_target);
end $f$;
revoke all on function dalil_communications_internal.read_campaign_publication(text,uuid),dalil_communications_internal.record_published_campaign_redirect(text,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.read_campaign_publication(text,uuid),dalil_communications_internal.record_published_campaign_redirect(text,text,uuid,text,jsonb) to service_role;
commit;
