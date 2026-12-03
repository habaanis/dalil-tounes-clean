-- Install the function only. Scheduling is a separate, explicit activation step.
-- No long-lived secret leaves Postgres, no credential stored in cron.job.
CREATE FUNCTION business_agenda_private.hosted_schedule_tick() RETURNS bigint
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t text; request_id bigint;
BEGIN
 IF NOT business_agenda_private.hosted_worker_open() THEN RETURN NULL; END IF;
 PERFORM business_agenda_private.run_pilot_background(clock_timestamp());
 IF NOT EXISTS(SELECT 1 FROM business_agenda_private.agenda_push_queue q
 JOIN business_agenda_private.eligible_pilot_push(clock_timestamp()) e USING(reservation_id,revision,kind,recipient,subscription_id)
 WHERE q.delivery_state IN ('pending','retry') AND q.attempts<3 AND q.next_attempt_at<=clock_timestamp()) THEN RETURN NULL; END IF;
 t:=business_agenda_private.issue_worker_capability();
 IF t IS NULL THEN RETURN NULL; END IF;
 SELECT net.http_post(url:='https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-agenda-push-worker',
 body:='{}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-dalil-agenda-worker-token',t),timeout_milliseconds:=45000)
 INTO request_id;
 RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION business_agenda_private.hosted_schedule_tick() FROM PUBLIC,anon,authenticated,service_role;
