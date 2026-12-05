-- psql -X -v ON_ERROR_STOP=1 -d dalil_opportunities_recipe -f test-opportunites-commerciales-backend.sql
-- Fresh LOCAL database only, using a local PostgreSQL administrator. Never Supabase production.
\set ON_ERROR_STOP on
do $guard$
begin
  if current_database() <> 'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if;
end $guard$;
-- Minimal synthetic equivalents of the existing tables. CREATE without IF NOT EXISTS:
-- fail if the database is not empty. No production data is read or copied.
create table public.admins(id uuid primary key);
create table public.entreprise(id text primary key, approved boolean, cv_business_status text);
create table public.professional_profile_access(user_id uuid not null,entreprise_id text not null,primary key(user_id,entreprise_id));
create table public.dalil_business_connect_pilots(scope_id text primary key,enabled boolean not null default false);
create table public.dalil_business_connect_contacts(
 id uuid primary key default gen_random_uuid(),scope_id text not null references public.dalil_business_connect_pilots(scope_id),
 name text not null default '' check(char_length(name)<=150 and name<>'TEST_FAIL'),
 company text not null default '',phone text not null default '',email text not null default '',kind text not null default 'client',note text not null default '',
 check(kind in ('client','prospect','partner','supplier')),check(btrim(name)<>'' or btrim(company)<>''),check(btrim(phone)<>'' or btrim(email)<>'')
);
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
 if not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls) then raise exception 'fixture_requires_bypassrls_role'; end if;
end $roles$;
grant usage on schema public to service_role;
grant select,insert,update,delete on public.admins,public.entreprise,public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_business_connect_contacts to service_role;
insert into public.admins values('00000000-0000-0000-0000-000000000001');
insert into public.entreprise select 'demo-'||i,true,'published' from generate_series(1,5)i;
insert into public.dalil_business_connect_pilots select id,true from public.entreprise;
insert into public.professional_profile_access select ('00000000-0000-0000-0000-00000000000'||(i+1))::uuid,'demo-'||i from generate_series(1,5)i;
\ir opportunites-commerciales-backend.sql
do $permissions$
begin
 if has_schema_privilege('anon','dalil_opportunities_pilot','USAGE') or has_schema_privilege('authenticated','dalil_opportunities_pilot','USAGE') then raise exception 'schema_exposed'; end if;
 if has_table_privilege('authenticated','dalil_opportunities_pilot.private_contacts','SELECT') or has_table_privilege('anon','dalil_opportunities_pilot.wallets','UPDATE') then raise exception 'table_exposed'; end if;
 if has_function_privilege('authenticated','dalil_opportunities_pilot.unlock(uuid,uuid,text)','EXECUTE') then raise exception 'unlock_exposed'; end if;
end $permissions$;
begin;
set local role service_role;
do $tests$
declare
 admin_id constant uuid:='00000000-0000-0000-0000-000000000001';
 p1 constant uuid:='00000000-0000-0000-0000-000000000002';
 p2 constant uuid:='00000000-0000-0000-0000-000000000003';
 p3 constant uuid:='00000000-0000-0000-0000-000000000004';
 p4 constant uuid:='00000000-0000-0000-0000-000000000005';
 p5 constant uuid:='00000000-0000-0000-0000-000000000006';
 rid uuid; rid2 uuid; fail_id uuid; report_id uuid; i integer;
begin
 -- Pilot starts closed.
 begin perform dalil_opportunities_pilot.enroll(admin_id,'demo-1',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'pilot_disabled' then raise; end if; end;
 update dalil_opportunities_pilot.settings set enabled=true where singleton;
 -- Enrollment requires explicit consent, actual admin and existing professional account.
 begin perform dalil_opportunities_pilot.enroll(p1,'demo-1',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform dalil_opportunities_pilot.enroll(admin_id,'demo-1',false); raise exception 'expected_failure'; exception when others then if sqlerrm<>'consent_required' then raise; end if; end;
 for i in 1..5 loop
   if dalil_opportunities_pilot.enroll(admin_id,'demo-'||i,true)<>'enrolled' then raise exception 'enrollment_failed'; end if;
 end loop;
 if dalil_opportunities_pilot.enroll(admin_id,'demo-1',true)<>'already_enrolled' or dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>5 then raise exception 'duplicate_grant'; end if;
 -- All data below is fictitious. A valid-looking test number must never be contacted.
 begin perform dalil_opportunities_pilot.submit(admin_id,'phone','individual','Sans consentement','Test','Coiffure','Mahdia','Mahdia','urgent',current_date+2,null,null,'DEMO','','20000000','','',false); raise exception 'expected_failure'; exception when others then if sqlerrm<>'consent_required' then raise; end if; end;
 rid:=dalil_opportunities_pilot.submit(admin_id,'phone','individual','Demande fictive','Prestation fictive','Coiffure','Mahdia','Mahdia','urgent',current_date+2,null,null,'DEMO','','20000000','','',true);
 begin perform dalil_opportunities_pilot.submit(admin_id,'whatsapp','individual','Demande fictive','Prestation fictive','Coiffure','Mahdia','Mahdia','urgent',current_date+2,null,null,'DEMO','','00216 20 000 000','','',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'duplicate' then raise; end if; end;
 if (select count(*) from dalil_opportunities_pilot.list_opportunities(p1,'demo-1'))<>0 then raise exception 'pending_visible'; end if;
 if (select count(*) from dalil_opportunities_pilot.list_notifications(p1,'demo-1'))<>0 then raise exception 'pending_notification'; end if;
 perform dalil_opportunities_pilot.approve(admin_id,rid,array['demo-1','demo-2','demo-3','demo-4']);
 if (select count(*) from dalil_opportunities_pilot.list_opportunities(p1,'demo-1'))<>1 then raise exception 'invitation_missing'; end if;
 if (select count(*) from dalil_opportunities_pilot.list_opportunities(p5,'demo-5'))<>0 then raise exception 'uninvited_visible'; end if;
 if exists(select 1 from public.dalil_business_connect_contacts) then raise exception 'premature_disclosure'; end if;
 -- In-app invitations: one alert per matching scope, no public contact data or charge.
 if (select count(*) from dalil_opportunities_pilot.list_notifications(p1,'demo-1'))<>1 then raise exception 'missing_notification'; end if;
 if (select count(*) from dalil_opportunities_pilot.list_notifications(p5,'demo-5'))<>0 then raise exception 'foreign_notification'; end if;
 if exists(select 1 from dalil_opportunities_pilot.list_notifications(p1,'demo-1') n where to_jsonb(n)?|array['phone','email','name','description','contact_name','private_contacts']) then raise exception 'notification_private_data'; end if;
 if exists(select 1 from dalil_opportunities_pilot.list_notifications(p1,'demo-1') n where n.read_at is not null) then raise exception 'initially_read'; end if;
 begin perform * from dalil_opportunities_pilot.list_notifications(p2,'demo-1'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform dalil_opportunities_pilot.mark_notification_read(p5,rid,'demo-5'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'ineligible' then raise; end if; end;
 if dalil_opportunities_pilot.mark_notification_read(p1,rid,'demo-1')<>'read' then raise exception 'mark_read_failed'; end if;
 if dalil_opportunities_pilot.mark_notification_read(p1,rid,'demo-1')<>'already_read' then raise exception 'duplicate_read_failed'; end if;
 if not exists(select 1 from dalil_opportunities_pilot.list_notifications(p1,'demo-1') n where n.read_at is not null) then raise exception 'read_not_saved'; end if;
 if exists(select 1 from dalil_opportunities_pilot.list_notifications(p2,'demo-2') n where n.read_at is not null) then raise exception 'another_account_marked_read'; end if;
 if dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>5 or exists(select 1 from public.dalil_business_connect_contacts) then raise exception 'reading_charged_or_disclosed'; end if;

 begin perform dalil_opportunities_pilot.unlock(p1,rid,'demo-2'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform dalil_opportunities_pilot.unlock(p5,rid,'demo-5'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'ineligible' then raise; end if; end;
 if dalil_opportunities_pilot.unlock(p1,rid,'demo-1')<>'unlocked' then raise exception 'unlock_failed'; end if;
 if dalil_opportunities_pilot.unlock(p1,rid,'demo-1')<>'already_unlocked' or dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>4 then raise exception 'duplicate_debit'; end if;
 if (select count(*) from public.dalil_business_connect_contacts where scope_id='demo-1' and kind='prospect')<>1 then raise exception 'contact_missing_or_duplicated'; end if;
 perform dalil_opportunities_pilot.unlock(p2,rid,'demo-2');
 perform dalil_opportunities_pilot.unlock(p3,rid,'demo-3');
 begin perform dalil_opportunities_pilot.unlock(p4,rid,'demo-4'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'full' then raise; end if; end;
 -- Refused quote cannot by itself refund a credit.
 perform dalil_opportunities_pilot.report(p1,rid,'demo-1','quote_refused');
 select id into report_id from dalil_opportunities_pilot.reports where request_id=rid and scope_id='demo-1' and status='pending';
 if dalil_opportunities_pilot.decide_report(admin_id,report_id,true,'quote_refused','')<>'rejected' then raise exception 'bad_refund'; end if;
 if dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>4 then raise exception 'unjustified_refund'; end if;
 perform dalil_opportunities_pilot.report(p1,rid,'demo-1','invalid_contact');
 select id into report_id from dalil_opportunities_pilot.reports where request_id=rid and scope_id='demo-1' and status='pending';
 begin perform dalil_opportunities_pilot.decide_report(admin_id,report_id,true,'invalid_contact',''); raise exception 'expected_failure'; exception when others then if sqlerrm<>'verification_note_required' then raise; end if; end;
 if dalil_opportunities_pilot.decide_report(admin_id,report_id,true,'invalid_contact','Fictitious independent verification')<>'refunded' then raise exception 'refund_failed'; end if;
 if dalil_opportunities_pilot.decide_report(admin_id,report_id,true,'invalid_contact','Fictitious independent verification')<>'refunded' or dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>5 then raise exception 'duplicate_refund'; end if;
 begin perform dalil_opportunities_pilot.unlock(p4,rid,'demo-4'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'full' then raise; end if; end;
 -- Withdrawal removes only auto-generated entries and blocks new unlocks.
 insert into public.dalil_business_connect_contacts(scope_id,name,phone,kind) values('demo-2','Manual DEMO','20000000','prospect');
 perform dalil_opportunities_pilot.close_request(admin_id,rid,true);
 if exists(select 1 from dalil_opportunities_pilot.list_notifications(p2,'demo-2') n where n.request_id=rid) then raise exception 'withdrawn_notification_visible'; end if;
 begin perform dalil_opportunities_pilot.mark_notification_read(p2,rid,'demo-2'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'unavailable' then raise; end if; end;
 if exists(select 1 from dalil_opportunities_pilot.private_contacts where request_id=rid) or (select count(*) from public.dalil_business_connect_contacts)<>1 then raise exception 'withdrawal_cleanup_failed'; end if;
 begin perform dalil_opportunities_pilot.unlock(p4,rid,'demo-4'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'unavailable' then raise; end if; end;
 -- Transaction rollback if the existing contact book rejects an insert.
 fail_id:=dalil_opportunities_pilot.submit(admin_id,'phone','individual','Test rollback','Fictitious','Coiffure','Mahdia','Mahdia','normal',current_date+7,null,null,'TEST_FAIL','','20000001','','',true);
 perform dalil_opportunities_pilot.approve(admin_id,fail_id,array['demo-1']);
 begin perform dalil_opportunities_pilot.unlock(p1,fail_id,'demo-1'); raise exception 'expected_failure'; exception when check_violation then null; end;
 if dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>5 or exists(select 1 from dalil_opportunities_pilot.disclosures where request_id=fail_id) then raise exception 'non_atomic_unlock'; end if;
 -- Suspension preserves the balance but prevents subsequent unlock.
 rid2:=dalil_opportunities_pilot.submit(admin_id,'site','individual','Test suspension','Fictitious','Coiffure','Mahdia','Mahdia','normal',current_date+7,null,null,'DEMO','','20000002','','',true);
 perform dalil_opportunities_pilot.approve(admin_id,rid2,array['demo-1']);
 perform dalil_opportunities_pilot.set_enrollment(admin_id,'demo-1',false,false);
 begin perform * from dalil_opportunities_pilot.list_notifications(p1,'demo-1'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'ineligible' then raise; end if; end;
 begin perform dalil_opportunities_pilot.unlock(p1,rid2,'demo-1'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'ineligible' then raise; end if; end;
 perform dalil_opportunities_pilot.set_enrollment(admin_id,'demo-1',true,true);
 perform dalil_opportunities_pilot.unlock(p1,rid2,'demo-1');
 if dalil_opportunities_pilot.credit_balance(p1,'demo-1')<>4 then raise exception 'bad_resume_balance'; end if;
 -- Expiration and financial audit.
 update dalil_opportunities_pilot.requests set expires_at=now()-interval '1 second' where id=rid2;
 if exists(select 1 from dalil_opportunities_pilot.list_notifications(p1,'demo-1') n where n.request_id=rid2) then raise exception 'expired_notification_visible'; end if;
 raise notice 'All notification inbox assertions passed';
 if (select count(*) from dalil_opportunities_pilot.list_opportunities(p1,'demo-1'))<>1 then raise exception 'expiry_filter_failed'; end if; -- only fail_id remains visible
 if exists(select 1 from dalil_opportunities_pilot.wallets w where w.balance<>(select coalesce(sum(l.delta),0) from dalil_opportunities_pilot.ledger l where l.scope_id=w.scope_id)) then raise exception 'ledger_mismatch'; end if;
 raise notice 'All sequential backend recipe assertions passed';
end $tests$;
rollback;
-- Concurrency checks must also run with separate PostgreSQL connections:
-- fourth simultaneous unlock, same professional double-click, two requests on same wallet,
-- concurrent withdrawal/refund and unlock, suspension during unlock. No production execution.
