-- PROPOSAL ONLY: never run in production until the closed agenda pilot is deployed and approved.
-- One private, reusable background task; no cron registration, network transport or secret.
-- Reuse browser Web Push and VAPID, with independent agenda device registrations.
ALTER TABLE business_agenda_private.pilots ADD COLUMN background_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE business_agenda_private.agenda_push_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entreprise_id text NOT NULL REFERENCES business_agenda_private.pilots(scope_id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 endpoint text NOT NULL UNIQUE CHECK(length(endpoint) BETWEEN 15 AND 1599),
 p256dh text NOT NULL CHECK(p256dh ~ '^[A-Za-z0-9_-]{87}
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
 JOIN public.reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source='business_agenda_pilot'
 JOIN business_agenda_private.pilots p ON p.scope_id=a.scope_id AND p.background_enabled
 JOIN public.entreprise e ON e.id=a.scope_id AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 JOIN business_agenda_private.agenda_push_consent c ON c.scope_id=a.scope_id
 JOIN business_agenda_private.agenda_push_devices s ON s.id=c.subscription_id AND s.entreprise_id=c.scope_id AND s.user_id=c.user_id
 JOIN public.professional_profile_access access ON access.entreprise_id=c.scope_id AND access.user_id=c.user_id
 WHERE a.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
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
 IF p_now IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN 0; END IF;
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
),
 auth text NOT NULL CHECK(auth ~ '^[A-Za-z0-9_-]{22}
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
 JOIN public.reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source='business_agenda_pilot'
 JOIN business_agenda_private.pilots p ON p.scope_id=a.scope_id AND p.background_enabled
 JOIN public.entreprise e ON e.id=a.scope_id AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 JOIN business_agenda_private.agenda_push_consent c ON c.scope_id=a.scope_id
 JOIN business_agenda_private.agenda_push_devices s ON s.id=c.subscription_id AND s.entreprise_id=c.scope_id AND s.user_id=c.user_id
 JOIN public.professional_profile_access access ON access.entreprise_id=c.scope_id AND access.user_id=c.user_id
 WHERE a.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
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
 IF p_now IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN 0; END IF;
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
)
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
 JOIN public.reservations r ON r.id=a.reservation_id AND r.business_id=a.scope_id AND r.source='business_agenda_pilot'
 JOIN business_agenda_private.pilots p ON p.scope_id=a.scope_id AND p.background_enabled
 JOIN public.entreprise e ON e.id=a.scope_id AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 JOIN business_agenda_private.agenda_push_consent c ON c.scope_id=a.scope_id
 JOIN business_agenda_private.agenda_push_devices s ON s.id=c.subscription_id AND s.entreprise_id=c.scope_id AND s.user_id=c.user_id
 JOIN public.professional_profile_access access ON access.entreprise_id=c.scope_id AND access.user_id=c.user_id
 WHERE a.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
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
 IF p_now IS NULL OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN 0; END IF;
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
