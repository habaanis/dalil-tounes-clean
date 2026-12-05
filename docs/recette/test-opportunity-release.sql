\set ON_ERROR_STOP on
do $guard$ begin if current_database()<>'dalil_opportunities_release_recipe' then raise exception 'isolated_release_fixture_required';end if;end $guard$;
-- Disposable fixtures only. No production rows or keys.
create table public.admins(id uuid primary key);
create table public.entreprise(id text primary key, approved boolean,cv_business_status text,telephone text,telephone2 text,whatsapp text,email text,email2 text);
create table public.professional_profile_access(user_id uuid not null,entreprise_id text not null,primary key(user_id,entreprise_id));
create table public.dalil_business_connect_pilots(scope_id text primary key,enabled boolean not null default false);
create table public.dalil_business_connect_contacts(id uuid primary key default gen_random_uuid(),scope_id text not null,name text not null,company text not null,phone text not null,email text not null,kind text not null,note text not null);
create table public.dalil_push_config(id smallint primary key,vapid_public_key text,vapid_private_key text);
grant usage on schema public to service_role;
grant select,insert,update,delete on public.admins,public.entreprise,public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_business_connect_contacts,public.dalil_push_config to service_role;
insert into public.admins values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000003');
insert into public.entreprise values('36f84b99-2c37-47d1-91ba-4c35cda8c1af',true,'published','+216 00000001','','','owner@example.invalid',''),('other-fixture',true,'published','','','','','');
insert into public.professional_profile_access values('00000000-0000-4000-8000-000000000001','36f84b99-2c37-47d1-91ba-4c35cda8c1af'),('00000000-0000-4000-8000-000000000002','36f84b99-2c37-47d1-91ba-4c35cda8c1af'),('00000000-0000-4000-8000-000000000003','other-fixture');
insert into public.dalil_business_connect_pilots select id,true from public.entreprise;
insert into public.dalil_push_config values(1,repeat('A',87),'fake_key_never_sent');
-- Minimal previous completed transport evidence. The real trial migration remains unchanged.
create schema dalil_opportunity_transport_trial;
create table dalil_opportunity_transport_trial.settings(enabled boolean);
create table dalil_opportunity_transport_trial.devices(endpoint text,p256dh text,auth text);
create table dalil_opportunity_transport_trial.deliveries(state text);
insert into dalil_opportunity_transport_trial.settings values(false);
insert into dalil_opportunity_transport_trial.deliveries values('sent');
\ir opportunites-commerciales-release-closed.sql
\ir opportunites-commerciales-release-consent.sql
do $test$
begin
 if exists(select 1 from dalil_opportunities_pilot.settings where enabled) or exists(select 1 from dalil_opportunities_pilot.push_settings where enabled)
 or exists(select 1 from dalil_opportunities_pilot.requests) or exists(select 1 from dalil_opportunities_pilot.wallets) or exists(select 1 from dalil_opportunities_pilot.push_devices)
 or exists(select 1 from public.dalil_business_connect_contacts)
 or has_schema_privilege('authenticated','dalil_opportunities_pilot','USAGE')
 or has_function_privilege('authenticated','public.dalil_opportunities_release_dispatch(text,jsonb)','execute')
 or has_function_privilege('anon','public.dalil_opportunities_worker_dispatch(text,jsonb)','execute')
 or has_table_privilege('service_role','dalil_opportunities_pilot.release_scope','UPDATE')
 or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='dalil_opportunities_pilot' and c.relkind='r' and not c.relrowsecurity)
 then raise exception 'release_not_closed';end if;
end $test$;
begin;
set local role service_role;
do $test$
declare a constant uuid:='00000000-0000-4000-8000-000000000001'; p constant uuid:='00000000-0000-4000-8000-000000000002'; foreign_actor constant uuid:='00000000-0000-4000-8000-000000000003';
 s constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; ep constant text:='https://fcm.googleapis.com/fcm/send/fixture-release-only';
 rid uuid; selfid uuid; claim jsonb; item jsonb; token text; report_id uuid;
begin
 if public.dalil_opportunities_release_dispatch('release_status',jsonb_build_array(p,s))->0->'result'->>'enabled'<>'false' then raise exception 'status_not_closed';end if;
 if dalil_opportunities_pilot.release_issue_token() is not null then raise exception 'closed_worker_issued_token';end if;
 begin perform public.dalil_opportunities_release_dispatch('admin_snapshot',jsonb_build_array(foreign_actor));raise exception 'expected_failure';exception when others then if sqlerrm<>'forbidden' then raise;end if;end;
 update dalil_opportunities_pilot.settings set enabled=true where singleton;
 update dalil_opportunities_pilot.push_settings set enabled=true where singleton;
 perform public.dalil_opportunities_release_dispatch('enroll',jsonb_build_array(a,s,true));
 begin perform public.dalil_opportunities_release_dispatch('enroll',jsonb_build_array(a,'other-fixture',true));raise exception 'expected_failure';exception when foreign_key_violation then null;end;
 perform public.dalil_opportunities_release_dispatch('push_subscribe',jsonb_build_array(p,s,ep,repeat('A',87),repeat('B',22),'fr',true));
 selfid:=(public.dalil_opportunities_release_dispatch('submit',jsonb_build_array(a,'phone','individual','Self fixture','Fictitious','Traiteur','Sousse','Sousse','normal',current_date+3,null,null,'FIXTURE','','+21600000001','','',true))->0->>'result')::uuid;
 begin perform public.dalil_opportunities_release_dispatch('approve',jsonb_build_array(a,selfid,jsonb_build_array(s)));raise exception 'expected_failure';exception when others then if sqlerrm<>'self_contact' then raise;end if;end;
 rid:=(public.dalil_opportunities_release_dispatch('submit',jsonb_build_array(a,'phone','individual','Synthetic opportunity','Fictitious','Traiteur','Sousse','Sousse','normal',current_date+3,null,null,'FIXTURE','','+21600000002','','',true))->0->>'result')::uuid;
 if dalil_opportunities_pilot.release_issue_token() is not null then raise exception 'unapproved_request_queued';end if;
 perform public.dalil_opportunities_release_dispatch('approve',jsonb_build_array(a,rid,jsonb_build_array(s)));
 token:=dalil_opportunities_pilot.release_issue_token();
 if token is null or not public.dalil_opportunities_release_consume(token) or public.dalil_opportunities_release_consume(token) then raise exception 'worker_token';end if;
 claim:=public.dalil_opportunities_worker_dispatch('push_claim','[]')->0->'result';
 if claim='null'::jsonb or claim is null then raise exception 'missing_claim';end if;
 item:=public.dalil_opportunities_worker_dispatch('push_prepare',jsonb_build_array(claim->>'id',claim->>'claim'))->0->'result';
 if item->>'endpoint' is distinct from ep or item ?| array['name','phone','email','title','description','request_id'] then raise exception 'unsafe_push_payload';end if;
 if public.dalil_opportunities_worker_dispatch('push_ack',jsonb_build_array(claim->>'id',claim->>'claim','sent'))->0->'result'<>'true'::jsonb then raise exception 'ack_failed';end if;
 if dalil_opportunities_pilot.release_issue_token() is not null or (select count(*) from dalil_opportunities_pilot.push_queue)<>1 then raise exception 'duplicate_delivery';end if;
 if public.dalil_opportunities_release_dispatch('notifications',jsonb_build_array(p,s))->0->>'request_id'<>rid::text then raise exception 'missing_notification';end if;
 if public.dalil_opportunities_release_dispatch('unlock',jsonb_build_array(p,rid,s))->0->>'result'<>'unlocked' then raise exception 'unlock_failed';end if;
 if public.dalil_opportunities_release_dispatch('unlock',jsonb_build_array(p,rid,s))->0->>'result'<>'already_unlocked' or dalil_opportunities_pilot.credit_balance(p,s)<>4 then raise exception 'duplicate_debit';end if;
 if (select count(*) from public.dalil_business_connect_contacts)<>1 then raise exception 'contact_missing';end if;
 perform public.dalil_opportunities_release_dispatch('report',jsonb_build_array(p,rid,s,'invalid_contact'));
 select id into report_id from dalil_opportunities_pilot.reports where request_id=rid;
 perform public.dalil_opportunities_release_dispatch('decide_report',jsonb_build_array(a,report_id,true,'invalid_contact','Fixture only'));
 if dalil_opportunities_pilot.credit_balance(p,s)<>5 or exists(select 1 from public.dalil_business_connect_contacts) then raise exception 'refund_failed';end if;
 perform public.dalil_opportunities_release_dispatch('push_unsubscribe',jsonb_build_array(p,s,ep));
 if exists(select 1 from dalil_opportunities_pilot.push_devices where endpoint is not null) then raise exception 'revocation_failed';end if;
 perform public.dalil_opportunities_release_dispatch('push_subscribe',jsonb_build_array(p,s,ep,repeat('A',87),repeat('B',22),'fr',true));
 perform public.dalil_opportunities_release_dispatch('set_enrollment',jsonb_build_array(a,s,false,false));
 perform public.dalil_opportunities_release_dispatch('set_enrollment',jsonb_build_array(a,s,true,true));
 if exists(select 1 from dalil_opportunities_pilot.push_devices where endpoint is not null) then raise exception 'suspension_restored_consent';end if;
end $test$;
rollback;
