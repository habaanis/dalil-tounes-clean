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
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN NULL; END IF;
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
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope AND background_enabled) THEN RETURN NULL; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope); t:=clock_timestamp();
 SELECT jsonb_build_object('id',q.delivery_id,'kind',q.kind,'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth)
 INTO result
 FROM business_agenda_private.agenda_push_queue q
 JOIN business_agenda_private.eligible_pilot_push(t) e USING(reservation_id,revision,kind,recipient,subscription_id)
 JOIN public.dalil_boutique_merchant_push_subscriptions s ON s.id=q.subscription_id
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
   -- Do not delete the shared order registration; revoke only agenda consent.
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
