-- Run only after the isolated test fixture in test-business-connect-rls.sql.
\ir ../docs/business-connect/qr-inbox-candidate.sql
update public.dalil_business_connect_pilots set enabled=true where scope_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into public.professional_profile_access(user_id,entreprise_id) values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
set role anon;
do $$ begin
  begin perform count(*) from public.dalil_business_connect_inbox; raise exception 'anon inbox read'; exception when insufficient_privilege then null; end;
  begin perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','Anon','','','anon@example.test',true,'bc-recontact-v1'); raise exception 'anon receive'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role service_role;
do $$ begin
  begin perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','No consent','','','a@example.test',false,'bc-recontact-v1'); raise exception 'no consent allowed'; exception when invalid_parameter_value then null; end;
  begin perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','Invalid','','','invalid',true,'bc-recontact-v1'); raise exception 'invalid email allowed'; exception when check_violation then null; end;
  if exists(select 1 from public.dalil_business_connect_receipts where id='10000000-0000-4000-8000-000000000001') then raise exception 'failed receipt persisted'; end if;
  perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','Visitor A','','','visitor-a@example.test',true,'bc-recontact-v1');
  perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','Replay','','','changed@example.test',true,'bc-recontact-v1');
  perform public.dalil_bc_receive('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10000000-0000-4000-8000-000000000002','Visitor B','','','visitor-b@example.test',true,'bc-recontact-v1');
  perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000003','Duplicate','','','revoked@example.test',true,'bc-recontact-v1');
  perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000004','Refuse','','','refuse@example.test',true,'bc-recontact-v1');
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select set_config('request.jwt.claims','{"is_anonymous":false}',false);
do $$ declare new_id uuid; n integer; begin
  if (select count(*) from public.dalil_business_connect_inbox)<>3 or exists(select 1 from public.dalil_business_connect_inbox where email='changed@example.test') then raise exception 'scope/replay failed'; end if;
  begin perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000005','Owner','','','owner@example.test',true,'bc-recontact-v1'); raise exception 'owner receive'; exception when insufficient_privilege then null; end;
  begin perform public.dalil_bc_accept('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10000000-0000-4000-8000-000000000002'); raise exception 'cross accept'; exception when insufficient_privilege then null; end;
  delete from public.dalil_business_connect_inbox where scope_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; get diagnostics n=row_count; if n<>0 then raise exception 'cross refuse'; end if;
  new_id:=public.dalil_bc_accept('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001');
  if not exists(select 1 from public.dalil_business_connect_contacts where id=new_id and email='visitor-a@example.test' and kind='prospect') then raise exception 'accept not saved'; end if;
  if exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000001') then raise exception 'accepted request remains'; end if;
  begin perform public.dalil_bc_accept('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000003'); raise exception 'duplicate accepted'; exception when unique_violation then null; end;
  if not exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000003') then raise exception 'duplicate request lost'; end if;
  delete from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000004'; get diagnostics n=row_count; if n<>1 then raise exception 'refusal failed'; end if;
end $$;
reset role;
set role service_role;
do $$ begin
 perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000001','Replay after accept','','','visitor-a@example.test',true,'bc-recontact-v1');
 if exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000001') then raise exception 'replay after accept'; end if;
end $$;
reset role;
update public.dalil_business_connect_pilots set enabled=false where scope_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role authenticated;
do $$ begin
  begin perform public.dalil_bc_accept('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000003'); raise exception 'paused accept'; exception when insufficient_privilege then null; end;
  if not exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000003') then raise exception 'paused request lost'; end if;
end $$;
reset role;
set role service_role;
do $$ begin
  begin perform public.dalil_bc_receive('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000006','Paused','','','paused@example.test',true,'bc-recontact-v1'); raise exception 'paused receive'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.dalil_business_connect_receipts(scope_id,id) select 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',gen_random_uuid() from generate_series(1,49);
set role service_role;
do $$ begin
  begin perform public.dalil_bc_receive('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10000000-0000-4000-8000-000000000007','Quota','','','quota@example.test',true,'bc-recontact-v1'); raise exception 'quota bypass' using errcode='22023'; exception when raise_exception then null; end;
end $$;
reset role;
update public.dalil_business_connect_inbox set expires_at=now()-interval '1 second' where id='10000000-0000-4000-8000-000000000003';
set role authenticated;
do $$ begin if exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000003') then raise exception 'expired read'; end if; end $$;
reset role;
set role service_role;
select public.dalil_bc_purge_expired();
do $$ begin if exists(select 1 from public.dalil_business_connect_inbox where id='10000000-0000-4000-8000-000000000003') then raise exception 'expired not purged'; end if; end $$;
reset role;
\echo 'Business Connect: inbox isolation, consent, atomic accept, replay, quota and expiry checks passed.'
