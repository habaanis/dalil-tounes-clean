-- PROPOSAL / DISPOSABLE DATABASE ONLY. Not a migration and not deployed.
-- Keep reservations as the canonical request. Agenda stores only its scheduling metadata.
-- No public RPC, no browser grants, no payments, no notification transport.
CREATE SCHEMA business_agenda_private;
REVOKE ALL ON SCHEMA business_agenda_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA business_agenda_private TO service_role;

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
 reservation_id uuid PRIMARY KEY REFERENCES public.reservations(id) ON DELETE RESTRICT,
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
    AND a.token_expires_at>t AND EXISTS(SELECT 1 FROM public.reservations r WHERE r.id=p_id AND r.customer_name=btrim(p_name) AND r.customer_phone=p_phone AND r.message=btrim(p_subject))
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
 INSERT INTO public.reservations(id,business_id,business_name,customer_name,customer_phone,requested_date,requested_time,message,source,status,idempotency_key)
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
 FROM business_agenda_private.appointments a JOIN public.reservations r ON r.id=a.reservation_id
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
 FROM business_agenda_private.appointments a JOIN public.reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id
 WHERE a.reservation_id=p_id AND a.token_hash=p_hash AND a.token_expires_at>statement_timestamp()
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA business_agenda_private FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA business_agenda_private TO service_role;
-- No configuration or activation for any real establishment here.
