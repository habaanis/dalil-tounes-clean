\set ON_ERROR_STOP on
-- Only after the existing synthetic recipe fixtures, never a hosted database.
do $guard$ begin if current_database()<>'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if; end $guard$;
\ir opportunites-commerciales-private-transport.sql
do $test$
begin
 if has_schema_privilege('anon','dalil_opportunity_transport_trial','USAGE') or has_schema_privilege('authenticated','dalil_opportunity_transport_trial','USAGE')
 or has_function_privilege('anon','public.dalil_opportunity_trial_dispatch(text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.dalil_opportunity_trial_worker_dispatch(text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.dalil_opportunity_trial_issue_token()','EXECUTE')
 or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='dalil_opportunity_transport_trial' and c.relkind='r' and not c.relrowsecurity)
 then raise exception 'private_trial_permissions'; end if;
end $test$;
begin;
set local role service_role;
do $test$
declare a constant uuid:='00000000-0000-0000-0000-000000000002';
 b constant uuid:='00000000-0000-0000-0000-000000000003';
 ep constant text:='https://fcm.googleapis.com/fcm/send/transport-fixture-a';
 ep2 constant text:='https://fcm.googleapis.com/fcm/send/transport-fixture-b';
 key constant text:=repeat('A',87); authkey constant text:=repeat('B',22);
 claim jsonb; item jsonb; token text; contacts_before integer;
begin
 select count(*) into contacts_before from public.dalil_business_connect_contacts;
 if public.dalil_opportunity_trial_dispatch('push_config',jsonb_build_array(a,'demo-1'))<>'[{"result":{"enabled":false}}]'::jsonb then raise exception 'enabled_initially'; end if;
 insert into dalil_opportunity_transport_trial.members values(a,'demo-1'),(b,'demo-1');
 update dalil_opportunity_transport_trial.settings set scope_id='demo-1',enabled=true,expires_at=now()+interval '1 day';
 if public.dalil_opportunity_trial_dispatch('push_config',jsonb_build_array(b,'demo-1'))<>'[{"result":{"enabled":false}}]'::jsonb then raise exception 'missing_current_access_check'; end if;
 if public.dalil_opportunity_trial_dispatch('push_config',jsonb_build_array(a,'demo-1'))->0->'result'->>'publicKey'<>key then raise exception 'config_failed'; end if;
 begin perform public.dalil_opportunity_trial_dispatch('unlock',jsonb_build_array(a,'demo-1'));raise exception 'expected_failure';exception when others then if sqlerrm<>'forbidden' then raise; end if;end;
 begin perform public.dalil_opportunity_trial_dispatch('push_subscribe',jsonb_build_array(a,'demo-1',ep,key,authkey,'fr',false));raise exception 'expected_failure';exception when others then if sqlerrm<>'consent_required' then raise;end if;end;
 begin perform public.dalil_opportunity_trial_dispatch('push_subscribe',jsonb_build_array(a,'demo-1','https://127.0.0.1/private',key,authkey,'fr',true));raise exception 'expected_failure';exception when others then if sqlerrm<>'invalid_device' then raise;end if;end;
 if public.dalil_opportunity_trial_dispatch('push_subscribe',jsonb_build_array(a,'demo-1',ep,key,authkey,'fr',true))<>'[{"result":"subscribed"}]'::jsonb then raise exception 'subscription_failed';end if;
 if public.dalil_opportunity_trial_dispatch('push_subscribe',jsonb_build_array(a,'demo-1',ep,key,authkey,'fr',true))<>'[{"result":"already_subscribed"}]'::jsonb or (select count(*) from dalil_opportunity_transport_trial.deliveries)<>1 then raise exception 'duplicate_delivery';end if;
 if public.dalil_opportunity_trial_issue_token() is not null then raise exception 'premature_token';end if;
 update dalil_opportunity_transport_trial.deliveries set ready_at=clock_timestamp()-interval '1 second';
 token:=public.dalil_opportunity_trial_issue_token();
 if token is null or not public.dalil_opportunity_trial_consume_token(token) or public.dalil_opportunity_trial_consume_token(token) then raise exception 'single_use_token_failed';end if;
 perform public.dalil_opportunity_trial_worker_dispatch('push_tick','[]');
 claim:=public.dalil_opportunity_trial_worker_dispatch('push_claim','[]');
 if claim='null'::jsonb or claim is null then raise exception 'claim_missing';end if;
 if public.dalil_opportunity_trial_worker_dispatch('push_claim','[]')<>'null'::jsonb then raise exception 'double_claim';end if;
 item:=public.dalil_opportunity_trial_worker_dispatch('push_prepare',jsonb_build_array(claim->>'id',claim->>'claim'));
 if item->>'endpoint' is distinct from ep or item ?| array['name','phone','email','request_id','budget_min'] then raise exception 'unsafe_payload';end if;
 if public.dalil_opportunity_trial_worker_dispatch('push_ack',jsonb_build_array(claim->>'id',claim->>'claim','sent'))<>'true'::jsonb then raise exception 'ack_failed';end if;
 if public.dalil_opportunity_trial_worker_dispatch('push_ack',jsonb_build_array(claim->>'id',claim->>'claim','sent'))<>'false'::jsonb then raise exception 'double_ack';end if;
 perform public.dalil_opportunity_trial_dispatch('push_subscribe',jsonb_build_array(a,'demo-1',ep2,key,authkey,'fr',true));
 update dalil_opportunity_transport_trial.deliveries set ready_at=clock_timestamp()-interval '1 second' where state='pending';
 perform public.dalil_opportunity_trial_dispatch('push_unsubscribe',jsonb_build_array(a,'demo-1',ep2));
 perform public.dalil_opportunity_trial_worker_dispatch('push_tick','[]');
 if public.dalil_opportunity_trial_issue_token() is not null or exists(select 1 from dalil_opportunity_transport_trial.deliveries where state in ('pending','claimed')) then raise exception 'revocation_not_respected';end if;
 update dalil_opportunity_transport_trial.settings set expires_at=now()-interval '1 second';
 if public.dalil_opportunity_trial_dispatch('push_config',jsonb_build_array(a,'demo-1'))<>'[{"result":{"enabled":false}}]'::jsonb then raise exception 'expiry_not_respected';end if;
 if (select count(*) from public.dalil_business_connect_contacts)<>contacts_before then raise exception 'real_contacts_changed';end if;
end $test$;
rollback;
