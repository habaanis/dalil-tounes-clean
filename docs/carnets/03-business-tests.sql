-- Only execute in an isolated test project after the schema and grant tests.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at)
values ('19000000-0000-4000-8000-000000000001','authenticated','authenticated','booklet-fixture-a@example.invalid',now(),now()),
       ('19000000-0000-4000-8000-000000000002','authenticated','authenticated','booklet-fixture-b@example.invalid',now(),now()),
       ('19000000-0000-4000-8000-000000000003','authenticated','authenticated','booklet-fixture-admin@example.invalid',now(),now());
insert into public.admins(id,role) values ('19000000-0000-4000-8000-000000000003','admin');
insert into public.dalil_booklet_editions(slug,version,published_at,available,html_path,pdf_path)
values ('route-des-ksour','fixture-1',now()-interval '2 days',true,'route-des-ksour/fixture-1.html','route-des-ksour/fixture-1.pdf');
update public.dalil_booklet_catalog set sales_enabled=true,stripe_enabled=true,transfer_enabled=true,stripe_price_id='price_fixture' where slug='route-des-ksour';
do $$
declare o public.dalil_booklet_orders%rowtype; a uuid:='19000000-0000-4000-8000-000000000001'; b uuid:='19000000-0000-4000-8000-000000000002'; staff uuid:='19000000-0000-4000-8000-000000000003';
 v text; p timestamptz; receipt bytea:=decode('89504e470d0a1a0a','hex');
begin
 o:=public.dalil_booklet_create_order(a,'route-des-ksour','stripe');
 if o.amount<>490 or o.currency<>'eur' or o.status<>'pending' then raise exception 'wrong initial order'; end if;
 if exists(select 1 from public.dalil_booklet_eligible_file(a,'route-des-ksour')) then raise exception 'pending entitlement leaked'; end if;
 begin
  perform public.dalil_booklet_mark_paid(o.id,'stripe',491,'eur','cs_fixture','pi_fixture',null,now(),'evt_fixture_wrong');
  raise exception 'wrong amount accepted';
 exception when others then if sqlerrm='wrong amount accepted' then raise; end if; end;
 o:=public.dalil_booklet_attach_stripe(o.id,'cs_fixture');
 o:=public.dalil_booklet_mark_paid(o.id,'stripe',490,'eur','cs_fixture','pi_fixture',null,now(),'evt_fixture_paid');
 if o.status<>'paid' or o.updates_until<>o.paid_at+interval '12 months' then raise exception 'wrong purchase'; end if;
 p:=o.paid_at;
 o:=public.dalil_booklet_mark_paid(o.id,'stripe',490,'eur','cs_fixture','pi_fixture',null,now(),'evt_fixture_repeat');
 if o.paid_at<>p then raise exception 'duplicate extended rights'; end if;
 select version into v from public.dalil_booklet_eligible_file(a,'route-des-ksour');
 if v is distinct from 'fixture-1' then raise exception 'owner denied'; end if;
 if exists(select 1 from public.dalil_booklet_eligible_file(b,'route-des-ksour')) then raise exception 'cross-account entitlement leaked'; end if;
 update public.dalil_booklet_editions set published_at=now()-interval '24 months' where version='fixture-1';
 update public.dalil_booklet_orders set created_at=now()-interval '23 months',paid_at=now()-interval '23 months',updates_until=now()-interval '11 months' where id=o.id;
 insert into public.dalil_booklet_editions(slug,version,published_at,available,html_path,pdf_path)
 values ('route-des-ksour','fixture-2',now()-interval '15 months',true,'route-des-ksour/fixture-2.html','route-des-ksour/fixture-2.pdf'),
 ('route-des-ksour','fixture-3',now()-interval '2 months',true,'route-des-ksour/fixture-3.html','route-des-ksour/fixture-3.pdf');
 select version into v from public.dalil_booklet_eligible_file(a,'route-des-ksour');
 if v is distinct from 'fixture-2' then raise exception 'expired updates lost original or leaked new version'; end if;
 perform public.dalil_booklet_revoke_stripe('pi_fixture','refunded','evt_fixture_refund');
 if exists(select 1 from public.dalil_booklet_eligible_file(a,'route-des-ksour')) then raise exception 'refund entitlement leaked'; end if;
 o:=public.dalil_booklet_create_order(b,'route-des-ksour','stripe');
 perform public.dalil_booklet_revoke_stripe('pi_fixture_early','disputed','evt_fixture_early');
 o:=public.dalil_booklet_mark_paid(o.id,'stripe',490,'eur','cs_fixture_early','pi_fixture_early',null,now(),'evt_fixture_early_paid');
 if o.status<>'disputed' or exists(select 1 from public.dalil_booklet_eligible_file(b,'route-des-ksour')) then raise exception 'out-of-order revocation failed'; end if;
 o:=public.dalil_booklet_create_order(a,'route-des-ksour','transfer');
 if o.amount<>9900 or o.currency<>'tnd' then raise exception 'incorrect transfer amount'; end if;
 begin
  perform public.dalil_booklet_submit_receipt(b,o.id,'d17','image/png',receipt);
  raise exception 'cross-account receipt accepted';
 exception when raise_exception then if sqlerrm<>'receipt_order_unavailable' then raise; end if; end;
 begin
  perform public.dalil_booklet_mark_paid(o.id,'transfer',9900,'tnd','BIAT FIXTURE',null,staff,now(),null);
  raise exception 'transfer without receipt accepted';
 exception when raise_exception then if sqlerrm<>'receipt_required' then raise; end if; end;
 perform public.dalil_booklet_submit_receipt(a,o.id,'d17','image/png',receipt);
 perform public.dalil_booklet_submit_receipt(a,o.id,'biat','image/png',receipt);
 if (select channel from public.dalil_booklet_receipts where order_id=o.id)<>'d17' then raise exception 'receipt overwritten'; end if;
 if exists(select 1 from public.dalil_booklet_eligible_file(a,'route-des-ksour')) then raise exception 'receipt unlocked unpaid PDF'; end if;
 begin
  perform public.dalil_booklet_mark_paid(o.id,'transfer',9900,'tnd','D17 FIXTURE',null,b,now(),null);
  raise exception 'non-admin approval accepted';
 exception when raise_exception then if sqlerrm<>'admin_required' then raise; end if; end;
 o:=public.dalil_booklet_mark_paid(o.id,'transfer',9900,'tnd','D17 FIXTURE',null,staff,now(),null);
 if o.status<>'paid' or not exists(select 1 from public.dalil_booklet_eligible_file(a,'route-des-ksour')) then raise exception 'validated transfer failed'; end if;
 if exists(select 1 from public.dalil_booklet_eligible_file(b,'route-des-ksour')) then raise exception 'transfer unlocked cross-account PDF'; end if;
 if o.email_first_attempt_at is not null or o.email_sent_at is not null then raise exception 'unexpected email attempt'; end if;
 o:=public.dalil_booklet_transfer_email(o.id,null);
 if o.email_first_attempt_at is null or o.email_sent_at is not null then raise exception 'email attempt not recorded'; end if;
 p:=o.email_first_attempt_at;
 o:=public.dalil_booklet_transfer_email(o.id,null);
 if o.email_first_attempt_at<>p then raise exception 'email retry window reset'; end if;
 o:=public.dalil_booklet_transfer_email(o.id,'provider_fixture');
 if o.email_sent_at is null or o.email_provider_id<>'provider_fixture' then raise exception 'email delivery not recorded'; end if;
 o:=public.dalil_booklet_transfer_email(o.id,'duplicate_fixture');
 if o.email_provider_id<>'provider_fixture' then raise exception 'email delivery overwritten'; end if;
end $$;
rollback;
