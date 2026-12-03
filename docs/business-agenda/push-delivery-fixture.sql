\set ON_ERROR_STOP on
-- Run only after background-fixture.sql in disposable PostgreSQL.
ALTER TABLE public.dalil_boutique_merchant_push_subscriptions ADD COLUMN p256dh text NOT NULL DEFAULT repeat('A',87), ADD COLUMN auth text NOT NULL DEFAULT repeat('B',22);
\ir push-delivery-proposed.sql
DO $$BEGIN
 IF has_function_privilege('authenticated','public.dalil_agenda_push_claim()','EXECUTE')
 OR has_function_privilege('anon','public.dalil_agenda_push_prepare(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.dalil_agenda_push_ack(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Delivery RPC exposed'; END IF;
END $$;
SET ROLE service_role;
DO $$DECLARE scope text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 actor uuid:='11111111-1111-4111-8111-111111111111'; device uuid:='e0000000-0000-4000-8000-000000000001';
 appt uuid:='ab000000-0000-4000-8000-000000000001';
 appt2 uuid:='ab000000-0000-4000-8000-000000000002';
 appt3 uuid:='ab000000-0000-4000-8000-000000000003';
 ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+12+time '10:00') AT TIME ZONE 'Africa/Tunis';
 c jsonb; item jsonb; second jsonb; delivery uuid; claim uuid;
BEGIN
 IF public.dalil_agenda_push_claim() IS NOT NULL THEN RAISE EXCEPTION 'Disabled worker claims'; END IF;
 UPDATE business_agenda_private.pilots SET background_enabled=true WHERE scope_id=scope;
 PERFORM business_agenda_private.set_pilot_push_consent(actor,device,false);
 PERFORM business_agenda_private.set_pilot_push_consent(actor,device,true);
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','create','id',appt,'startAt',ts,'urgent',false,'hash',repeat('5',64)));
 IF public.dalil_agenda_push_tick()<>1 THEN RAISE EXCEPTION 'Tick failed'; END IF;
 c:=public.dalil_agenda_push_claim(); delivery:=(c->>'id')::uuid; claim:=(c->>'claim')::uuid;
 IF c IS NULL OR c ? 'endpoint' OR public.dalil_agenda_push_claim() IS NOT NULL THEN RAISE EXCEPTION 'Duplicate or secret claim'; END IF;
 IF public.dalil_agenda_push_prepare(delivery,gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'Wrong claim prepared'; END IF;
 item:=public.dalil_agenda_push_prepare(delivery,claim);
 IF item->>'kind' IS DISTINCT FROM 'requested' OR item->>'endpoint' IS DISTINCT FROM 'https://fcm.googleapis.com/fcm/send/fixture-a' THEN RAISE EXCEPTION 'Wrong payload'; END IF;
 IF NOT public.dalil_agenda_push_ack(delivery,claim,'rate_limited') THEN RAISE EXCEPTION 'Retry ack failed'; END IF;
 IF public.dalil_agenda_push_claim() IS NOT NULL THEN RAISE EXCEPTION 'Immediate retry'; END IF;
 UPDATE business_agenda_private.agenda_push_queue SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE delivery_id=delivery;
 second:=public.dalil_agenda_push_claim();
 IF second->>'id' IS DISTINCT FROM delivery::text OR second->>'claim'=claim::text THEN RAISE EXCEPTION 'Retry token'; END IF;
 IF public.dalil_agenda_push_ack(delivery,claim,'sent') THEN RAISE EXCEPTION 'Old claim accepted'; END IF;
 IF NOT public.dalil_agenda_push_ack(delivery,(second->>'claim')::uuid,'sent') THEN RAISE EXCEPTION 'Ack failed'; END IF;
 IF public.dalil_agenda_push_tick()<>0 OR public.dalil_agenda_push_claim() IS NOT NULL THEN RAISE EXCEPTION 'Sent event repeated'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','create','id',appt2,'startAt',ts+interval '1 day','urgent',false,'hash',repeat('6',64)));
 PERFORM public.dalil_agenda_push_tick();
 c:=public.dalil_agenda_push_claim();delivery:=(c->>'id')::uuid;claim:=(c->>'claim')::uuid;
 IF c IS NULL THEN RAISE EXCEPTION 'Second claim missing'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','owner_action','id',appt2,'action','accept'));
 IF public.dalil_agenda_push_prepare(delivery,claim) IS NOT NULL THEN RAISE EXCEPTION 'Stale request delivered'; END IF;
 PERFORM public.dalil_agenda_push_ack(delivery,claim,'skipped');
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','create','id',appt3,'startAt',ts+interval '2 days','urgent',false,'hash',repeat('7',64)));
 PERFORM public.dalil_agenda_push_tick();c:=public.dalil_agenda_push_claim();
 IF c IS NULL THEN RAISE EXCEPTION 'Third claim missing'; END IF;
 delivery:=(c->>'id')::uuid;claim:=(c->>'claim')::uuid;
 UPDATE business_agenda_private.agenda_push_queue SET claim_until=clock_timestamp()-interval '1 second' WHERE delivery_id=delivery;
 second:=public.dalil_agenda_push_claim();
 IF second IS NOT NULL THEN RAISE EXCEPTION 'Abandoned claim reused'; END IF;
 IF (SELECT delivery_state FROM business_agenda_private.agenda_push_queue WHERE delivery_id=delivery) IS DISTINCT FROM 'unknown' THEN RAISE EXCEPTION 'Abandoned claim not marked unknown'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_action','id',appt3,'hash',repeat('7',64),'action','cancel'));
 PERFORM public.dalil_agenda_push_tick(); c:=public.dalil_agenda_push_claim();
 IF c IS NULL THEN RAISE EXCEPTION 'Cancellation claim missing'; END IF;
 delivery:=(c->>'id')::uuid;claim:=(c->>'claim')::uuid;
 IF public.dalil_agenda_push_prepare(delivery,claim)->>'kind' IS DISTINCT FROM 'cancelled_customer' THEN RAISE EXCEPTION 'Wrong cancellation'; END IF;
 IF NOT public.dalil_agenda_push_ack(delivery,claim,'gone') THEN RAISE EXCEPTION 'Gone ack failed'; END IF;
 IF EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_consent WHERE subscription_id=device) THEN RAISE EXCEPTION 'Gone device still opted in'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.dalil_boutique_merchant_push_subscriptions WHERE id=device) THEN RAISE EXCEPTION 'Order registration removed'; END IF;
 UPDATE business_agenda_private.pilots SET background_enabled=false WHERE scope_id=scope;
END $$;
RESET ROLE;
\echo 'PASS private delivery claims, revalidation, bounded retry, ambiguous ack, independent opt-out'
