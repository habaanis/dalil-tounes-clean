\set ON_ERROR_STOP on
-- Only a fresh disposable PostgreSQL container. No production credentials.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.entreprise(id text PRIMARY KEY,nom text NOT NULL,approved boolean,statut_publication text,statut_validation text);
CREATE TABLE public.professional_profile_access(user_id uuid,entreprise_id text,PRIMARY KEY(user_id,entreprise_id));
CREATE TABLE public.dalil_business_connect_contacts(id uuid PRIMARY KEY,scope_id text NOT NULL);
CREATE TABLE public.reservations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),business_id text,business_name text NOT NULL,customer_name text NOT NULL,customer_phone text NOT NULL,requested_date date NOT NULL,requested_time text NOT NULL,message text,source text NOT NULL DEFAULT 'business_detail',status text NOT NULL DEFAULT 'new',idempotency_key text,created_at timestamptz DEFAULT now());
GRANT SELECT ON public.entreprise,public.professional_profile_access,public.dalil_business_connect_contacts TO service_role;
GRANT UPDATE ON public.dalil_business_connect_contacts TO service_role;
GRANT INSERT,SELECT ON public.reservations TO service_role;
-- Simulate legacy public intake (not allowed to attach itself to agenda metadata).
GRANT INSERT ON public.reservations TO anon,authenticated;
\ir schema-proposed.sql
INSERT INTO public.entreprise VALUES ('pilot-a','Fixture A',true,'Publié','publie'),('pilot-b','Fixture B',true,'Publié','publie'),('hidden','Hidden',false,'Brouillon','draft');
INSERT INTO public.professional_profile_access VALUES ('11111111-1111-4111-8111-111111111111','pilot-a'),('22222222-2222-4222-8222-222222222222','pilot-b');
INSERT INTO public.dalil_business_connect_contacts VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','pilot-a'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','pilot-b');
INSERT INTO business_agenda_private.pilots(scope_id) VALUES ('pilot-a'),('pilot-b'),('hidden');
INSERT INTO business_agenda_private.week(scope_id,weekday,opens,closes,pause_from,pause_to)
SELECT scope_id,i,'09:00','18:00','12:00','14:00' FROM business_agenda_private.pilots CROSS JOIN generate_series(0,6) i;
INSERT INTO public.reservations(id,business_id,business_name,customer_name,customer_phone,requested_date,requested_time,message,source)
VALUES ('99999999-9999-4999-8999-999999999999','pilot-a','Legacy','Legacy test','12345678',current_date+3,'10:00','Legacy','business_detail');
DO $$BEGIN
 IF has_schema_privilege('anon','business_agenda_private','USAGE') OR has_schema_privilege('authenticated','business_agenda_private','USAGE') THEN RAISE EXCEPTION 'Private schema exposed'; END IF;
 IF has_function_privilege('anon','business_agenda_private.customer_action(uuid,text,text)','EXECUTE') OR has_function_privilege('authenticated','business_agenda_private.owner_action(text,uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Private function exposed'; END IF;
 IF has_table_privilege('authenticated','business_agenda_private.appointments','SELECT') THEN RAISE EXCEPTION 'Private table exposed'; END IF;
END$$;
SET ROLE service_role;
DO $$DECLARE ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+3+time '10:00') AT TIME ZONE 'Africa/Tunis'; BEGIN
 BEGIN PERFORM business_agenda_private.create_request('a0000000-0000-4000-8000-000000000001','pilot-a',ts,false,'Fixture','12345678','Meeting',repeat('a',64)); RAISE EXCEPTION 'Disabled pilot accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE business_agenda_private.pilots SET enabled=true WHERE scope_id IN ('pilot-a','hidden');
 BEGIN PERFORM business_agenda_private.create_request('a0000000-0000-4000-8000-000000000002','hidden',ts,false,'Fixture','12345678','Meeting',repeat('b',64)); RAISE EXCEPTION 'Hidden business accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM business_agenda_private.create_request('a0000000-0000-4000-8000-000000000003','pilot-a',ts+interval '2 hours',false,'Fixture','12345678','Meeting',repeat('c',64)); RAISE EXCEPTION 'Pause accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 INSERT INTO business_agenda_private.closed_dates VALUES('pilot-a',(ts AT TIME ZONE 'Africa/Tunis')::date);
 BEGIN PERFORM business_agenda_private.create_request('a0000000-0000-4000-8000-000000000003','pilot-a',ts,false,'Fixture','12345678','Meeting',repeat('c',64)); RAISE EXCEPTION 'Closed date accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 DELETE FROM business_agenda_private.closed_dates WHERE scope_id='pilot-a';
 BEGIN PERFORM business_agenda_private.create_request('99999999-9999-4999-8999-999999999999','pilot-a',ts,false,'Fixture','12345678','Meeting',repeat('c',64)); RAISE EXCEPTION 'Legacy request seized'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
\echo 'PASS activation, legacy isolation and availability'
DO $$DECLARE ts timestamptz:=((now() AT TIME ZONE 'Africa/Tunis')::date+3+time '10:00') AT TIME ZONE 'Africa/Tunis';
 a uuid:='a0000000-0000-4000-8000-000000000001'; b uuid:='a0000000-0000-4000-8000-000000000002'; owner_a uuid:='11111111-1111-4111-8111-111111111111';
BEGIN
 IF business_agenda_private.create_request(a,'pilot-a',ts,false,'Fixture A','12345678','Meeting',repeat('a',64))<>a THEN RAISE EXCEPTION 'Create failed'; END IF;
 IF business_agenda_private.create_request(a,'pilot-a',ts,false,'Fixture A','12345678','Meeting',repeat('a',64))<>a THEN RAISE EXCEPTION 'Retry failed'; END IF;
 IF (SELECT count(*) FROM public.reservations WHERE id=a)<>1 OR (SELECT count(*) FROM business_agenda_private.outbox WHERE reservation_id=a)<>1 THEN RAISE EXCEPTION 'Duplicate on retry'; END IF;
 BEGIN PERFORM business_agenda_private.create_request(a,'pilot-a',ts,false,'Different','12345678','Meeting',repeat('a',64)); RAISE EXCEPTION 'Changed retry accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 PERFORM business_agenda_private.create_request(b,'pilot-a',ts,true,'Fixture B','12345679','Meeting',repeat('b',64));
 BEGIN PERFORM business_agenda_private.owner_action('pilot-a','22222222-2222-4222-8222-222222222222',a,'accept'); RAISE EXCEPTION 'Other owner accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM business_agenda_private.customer_action(a,repeat('b',64),'confirm'); RAISE EXCEPTION 'Wrong token accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM business_agenda_private.customer_action(a,repeat('a',64),'confirm'); RAISE EXCEPTION 'Confirmed without offer'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF business_agenda_private.owner_action('pilot-a',owner_a,a,'accept')<>'offered' THEN RAISE EXCEPTION 'Offer failed'; END IF;
 BEGIN PERFORM business_agenda_private.owner_action('pilot-a',owner_a,b,'accept'); RAISE EXCEPTION 'Double booked'; EXCEPTION WHEN exclusion_violation THEN NULL; END;
 IF business_agenda_private.customer_action(a,repeat('a',64),'confirm')<>'confirmed' THEN RAISE EXCEPTION 'Confirmation failed'; END IF;
 PERFORM business_agenda_private.customer_action(a,repeat('a',64),'confirm');
 IF (SELECT count(*) FROM business_agenda_private.outbox WHERE reservation_id=a AND kind='confirmed')<>2 THEN RAISE EXCEPTION 'Duplicate confirmation'; END IF;
 IF (SELECT count(*) FROM business_agenda_private.customer_read(a,repeat('b',64)))<>0 THEN RAISE EXCEPTION 'Wrong token read accepted'; END IF;
 IF (SELECT status FROM business_agenda_private.customer_read(a,repeat('a',64))) IS DISTINCT FROM 'confirmed' THEN RAISE EXCEPTION 'Customer read failed'; END IF;
 IF (SELECT count(*) FROM business_agenda_private.owner_list('pilot-a',owner_a,ts-interval '1 day',ts+interval '1 day'))<>2 THEN RAISE EXCEPTION 'Owner list failed or legacy data leaked'; END IF;
 BEGIN PERFORM business_agenda_private.owner_list('pilot-a','22222222-2222-4222-8222-222222222222',ts-interval '1 day',ts+interval '1 day'); RAISE EXCEPTION 'Other owner read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM business_agenda_private.owner_list('pilot-b','22222222-2222-4222-8222-222222222222',ts-interval '1 day',ts+interval '1 day'))<>0 THEN RAISE EXCEPTION 'Other scope leaked'; END IF;

 IF (SELECT status FROM public.reservations WHERE id=a)<>'new' OR (SELECT source FROM public.reservations WHERE id=a)<>'business_agenda' THEN RAISE EXCEPTION 'Legacy data overwritten'; END IF;
 BEGIN PERFORM business_agenda_private.link_contact('pilot-a',owner_a,a,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'); RAISE EXCEPTION 'Cross-scope contact linked'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM business_agenda_private.link_contact('pilot-a',owner_a,a,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 IF (SELECT contact_id FROM business_agenda_private.appointments WHERE reservation_id=a) IS DISTINCT FROM 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid THEN RAISE EXCEPTION 'Contact not linked'; END IF;
 PERFORM business_agenda_private.link_contact('pilot-a',owner_a,a,NULL);
 IF (SELECT contact_id FROM business_agenda_private.appointments WHERE reservation_id=a) IS NOT NULL THEN RAISE EXCEPTION 'Contact not detached'; END IF;
 PERFORM business_agenda_private.customer_action(a,repeat('a',64),'cancel');
 IF business_agenda_private.owner_action('pilot-a',owner_a,b,'accept')<>'offered' THEN RAISE EXCEPTION 'Cancellation did not release'; END IF;
 UPDATE business_agenda_private.appointments SET deadline=now()-interval '1 minute' WHERE reservation_id=b;
 IF business_agenda_private.expire_scope('pilot-a')<>1 OR business_agenda_private.expire_scope('pilot-a')<>0 THEN RAISE EXCEPTION 'Expiration not idempotent'; END IF;
 IF (SELECT count(*) FROM business_agenda_private.outbox WHERE reservation_id=b AND kind='expired')<>2 THEN RAISE EXCEPTION 'Duplicate expiration'; END IF;
 BEGIN PERFORM business_agenda_private.customer_action(b,repeat('b',64),'confirm'); RAISE EXCEPTION 'Late confirm accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END$$;
RESET ROLE;
\echo 'PASS canonical request, idempotency, ownership, token, overlap, cancellation, expiry, contact scope and outbox'
-- Two requests for the same free slot for the parallel transaction test.
SET ROLE service_role;
SELECT business_agenda_private.create_request('c0000000-0000-4000-8000-000000000001','pilot-a',((now() AT TIME ZONE 'Africa/Tunis')::date+4+time '10:00') AT TIME ZONE 'Africa/Tunis',false,'Concurrent A','12345678','Meeting',repeat('d',64));
SELECT business_agenda_private.create_request('c0000000-0000-4000-8000-000000000002','pilot-a',((now() AT TIME ZONE 'Africa/Tunis')::date+4+time '10:00') AT TIME ZONE 'Africa/Tunis',false,'Concurrent B','12345679','Meeting',repeat('e',64));
RESET ROLE;
