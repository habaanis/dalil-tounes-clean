-- CANDIDATE ONLY. No public activation or data deletion on installation.
-- Preserve the shared appointment engine, device consents, scheduler and legacy public reservations.
ALTER TABLE business_agenda_private.test_reservations RENAME TO agenda_reservations;
ALTER TABLE business_agenda_private.agenda_reservations DROP CONSTRAINT test_reservations_check, DROP CONSTRAINT test_reservations_source_check;
ALTER TABLE business_agenda_private.agenda_reservations ADD CONSTRAINT agenda_source_check CHECK(source IN ('business_agenda','business_agenda_pilot','business_agenda_live')),
 ADD CONSTRAINT agenda_contact_check CHECK(
 (source IN ('business_agenda','business_agenda_pilot') AND customer_name='TEST — Client fictif' AND customer_phone='00000000' AND message='TEST — Rendez-vous agenda')
 OR (source='business_agenda_live' AND length(btrim(customer_name)) BETWEEN 1 AND 100 AND customer_phone ~ '^[+]?[0-9]{8,15}$' AND message IS NOT NULL AND length(btrim(message)) BETWEEN 1 AND 120));
ALTER TABLE business_agenda_private.pilots ADD COLUMN live_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE business_agenda_private.hosted_control ADD COLUMN live_ready boolean NOT NULL DEFAULT false;
CREATE TABLE business_agenda_private.guest_invites (
 id uuid PRIMARY KEY, scope_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE RESTRICT,
 issued_by uuid NOT NULL, token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 booked_at timestamptz, revoked_at timestamptz,
 CHECK(expires_at>issued_at AND (booked_at IS NULL OR revoked_at IS NULL))
);
ALTER TABLE business_agenda_private.guest_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_agenda_private.guest_invites FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON business_agenda_private.guest_invites TO service_role;
CREATE FUNCTION business_agenda_private.active_source(p_scope text) RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=p_scope AND live_enabled) THEN 'business_agenda_live' ELSE 'business_agenda_pilot' END
$$;
CREATE FUNCTION business_agenda_private.live_open(p_scope text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text AND business_agenda_private.hosted_open() AND business_agenda_private.active_source(p_scope)='business_agenda_live'
 AND EXISTS(SELECT 1 FROM business_agenda_private.hosted_control WHERE singleton AND live_ready) AND business_agenda_private.can_book(p_scope)
$$;
CREATE FUNCTION business_agenda_private.guard_live_mode() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.live_enabled IS DISTINCT FROM OLD.live_enabled THEN
  IF EXISTS(SELECT 1 FROM business_agenda_private.appointments a JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id
     WHERE a.scope_id=OLD.scope_id AND ((a.status IN ('requested','offered') AND a.deadline>clock_timestamp()) OR (a.status='confirmed' AND a.ends_at>clock_timestamp()))) THEN
   RAISE EXCEPTION 'Finish or cancel outstanding appointments before switching mode' USING ERRCODE='22023';
  END IF;
  IF NEW.live_enabled AND (NOT EXISTS(SELECT 1 FROM business_agenda_private.hosted_control WHERE singleton AND live_ready) OR NEW.scope_id<>'36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) THEN
   RAISE EXCEPTION 'Live mode not authorized' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER agenda_live_mode_guard BEFORE UPDATE OF live_enabled ON business_agenda_private.pilots FOR EACH ROW EXECUTE FUNCTION business_agenda_private.guard_live_mode();
REVOKE ALL ON FUNCTION business_agenda_private.active_source(text),business_agenda_private.live_open(text),business_agenda_private.guard_live_mode() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.active_source(text),business_agenda_private.live_open(text),business_agenda_private.guard_live_mode() TO service_role;
CREATE FUNCTION business_agenda_private.create_request_for_source(p_id uuid,p_scope text,p_start timestamptz,p_urgent boolean,p_name text,p_phone text,p_subject text,p_hash text,p_source text) RETURNS uuid
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t timestamptz; p business_agenda_private.pilots%ROWTYPE; a business_agenda_private.appointments%ROWTYPE; e timestamptz; v_business text;
BEGIN
 IF p_id IS NULL OR p_scope IS NULL OR p_start IS NULL OR p_urgent IS NULL
 OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 100
 OR p_phone IS NULL OR p_phone !~ '^[+]?[0-9]{8,15}$'
 OR p_subject IS NULL OR length(btrim(p_subject)) NOT BETWEEN 1 AND 120
 OR p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 PERFORM business_agenda_private.lock_scope(p_scope); t:=clock_timestamp();
 IF p_source NOT IN ('business_agenda','business_agenda_live') OR p_source IS NULL OR
  (p_source='business_agenda_live' AND NOT business_agenda_private.live_open(p_scope)) OR
  (p_source='business_agenda' AND business_agenda_private.active_source(p_scope)<>'business_agenda_pilot')
 THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM business_agenda_private.appointments WHERE reservation_id=p_id;
 IF FOUND THEN
   IF a.scope_id=p_scope AND a.token_hash=p_hash AND a.starts_at=p_start AND a.urgent=p_urgent
    AND a.token_expires_at>t AND EXISTS(SELECT 1 FROM business_agenda_private.agenda_reservations r WHERE r.id=p_id AND r.customer_name=btrim(p_name) AND r.customer_phone=p_phone AND r.message=btrim(p_subject) AND (r.source=p_source OR p_source='business_agenda' AND r.source='business_agenda_pilot'))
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
 INSERT INTO business_agenda_private.agenda_reservations(id,business_id,business_name,customer_name,customer_phone,requested_date,requested_time,message,source,status,idempotency_key)
 VALUES(p_id,p_scope,v_business,btrim(p_name),p_phone,(p_start AT TIME ZONE 'Africa/Tunis')::date,to_char(p_start AT TIME ZONE 'Africa/Tunis','HH24:MI'),btrim(p_subject),p_source,'new',p_id::text);
 INSERT INTO business_agenda_private.appointments(reservation_id,scope_id,starts_at,ends_at,urgent,status,deadline,token_hash,token_expires_at)
 VALUES(p_id,p_scope,p_start,e,p_urgent,'requested',least(p_start,t+CASE WHEN p_urgent THEN interval '30 minutes' ELSE interval '24 hours' END),p_hash,e+interval '1 day');
 PERFORM business_agenda_private.queue_event(p_id,1,'requested',ARRAY['professional']);
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.create_request_for_source(uuid,text,timestamptz,boolean,text,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.create_request_for_source(uuid,text,timestamptz,boolean,text,text,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION business_agenda_private.create_request(p_id uuid,p_scope text,p_start timestamptz,p_urgent boolean,p_name text,p_phone text,p_subject text,p_hash text) RETURNS uuid
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT business_agenda_private.create_request_for_source(p_id,p_scope,p_start,p_urgent,p_name,p_phone,p_subject,p_hash,'business_agenda')
$$;

CREATE OR REPLACE FUNCTION business_agenda_private.owner_list(p_scope text,p_actor uuid,p_from timestamptz,p_to timestamptz)
 RETURNS TABLE(reservation_id uuid,customer_name text,customer_phone text,subject text,starts_at timestamptz,ends_at timestamptz,status text,deadline timestamptz,contact_id uuid,urgent boolean)
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT business_agenda_private.is_owner(p_scope,p_actor) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to>p_from+interval '93 days' THEN RAISE EXCEPTION 'Invalid date range' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT a.reservation_id,r.customer_name,r.customer_phone,r.message,a.starts_at,a.ends_at,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN 'expired' ELSE a.status END,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN NULL ELSE a.deadline END,
 c.id,a.urgent
 FROM business_agenda_private.appointments a JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id
 LEFT JOIN public.dalil_business_connect_contacts c ON c.id=a.contact_id AND c.scope_id=a.scope_id
 WHERE a.scope_id=p_scope AND r.business_id=p_scope AND a.starts_at>=p_from AND a.starts_at<p_to
 ORDER BY a.starts_at,a.reservation_id LIMIT 1000;
END $$;

CREATE OR REPLACE FUNCTION business_agenda_private.customer_read(p_id uuid,p_hash text)
 RETURNS TABLE(reservation_id uuid,business_name text,subject text,starts_at timestamptz,ends_at timestamptz,status text,deadline timestamptz)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT a.reservation_id,r.business_name,r.message,a.starts_at,a.ends_at,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN 'expired' ELSE a.status END,
 CASE WHEN a.status IN ('requested','offered') AND (a.deadline<=statement_timestamp() OR a.starts_at<=statement_timestamp()) THEN NULL ELSE a.deadline END
 FROM business_agenda_private.appointments a JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id
 WHERE a.reservation_id=p_id AND a.token_hash=p_hash AND a.token_expires_at>statement_timestamp()
$$;

CREATE OR REPLACE FUNCTION business_agenda_private.refresh_pilot_notices(p_scope text,p_id uuid,p_now timestamptz)
 RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a record; k text; recipient text;
BEGIN
 PERFORM business_agenda_private.lock_scope(p_scope);
 FOR a IN UPDATE business_agenda_private.appointments ap SET status='expired',deadline=NULL,revision=ap.revision+1
 FROM business_agenda_private.agenda_reservations r WHERE r.id=ap.reservation_id AND r.business_id=p_scope AND r.source=business_agenda_private.active_source(p_scope)
 AND ap.scope_id=p_scope AND (p_id IS NULL OR ap.reservation_id=p_id)
 AND ap.status IN ('requested','offered') AND (ap.deadline<=p_now OR ap.starts_at<=p_now)
 RETURNING ap.reservation_id,ap.revision LOOP
  INSERT INTO business_agenda_private.outbox(reservation_id,revision,kind,recipient,created_at)
  SELECT a.reservation_id,a.revision,'expired',x,p_now FROM unnest(ARRAY['customer','professional']) x ON CONFLICT DO NOTHING;
 END LOOP;
 FOR a IN SELECT ap.*,ev.created_at AS status_since
 FROM business_agenda_private.appointments ap JOIN business_agenda_private.agenda_reservations r ON r.id=ap.reservation_id
 LEFT JOIN LATERAL (SELECT min(o.created_at) AS created_at FROM business_agenda_private.outbox o
 WHERE o.reservation_id=ap.reservation_id AND o.revision=ap.revision AND o.kind=ap.status) ev ON true
 WHERE ap.scope_id=p_scope AND r.business_id=p_scope AND r.source=business_agenda_private.active_source(p_scope)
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

CREATE OR REPLACE FUNCTION business_agenda_private.eligible_pilot_push(p_now timestamptz)
 RETURNS TABLE(reservation_id uuid,revision integer,kind text,recipient text,subscription_id uuid)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT o.reservation_id,o.revision,o.kind,o.recipient,c.subscription_id
 FROM business_agenda_private.outbox o
 JOIN business_agenda_private.appointments a ON a.reservation_id=o.reservation_id
 JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source=business_agenda_private.active_source(a.scope_id)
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

CREATE OR REPLACE FUNCTION public.dalil_agenda_pilot_dispatch(p_actor uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 v_op text:=p_input->>'op'; v_id uuid; v_hash text; v_start timestamptz;
 v_enabled boolean; v_duration integer; v_day date; v_week jsonb; v_result jsonb;
 v_open time; v_close time; v_pause_from time; v_pause_to time; v_item jsonb; v_idx integer;
 v_action text; v_now timestamptz:=clock_timestamp(); v_source text; v_inv business_agenda_private.guest_invites%ROWTYPE;
BEGIN
 IF NOT business_agenda_private.hosted_open() OR p_actor IS NULL OR NOT business_agenda_private.is_owner(v_scope,p_actor)
 OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope)
 THEN RAISE EXCEPTION 'Pilot unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR p_input ? 'scopeId' OR p_input ? 'actorId' THEN
  RAISE EXCEPTION 'Invalid input' USING ERRCODE='22023'; END IF;
 v_source:=business_agenda_private.active_source(v_scope);
 IF v_source='business_agenda_live' AND v_op IN ('create','customer_read','customer_action','customer_notices') THEN RAISE EXCEPTION 'Test mode unavailable' USING ERRCODE='42501'; END IF;
 IF v_op IN ('guest_invite','guest_invites','guest_revoke') THEN
  IF v_source<>'business_agenda_live' THEN RAISE EXCEPTION 'Live mode unavailable' USING ERRCODE='42501'; END IF;
  PERFORM business_agenda_private.lock_scope(v_scope);
  IF v_op='guest_invites' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'expiresAt',expires_at) ORDER BY issued_at DESC),'[]'::jsonb) INTO v_result
   FROM business_agenda_private.guest_invites WHERE scope_id=v_scope AND booked_at IS NULL AND revoked_at IS NULL AND expires_at>clock_timestamp();
   RETURN v_result;
  END IF;
  v_id:=(p_input->>'id')::uuid;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Invalid invitation' USING ERRCODE='22023'; END IF;
  IF v_op='guest_revoke' THEN
   UPDATE business_agenda_private.guest_invites SET revoked_at=clock_timestamp() WHERE id=v_id AND scope_id=v_scope AND booked_at IS NULL AND revoked_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
   RETURN jsonb_build_object('revoked',true);
  END IF;
  IF NOT business_agenda_private.live_open(v_scope) OR p_input->>'hash' IS NULL OR p_input->>'hash' !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_inv FROM business_agenda_private.guest_invites WHERE id=v_id;
  IF FOUND THEN
   IF v_inv.scope_id<>v_scope OR v_inv.issued_by<>p_actor OR v_inv.token_hash<>p_input->>'hash' OR v_inv.revoked_at IS NOT NULL OR v_inv.expires_at<=clock_timestamp()
   THEN RAISE EXCEPTION 'Conflict' USING ERRCODE='23505'; END IF;
   RETURN jsonb_build_object('id',v_id,'expiresAt',v_inv.expires_at);
  END IF;
  IF EXISTS(SELECT 1 FROM business_agenda_private.agenda_reservations WHERE id=v_id) OR
   (SELECT count(*) FROM business_agenda_private.guest_invites WHERE scope_id=v_scope AND booked_at IS NULL AND revoked_at IS NULL AND expires_at>clock_timestamp())>=10 OR
   (SELECT count(*) FROM business_agenda_private.guest_invites WHERE scope_id=v_scope AND issued_at>clock_timestamp()-interval '24 hours')>=50
   THEN RAISE EXCEPTION 'Invitation limit' USING ERRCODE='22023'; END IF;
  INSERT INTO business_agenda_private.guest_invites(id,scope_id,issued_by,token_hash,expires_at) VALUES(v_id,v_scope,p_actor,p_input->>'hash',clock_timestamp()+interval '7 days') RETURNING * INTO v_inv;
  RETURN jsonb_build_object('id',v_id,'expiresAt',v_inv.expires_at);
 END IF;
 IF v_op='status' THEN
  RETURN jsonb_build_object('available',true);
 END IF;
 IF v_op IN ('owner_notices','customer_notices') THEN
  -- A customer view must present the capability for exactly one test appointment.
  IF v_op='customer_notices' THEN
   v_id:=(p_input->>'id')::uuid;
   IF v_id IS NULL OR NOT EXISTS(
    SELECT 1 FROM business_agenda_private.appointments a JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id
    WHERE a.scope_id=v_scope AND r.business_id=v_scope AND r.source=v_source
    AND a.reservation_id=v_id AND a.token_hash=p_input->>'hash' AND a.token_expires_at>clock_timestamp()
   ) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM business_agenda_private.refresh_pilot_notices(v_scope,v_id,clock_timestamp());
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC,n."appointmentId",n.kind,n.revision),'[]'::jsonb) INTO v_result
  FROM (SELECT o.reservation_id AS "appointmentId",o.revision,o.kind,o.created_at AS "createdAt",
    a.starts_at AS "startAt",a.status AS "currentStatus"
    FROM business_agenda_private.outbox o
    JOIN business_agenda_private.appointments a ON a.reservation_id=o.reservation_id
    JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id
    WHERE a.scope_id=v_scope AND r.business_id=v_scope AND r.source=v_source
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
  RETURN CASE WHEN v_source='business_agenda_live' THEN v_result||jsonb_build_object('live',true) ELSE v_result END;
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
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.reservation_id,'subject',a.subject,'startAt',a.starts_at,'endAt',a.ends_at,'status',a.status,'deadline',a.deadline,'urgent',a.urgent)||CASE WHEN v_source='business_agenda_live' THEN jsonb_build_object('customerName',a.customer_name,'customerPhone',a.customer_phone) ELSE '{}'::jsonb END ORDER BY a.starts_at),'[]'::jsonb)
  INTO v_result FROM business_agenda_private.owner_list(v_scope,p_actor,v_now-interval '60 days',v_now+interval '31 days') a
   JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id AND r.source=v_source;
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
  IF EXISTS(SELECT 1 FROM business_agenda_private.agenda_reservations WHERE id=v_id AND source<>'business_agenda_pilot') THEN RAISE EXCEPTION 'Request conflict' USING ERRCODE='23505'; END IF;
  IF NOT EXISTS(SELECT 1 FROM business_agenda_private.agenda_reservations WHERE id=v_id)
   AND (SELECT count(*) FROM business_agenda_private.agenda_reservations)>=250
   THEN RAISE EXCEPTION 'Pilot capacity reached' USING ERRCODE='22023'; END IF;
  PERFORM business_agenda_private.create_request(v_id,v_scope,v_start,(p_input->>'urgent')::boolean,'TEST — Client fictif','00000000','TEST — Rendez-vous agenda',v_hash);
  UPDATE business_agenda_private.agenda_reservations SET source='business_agenda_pilot' WHERE id=v_id AND business_id=v_scope AND source='business_agenda';
  RETURN jsonb_build_object('id',v_id);
 END IF;
 IF v_op IN ('owner_action','customer_action','customer_read') THEN
  -- Even the test customer mode requires the same verified professional account.
  IF NOT EXISTS(SELECT 1 FROM business_agenda_private.appointments a JOIN business_agenda_private.agenda_reservations r ON r.id=a.reservation_id WHERE a.reservation_id=v_id AND a.scope_id=v_scope AND r.business_id=v_scope AND r.source=v_source)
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
CREATE FUNCTION public.dalil_agenda_guest_dispatch(p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; v_op text:=p_input->>'op'; v_id uuid; v_inv business_agenda_private.guest_invites%ROWTYPE; v_hash text:=p_input->>'hash'; v_start timestamptz; v_result jsonb; v_notices jsonb;
BEGIN
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR p_input ? 'scopeId' OR p_input ? 'actorId' OR v_hash IS NULL OR v_hash !~ '^[0-9a-f]{64}$' OR v_op NOT IN ('read','slots','create','action') OR v_op IS NULL THEN RAISE EXCEPTION 'Invalid' USING ERRCODE='22023'; END IF;
 v_id:=(p_input->>'id')::uuid;
 IF v_id IS NULL OR business_agenda_private.active_source(v_scope)<>'business_agenda_live' OR NOT business_agenda_private.hosted_open() THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 SELECT * INTO v_inv FROM business_agenda_private.guest_invites WHERE id=v_id AND scope_id=v_scope AND token_hash=v_hash AND revoked_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF v_inv.booked_at IS NULL THEN
  IF NOT business_agenda_private.live_open(v_scope) OR v_inv.expires_at<=clock_timestamp() OR NOT business_agenda_private.is_owner(v_scope,v_inv.issued_by) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  IF v_op='read' THEN RETURN jsonb_build_object('booked',false); END IF;
  IF v_op='slots' THEN RETURN public.dalil_agenda_pilot_dispatch(v_inv.issued_by,jsonb_build_object('op','slots','date',p_input->>'date')); END IF;
  IF v_op<>'create' THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 ELSIF NOT EXISTS(SELECT 1 FROM business_agenda_private.agenda_reservations r JOIN business_agenda_private.appointments a ON a.reservation_id=r.id WHERE r.id=v_id AND r.business_id=v_scope AND r.source='business_agenda_live' AND a.scope_id=v_scope AND a.token_hash=v_hash AND a.token_expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 IF v_op='slots' THEN RAISE EXCEPTION 'Already booked' USING ERRCODE='23505'; END IF;
 IF v_op='create' THEN
  IF jsonb_typeof(p_input->'urgent') IS DISTINCT FROM 'boolean' OR p_input->'acknowledged' IS DISTINCT FROM 'true'::jsonb OR p_input->>'phone'='00000000' OR NOT business_agenda_private.live_open(v_scope) OR NOT business_agenda_private.is_owner(v_scope,v_inv.issued_by) THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
  v_start:=(p_input->>'startAt')::timestamptz;
  IF v_start IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.hosted_control WHERE singleton AND active_until>=v_start+interval '2 hours 1 day') THEN RAISE EXCEPTION 'Date unavailable' USING ERRCODE='22023'; END IF;
  PERFORM business_agenda_private.create_request_for_source(v_id,v_scope,v_start,(p_input->>'urgent')::boolean,p_input->>'name',p_input->>'phone',p_input->>'subject',v_hash,'business_agenda_live');
  UPDATE business_agenda_private.guest_invites SET booked_at=coalesce(booked_at,clock_timestamp()) WHERE id=v_id;
 ELSIF v_op='action' THEN
  IF p_input->>'action' IS NULL OR p_input->>'action' NOT IN ('confirm','cancel') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
  PERFORM business_agenda_private.customer_action(v_id,v_hash,p_input->>'action');
 END IF;
 PERFORM business_agenda_private.refresh_pilot_notices(v_scope,v_id,clock_timestamp());
 SELECT to_jsonb(x) INTO v_result FROM business_agenda_private.customer_read(v_id,v_hash) x;
 IF v_result IS NULL THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('kind',kind,'createdAt',created_at) ORDER BY created_at DESC),'[]'::jsonb) INTO v_notices FROM (SELECT kind,created_at FROM business_agenda_private.outbox WHERE reservation_id=v_id AND recipient='customer' ORDER BY created_at DESC LIMIT 20) n;
 RETURN jsonb_build_object('booked',true,'appointment',v_result,'notices',v_notices);
END $$;
REVOKE ALL ON FUNCTION public.dalil_agenda_guest_dispatch(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_agenda_guest_dispatch(jsonb) TO service_role;
-- Purge expired invitation-only capabilities and minimize contact data after 90 days.
CREATE FUNCTION business_agenda_private.prune_live_details(p_now timestamptz) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 DELETE FROM business_agenda_private.guest_invites WHERE booked_at IS NULL AND expires_at<p_now-interval '1 day';
 UPDATE business_agenda_private.agenda_reservations r SET customer_name='Client anonymisé',customer_phone='00000000',message='Rendez-vous archivé'
 FROM business_agenda_private.appointments a WHERE r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source='business_agenda_live' AND a.ends_at<p_now-interval '90 days' AND r.customer_phone<>'00000000';
 DELETE FROM business_agenda_private.guest_invites i USING business_agenda_private.appointments a WHERE i.id=a.reservation_id AND i.scope_id=a.scope_id AND a.token_expires_at<p_now-interval '1 day';
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.prune_live_details(timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION business_agenda_private.prune_live_details(timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION business_agenda_private.run_pilot_background(p_now timestamptz DEFAULT clock_timestamp())
 RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af'; n integer;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() OR p_now IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN 0; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots p JOIN public.entreprise e ON e.id=p.scope_id
 WHERE p.scope_id=v_scope AND p.background_enabled AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie') THEN RETURN 0; END IF;
 PERFORM business_agenda_private.refresh_pilot_notices(v_scope,NULL,p_now);
 PERFORM business_agenda_private.prune_live_details(p_now);
 INSERT INTO business_agenda_private.agenda_push_queue(reservation_id,revision,kind,recipient,subscription_id,queued_at)
 SELECT x.reservation_id,x.revision,x.kind,x.recipient,x.subscription_id,p_now FROM business_agenda_private.eligible_pilot_push(p_now) x
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
