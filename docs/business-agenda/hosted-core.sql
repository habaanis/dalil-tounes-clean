-- Hosted pilot installation: generated from reviewed #579 candidates, isolated fixture store and explicit off switch.
-- PROPOSAL / DISPOSABLE DATABASE ONLY. Not a migration and not deployed.
-- Keep reservations as the canonical request. Agenda stores only its scheduling metadata.
-- No public RPC, no browser grants, no payments, no notification transport.
CREATE SCHEMA business_agenda_private;
REVOKE ALL ON SCHEMA business_agenda_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA business_agenda_private TO service_role;

-- Hosted pilot never inserts a test record into public.reservations.
CREATE TABLE business_agenda_private.test_reservations (
 id uuid PRIMARY KEY,
 business_id text NOT NULL,
 business_name text NOT NULL,
 customer_name text NOT NULL,
 customer_phone text NOT NULL,
 requested_date date NOT NULL,
 requested_time text NOT NULL,
 message text,
 source text NOT NULL,
 status text NOT NULL DEFAULT 'new',
 idempotency_key text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(customer_name='TEST — Client fictif' AND customer_phone='00000000' AND message='TEST — Rendez-vous agenda'),
 CHECK(business_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'),
 CHECK(source IN ('business_agenda','business_agenda_pilot'))
);
ALTER TABLE business_agenda_private.test_reservations ENABLE ROW LEVEL SECURITY;
-- No pilot opening as a side effect of schema installation.
CREATE TABLE business_agenda_private.hosted_control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 worker_enabled boolean NOT NULL DEFAULT false,
 active_until timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO business_agenda_private.hosted_control(singleton) VALUES(true);
ALTER TABLE business_agenda_private.hosted_control ENABLE ROW LEVEL SECURITY;


CREATE TABLE business_agenda_private.pilots (
 scope_id text PRIMARY KEY REFERENCES public.entreprise(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false,
 duration_minutes integer NOT NULL DEFAULT 60 CHECK(duration_minutes IN (30,60,90,120))
);
CREATE TABLE business_agenda_private.week (
 scope_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE CASCADE,
 weekday smallint NOT NULL CHECK(weekday BETWEEN 0 AND 6),
 opens time NOT NULL, closes time NOT NULL,
 pause_from time, pause_to time,
 PRIMARY KEY(scope_id,weekday),
 CHECK(opens<closes AND (pause_from IS NULL AND pause_to IS NULL OR pause_from IS NOT NULL AND pause_to IS NOT NULL AND opens<=pause_from AND pause_from<pause_to AND pause_to<=closes))
);
CREATE TABLE business_agenda_private.closed_dates (
 scope_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE CASCADE,
 closed_on date NOT NULL, PRIMARY KEY(scope_id,closed_on)
);
CREATE TABLE business_agenda_private.appointments (
 reservation_id uuid PRIMARY KEY REFERENCES business_agenda_private.test_reservations(id) ON DELETE RESTRICT,
 scope_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE RESTRICT,
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 urgent boolean NOT NULL,
 status text NOT NULL CHECK(status IN ('requested','offered','confirmed','expired','refused','cancelled_customer','cancelled_professional','completed')),
 deadline timestamptz,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 token_expires_at timestamptz NOT NULL,
 contact_id uuid REFERENCES public.dalil_business_connect_contacts(id) ON DELETE SET NULL,
 confirmed_at timestamptz,
 CHECK(starts_at<ends_at AND ends_at<=starts_at+interval '2 hours'),
 CHECK((status IN ('requested','offered'))=(deadline IS NOT NULL))
);
CREATE INDEX agenda_scope_slots ON business_agenda_private.appointments(scope_id,starts_at,ends_at) WHERE status IN ('offered','confirmed');
CREATE INDEX agenda_scope_contact ON business_agenda_private.appointments(scope_id,contact_id) WHERE contact_id IS NOT NULL;
CREATE TABLE business_agenda_private.outbox (
 reservation_id uuid NOT NULL REFERENCES business_agenda_private.appointments(reservation_id) ON DELETE RESTRICT,
 revision integer NOT NULL, kind text NOT NULL,
 recipient text NOT NULL CHECK(recipient IN ('customer','professional')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(reservation_id,revision,kind,recipient)
);
-- Private even if a future API schema setting is changed. No browser policies.
ALTER TABLE business_agenda_private.pilots ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_agenda_private.week ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_agenda_private.closed_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_agenda_private.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_agenda_private.outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA business_agenda_private FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA business_agenda_private TO service_role;
-- All writes by the future trusted gateway must use these routines, not ad hoc writes.
-- The gateway verifies the professional JWT and generates/hashes the customer capability
-- before calling them. The browser never supplies a trusted actor ID or service credential.
CREATE FUNCTION business_agenda_private.lock_scope(p_scope text) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM business_agenda_private.pilots WHERE scope_id=p_scope FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Agenda unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION business_agenda_private.can_book(p_scope text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM business_agenda_private.pilots p JOIN public.entreprise e ON e.id=p.scope_id
 WHERE p.scope_id=p_scope AND p.enabled AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie')
$$;
CREATE FUNCTION business_agenda_private.is_owner(p_scope text,p_actor uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT p_actor IS NOT NULL AND EXISTS(SELECT 1 FROM public.professional_profile_access WHERE entreprise_id=p_scope AND user_id=p_actor)
$$;
CREATE FUNCTION business_agenda_private.in_hours(p_scope text,p_start timestamptz,p_end timestamptz) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM business_agenda_private.week w
 WHERE w.scope_id=p_scope AND w.weekday=extract(dow FROM p_start AT TIME ZONE 'Africa/Tunis')
 AND (p_start AT TIME ZONE 'Africa/Tunis')::date=(p_end AT TIME ZONE 'Africa/Tunis')::date
 AND (p_start AT TIME ZONE 'Africa/Tunis')::time>=w.opens AND (p_end AT TIME ZONE 'Africa/Tunis')::time<=w.closes
 AND mod(extract(epoch FROM ((p_start AT TIME ZONE 'Africa/Tunis')::time-w.opens))::numeric,1800)=0
 AND (w.pause_from IS NULL OR (p_end AT TIME ZONE 'Africa/Tunis')::time<=w.pause_from OR (p_start AT TIME ZONE 'Africa/Tunis')::time>=w.pause_to)
 AND NOT EXISTS(SELECT 1 FROM business_agenda_private.closed_dates d WHERE d.scope_id=p_scope AND d.closed_on=(p_start AT TIME ZONE 'Africa/Tunis')::date))
$$;
CREATE FUNCTION business_agenda_private.free_slot(p_scope text,p_start timestamptz,p_end timestamptz,p_now timestamptz,p_except uuid DEFAULT NULL) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM business_agenda_private.appointments a WHERE a.scope_id=p_scope AND a.reservation_id IS DISTINCT FROM p_except
 AND (a.status='confirmed' OR a.status='offered' AND a.deadline>p_now)
 AND a.starts_at<p_end AND a.ends_at>p_start)
$$;
CREATE FUNCTION business_agenda_private.queue_event(p_id uuid,p_revision integer,p_kind text,p_recipients text[]) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient)
 SELECT p_id,p_revision,p_kind,r FROM unnest(p_recipients) r ON CONFLICT DO NOTHING
$$;
CREATE FUNCTION business_agenda_private.expire_scope(p_scope text) RETURNS integer
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a record; n integer:=0; t timestamptz;
BEGIN
 PERFORM business_agenda_private.lock_scope(p_scope); t:=clock_timestamp();
 FOR a IN UPDATE business_agenda_private.appointments SET status='expired',deadline=NULL,revision=revision+1
 WHERE scope_id=p_scope AND status IN ('requested','offered') AND (deadline<=t OR starts_at<=t)
 RETURNING reservation_id,revision LOOP
   PERFORM business_agenda_private.queue_event(a.reservation_id,a.revision,'expired',ARRAY['customer','professional']); n:=n+1;
 END LOOP;
 RETURN n;
END $$;
CREATE FUNCTION business_agenda_private.create_request(p_id uuid,p_scope text,p_start timestamptz,p_urgent boolean,p_name text,p_phone text,p_subject text,p_hash text) RETURNS uuid
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t timestamptz; p business_agenda_private.pilots%ROWTYPE; a business_agenda_private.appointments%ROWTYPE; e timestamptz; v_business text;
BEGIN
 IF p_id IS NULL OR p_scope IS NULL OR p_start IS NULL OR p_urgent IS NULL
 OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 100
 OR p_phone IS NULL OR p_phone !~ '^[+]?[0-9]{8,15}$'
 OR p_subject IS NULL OR length(btrim(p_subject)) NOT BETWEEN 1 AND 120
 OR p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 PERFORM business_agenda_private.lock_scope(p_scope); t:=clock_timestamp();
 SELECT * INTO a FROM business_agenda_private.appointments WHERE reservation_id=p_id;
 IF FOUND THEN
   IF a.scope_id=p_scope AND a.token_hash=p_hash AND a.starts_at=p_start AND a.urgent=p_urgent
    AND a.token_expires_at>t AND EXISTS(SELECT 1 FROM business_agenda_private.test_reservations r WHERE r.id=p_id AND r.customer_name=btrim(p_name) AND r.customer_phone=p_phone AND r.message=btrim(p_subject))
   THEN RETURN p_id; END IF;
   RAISE EXCEPTION 'Request conflict' USING ERRCODE='23505';
 END IF;
 IF NOT business_agenda_private.can_book(p_scope) THEN RAISE EXCEPTION 'Agenda unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT p FROM business_agenda_private.pilots WHERE scope_id=p_scope;
 e:=p_start+make_interval(mins=>p.duration_minutes);
 IF p_start<=t OR p_start>t+interval '30 days' OR NOT business_agenda_private.in_hours(p_scope,p_start,e) THEN RAISE EXCEPTION 'Invalid time' USING ERRCODE='22023'; END IF;
 IF NOT business_agenda_private.free_slot(p_scope,p_start,e,t) THEN RAISE EXCEPTION 'Slot occupied' USING ERRCODE='23P01'; END IF;
 SELECT nom INTO STRICT v_business FROM public.entreprise WHERE id=p_scope;
 -- No binding to arbitrary legacy rows: the canonical request and metadata are inserted together.
 INSERT INTO business_agenda_private.test_reservations(id,business_id,business_name,customer_name,customer_phone,requested_date,requested_time,message,source,status,idempotency_key)
 VALUES(p_id,p_scope,v_business,btrim(p_name),p_phone,(p_start AT TIME ZONE 'Africa/Tunis')::date,to_char(p_start AT TIME ZONE 'Africa/Tunis','HH24:MI'),btrim(p_subject),'business_agenda','new',p_id::text);
 INSERT INTO business_agenda_private.appointments(reservation_id,scope_id,starts_at,ends_at,urgent,status,deadline,token_hash,token_expires_at)
 VALUES(p_id,p_scope,p_start,e,p_urgent,'requested',least(p_start,t+CASE WHEN p_urgent THEN interval '30 minutes' ELSE interval '24 hours' END),p_hash,e+interval '1 day');
 PERFORM business_agenda_private.queue_event(p_id,1,'requested',ARRAY['professional']);
 RETURN p_id;
END $$;
CREATE FUNCTION business_agenda_private.owner_action(p_scope text,p_actor uuid,p_id uuid,p_action text) RETURNS text
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a business_agenda_private.appointments%ROWTYPE; t timestamptz; s text; d timestamptz; recipients text[];
BEGIN
 PERFORM business_agenda_private.lock_scope(p_scope);
 IF NOT business_agenda_private.is_owner(p_scope,p_actor) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.expire_scope(p_scope); t:=clock_timestamp();
 SELECT * INTO a FROM business_agenda_private.appointments WHERE reservation_id=p_id AND scope_id=p_scope;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF p_action='accept' AND a.status='requested' AND a.starts_at>t THEN
   IF NOT business_agenda_private.can_book(p_scope) OR NOT business_agenda_private.in_hours(p_scope,a.starts_at,a.ends_at) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='22023'; END IF;
   IF NOT business_agenda_private.free_slot(p_scope,a.starts_at,a.ends_at,t,p_id) THEN RAISE EXCEPTION 'Slot occupied' USING ERRCODE='23P01'; END IF;
   s:='offered'; d:=least(a.starts_at,t+CASE WHEN a.urgent THEN interval '30 minutes' ELSE interval '2 hours' END); recipients:=ARRAY['customer'];
 ELSIF p_action='refuse' AND a.status='requested' THEN s:='refused'; recipients:=ARRAY['customer'];
 ELSIF p_action='cancel' AND a.status IN ('requested','offered','confirmed') AND a.starts_at>t THEN s:='cancelled_professional'; recipients:=ARRAY['customer','professional'];
 ELSIF p_action='complete' AND a.status='confirmed' AND a.ends_at<=t THEN s:='completed'; recipients:=ARRAY['customer','professional'];
 ELSE RAISE EXCEPTION 'Invalid transition' USING ERRCODE='22023'; END IF;
 UPDATE business_agenda_private.appointments SET status=s,deadline=d,revision=revision+1 WHERE reservation_id=p_id RETURNING * INTO a;
 PERFORM business_agenda_private.queue_event(p_id,a.revision,s,recipients); RETURN s;
END $$;
CREATE FUNCTION business_agenda_private.customer_action(p_id uuid,p_hash text,p_action text) RETURNS text
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a business_agenda_private.appointments%ROWTYPE; v_scope text; t timestamptz; s text;
BEGIN
 SELECT scope_id INTO v_scope FROM business_agenda_private.appointments WHERE reservation_id=p_id AND token_hash=p_hash AND token_expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 PERFORM business_agenda_private.expire_scope(v_scope); t:=clock_timestamp();
 SELECT * INTO a FROM business_agenda_private.appointments WHERE reservation_id=p_id AND scope_id=v_scope AND token_hash=p_hash AND token_expires_at>t;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF p_action='confirm' AND a.status='confirmed' THEN RETURN a.status; END IF;
 IF p_action='confirm' AND a.status='offered' AND a.deadline>t AND a.starts_at>t AND business_agenda_private.free_slot(v_scope,a.starts_at,a.ends_at,t,p_id) THEN s:='confirmed';
 ELSIF p_action='cancel' AND a.status IN ('requested','offered','confirmed') AND a.starts_at>t THEN s:='cancelled_customer';
 ELSE RAISE EXCEPTION 'Invalid transition' USING ERRCODE='22023'; END IF;
 UPDATE business_agenda_private.appointments SET status=s,deadline=NULL,revision=revision+1,confirmed_at=CASE WHEN s='confirmed' THEN t ELSE confirmed_at END
 WHERE reservation_id=p_id RETURNING * INTO a;
 PERFORM business_agenda_private.queue_event(p_id,a.revision,s,ARRAY['customer','professional']); RETURN s;
END $$;
CREATE FUNCTION business_agenda_private.link_contact(p_scope text,p_actor uuid,p_id uuid,p_contact uuid) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM business_agenda_private.lock_scope(p_scope);
 IF NOT business_agenda_private.is_owner(p_scope,p_actor) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_contact IS NOT NULL THEN
  PERFORM 1 FROM public.dalil_business_connect_contacts WHERE id=p_contact AND scope_id=p_scope FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 END IF;
 UPDATE business_agenda_private.appointments SET contact_id=p_contact WHERE scope_id=p_scope AND reservation_id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
END $$;
-- Explicit projections for the eventual authenticated gateway. Never return token hashes
-- or private contact IDs to a customer. No direct exposure to anon/authenticated.
CREATE FUNCTION business_agenda_private.owner_list(p_scope text,p_actor uuid,p_from timestamptz,p_to timestamptz)
 RETURNS TABLE(reservation_id uuid,customer_name text,customer_phone text,subject text,starts_at timestamptz,ends_at timestamptz,status text,deadline timestamptz,contact_id uuid,urgent boolean)
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT business_agenda_private.is_owner(p_scope,p_actor) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to>p_from+interval '93 days' THEN RAISE EXCEPTION 'Invalid date range' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT a.reservation_id,r.customer_name,r.customer_phone,r.message,a.starts_at,a.ends_at,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN 'expired' ELSE a.status END,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN NULL ELSE a.deadline END,
 c.id,a.urgent
 FROM business_agenda_private.appointments a JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id
 LEFT JOIN public.dalil_business_connect_contacts c ON c.id=a.contact_id AND c.scope_id=a.scope_id
 WHERE a.scope_id=p_scope AND r.business_id=p_scope AND a.starts_at>=p_from AND a.starts_at<p_to
 ORDER BY a.starts_at,a.reservation_id LIMIT 1000;
END $$;
CREATE FUNCTION business_agenda_private.customer_read(p_id uuid,p_hash text)
 RETURNS TABLE(reservation_id uuid,business_name text,subject text,starts_at timestamptz,ends_at timestamptz,status text,deadline timestamptz)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT a.reservation_id,r.business_name,r.message,a.starts_at,a.ends_at,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN 'expired' ELSE a.status END,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN NULL ELSE a.deadline END
 FROM business_agenda_private.appointments a JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id
 WHERE a.reservation_id=p_id AND a.token_hash=p_hash AND a.token_expires_at>statement_timestamp()
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA business_agenda_private FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA business_agenda_private TO service_role;
-- No configuration or activation for any real establishment here.



CREATE FUNCTION business_agenda_private.hosted_open() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM business_agenda_private.hosted_control c
 JOIN public.entreprise e ON e.id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
 WHERE c.singleton AND c.enabled AND c.active_until>statement_timestamp()
 AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie')
$$;
CREATE FUNCTION business_agenda_private.hosted_worker_open() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT business_agenda_private.hosted_open() AND EXISTS(SELECT 1 FROM business_agenda_private.hosted_control WHERE singleton AND worker_enabled)
$$;
REVOKE ALL ON FUNCTION business_agenda_private.hosted_open(),business_agenda_private.hosted_worker_open() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.hosted_open(),business_agenda_private.hosted_worker_open() TO service_role;
-- Protect owner activation and bound storage. Owner identity is verified by Auth at the gateway.


-- PROPOSAL ONLY: owner-authenticated private pilot, no public intake, no payment or sending.
-- The Edge gateway authenticates the JWT; these functions are callable only by service_role.
-- Fixed scope is the same existing Aux Saveurs d'Anis pilot used by Business Connect.
-- Test-only inbox refresh. No transport, cron, SMS, push or email.
-- Server supplies clock_timestamp(); the explicit clock exists for isolated tests only.
CREATE FUNCTION business_agenda_private.refresh_pilot_notices(p_scope text,p_id uuid,p_now timestamptz)
 RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a record; k text; recipient text;
BEGIN
 PERFORM business_agenda_private.lock_scope(p_scope);
 FOR a IN UPDATE business_agenda_private.appointments ap SET status='expired',deadline=NULL,revision=ap.revision+1
 FROM business_agenda_private.test_reservations r WHERE r.id=ap.reservation_id AND r.business_id=p_scope AND r.source='business_agenda_pilot'
 AND ap.scope_id=p_scope AND (p_id IS NULL OR ap.reservation_id=p_id)
 AND ap.status IN ('requested','offered') AND (ap.deadline<=p_now OR ap.starts_at<=p_now)
 RETURNING ap.reservation_id,ap.revision LOOP
  INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient,created_at)
  SELECT a.reservation_id,a.revision,'expired',x,p_now FROM unnest(ARRAY['customer','professional']) x ON CONFLICT DO NOTHING;
 END LOOP;
 FOR a IN SELECT ap.*,ev.created_at AS status_since
 FROM business_agenda_private.appointments ap JOIN business_agenda_private.test_reservations r ON r.id=ap.reservation_id
 LEFT JOIN LATERAL (SELECT min(o.created_at) AS created_at FROM business_agenda_private.outbox o
 WHERE o.reservation_id=ap.reservation_id AND o.revision=ap.revision AND o.kind=ap.status) ev ON true
 WHERE ap.scope_id=p_scope AND r.business_id=p_scope AND r.source='business_agenda_pilot'
 AND (p_id IS NULL OR ap.reservation_id=p_id) AND ap.starts_at>p_now
 AND ap.status IN ('requested','offered','confirmed') LOOP
  IF a.status IN ('requested','offered') AND a.status_since IS NOT NULL AND p_now<a.deadline
   AND p_now>=a.status_since+(a.deadline-a.status_since)/2 THEN
   INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient,created_at)
   VALUES(a.reservation_id,a.revision,'response_reminder',CASE WHEN a.status='requested' THEN 'professional' ELSE 'customer' END,p_now) ON CONFLICT DO NOTHING;
  ELSIF a.status='confirmed' AND a.confirmed_at IS NOT NULL THEN
   k:=NULL;
   IF a.confirmed_at<a.starts_at-interval '2 hours' AND p_now>=a.starts_at-interval '2 hours' THEN k:='reminder_2h';
   ELSIF a.confirmed_at<a.starts_at-interval '24 hours' AND p_now>=a.starts_at-interval '24 hours' THEN k:='reminder_24h';
   END IF;
   IF k IS NOT NULL THEN
    INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient,created_at)
    SELECT a.reservation_id,a.revision,k,x,p_now FROM unnest(ARRAY['customer','professional']) x ON CONFLICT DO NOTHING;
   END IF;
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.refresh_pilot_notices(text,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.refresh_pilot_notices(text,uuid,timestamptz) TO service_role;

CREATE FUNCTION public.dalil_agenda_pilot_dispatch(p_actor uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 v_op text:=p_input->>'op'; v_id uuid; v_hash text; v_start timestamptz;
 v_enabled boolean; v_duration integer; v_day date; v_week jsonb; v_result jsonb;
 v_open time; v_close time; v_pause_from time; v_pause_to time; v_item jsonb; v_idx integer;
 v_action text; v_now timestamptz:=clock_timestamp();
BEGIN
 IF NOT business_agenda_private.hosted_open() OR p_actor IS NULL OR NOT business_agenda_private.is_owner(v_scope,p_actor)
 OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope)
 THEN RAISE EXCEPTION 'Pilot unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR p_input ? 'scopeId' OR p_input ? 'actorId' THEN
  RAISE EXCEPTION 'Invalid input' USING ERRCODE='22023'; END IF;
 IF v_op='status' THEN
  RETURN jsonb_build_object('available',true);
 END IF;
 IF v_op IN ('owner_notices','customer_notices') THEN
  -- A customer view must present the capability for exactly one test appointment.
  IF v_op='customer_notices' THEN
   v_id:=(p_input->>'id')::uuid;
   IF v_id IS NULL OR NOT EXISTS(
    SELECT 1 FROM business_agenda_private.appointments a JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id
    WHERE a.scope_id=v_scope AND r.business_id=v_scope AND r.source='business_agenda_pilot'
    AND a.reservation_id=v_id AND a.token_hash=p_input->>'hash' AND a.token_expires_at>clock_timestamp()
   ) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM business_agenda_private.refresh_pilot_notices(v_scope,v_id,clock_timestamp());
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC,n."appointmentId",n.kind,n.revision),'[]'::jsonb) INTO v_result
  FROM (SELECT o.reservation_id AS "appointmentId",o.revision,o.kind,o.created_at AS "createdAt",
    a.starts_at AS "startAt",a.status AS "currentStatus"
    FROM business_agenda_private.outbox o
    JOIN business_agenda_private.appointments a ON a.reservation_id=o.reservation_id
    JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id
    WHERE a.scope_id=v_scope AND r.business_id=v_scope AND r.source='business_agenda_pilot'
    AND (v_id IS NULL OR a.reservation_id=v_id)
    AND o.recipient=CASE WHEN v_op='owner_notices' THEN 'professional' ELSE 'customer' END
    ORDER BY o.created_at DESC,o.reservation_id,o.kind,o.revision LIMIT 100) n;
  RETURN v_result;
 END IF;
 IF v_op='settings' OR v_op='configure' THEN
  IF v_op='configure' THEN
   IF jsonb_typeof(p_input->'enabled') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(p_input->'duration') IS DISTINCT FROM 'number'
    OR jsonb_typeof(p_input->'week') IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_input->'week')<>7
   THEN RAISE EXCEPTION 'Invalid settings' USING ERRCODE='22023'; END IF;
   v_enabled:=(p_input->>'enabled')::boolean;
   v_duration:=(p_input->>'duration')::integer;
   IF v_duration NOT IN (30,60,90,120) THEN RAISE EXCEPTION 'Invalid duration' USING ERRCODE='22023'; END IF;
   PERFORM business_agenda_private.lock_scope(v_scope);
   DELETE FROM business_agenda_private.week WHERE scope_id=v_scope;
   FOR v_idx IN 0..6 LOOP
    v_item:=p_input->'week'->v_idx;
    IF jsonb_typeof(v_item->'open') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid day' USING ERRCODE='22023'; END IF;
    IF (v_item->>'open')::boolean THEN
     v_open:=(v_item->>'from')::time; v_close:=(v_item->>'to')::time;
     v_pause_from:=nullif(v_item->>'breakFrom','')::time;
     v_pause_to:=nullif(v_item->>'breakTo','')::time;
     IF v_open IS NULL OR v_close IS NULL OR v_open>=v_close OR v_close>=time '24:00'
       OR extract(second FROM v_open)<>0 OR extract(second FROM v_close)<>0
       OR (v_pause_from IS NULL)<>(v_pause_to IS NULL)
       OR (v_pause_from IS NOT NULL AND (v_pause_from<v_open OR v_pause_to>v_close OR v_pause_from>=v_pause_to
         OR extract(second FROM v_pause_from)<>0 OR extract(second FROM v_pause_to)<>0))
     THEN RAISE EXCEPTION 'Invalid hours' USING ERRCODE='22023'; END IF;
     INSERT INTO business_agenda_private.week VALUES(v_scope,v_idx,v_open,v_close,v_pause_from,v_pause_to);
    END IF;
   END LOOP;
   UPDATE business_agenda_private.pilots SET enabled=v_enabled,duration_minutes=v_duration WHERE scope_id=v_scope;
  END IF;
  SELECT jsonb_agg(jsonb_build_object('open',w.weekday IS NOT NULL,'from',coalesce(to_char(w.opens,'HH24:MI'),'09:00'),'to',coalesce(to_char(w.closes,'HH24:MI'),'18:00'),'breakFrom',coalesce(to_char(w.pause_from,'HH24:MI'),''),'breakTo',coalesce(to_char(w.pause_to,'HH24:MI'),'')) ORDER BY n)
   INTO v_week FROM generate_series(0,6) n LEFT JOIN business_agenda_private.week w ON w.scope_id=v_scope AND w.weekday=n;
  SELECT jsonb_build_object('enabled',p.enabled,'duration',p.duration_minutes,'week',v_week) INTO v_result
   FROM business_agenda_private.pilots p WHERE p.scope_id=v_scope;
  RETURN v_result;
 END IF;
 IF v_op='slots' THEN
  v_day:=(p_input->>'date')::date;
  IF v_day IS NULL OR v_day<(v_now AT TIME ZONE 'Africa/Tunis')::date OR v_day>(v_now AT TIME ZONE 'Africa/Tunis')::date+30
   THEN RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
  IF NOT business_agenda_private.can_book(v_scope) THEN RETURN '[]'::jsonb; END IF;
  SELECT duration_minutes INTO v_duration FROM business_agenda_private.pilots WHERE scope_id=v_scope;
  SELECT coalesce(jsonb_agg(jsonb_build_object('startAt',g,'endAt',g+make_interval(mins=>v_duration),'time',to_char(g AT TIME ZONE 'Africa/Tunis','HH24:MI')) ORDER BY g),'[]'::jsonb) INTO v_result
  FROM business_agenda_private.week w CROSS JOIN LATERAL generate_series((v_day+w.opens) AT TIME ZONE 'Africa/Tunis',((v_day+w.closes) AT TIME ZONE 'Africa/Tunis')-make_interval(mins=>v_duration),interval '30 minutes') g
  WHERE w.scope_id=v_scope AND w.weekday=extract(dow FROM v_day) AND g>v_now AND g<=v_now+interval '30 days'
  AND business_agenda_private.in_hours(v_scope,g,g+make_interval(mins=>v_duration))
  AND business_agenda_private.free_slot(v_scope,g,g+make_interval(mins=>v_duration),v_now);
  RETURN v_result;
 END IF;
 IF v_op='list' THEN
  -- Pilot rows only, and no contact or phone in this test projection.
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.reservation_id,'subject',a.subject,'startAt',a.starts_at,'endAt',a.ends_at,'status',a.status,'deadline',a.deadline,'urgent',a.urgent) ORDER BY a.starts_at),'[]'::jsonb)
  INTO v_result FROM business_agenda_private.owner_list(v_scope,p_actor,v_now-interval '60 days',v_now+interval '31 days') a
   JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id AND r.source='business_agenda_pilot';
  RETURN v_result;
 END IF;
 IF v_op IN ('create','owner_action','customer_action','customer_read') THEN
  v_id:=(p_input->>'id')::uuid;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Invalid ID' USING ERRCODE='22023'; END IF;
 END IF;
 IF v_op='create' THEN
  v_start:=(p_input->>'startAt')::timestamptz;
  v_hash:=p_input->>'hash';
  IF jsonb_typeof(p_input->'urgent') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid urgency' USING ERRCODE='22023'; END IF;
  -- Fixture-only fixed name/number/subject; never accept real contact information.
  PERFORM business_agenda_private.lock_scope(v_scope);
  IF EXISTS(SELECT 1 FROM business_agenda_private.test_reservations WHERE id=v_id AND source<>'business_agenda_pilot') THEN RAISE EXCEPTION 'Request conflict' USING ERRCODE='23505'; END IF;
  IF NOT EXISTS(SELECT 1 FROM business_agenda_private.test_reservations WHERE id=v_id)
   AND (SELECT count(*) FROM business_agenda_private.test_reservations)>=250
   THEN RAISE EXCEPTION 'Pilot capacity reached' USING ERRCODE='22023'; END IF;
  PERFORM business_agenda_private.create_request(v_id,v_scope,v_start,(p_input->>'urgent')::boolean,'TEST — Client fictif','00000000','TEST — Rendez-vous agenda',v_hash);
  UPDATE business_agenda_private.test_reservations SET source='business_agenda_pilot' WHERE id=v_id AND business_id=v_scope AND source='business_agenda';
  RETURN jsonb_build_object('id',v_id);
 END IF;
 IF v_op IN ('owner_action','customer_action','customer_read') THEN
  -- Even the test customer mode requires the same verified professional account.
  IF NOT EXISTS(SELECT 1 FROM business_agenda_private.appointments a JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id WHERE a.reservation_id=v_id AND a.scope_id=v_scope AND r.business_id=v_scope AND r.source='business_agenda_pilot')
  THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  v_action:=p_input->>'action';
  IF v_op='owner_action' THEN
   IF v_action IS NULL OR v_action NOT IN ('accept','refuse','cancel','complete') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('status',business_agenda_private.owner_action(v_scope,p_actor,v_id,v_action));
  ELSIF v_op='customer_action' THEN
   IF v_action IS NULL OR v_action NOT IN ('confirm','cancel') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('status',business_agenda_private.customer_action(v_id,p_input->>'hash',v_action));
  ELSE
   SELECT to_jsonb(x) INTO v_result FROM business_agenda_private.customer_read(v_id,p_input->>'hash') x;
   IF v_result IS NULL THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
   RETURN v_result;
  END IF;
 END IF;
 RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.dalil_agenda_pilot_dispatch(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_agenda_pilot_dispatch(uuid,jsonb) TO service_role;
-- Do not insert the real pilot row or enable bookings as part of this proposal.


-- PROPOSAL ONLY: never run in production until the closed agenda pilot is deployed and approved.
-- One private, reusable background task; no cron registration, network transport or secret.
-- Reuse browser Web Push and VAPID, with independent agenda device registrations.
ALTER TABLE business_agenda_private.pilots ADD COLUMN background_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE business_agenda_private.agenda_push_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entreprise_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 endpoint text NOT NULL UNIQUE CHECK(length(endpoint) BETWEEN 15 AND 1599),
 p256dh text NOT NULL CHECK(p256dh ~ '^[A-Za-z0-9_-]{87}$'),
 auth text NOT NULL CHECK(auth ~ '^[A-Za-z0-9_-]{22}$')
);
ALTER TABLE business_agenda_private.agenda_push_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_agenda_private.agenda_push_devices FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON business_agenda_private.agenda_push_devices TO service_role;
CREATE TABLE business_agenda_private.agenda_push_consent (
 subscription_id uuid PRIMARY KEY REFERENCES business_agenda_private.agenda_push_devices(id) ON DELETE CASCADE,
 scope_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 consented_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE business_agenda_private.agenda_push_queue (
 reservation_id uuid NOT NULL, revision integer NOT NULL, kind text NOT NULL,
 recipient text NOT NULL DEFAULT 'professional' CHECK(recipient='professional'),
 subscription_id uuid NOT NULL REFERENCES business_agenda_private.agenda_push_consent(subscription_id) ON DELETE CASCADE,
 queued_at timestamptz NOT NULL,
 PRIMARY KEY(reservation_id,revision,kind,recipient,subscription_id),
 FOREIGN KEY(reservation_id,revision,kind,recipient)
 REFERENCES business_agenda_private.outbox(reservation_id,revision,kind,recipient) ON DELETE CASCADE
);
ALTER TABLE business_agenda_private.agenda_push_consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_agenda_private.agenda_push_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_agenda_private.agenda_push_consent,business_agenda_private.agenda_push_queue FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON business_agenda_private.agenda_push_consent,business_agenda_private.agenda_push_queue TO service_role;

-- Timestamp transitions at insertion, not transaction start, so an opt-in and a later
-- event in the same transaction still respect consent chronology.
CREATE OR REPLACE FUNCTION business_agenda_private.queue_event(p_id uuid,p_revision integer,p_kind text,p_recipients text[]) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient,created_at)
 SELECT p_id,p_revision,p_kind,r,clock_timestamp() FROM unnest(p_recipients) r ON CONFLICT DO NOTHING
$$;

-- The authenticated gateway will resolve the current device registration to its ID.
-- Merely enabling order alerts does NOT grant permission for agenda alerts.
CREATE FUNCTION business_agenda_private.set_pilot_push_consent(p_actor uuid,p_subscription uuid,p_enabled boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; v_endpoint text;
BEGIN
 IF p_enabled IS NULL OR p_actor IS NULL OR p_subscription IS NULL
 OR NOT business_agenda_private.is_owner(v_scope,p_actor) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 SELECT s.endpoint INTO v_endpoint FROM business_agenda_private.agenda_push_devices s
 WHERE s.id=p_subscription AND s.entreprise_id=v_scope AND s.user_id=p_actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF NOT p_enabled THEN
  DELETE FROM business_agenda_private.agenda_push_consent WHERE subscription_id=p_subscription AND scope_id=v_scope AND user_id=p_actor;
  RETURN false;
 END IF;
 -- Avoid sending the same alert twice to a shared browser endpoint.
 IF EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_consent c JOIN business_agenda_private.agenda_push_devices s ON s.id=c.subscription_id
 WHERE c.scope_id=v_scope AND s.endpoint=v_endpoint AND s.id<>p_subscription) THEN
  RAISE EXCEPTION 'Device already enabled for another account' USING ERRCODE='23505'; END IF;
 INSERT INTO business_agenda_private.agenda_push_consent(subscription_id,scope_id,user_id)
 VALUES(p_subscription,v_scope,p_actor) ON CONFLICT(subscription_id) DO NOTHING;
 RETURN true;
END $$;

-- Central eligibility check; future delivery must recheck it immediately before sending.
-- No message contents, device keys or endpoints in the queue.
CREATE FUNCTION business_agenda_private.eligible_pilot_push(p_now timestamptz)
 RETURNS TABLE(reservation_id uuid,revision integer,kind text,recipient text,subscription_id uuid)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT o.reservation_id,o.revision,o.kind,o.recipient,c.subscription_id
 FROM business_agenda_private.outbox o
 JOIN business_agenda_private.appointments a ON a.reservation_id=o.reservation_id
 JOIN business_agenda_private.test_reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source='business_agenda_pilot'
 JOIN business_agenda_private.pilots p ON p.scope_id=a.scope_id AND p.background_enabled
 JOIN public.entreprise e ON e.id=a.scope_id AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 JOIN business_agenda_private.agenda_push_consent c ON c.scope_id=a.scope_id
 JOIN business_agenda_private.agenda_push_devices s ON s.id=c.subscription_id AND s.entreprise_id=c.scope_id AND s.user_id=c.user_id
 JOIN public.professional_profile_access access ON access.entreprise_id=c.scope_id AND access.user_id=c.user_id
 WHERE business_agenda_private.hosted_worker_open() AND a.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
 AND o.recipient='professional' AND o.revision=a.revision
 AND o.created_at>=c.consented_at AND o.created_at<=p_now AND o.created_at>p_now-interval '15 minutes'
 AND ((o.kind='requested' AND a.status='requested' AND a.deadline>p_now AND a.starts_at>p_now)
 OR (o.kind='confirmed' AND a.status='confirmed' AND a.starts_at>p_now)
 OR (o.kind IN ('expired','cancelled_customer','cancelled_professional') AND o.kind=a.status)
 OR (o.kind='response_reminder' AND a.status='requested' AND a.deadline>p_now AND a.starts_at>p_now)
 OR (o.kind='reminder_24h' AND a.status='confirmed' AND p_now<a.starts_at-interval '2 hours')
 OR (o.kind='reminder_2h' AND a.status='confirmed' AND p_now<a.starts_at))
$$;

-- Scheduler entry: default clock belongs to the server. An explicit clock is used only
-- by the trusted disposable fixture. A cron job is deliberately NOT installed here.
CREATE FUNCTION business_agenda_private.run_pilot_background(p_now timestamptz DEFAULT clock_timestamp())
 RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; n integer;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() OR p_now IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN 0; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots p JOIN public.entreprise e ON e.id=p.scope_id
 WHERE p.scope_id=v_scope AND p.background_enabled AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie') THEN RETURN 0; END IF;
 PERFORM business_agenda_private.refresh_pilot_notices(v_scope,NULL,p_now);
 INSERT INTO business_agenda_private.agenda_push_queue(reservation_id,revision,kind,recipient,subscription_id,queued_at)
 SELECT x.reservation_id,x.revision,x.kind,x.recipient,x.subscription_id,p_now FROM business_agenda_private.eligible_pilot_push(p_now) x
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.set_pilot_push_consent(uuid,uuid,boolean),business_agenda_private.eligible_pilot_push(timestamptz),business_agenda_private.run_pilot_background(timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.set_pilot_push_consent(uuid,uuid,boolean),business_agenda_private.eligible_pilot_push(timestamptz),business_agenda_private.run_pilot_background(timestamptz) TO service_role;
-- Future transport: authenticated device config/status/opt-in, bounded claim/ack/retry ledger,
-- revalidate eligibility, service worker destination, opt-out/revocation, then schedule.


-- PROPOSAL: isolated tests only. Apply after background-proposed.sql, never automatically.
-- Reuse the existing Web Push registration and VAPID infrastructure, not order dispatch.
-- A lost acknowledgement is ambiguous: do not automatically send it again.
ALTER TABLE business_agenda_private.agenda_push_queue
 ADD COLUMN delivery_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 ADD COLUMN delivery_state text NOT NULL DEFAULT 'pending' CHECK(delivery_state IN ('pending','claimed','sent','retry','unknown','failed','skipped')),
 ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 ADD COLUMN claim_token uuid,
 ADD COLUMN claim_until timestamptz,
 ADD COLUMN resolved_at timestamptz,
 ADD CONSTRAINT agenda_claim_consistency CHECK((delivery_state='claimed')=(claim_token IS NOT NULL AND claim_until IS NOT NULL));
CREATE INDEX agenda_push_ready ON business_agenda_private.agenda_push_queue(next_attempt_at,queued_at)
 WHERE delivery_state IN ('pending','retry');

CREATE FUNCTION public.dalil_agenda_push_tick() RETURNS integer
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT business_agenda_private.run_pilot_background(clock_timestamp())
$$;

-- One bounded claim per call, under the same lock as appointment transitions.
CREATE FUNCTION public.dalil_agenda_push_claim() RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 t timestamptz; v_id uuid; result jsonb;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN NULL; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope); t:=clock_timestamp();
 -- Do not reclaim an abandoned send: the provider may already have accepted it.
 UPDATE business_agenda_private.agenda_push_queue q SET delivery_state='unknown',claim_token=NULL,claim_until=NULL,resolved_at=t
 WHERE q.delivery_state='claimed' AND q.claim_until<=t;
 UPDATE business_agenda_private.agenda_push_queue q SET delivery_state='skipped',resolved_at=t
 WHERE q.delivery_state IN ('pending','retry') AND NOT EXISTS(
 SELECT 1 FROM business_agenda_private.eligible_pilot_push(t) e
 WHERE (e.reservation_id,e.revision,e.kind,e.recipient,e.subscription_id)=(q.reservation_id,q.revision,q.kind,q.recipient,q.subscription_id));
 SELECT q.delivery_id INTO v_id FROM business_agenda_private.agenda_push_queue q
 JOIN business_agenda_private.eligible_pilot_push(t) e USING(reservation_id,revision,kind,recipient,subscription_id)
 WHERE q.delivery_state IN ('pending','retry') AND q.attempts<3 AND q.next_attempt_at<=t
 ORDER BY q.queued_at,q.delivery_id LIMIT 1 FOR UPDATE OF q SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE business_agenda_private.agenda_push_queue q SET delivery_state='claimed',attempts=q.attempts+1,
 claim_token=gen_random_uuid(),claim_until=t+interval '90 seconds' WHERE q.delivery_id=v_id
 RETURNING jsonb_build_object('id',q.delivery_id,'claim',q.claim_token) INTO result;
 RETURN result;
END $$;

-- Recheck consent, ownership, freshness and appointment revision immediately before sending.
-- Secret subscription keys are only returned to the trusted server, never the browser.
CREATE FUNCTION public.dalil_agenda_push_prepare(p_id uuid,p_claim uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; t timestamptz; result jsonb;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN NULL; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope); t:=clock_timestamp();
 SELECT jsonb_build_object('id',q.delivery_id,'kind',q.kind,'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth)
 INTO result
 FROM business_agenda_private.agenda_push_queue q
 JOIN business_agenda_private.eligible_pilot_push(t) e USING(reservation_id,revision,kind,recipient,subscription_id)
 JOIN business_agenda_private.agenda_push_devices s ON s.id=q.subscription_id
 WHERE q.delivery_id=p_id AND q.claim_token=p_claim AND q.delivery_state='claimed' AND q.claim_until>t;
 RETURN result;
END $$;

CREATE FUNCTION public.dalil_agenda_push_ack(p_id uuid,p_claim uuid,p_outcome text) RETURNS boolean
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 t timestamptz; q business_agenda_private.agenda_push_queue%ROWTYPE; next_state text;
BEGIN
 IF p_outcome IS NULL OR p_outcome NOT IN ('sent','rate_limited','unknown','failed','gone','skipped') THEN
 RAISE EXCEPTION 'Invalid outcome' USING ERRCODE='22023'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope); t:=clock_timestamp();
 SELECT * INTO q FROM business_agenda_private.agenda_push_queue WHERE delivery_id=p_id AND claim_token=p_claim AND delivery_state='claimed' AND claim_until>t;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_outcome='gone' THEN
   -- Preserve order registrations; revoke only agenda consent.
   DELETE FROM business_agenda_private.agenda_push_consent WHERE subscription_id=q.subscription_id;
   RETURN true;
 END IF;
 next_state:=CASE WHEN p_outcome='rate_limited' AND q.attempts<3 THEN 'retry'
 WHEN p_outcome='rate_limited' THEN 'failed' ELSE p_outcome END;
 UPDATE business_agenda_private.agenda_push_queue SET delivery_state=next_state,claim_token=NULL,claim_until=NULL,
 next_attempt_at=t+make_interval(mins=>q.attempts),resolved_at=CASE WHEN next_state='retry' THEN NULL ELSE t END
 WHERE delivery_id=p_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.dalil_agenda_push_tick(),public.dalil_agenda_push_claim(),public.dalil_agenda_push_prepare(uuid,uuid),public.dalil_agenda_push_ack(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_agenda_push_tick(),public.dalil_agenda_push_claim(),public.dalil_agenda_push_prepare(uuid,uuid),public.dalil_agenda_push_ack(uuid,uuid,text) TO service_role;


-- PROPOSAL ONLY: device registration for a closed professional pilot.
-- The Edge gateway verifies the user's session; service_role is the only RPC caller.
CREATE FUNCTION public.dalil_agenda_device_dispatch(p_actor uuid,p_input jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 v_op text:=p_input->>'op'; v_endpoint text:=p_input->>'endpoint'; v_enabled boolean;
 d business_agenda_private.agenda_push_devices%ROWTYPE; v_id uuid;
BEGIN
 IF NOT business_agenda_private.hosted_open() OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR NOT business_agenda_private.is_owner(v_scope,p_actor)
 OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope)
 THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 SELECT p.background_enabled AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 INTO v_enabled FROM business_agenda_private.pilots p JOIN public.entreprise e ON e.id=p.scope_id WHERE p.scope_id=v_scope;
 v_enabled:=coalesce(v_enabled,false) AND business_agenda_private.hosted_worker_open();
 IF v_op='push_config' THEN RETURN jsonb_build_object('enabled',v_enabled); END IF;
 IF v_op NOT IN ('push_status','push_subscribe','push_unsubscribe') OR v_op IS NULL OR v_endpoint IS NULL OR length(v_endpoint)>=1600
 OR v_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|webpush\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)/[^[:space:]#]+$'
 THEN RAISE EXCEPTION 'Invalid device' USING ERRCODE='22023'; END IF;
 SELECT * INTO d FROM business_agenda_private.agenda_push_devices WHERE endpoint=v_endpoint;
 IF v_op='push_status' THEN
  RETURN jsonb_build_object('subscribed',EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_consent c WHERE c.subscription_id=d.id AND c.user_id=p_actor AND c.scope_id=v_scope));
 END IF;
 IF v_op='push_unsubscribe' THEN
  DELETE FROM business_agenda_private.agenda_push_devices WHERE id=d.id AND user_id=p_actor AND entreprise_id=v_scope;
  RETURN '{"subscribed":false}'::jsonb;
 END IF;
 IF NOT v_enabled THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF coalesce(p_input->>'p256dh','') !~ '^[A-Za-z0-9_-]{87}$' OR coalesce(p_input->>'auth','') !~ '^[A-Za-z0-9_-]{22}$' THEN RAISE EXCEPTION 'Invalid device keys' USING ERRCODE='22023'; END IF;
 IF d.id IS NOT NULL AND (d.user_id<>p_actor OR d.entreprise_id<>v_scope) THEN RAISE EXCEPTION 'Device conflict' USING ERRCODE='23505'; END IF;
 IF d.id IS NULL THEN
  IF (SELECT count(*) FROM business_agenda_private.agenda_push_devices WHERE entreprise_id=v_scope AND user_id=p_actor)>=10 THEN RAISE EXCEPTION 'Device limit' USING ERRCODE='22023'; END IF;
  INSERT INTO business_agenda_private.agenda_push_devices(entreprise_id,user_id,endpoint,p256dh,auth)
  VALUES(v_scope,p_actor,v_endpoint,p_input->>'p256dh',p_input->>'auth') RETURNING id INTO v_id;
 ELSE
  v_id:=d.id;
  IF d.p256dh<>p_input->>'p256dh' OR d.auth<>p_input->>'auth' THEN
   DELETE FROM business_agenda_private.agenda_push_consent WHERE subscription_id=v_id;
   UPDATE business_agenda_private.agenda_push_devices SET p256dh=p_input->>'p256dh',auth=p_input->>'auth' WHERE id=v_id;
  END IF;
 END IF;
 PERFORM business_agenda_private.set_pilot_push_consent(p_actor,v_id,true);
 RETURN '{"subscribed":true}'::jsonb;
END $$;
REVOKE ALL ON FUNCTION public.dalil_agenda_device_dispatch(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_agenda_device_dispatch(uuid,jsonb) TO service_role;



-- Only a transient, single-use capability is sent by pg_net; no permanent credential
-- or service_role token is placed in cron commands or the network queue.
CREATE TABLE business_agenda_private.worker_capability (
 singleton boolean PRIMARY KEY CHECK(singleton),
 token_hash text NOT NULL,
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz
);
ALTER TABLE business_agenda_private.worker_capability ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_agenda_private.worker_capability FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON business_agenda_private.worker_capability TO service_role;
CREATE FUNCTION business_agenda_private.issue_worker_capability() RETURNS text
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t text;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() THEN RETURN NULL; END IF;
 PERFORM business_agenda_private.lock_scope('36f84b99-2c37-47d1-91ba-4c35cda8c1af');
 IF EXISTS(SELECT 1 FROM business_agenda_private.worker_capability WHERE singleton AND consumed_at IS NULL AND expires_at>clock_timestamp()) THEN RETURN NULL; END IF;
 t:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 INSERT INTO business_agenda_private.worker_capability(singleton,token_hash,expires_at,consumed_at)
 VALUES(true,encode(sha256(convert_to(t,'UTF8')),'hex'),clock_timestamp()+interval '75 seconds',NULL)
 ON CONFLICT(singleton) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,consumed_at=NULL;
 RETURN t;
END $$;
CREATE FUNCTION public.dalil_agenda_worker_consume(p_token text) RETURNS boolean
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' OR NOT business_agenda_private.hosted_worker_open() THEN RETURN false; END IF;
 UPDATE business_agenda_private.worker_capability SET consumed_at=clock_timestamp()
 WHERE singleton AND consumed_at IS NULL AND expires_at>clock_timestamp()
 AND token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.issue_worker_capability(),public.dalil_agenda_worker_consume(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_agenda_worker_consume(text) TO service_role;
