\set ON_ERROR_STOP on
-- Second disposable database: roles are already created by schema-fixture.sql.
CREATE TABLE public.entreprise(id text PRIMARY KEY,nom text NOT NULL,approved boolean,statut_publication text,statut_validation text);
CREATE TABLE public.professional_profile_access(user_id uuid,entreprise_id text,PRIMARY KEY(user_id,entreprise_id));
CREATE TABLE public.dalil_business_connect_contacts(id uuid PRIMARY KEY,scope_id text NOT NULL);
CREATE TABLE public.reservations(id uuid PRIMARY KEY,source text NOT NULL);
GRANT SELECT ON public.entreprise,public.professional_profile_access,public.dalil_business_connect_contacts TO service_role;
GRANT UPDATE ON public.dalil_business_connect_contacts TO service_role;
INSERT INTO public.reservations VALUES('99999999-9999-4999-8999-999999999999','legacy');
INSERT INTO public.entreprise VALUES('36f84b99-2c37-47d1-91ba-4c35cda8c1af','Fixture private agenda',true,'Publié','publie'),('other-business','Other',true,'Publié','publie');
INSERT INTO public.professional_profile_access VALUES('11111111-1111-4111-8111-111111111111','36f84b99-2c37-47d1-91ba-4c35cda8c1af'),('22222222-2222-4222-8222-222222222222','other-business');
-- Exact hosted candidate; no real transport in this fixture.
\ir hosted-core.sql
CREATE SCHEMA net;
CREATE TABLE net.fixture_requests(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,url text,headers jsonb);
CREATE FUNCTION net.http_post(url text,body jsonb DEFAULT '{}'::jsonb,params jsonb DEFAULT '{}'::jsonb,headers jsonb DEFAULT '{}'::jsonb,timeout_milliseconds integer DEFAULT 2000) RETURNS bigint LANGUAGE sql AS $$
 INSERT INTO net.fixture_requests(url,headers) VALUES(url,headers) RETURNING id
$$;
\ir hosted-schedule.sql
DO $$BEGIN
 IF has_schema_privilege('anon','business_agenda_private','USAGE') OR has_schema_privilege('authenticated','business_agenda_private','USAGE') THEN RAISE EXCEPTION 'Hosted schema exposed'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'dalil_agenda_%'
 AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'Hosted RPC exposed'; END IF;
 IF has_function_privilege('service_role','business_agenda_private.issue_worker_capability()','EXECUTE') THEN RAISE EXCEPTION 'Service worker may mint token'; END IF;
 IF business_agenda_private.hosted_schedule_tick() IS NOT NULL THEN RAISE EXCEPTION 'Inactive scheduler issued request'; END IF;
END $$;
INSERT INTO business_agenda_private.pilots(scope_id,enabled,background_enabled) VALUES('36f84b99-2c37-47d1-91ba-4c35cda8c1af',true,true);
INSERT INTO business_agenda_private.week(scope_id,weekday,opens,closes) SELECT '36f84b99-2c37-47d1-91ba-4c35cda8c1af',n,'09:00','18:00' FROM generate_series(0,6) n;
SET ROLE service_role;
DO $$BEGIN
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch('11111111-1111-4111-8111-111111111111','{"op":"status"}'); RAISE EXCEPTION 'Disabled pilot exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_agenda_worker_consume(repeat('a',64)) THEN RAISE EXCEPTION 'Disabled worker authorized'; END IF;
END $$;
RESET ROLE;
UPDATE business_agenda_private.hosted_control SET enabled=true,worker_enabled=true,active_until=clock_timestamp()+interval '14 days';
SET ROLE service_role;
DO $$DECLARE actor uuid:='11111111-1111-4111-8111-111111111111'; other uuid:='22222222-2222-4222-8222-222222222222';
 id uuid:='de000000-0000-4000-8000-000000000001'; h text:=repeat('1',64);
 ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+3+time '10:00') AT TIME ZONE 'Africa/Tunis';
 input jsonb; out jsonb;
BEGIN
 IF public.dalil_agenda_pilot_dispatch(actor,'{"op":"status"}') IS DISTINCT FROM '{"available":true}'::jsonb THEN RAISE EXCEPTION 'Hosted status'; END IF;
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch(other,'{"op":"status"}'); RAISE EXCEPTION 'Outsider accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_agenda_device_dispatch(actor,'{"op":"push_config"}') IS DISTINCT FROM '{"enabled":true}'::jsonb THEN RAISE EXCEPTION 'Device config'; END IF;
 IF public.dalil_agenda_device_dispatch(actor,jsonb_build_object('op','push_subscribe','endpoint','https://fcm.googleapis.com/fcm/send/hosted-fixture','p256dh',repeat('A',87),'auth',repeat('B',22))) IS DISTINCT FROM '{"subscribed":true}'::jsonb THEN RAISE EXCEPTION 'Device enrollment'; END IF;
 input:=jsonb_build_object('op','create','id',id,'startAt',ts,'urgent',false,'hash',h);
 IF public.dalil_agenda_pilot_dispatch(actor,input)->>'id' IS DISTINCT FROM id::text THEN RAISE EXCEPTION 'Creation failed'; END IF;
 PERFORM public.dalil_agenda_pilot_dispatch(actor,input);
 IF (SELECT count(*) FROM business_agenda_private.test_reservations)<>1 THEN RAISE EXCEPTION 'Duplicate fixture'; END IF;
 IF NOT (public.dalil_agenda_pilot_dispatch(actor,'{"op":"owner_notices"}') @> '[{"kind":"requested"}]') THEN RAISE EXCEPTION 'Missing request notice'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','owner_action','id',id,'action','accept'))->>'status' IS DISTINCT FROM 'offered' THEN RAISE EXCEPTION 'Accept failed'; END IF;
 IF public.dalil_agenda_pilot_dispatch(actor,jsonb_build_object('op','customer_action','id',id,'hash',h,'action','confirm'))->>'status' IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'Confirm failed'; END IF;
END $$;
RESET ROLE;
DO $$DECLARE request_id bigint; t text; c jsonb; item jsonb; BEGIN
 IF (SELECT count(*) FROM public.reservations)<>1 OR (SELECT source FROM public.reservations) IS DISTINCT FROM 'legacy' THEN RAISE EXCEPTION 'Production table touched'; END IF;
 request_id:=business_agenda_private.hosted_schedule_tick();
 IF request_id IS NULL THEN RAISE EXCEPTION 'No scheduler request'; END IF;
 IF business_agenda_private.hosted_schedule_tick() IS NOT NULL THEN RAISE EXCEPTION 'Repeated scheduler request'; END IF;
 SELECT headers->>'x-dalil-agenda-worker-token' INTO t FROM net.fixture_requests WHERE id=request_id;
 IF t IS NULL OR public.dalil_agenda_worker_consume(repeat('0',64)) THEN RAISE EXCEPTION 'Bad token'; END IF;
 IF NOT public.dalil_agenda_worker_consume(t) THEN RAISE EXCEPTION 'Correct token refused'; END IF;
 IF public.dalil_agenda_worker_consume(t) THEN RAISE EXCEPTION 'Token replay'; END IF;
 c:=public.dalil_agenda_push_claim();
 IF c IS NULL THEN RAISE EXCEPTION 'No pending delivery'; END IF;
 item:=public.dalil_agenda_push_prepare((c->>'id')::uuid,(c->>'claim')::uuid);
 IF item->>'kind' IS DISTINCT FROM 'confirmed' OR item->>'endpoint' IS DISTINCT FROM 'https://fcm.googleapis.com/fcm/send/hosted-fixture' THEN RAISE EXCEPTION 'Wrong event'; END IF;
 IF NOT public.dalil_agenda_push_ack((c->>'id')::uuid,(c->>'claim')::uuid,'sent') THEN RAISE EXCEPTION 'Ack failed'; END IF;
 IF business_agenda_private.hosted_schedule_tick() IS NOT NULL THEN RAISE EXCEPTION 'Sent repeated'; END IF;
 UPDATE business_agenda_private.hosted_control SET active_until=clock_timestamp()-interval '1 second';
 IF business_agenda_private.hosted_schedule_tick() IS NOT NULL OR public.dalil_agenda_worker_consume(t) THEN RAISE EXCEPTION 'Expired pilot still active'; END IF;
 BEGIN PERFORM public.dalil_agenda_pilot_dispatch('11111111-1111-4111-8111-111111111111','{"op":"status"}'); RAISE EXCEPTION 'Expired pilot exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\echo 'PASS exact hosted pilot migration, isolation, two-party confirmation, scheduler, one-time capability, delivery and expiry'
