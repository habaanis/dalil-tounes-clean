-- Additive candidate for the already installed private Business Connect pilot.
-- Test in the disposable fixture first. No activation or new public grants.
begin;
-- Private address book remains enabled independently of public intake.
alter table public.dalil_business_connect_pilots add column qr_enabled boolean not null default false;
create or replace function public.dalil_bc_receive(p_scope text,p_request uuid,p_name text,p_company text,p_phone text,p_email text,p_agreed boolean,p_notice text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_scope is null or p_request is null or p_agreed is distinct from true or p_notice is distinct from 'bc-recontact-v1' then
    raise exception 'invalid_request' using errcode='22023';
  end if;
  -- Lock the published profile for the duration of this transaction.
  -- An availability check in the Edge Function alone is not authoritative.
  perform 1 from public.entreprise where id=p_scope and approved=true and statut_publication='Publié' for share;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  -- Serialize intake for this profile, including quota checks.
  perform 1 from public.dalil_business_connect_pilots where scope_id=p_scope and enabled and qr_enabled for update;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  if exists(select 1 from public.dalil_business_connect_receipts where scope_id=p_scope and id=p_request) then return true; end if;
  if (select count(*) from public.dalil_business_connect_receipts where scope_id=p_scope and created_at>now()-interval '24 hours')>=50
    or (select count(*) from public.dalil_business_connect_inbox where scope_id=p_scope and expires_at>now())>=200 then
    raise exception 'intake_limit' using errcode='P0001';
  end if;
  insert into public.dalil_business_connect_receipts(scope_id,id) values(p_scope,p_request);
  insert into public.dalil_business_connect_inbox(scope_id,id,name,company,phone,email,notice_version)
  values(p_scope,p_request,btrim(coalesce(p_name,'')),btrim(coalesce(p_company,'')),btrim(coalesce(p_phone,'')),btrim(coalesce(p_email,'')),p_notice);
  return true;
end $$;
revoke all on function public.dalil_bc_receive(text,uuid,text,text,text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.dalil_bc_receive(text,uuid,text,text,text,text,boolean,text) to service_role;
commit;
