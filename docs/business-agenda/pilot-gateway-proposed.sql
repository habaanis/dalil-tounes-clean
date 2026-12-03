-- PROPOSAL ONLY: owner-authenticated private pilot, no public intake, no payment or sending.
-- The Edge gateway authenticates the JWT; these functions are callable only by service_role.
-- Fixed scope is the same existing Aux Saveurs d'Anis pilot used by Business Connect.
CREATE FUNCTION public.dalil_agenda_pilot_dispatch(p_actor uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_scope constant text:='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
 v_op text:=p_input->>'op'; v_id uuid; v_hash text; v_start timestamptz;
 v_enabled boolean; v_duration integer; v_day date; v_week jsonb; v_result jsonb;
 v_open time; v_close time; v_pause_from time; v_pause_to time; v_item jsonb; v_idx integer;
 v_action text; v_now timestamptz:=clock_timestamp();
BEGIN
 IF p_actor IS NULL OR NOT business_agenda_private.is_owner(v_scope,p_actor)
 OR NOT EXISTS(SELECT 1 FROM business_agenda_private.pilots WHERE scope_id=v_scope)
 THEN RAISE EXCEPTION 'Pilot unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR p_input ? 'scopeId' OR p_input ? 'actorId' THEN
  RAISE EXCEPTION 'Invalid input' USING ERRCODE='22023'; END IF;
 IF v_op='status' THEN
  RETURN jsonb_build_object('available',true);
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
   JOIN public.reservations r ON r.id=a.reservation_id AND r.source='business_agenda_pilot';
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
  IF EXISTS(SELECT 1 FROM public.reservations WHERE id=v_id AND source<>'business_agenda_pilot') THEN RAISE EXCEPTION 'Request conflict' USING ERRCODE='23505'; END IF;
  PERFORM business_agenda_private.create_request(v_id,v_scope,v_start,(p_input->>'urgent')::boolean,'TEST — Client fictif','00000000','TEST — Rendez-vous agenda',v_hash);
  UPDATE public.reservations SET source='business_agenda_pilot' WHERE id=v_id AND business_id=v_scope AND source='business_agenda';
  RETURN jsonb_build_object('id',v_id);
 END IF;
 IF v_op IN ('owner_action','customer_action','customer_read') THEN
  -- Even the test customer mode requires the same verified professional account.
  IF NOT EXISTS(SELECT 1 FROM business_agenda_private.appointments a JOIN public.reservations r ON r.id=a.reservation_id WHERE a.reservation_id=v_id AND a.scope_id=v_scope AND r.business_id=v_scope AND r.source='business_agenda_pilot')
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
