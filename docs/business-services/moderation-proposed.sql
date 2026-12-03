-- PROPOSAL ONLY: preserve the deployed admin moderation RPC and its existing grants.
-- Apply only after schema and full isolated moderation tests. No production execution.
CREATE OR REPLACE FUNCTION public.dalil_publish_moderated_boutique_product(p_request_id uuid, p_image_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_req public.dalil_boutique_product_requests%rowtype;
  v_id uuid;
  v_image_url text;
  v_suffix text;
begin
  if not (select public.dalil_boutique_is_admin()) then
    raise exception 'Administrator authorization required' using errcode='42501';
  end if;
  select * into v_req from public.dalil_boutique_product_requests
    where id=p_request_id for update;
  if not found then raise exception 'Proposal not found' using errcode='P0002'; end if;
  if v_req.status='approved' then
    select id into v_id from public.dalil_boutique_products where source_request_id=p_request_id;
    if v_id is not null then return v_id; end if;
    raise exception 'Inconsistent published proposal' using errcode='23514';
  end if;
  if v_req.status<>'pending' then raise exception 'Proposal no longer pending' using errcode='23514'; end if;
  if v_req.photo_path is null and v_req.catalogue_kind<>'service' then raise exception 'Photo required for public product' using errcode='23514'; end if;
  if not exists (
    select 1 from public.entreprise e
    where e.id=v_req.entreprise_id and e.approved is true
      and e.statut_publication='Publié' and e.statut_validation='publie'
  ) then raise exception 'Company not publicly approved' using errcode='23514'; end if;
  if v_req.catalogue_kind='service' and not exists (
    select 1 from public.entreprise e where e.id=v_req.entreprise_id and e.business_services_available is true and e.business_services_enabled is true
  ) then raise exception 'Services disabled' using errcode='23514'; end if;
  if v_req.photo_path is null then
    if p_image_path is not null then raise exception 'Unexpected image path' using errcode='23514'; end if;
    v_image_url=null;
  else
  v_suffix=lower(substring(v_req.photo_path from '(\.(jpg|jpeg|png|webp))
  if v_suffix is null then raise exception 'Unsupported photo extension' using errcode='23514'; end if;
  if p_image_path IS DISTINCT FROM ('boutique-approved/'||p_request_id::text||v_suffix) then
    raise exception 'Unexpected public image path' using errcode='23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id='dalil-boutique-submissions' and o.name=v_req.photo_path) then
    raise exception 'Private source image missing' using errcode='23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id='dalil-boutique-approved' and o.name=p_image_path) then
    raise exception 'Approved public image missing' using errcode='23514';
  end if;
  v_image_url='https://kmvjegbtroksjqaqliyv.supabase.co/storage/v1/object/public/dalil-boutique-approved/'||p_image_path;
  end if;
  insert into public.dalil_boutique_products
    (entreprise_id,title,description,category,image_url,mode,currency,price,status,approved_at,source_request_id,catalogue_kind)
  values (v_req.entreprise_id,v_req.title,v_req.description,v_req.category,v_image_url,
    v_req.mode,'TND',v_req.price,'approved',now(),v_req.id,v_req.catalogue_kind)
  returning id into v_id;
  update public.dalil_boutique_product_requests
    set status='approved',reviewed_at=now()
    where id=p_request_id and status='pending';
  if not found then raise exception 'Proposal state changed' using errcode='40001'; end if;
  return v_id;
end;
$function$
;
));
  if v_suffix is null then raise exception 'Unsupported photo extension' using errcode='23514'; end if;
  if p_image_path IS DISTINCT FROM ('boutique-approved/'||p_request_id::text||v_suffix) then
    raise exception 'Unexpected public image path' using errcode='23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id='dalil-boutique-submissions' and o.name=v_req.photo_path) then
    raise exception 'Private source image missing' using errcode='23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id='dalil-boutique-approved' and o.name=p_image_path) then
    raise exception 'Approved public image missing' using errcode='23514';
  end if;
  v_image_url='https://kmvjegbtroksjqaqliyv.supabase.co/storage/v1/object/public/dalil-boutique-approved/'||p_image_path;
  end if;
  insert into public.dalil_boutique_products
    (entreprise_id,title,description,category,image_url,mode,currency,price,status,approved_at,source_request_id,catalogue_kind)
  values (v_req.entreprise_id,v_req.title,v_req.description,v_req.category,v_image_url,
    v_req.mode,'TND',v_req.price,'approved',now(),v_req.id,v_req.catalogue_kind)
  returning id into v_id;
  update public.dalil_boutique_product_requests
    set status='approved',reviewed_at=now()
    where id=p_request_id and status='pending';
  if not found then raise exception 'Proposal state changed' using errcode='40001'; end if;
  return v_id;
end;
$function$
;
