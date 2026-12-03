\set ON_ERROR_STOP on
-- Run only after the background and delivery fixtures in the disposable database.
\ir push-device-proposed.sql
DO $$BEGIN
 IF has_table_privilege('authenticated','business_agenda_private.agenda_push_devices','SELECT')
 OR has_function_privilege('anon','public.dalil_agenda_device_dispatch(uuid,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.dalil_agenda_device_dispatch(uuid,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Device registration exposed'; END IF;
END $$;
SET ROLE service_role;
DO $$DECLARE scope text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 actor uuid:='11111111-1111-4111-8111-111111111111'; outsider uuid:='22222222-2222-4222-8222-222222222222';
 ep text:='https://fcm.googleapis.com/fcm/send/new-agenda-only';
 request jsonb; device uuid; t timestamptz;
 appt uuid:='ad000000-0000-4000-8000-000000000001'; c jsonb; prepared jsonb;
 ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+15+time '10:00') AT TIME ZONE 'Africa/Tunis';
BEGIN
 request:=jsonb_build_object('op','push_subscribe','endpoint',ep,'p256dh',repeat('A',87),'auth',repeat('B',22));
 IF public.dalil_agenda_device_dispatch(actor,'{"op":"push_config"}') IS DISTINCT FROM '{"enabled":false}'::jsonb THEN RAISE EXCEPTION 'Default open'; END IF;
 BEGIN PERFORM public.dalil_agenda_device_dispatch(actor,request); RAISE EXCEPTION 'Disabled consent accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.dalil_agenda_device_dispatch(outsider,'{"op":"push_config"}'); RAISE EXCEPTION 'Other account exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE business_agenda_private.pilots SET background_enabled=true WHERE scope_id=scope;
 BEGIN PERFORM public.dalil_agenda_device_dispatch(actor,request||'{"endpoint":"https://fcm.googleapis.com.evil.test/x"}'); RAISE EXCEPTION 'Untrusted endpoint'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.dalil_agenda_device_dispatch(actor,request||'{"auth":"bad"}'); RAISE EXCEPTION 'Invalid keys'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.dalil_agenda_device_dispatch(actor,request) IS DISTINCT FROM '{"subscribed":true}'::jsonb THEN RAISE EXCEPTION 'Independent registration failed'; END IF;
 SELECT id INTO device FROM business_agenda_private.agenda_push_devices WHERE endpoint=ep;
 SELECT consented_at INTO t FROM business_agenda_private.agenda_push_consent WHERE subscription_id=device;
 PERFORM public.dalil_agenda_device_dispatch(actor,request);
 IF (SELECT count(*) FROM business_agenda_private.agenda_push_devices WHERE endpoint=ep)<>1 OR
 (SELECT consented_at FROM business_agenda_private.agenda_push_consent WHERE subscription_id=device) IS DISTINCT FROM t THEN RAISE EXCEPTION 'Retry changed device'; END IF;
 IF EXISTS(SELECT 1 FROM public.dalil_boutique_merchant_push_subscriptions WHERE endpoint=ep) THEN RAISE EXCEPTION 'Agenda subscribed to orders'; END IF;
 IF public.dalil_agenda_device_dispatch(actor,jsonb_build_object('op','push_status','endpoint',ep)) IS DISTINCT FROM '{"subscribed":true}'::jsonb THEN RAISE EXCEPTION 'Status failed'; END IF;
 BEGIN PERFORM public.dalil_agenda_device_dispatch(outsider,jsonb_build_object('op','push_unsubscribe','endpoint',ep)); RAISE EXCEPTION 'Other owner revoked'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.dalil_agenda_device_dispatch(actor,request||jsonb_build_object('auth',repeat('C',22)));
 IF (SELECT auth FROM business_agenda_private.agenda_push_devices WHERE id=device) IS DISTINCT FROM repeat('C',22) THEN RAISE EXCEPTION 'Device rotation failed'; END IF;
 -- Newly enrolled agenda-only device reaches the same delivery ledger without order enrollment.
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','create','id',appt,'startAt',ts,'urgent',false,'hash',repeat('8',64)));
 IF public.dalil_agenda_push_tick()<>1 THEN RAISE EXCEPTION 'Independent device not queued'; END IF;
 c:=public.dalil_agenda_push_claim();
 IF c IS NULL THEN RAISE EXCEPTION 'Independent device not claimed'; END IF;
 prepared:=public.dalil_agenda_push_prepare((c->>'id')::uuid,(c->>'claim')::uuid);
 IF prepared->>'endpoint' IS DISTINCT FROM ep OR prepared->>'auth' IS DISTINCT FROM repeat('C',22) THEN RAISE EXCEPTION 'Incorrect independent device transport'; END IF;
 IF NOT public.dalil_agenda_push_ack((c->>'id')::uuid,(c->>'claim')::uuid,'sent') THEN RAISE EXCEPTION 'Independent device acknowledgment failed'; END IF;
 UPDATE business_agenda_private.pilots SET background_enabled=false WHERE scope_id=scope;
 IF public.dalil_agenda_device_dispatch(actor,jsonb_build_object('op','push_unsubscribe','endpoint',ep)) IS DISTINCT FROM '{"subscribed":false}'::jsonb THEN RAISE EXCEPTION 'Revocation failed'; END IF;
 IF EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_devices WHERE id=device) OR EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_consent WHERE subscription_id=device) THEN RAISE EXCEPTION 'Consent remained'; END IF;
 IF (SELECT count(*) FROM public.dalil_boutique_merchant_push_subscriptions)<>3 THEN RAISE EXCEPTION 'Order registrations changed'; END IF;
END $$;
RESET ROLE;
\echo 'PASS independent device registration, owner authorization, key rotation and opt-out'
