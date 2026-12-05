\set ON_ERROR_STOP on
-- Runs only after the existing hosted fixture, in the same disposable database.
UPDATE business_agenda_private.hosted_control SET active_until=clock_timestamp()+interval '14 days';
\ir guest-phase-proposed.sql
DO $$BEGIN
 IF business_agenda_private.live_open('36f84b99-2c37-47d1-91ba-4c35cda8c1af') OR (SELECT count(*) FROM business_agenda_private.agenda_reservations)<>1 THEN RAISE EXCEPTION 'Migration opened or lost test'; END IF;
 IF has_schema_privilege('authenticated','business_agenda_private','USAGE') OR has_function_privilege('anon','public.dalil_agenda_guest_dispatch(jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.dalil_agenda_guest_dispatch(jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Guest RPC directly exposed'; END IF;
END $$;
SET ROLE service_role;
DO $$DECLARE actor uuid:='11111111-1111-4111-8111-111111111111'; BEGIN
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','guest_invite','id','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','hash',repeat('a',64))); RAISE EXCEPTION 'Invites enabled before live'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(jsonb_build_object('op','read','id','de000000-0000-4000-8000-000000000001','hash',repeat('1',64))); RAISE EXCEPTION 'Pilot capability externally accessible'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_agenda_pilot_dispatch(actor,'{"op":"list"}')->0->>'status' IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'Old test lost'; END IF;
END $$;
RESET ROLE;
UPDATE business_agenda_private.hosted_control SET live_ready=true;
DO $$BEGIN
 BEGIN UPDATE business_agenda_private.pilots SET live_enabled=true; RAISE EXCEPTION 'Mixed active test and live'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SET ROLE service_role;
SELECT public.dalil_agenda_pilot_dispatch('11111111-1111-4111-8111-111111111111',jsonb_build_object('op','owner_action','id','de000000-0000-4000-8000-000000000001','action','cancel'));
RESET ROLE;
UPDATE business_agenda_private.pilots SET live_enabled=true;
SET ROLE service_role;
DO $$DECLARE actor uuid:='11111111-1111-4111-8111-111111111111'; other uuid:='22222222-2222-4222-8222-222222222222';
 id uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; id2 uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; h text:=repeat('a',64); h2 text:=repeat('b',64);
 ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+4+time '10:00') AT TIME ZONE 'Africa/Tunis';
 b jsonb; c jsonb; r jsonb;
BEGIN
 IF public.dalil_agenda_pilot_dispatch(actor,'{"op":"settings"}')->>'live' IS DISTINCT FROM 'true' OR public.dalil_agenda_pilot_dispatch(actor,'{"op":"list"}')<>'[]'::jsonb THEN RAISE EXCEPTION 'Live projection contaminated with test'; END IF;
 b:=jsonb_build_object('id',id,'hash',h);
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(other,b||'{"op":"guest_invite"}'); RAISE EXCEPTION 'Outsider issued invitation'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 r:=public.dalil_agenda_pilot_dispatch(actor,b||'{"op":"guest_invite"}');
 IF r->>'id' IS DISTINCT FROM id::text OR r ? 'hash' THEN RAISE EXCEPTION 'Invite not private'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,b||'{"op":"guest_invite"}') IS DISTINCT FROM r THEN RAISE EXCEPTION 'Invite retry changed'; END IF;
 IF public.dalil_agenda_guest_dispatch(b||'{"op":"read"}') IS DISTINCT FROM '{"booked":false}'::jsonb THEN RAISE EXCEPTION 'Unused invitation read'; END IF;
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(b||jsonb_build_object('op','read','hash',h2)); RAISE EXCEPTION 'Wrong hash accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(b||'{"op":"read","scopeId":"other"}'); RAISE EXCEPTION 'Scope override'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF jsonb_array_length(public.dalil_agenda_guest_dispatch(b||jsonb_build_object('op','slots','date',(ts AT TIME ZONE 'Africa/Tunis')::date::text)))=0 THEN RAISE EXCEPTION 'Guest slots unavailable'; END IF;
 c:=b||jsonb_build_object('op','create','startAt',ts,'urgent',false,'name','Fixture client','phone','0600000000','subject','Fixture appointment','acknowledged',true);
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(c||'{"acknowledged":false}'); RAISE EXCEPTION 'Missing acknowledgement accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 r:=public.dalil_agenda_guest_dispatch(c);
 IF r->>'booked' IS DISTINCT FROM 'true' OR r->'appointment'->>'status' IS DISTINCT FROM 'requested' OR r->'appointment' ? 'customer_phone' OR r->'appointment' ? 'token_hash' THEN RAISE EXCEPTION 'Guest projection'; END IF;
 PERFORM public.dalil_agenda_guest_dispatch(c);
 IF (SELECT count(*) FROM business_agenda_private.agenda_reservations WHERE source='business_agenda_live')<>1 THEN RAISE EXCEPTION 'Duplicate real request'; END IF;
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(c||'{"subject":"Changed request"}'); RAISE EXCEPTION 'Conflicting retry'; EXCEPTION WHEN unique_violation THEN NULL; END;
 r:=public.dalil_agenda_pilot_dispatch(actor,'{"op":"list"}');
 IF jsonb_array_length(r)<>1 OR r->0->>'customerName' IS DISTINCT FROM 'Fixture client' OR r->0->>'customerPhone' IS DISTINCT FROM '0600000000' OR r->0 ? 'token_hash' THEN RAISE EXCEPTION 'Owner projection'; END IF;
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.eligible_pilot_push(clock_timestamp()) WHERE reservation_id=id AND kind='requested') THEN RAISE EXCEPTION 'Live request cannot notify professional'; END IF;
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(actor,c||'{"op":"create"}'); RAISE EXCEPTION 'Test create in live mode'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','owner_action','id',id,'action','accept'));
 IF public.dalil_agenda_guest_dispatch(b||'{"op":"read"}')->'appointment'->>'status' IS DISTINCT FROM 'offered' THEN RAISE EXCEPTION 'Acceptance not visible'; END IF;
 IF public.dalil_agenda_guest_dispatch(b||'{"op":"action","action":"confirm"}')->'appointment'->>'status' IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'Guest confirmation failed'; END IF;
 PERFORM business_agenda_private.refresh_pilot_notices('36f84b99-2c37-47d1-91ba-4c35cda8c1af',id,ts-interval '2 hours');
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.outbox WHERE reservation_id=id AND kind='reminder_2h' AND recipient='customer') OR (SELECT status FROM business_agenda_private.appointments WHERE reservation_id=id)<>'confirmed' THEN RAISE EXCEPTION 'Reminder changed confirmation'; END IF;
 IF public.dalil_agenda_guest_dispatch(b||'{"op":"action","action":"cancel"}')->'appointment'->>'status' IS DISTINCT FROM 'cancelled_customer' THEN RAISE EXCEPTION 'Guest cancel failed'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','guest_invite','id',id2,'hash',h2));
 PERFORM public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','guest_revoke','id',id2));
 BEGIN PERFORM public.dalil_agenda_guest_dispatch(jsonb_build_object('op','read','id',id2,'hash',h2)); RAISE EXCEPTION 'Revoked invite accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM business_agenda_private.prune_live_details(ts+interval '92 days');
 IF (SELECT customer_phone FROM business_agenda_private.agenda_reservations WHERE agenda_reservations.id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)<>'00000000' THEN RAISE EXCEPTION 'Retention scrub failed'; END IF;
END $$;
RESET ROLE;
DO $$BEGIN
 IF (SELECT count(*) FROM public.reservations)<>1 OR (SELECT source FROM public.reservations) IS DISTINCT FROM 'legacy' THEN RAISE EXCEPTION 'Legacy public reservations changed'; END IF;
 IF (SELECT count(*) FROM business_agenda_private.agenda_push_consent)<>1 THEN RAISE EXCEPTION 'Existing consent lost'; END IF;
END $$;
\echo 'PASS real guest invitation: closed by default, phase isolation, valid scope, idempotency, privacy, confirmation, reminders, cancellation, revocation, retention and existing push consent'
