-- Run after the isolated inbox tests; never against a real project.
alter table public.entreprise add column approved boolean not null default true;
alter table public.entreprise add column statut_publication text not null default 'Publié';
grant select,update on public.entreprise to service_role;
\ir ../docs/business-connect/qr-public-guard-candidate.sql
-- Prior tests suspend pilot A. Reset only these fictional records.
update public.dalil_business_connect_pilots set enabled=true where scope_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
delete from public.dalil_business_connect_inbox;
delete from public.dalil_business_connect_receipts;
-- Opening the private address book never opens public QR intake.
set role service_role;
do $$ begin
  begin
    perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000096','Fixture','','','closed@example.test',true,'bc-recontact-v1');
    raise exception 'QR closed but accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.dalil_business_connect_pilots set qr_enabled=true where scope_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.entreprise set approved=false where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role service_role;
do $$ begin
  begin
    perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000098','Fixture','', '', 'guard@example.test',true,'bc-recontact-v1');
    raise exception 'unpublished request accepted';
  exception when insufficient_privilege then null;
  end;
  if exists(select 1 from public.dalil_business_connect_receipts) then raise exception 'blocked request stored'; end if;
end $$;
reset role;
update public.entreprise set approved=true where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role service_role;
do $$ begin
  if public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000098','Fixture','', '', 'guard@example.test',true,'bc-recontact-v1') is distinct from true then raise exception 'published request rejected'; end if;
end $$;
reset role;
set role authenticated;
do $$ begin
  begin
    perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000097','Fixture','', '', 'denied@example.test',true,'bc-recontact-v1');
    raise exception 'authenticated public intake bypass allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'Business Connect: atomic publication gate and server-only intake passed.'
