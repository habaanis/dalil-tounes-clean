\set ON_ERROR_STOP on
-- Runs after schema-fixture.sql in the disposable DB only.
GRANT UPDATE ON public.reservations TO service_role;
\ir pilot-gateway-proposed.sql
INSERT INTO public.entreprise VALUES('36f84b99-2c37-47d1-91ba-4c35cda8c1af','Fixture private agenda',true,'Publié','publie');
INSERT INTO public.professional_profile_access VALUES('11111111-1111-4111-8111-111111111111','36f84b99-2c37-47d1-91ba-4c35cda8c1af');
DO $$BEGIN
 IF has_function_privilege('anon','public.dalil_agenda_pilot_dispatch(uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.dalil_agenda_pilot_dispatch(uuid,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public dispatch exposed'; END IF;
END$$;
SET ROLE service_role;
DO $$DECLARE actor uuid:='11111111-1111-4111-8111-111111111111';
 other_actor uuid:='22222222-2222-4222-8222-222222222222';
 scope text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 d date:=(now() AT TIME ZONE 'Africa/Tunis')::date+5;
 ts timestamptz;
 v_id uuid:='d0000000-0000-4000-8000-000000000001'; h text:=repeat('1',64);
 input jsonb; result jsonb; w jsonb;
BEGIN
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(actor,'{"op":"status"}'); RAISE EXCEPTION 'Missing pilot accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO business_agenda_private.pilots(scope_id) VALUES(scope);
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(other_actor,'{"op":"status"}'); RAISE EXCEPTION 'Other account exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_agenda_pilot_dispatch(actor,'{"op":"status"}') IS DISTINCT FROM '{"available":true}'::jsonb THEN RAISE EXCEPTION 'Pilot status'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','slots','date',d)) IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'Disabled bookings exposed'; END IF;
 SELECT jsonb_agg(jsonb_build_object('open',true,'from','09:00','to','18:00','breakFrom','12:00','breakTo','14:00')) INTO w FROM generate_series(1,7);
 result:=public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','configure','enabled',true,'duration',60,'week',w));
 IF result->>'enabled'<>'true' OR jsonb_array_length(result->'week')<>7 THEN RAISE EXCEPTION 'Configure failed'; END IF;
 result:=public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','slots','date',d));
 IF jsonb_array_length(result)<>12 OR result @> '[{"time":"12:00"}]' THEN RAISE EXCEPTION 'Slots not consistent with working hours: %',result; END IF;
 ts:=(d+time '10:00') AT TIME ZONE 'Africa/Tunis';
 input:=jsonb_build_object('op','create','id',v_id,'startAt',ts,'urgent',false,'hash',h);
 IF public.dalil_agenda_pilot_dispatch(actor,input)->>'id'<>v_id::text THEN RAISE EXCEPTION 'Create failed'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,input);
 IF (SELECT count(*) FROM public.reservations WHERE reservations.id=v_id)<>1 THEN RAISE EXCEPTION 'Duplicate on retry'; END IF;
 IF (SELECT source FROM public.reservations WHERE reservations.id=v_id) IS DISTINCT FROM 'business_agenda_pilot' THEN RAISE EXCEPTION 'Wrong source'; END IF;
 result:=public.dalil_agenda_pilot_dispatch(actor,'{"op":"list"}');
 IF jsonb_array_length(result)<>1 OR result->0 ? 'customer_phone' OR result->0 ? 'token_hash' THEN RAISE EXCEPTION 'Bad owner projection'; END IF;
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(other_actor,jsonb_build_object('op','owner_action','id',v_id,'action','accept')); RAISE EXCEPTION 'Other account accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','owner_action','id',v_id,'action','accept'))->>'status'<>'offered' THEN RAISE EXCEPTION 'Offer failed'; END IF;
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_read','id',v_id,'hash',repeat('2',64))); RAISE EXCEPTION 'Wrong token exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 result:=public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_read','id',v_id,'hash',h));
 IF result->>'status'<>'offered' OR result ? 'token_hash' OR result ? 'contact_id' THEN RAISE EXCEPTION 'Bad customer projection'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_action','id',v_id,'hash',h,'action','confirm'))->>'status'<>'confirmed' THEN RAISE EXCEPTION 'Confirmation failed'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_read','id',v_id,'hash',h))->>'status'<>'confirmed' THEN RAISE EXCEPTION 'Persistence failed'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_action','id',v_id,'hash',h,'action','cancel'))->>'status'<>'cancelled_customer' THEN RAISE EXCEPTION 'Cancel failed'; END IF;
 IF (SELECT count(*) FROM business_agenda_private.outbox WHERE reservation_id=v_id AND kind='confirmed')<>2 THEN RAISE EXCEPTION 'Unexpected confirmation events'; END IF;
END $$;
RESET ROLE;
\echo 'PASS private pilot disabled by default, verified scope, settings, slots, unique request, confirmation, cancellation'
