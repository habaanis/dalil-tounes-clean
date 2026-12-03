-- PROPOSAL ONLY: device registration for a closed professional pilot.
-- The Edge gateway verifies the user's session; service_role is the only RPC caller.
CREATE FUNCTION public.dalil_agenda_device_dispatch(p_actor uuid,p_input jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 v_op text:=p_input->>'op'; v_endpoint text:=p_input->>'endpoint'; v_enabled boolean;
 d business_agenda_private.agenda_push_devices%ROWTYPE; v_id uuid;
BEGIN
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR NOT business_agenda_private.is_owner(v_scope,p_actor)
 OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope)
 THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='42501'; END IF;
 PERFORM business_agenda_private.lock_scope(v_scope);
 SELECT p.background_enabled AND e.approved IS TRUE AND e.statut_publication='Publié' AND e.statut_validation='publie'
 INTO v_enabled FROM business_agenda_private.pilots p JOIN public.entreprise e ON e.id=p.scope_id WHERE p.scope_id=v_scope;
 v_enabled:=coalesce(v_enabled,false);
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
