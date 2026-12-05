-- Synthetic data only, same disposable DB as the preceding opportunity tests.
\set ON_ERROR_STOP on
create table public.dalil_push_config(id smallint primary key,vapid_public_key text,vapid_private_key text);
insert into public.dalil_push_config values(1,repeat('A',87),'fixture_not_a_private_key');
grant select(id,vapid_public_key) on public.dalil_push_config to service_role;
\ir opportunites-commerciales-push.sql
begin;
do $test$
declare admin constant uuid:='00000000-0000-0000-0000-000000000001';
 a constant uuid:='00000000-0000-0000-0000-000000000002';
 b constant uuid:='00000000-0000-0000-0000-000000000003';
 ep constant text:='https://fcm.googleapis.com/fcm/send/fixture-opportunity-a';
 ep2 constant text:='https://fcm.googleapis.com/fcm/send/fixture-opportunity-b';
 pubkey constant text:=repeat('A',87);
 authkey constant text:=repeat('B',22);
 rid uuid; rid2 uuid; did uuid; claim jsonb; item jsonb; before_balance integer;
begin
 update dalil_opportunities_pilot.settings set enabled=true where singleton;
 -- Prior concurrency fixtures leave synthetic wallets enrolled. Create distinct scopes.
 insert into public.entreprise(id,approved,cv_business_status) values('push-demo-a',true,'published'),('push-demo-b',true,'published');
 insert into public.dalil_business_connect_pilots(scope_id,enabled) values('push-demo-a',true),('push-demo-b',true);
 insert into public.professional_profile_access(user_id,entreprise_id) values(a,'push-demo-a'),(b,'push-demo-b');
 perform dalil_opportunities_pilot.enroll(admin,'push-demo-a',true);
 perform dalil_opportunities_pilot.enroll(admin,'push-demo-b',true);
 before_balance:=dalil_opportunities_pilot.credit_balance(a,'push-demo-a');
 begin perform dalil_opportunities_pilot.push_subscribe(a,'push-demo-a',ep,pubkey,authkey,'fr',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'push_disabled' then raise; end if; end;
 if dalil_opportunities_pilot.push_config(a,'push-demo-a')<>jsonb_build_object('enabled',false) then raise exception 'push_config_not_closed'; end if;
 update dalil_opportunities_pilot.push_settings set enabled=true where singleton;
 if dalil_opportunities_pilot.push_config(a,'push-demo-a')<>jsonb_build_object('enabled',true,'publicKey',pubkey) then raise exception 'push_config_invalid'; end if;
 begin perform dalil_opportunities_pilot.push_subscribe(a,'push-demo-a',ep,pubkey,authkey,'fr',false); raise exception 'expected_failure'; exception when others then if sqlerrm<>'consent_required' then raise; end if; end;
 begin perform dalil_opportunities_pilot.push_subscribe(a,'push-demo-a','https://127.0.0.1/secret',pubkey,authkey,'fr',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'invalid_device' then raise; end if; end;
 if dalil_opportunities_pilot.push_subscribe(a,'push-demo-a',ep,pubkey,authkey,'fr',true)<>'subscribed' then raise exception 'subscription_failed'; end if;
 if dalil_opportunities_pilot.push_subscribe(a,'push-demo-a',ep,pubkey,authkey,'fr',true)<>'already_subscribed' then raise exception 'duplicate_subscription'; end if;
 begin perform dalil_opportunities_pilot.push_subscribe(b,'push-demo-b',ep,pubkey,authkey,'ar',true); raise exception 'expected_failure'; exception when others then if sqlerrm<>'device_conflict' then raise; end if; end;
 if not dalil_opportunities_pilot.push_status(a,'push-demo-a',ep) or dalil_opportunities_pilot.push_status(b,'push-demo-b',ep) then raise exception 'wrong_status'; end if;
 -- Use explicit timestamps to reflect chronological consent then invitation.
 rid:=dalil_opportunities_pilot.submit(admin,'phone','individual','Push fixture A','No real details','Traiteur','Sousse','Sousse','normal',current_date+7,null,null,'DEMO','','+21600000004','','',true);
 perform dalil_opportunities_pilot.approve(admin,rid,array['push-demo-a','push-demo-b']);
 update dalil_opportunities_pilot.invitations set invited_at=clock_timestamp() where request_id=rid;
 if dalil_opportunities_pilot.push_tick()<>1 then raise exception 'expected_one_delivery'; end if;
 if dalil_opportunities_pilot.push_tick()<>0 then raise exception 'duplicate_queue'; end if;
 claim:=dalil_opportunities_pilot.push_claim();
 if claim is null then raise exception 'missing_claim'; end if;
 did:=(claim->>'id')::uuid;
 item:=dalil_opportunities_pilot.push_prepare(did,(claim->>'claim')::uuid);
 if item->>'endpoint' is distinct from ep or item ?| array['name','phone','email','description','request_id','budget_min'] then raise exception 'unsafe_payload'; end if;
 if dalil_opportunities_pilot.push_claim() is not null then raise exception 'double_claim'; end if;
 if not dalil_opportunities_pilot.push_ack(did,(claim->>'claim')::uuid,'rate_limited') then raise exception 'ack_failed'; end if;
 if not exists(select 1 from dalil_opportunities_pilot.push_queue where id=did and state='retry' and attempts=1) then raise exception 'retry_not_scheduled'; end if;
 update dalil_opportunities_pilot.push_queue set next_at=clock_timestamp()-interval '1 second' where id=did;
 claim:=dalil_opportunities_pilot.push_claim();
 if (claim->>'id')::uuid<>did then raise exception 'missing_retry'; end if;
 -- Revocation between claim and prepare stops delivery, clears keys, leaves others untouched.
 perform dalil_opportunities_pilot.push_unsubscribe(b,'push-demo-b',ep);
 if not dalil_opportunities_pilot.push_status(a,'push-demo-a',ep) then raise exception 'foreign_revocation'; end if;
 perform dalil_opportunities_pilot.push_unsubscribe(a,'push-demo-a',ep);
 if dalil_opportunities_pilot.push_prepare(did,(claim->>'claim')::uuid) is not null then raise exception 'revoked_device_still_eligible'; end if;
 if not dalil_opportunities_pilot.push_ack(did,(claim->>'claim')::uuid,'skipped') then raise exception 'skip_failed'; end if;
 if exists(select 1 from dalil_opportunities_pilot.push_devices where scope_id='push-demo-a' and (endpoint is not null or p256dh is not null or auth is not null)) then raise exception 'revoked_keys_retained'; end if;
 perform dalil_opportunities_pilot.push_subscribe(a,'push-demo-a',ep2,pubkey,authkey,'ar',true);
 if dalil_opportunities_pilot.push_tick()<>0 then raise exception 'retroactive_notification'; end if;
 rid2:=dalil_opportunities_pilot.submit(admin,'phone','individual','Push fixture B','No real details','Traiteur','Sousse','Sousse','normal',current_date+7,null,null,'DEMO','','+21600000005','','',true);
 perform dalil_opportunities_pilot.approve(admin,rid2,array['push-demo-a']);
 update dalil_opportunities_pilot.invitations set invited_at=clock_timestamp() where request_id=rid2;
 if dalil_opportunities_pilot.push_tick()<>1 then raise exception 'second_delivery_missing'; end if;
 claim:=dalil_opportunities_pilot.push_claim();
 did:=(claim->>'id')::uuid;
 perform dalil_opportunities_pilot.mark_notification_read(a,rid2,'push-demo-a');
 if dalil_opportunities_pilot.push_prepare(did,(claim->>'claim')::uuid) is not null then raise exception 'read_notification_still_eligible'; end if;
 -- Ambiguous expiry cannot resend even if an old worker fails to acknowledge.
 update dalil_opportunities_pilot.push_queue set claim_until=clock_timestamp()-interval '1 second' where id=did;
 perform dalil_opportunities_pilot.push_tick();
 if not exists(select 1 from dalil_opportunities_pilot.push_queue where id=did and state='unknown') then raise exception 'ambiguous_claim_retried'; end if;
 if dalil_opportunities_pilot.push_claim() is not null then raise exception 'unexpected_delivery'; end if;
 if dalil_opportunities_pilot.credit_balance(a,'push-demo-a')<>before_balance then raise exception 'notification_charged'; end if;
 if exists(select 1 from public.dalil_business_connect_contacts where scope_id='push-demo-a') then raise exception 'notification_disclosed_contact'; end if;
 if has_table_privilege('authenticated','dalil_opportunities_pilot.push_devices','SELECT') or has_function_privilege('anon','dalil_opportunities_pilot.push_prepare(uuid,uuid)','EXECUTE') then raise exception 'push_data_exposed'; end if;
 raise notice 'All opportunity push queue and consent assertions passed';
end $test$;
rollback;
