-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision 518ac3cd4214a950ce33fbf8569374c071ee332d.
-- LOT 27B — private verified retail point, Tunisia disposable rehearsal only.
-- The old public projection and its permanently closed release gate are unchanged.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regprocedure('distribution_private.bilateral_reconcile_closed(jsonb)') IS NULL OR to_regclass('distribution_private.agency_pilot_grants') IS NULL THEN RAISE EXCEPTION '27B fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.outlets) THEN RAISE EXCEPTION 'unexpected initial outlets'; END IF;
END $guard$;
CREATE TABLE distribution_private.private_outlet_grants (
 outlet_id uuid PRIMARY KEY REFERENCES distribution_private.outlets(id),
 address_version integer NOT NULL CHECK(address_version>0),
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 state text NOT NULL DEFAULT 'staged' CHECK(state IN ('staged','retailer_ok','accepted','withdrawn')),
 enabled boolean NOT NULL DEFAULT false,
 opened_at timestamptz,
 retailer_approved_at timestamptz,
 producer_approved_at timestamptz,
 closed_at timestamptz,
 CHECK(NOT enabled OR (opened_at IS NOT NULL AND closed_at IS NULL AND state<>'withdrawn')),
 CHECK(state NOT IN ('retailer_ok','accepted') OR retailer_approved_at IS NOT NULL),
 CHECK(state<>'accepted' OR producer_approved_at IS NOT NULL),
 CHECK(state<>'withdrawn' OR (NOT enabled AND closed_at IS NOT NULL))
);
CREATE TABLE distribution_private.private_outlet_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 outlet_id uuid NOT NULL REFERENCES distribution_private.private_outlet_grants(outlet_id),
 actor_id uuid,
 operator_role text,
 action text NOT NULL CHECK(action IN ('stage','open','retailer-approve','producer-approve','withdraw','operator-close','address-change','link-change','availability-ended')),
 address_version integer NOT NULL CHECK(address_version>0),
 consent_version integer NOT NULL CHECK(consent_version>0),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((actor_id IS NOT NULL)<>(operator_role IS NOT NULL))
);
ALTER TABLE distribution_private.private_outlet_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.private_outlet_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.private_outlet_grants,distribution_private.private_outlet_events FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION distribution_private.private_outlet_delivered(p_link uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM distribution_private.trade_orders x WHERE x.link_id=p_link AND x.stage='shipped') OR EXISTS(SELECT 1 FROM distribution_private.deposits x WHERE x.link_id=p_link AND x.state='deposited' AND x.quantity>x.sold+x.returned+x.lost)
$$;
CREATE FUNCTION distribution_private.private_outlet_sources(l distribution_private.trade_links)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF l.state<>'accepted' OR NOT distribution_private.private_outlet_delivered(l.id) THEN RAISE EXCEPTION 'verified point unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_live(l);
 IF NOT distribution_private.bilateral_maintenance_ok(l.producer_scope) OR NOT distribution_private.bilateral_maintenance_ok(l.recipient_scope) THEN RAISE EXCEPTION 'verified point unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.private_outlet_live(l distribution_private.trade_links,o distribution_private.outlets,g distribution_private.private_outlet_grants)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT g.enabled OR g.state='withdrawn' OR g.closed_at IS NOT NULL OR g.outlet_id<>o.id OR o.link_id<>l.id OR g.address_version<>o.version OR o.verified_until<=clock_timestamp() OR o.recipient_ok OR o.producer_ok OR o.published_until IS NOT NULL THEN RETURN false; END IF;
 BEGIN PERFORM distribution_private.private_outlet_sources(l);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false;
 END;
 RETURN true;
END $$;
CREATE FUNCTION distribution_private.private_outlet_event(g distribution_private.private_outlet_grants,p_action text,p_actor uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 INSERT INTO distribution_private.private_outlet_events(outlet_id,actor_id,operator_role,action,address_version,consent_version)
 VALUES(g.outlet_id,p_actor,CASE WHEN p_actor IS NULL THEN current_user::text ELSE NULL END,p_action,g.address_version,g.version);
END $$;

-- Existing public outlet ledger receives a verified commercial address only after
-- operator review of actual proof. No public consent is ever set by this module.
CREATE FUNCTION distribution_private.private_outlet_admin_stage(p_link uuid,p_producer_session uuid,p_recipient_session uuid,p_address text,p_lat numeric,p_lon numeric,p_verification_ref text,p_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; o distribution_private.outlets%ROWTYPE; g distribution_private.private_outlet_grants%ROWTYPE; name text;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'release closed' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links t ON t.id=bp.link_id WHERE bp.singleton AND bp.enabled AND t.id=p_link AND t.state='accepted' FOR UPDATE OF bp,t;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM distribution_private.outlets WHERE link_id=p_link) THEN RAISE EXCEPTION 'accepted pair without existing outlet required' USING ERRCODE='42501'; END IF;
 IF p_address IS NULL OR length(btrim(p_address)) NOT BETWEEN 10 AND 300 OR p_lat IS NULL OR p_lon IS NULL OR p_lat NOT BETWEEN -90 AND 90 OR p_lon NOT BETWEEN -180 AND 180 OR (p_lat=0 AND p_lon=0) OR p_verification_ref IS NULL OR btrim(p_verification_ref)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$' OR p_until IS NULL OR p_until<=clock_timestamp() OR p_until>least(l.valid_until,clock_timestamp()+interval '30 days') THEN RAISE EXCEPTION 'verified commercial address required' USING ERRCODE='22023'; END IF;
 PERFORM distribution_private.private_outlet_sources(l);
 PERFORM distribution_private.bilateral_require_session(l.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 SELECT btrim(b.nom) INTO name FROM public.entreprise b WHERE b.id=l.recipient_scope FOR SHARE;
 IF name IS NULL OR length(name) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'commercial profile unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO distribution_private.outlets(link_id,business_name,business_address,latitude,longitude,verification_ref,verified_until)
 VALUES(l.id,name,btrim(p_address),p_lat,p_lon,btrim(p_verification_ref),p_until) RETURNING * INTO o;
 INSERT INTO distribution_private.private_outlet_grants(outlet_id,address_version) VALUES(o.id,o.version) RETURNING * INTO g;
 PERFORM distribution_private.private_outlet_event(g,'stage');
 RETURN o.id;
END $$;
CREATE FUNCTION distribution_private.private_outlet_admin_open(p_outlet uuid,p_producer_session uuid,p_recipient_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; o distribution_private.outlets%ROWTYPE; g distribution_private.private_outlet_grants%ROWTYPE;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'release closed' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links t ON t.id=bp.link_id JOIN distribution_private.outlets x ON x.link_id=t.id WHERE bp.singleton AND bp.enabled AND x.id=p_outlet AND t.state='accepted' FOR UPDATE OF bp,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'accepted pair required' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM distribution_private.outlets WHERE id=p_outlet AND link_id=l.id FOR UPDATE;
 SELECT * INTO g FROM distribution_private.private_outlet_grants WHERE outlet_id=o.id AND state='staged' AND NOT enabled AND opened_at IS NULL AND closed_at IS NULL FOR UPDATE;
 IF NOT FOUND OR g.address_version<>o.version OR o.verified_until<=clock_timestamp() OR o.recipient_ok OR o.producer_ok OR o.published_until IS NOT NULL THEN RAISE EXCEPTION 'closed staged point required' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.private_outlet_sources(l);
 PERFORM distribution_private.bilateral_require_session(l.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 UPDATE distribution_private.private_outlet_grants SET enabled=true,opened_at=clock_timestamp() WHERE outlet_id=o.id RETURNING * INTO g;
 PERFORM distribution_private.private_outlet_event(g,'open');
 RETURN 'open';
END $$;
CREATE FUNCTION distribution_private.private_outlet_close(p_outlet uuid,p_action text,p_actor uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE g distribution_private.private_outlet_grants%ROWTYPE;
BEGIN
 IF p_action NOT IN ('withdraw','operator-close','address-change','link-change','availability-ended') THEN RAISE EXCEPTION 'invalid closure' USING ERRCODE='22023'; END IF;
 UPDATE distribution_private.private_outlet_grants SET enabled=false,state='withdrawn',closed_at=clock_timestamp(),version=version+1 WHERE outlet_id=p_outlet AND state<>'withdrawn' RETURNING * INTO g;
 IF FOUND THEN PERFORM distribution_private.private_outlet_event(g,p_action,p_actor); END IF;
END $$;
CREATE FUNCTION distribution_private.private_outlet_admin_close(p_outlet uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton FOR SHARE;
 PERFORM 1 FROM distribution_private.trade_links l JOIN distribution_private.outlets o ON o.link_id=l.id WHERE o.id=p_outlet FOR UPDATE OF l;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.private_outlet_close(p_outlet,'operator-close');
 RETURN 'closed';
END $$;

-- Address revision, withdrawal of partnership or end of physical availability
-- withdraw private consent irreversibly. No new trigger on public source tables.
CREATE FUNCTION distribution_private.private_outlet_address_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF ROW(NEW.version,NEW.business_name,NEW.business_address,NEW.latitude,NEW.longitude,NEW.verification_ref,NEW.verified_until)
 IS DISTINCT FROM ROW(OLD.version,OLD.business_name,OLD.business_address,OLD.latitude,OLD.longitude,OLD.verification_ref,OLD.verified_until) THEN
  PERFORM distribution_private.private_outlet_close(NEW.id,'address-change');
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER private_outlet_address_change AFTER UPDATE ON distribution_private.outlets
FOR EACH ROW EXECUTE FUNCTION distribution_private.private_outlet_address_change();
CREATE FUNCTION distribution_private.private_outlet_link_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF NEW.state<>'accepted' OR NEW.valid_until IS DISTINCT FROM OLD.valid_until THEN
  FOR v_id IN SELECT o.id FROM distribution_private.outlets o JOIN distribution_private.private_outlet_grants g ON g.outlet_id=o.id WHERE o.link_id=NEW.id AND g.state<>'withdrawn' ORDER BY o.id LOOP
   PERFORM distribution_private.private_outlet_close(v_id,'link-change');
  END LOOP;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER private_outlet_link_change AFTER UPDATE OF state,valid_until ON distribution_private.trade_links
FOR EACH ROW EXECUTE FUNCTION distribution_private.private_outlet_link_change();
CREATE FUNCTION distribution_private.private_outlet_deposit_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT distribution_private.private_outlet_delivered(NEW.link_id) THEN
  FOR v_id IN SELECT o.id FROM distribution_private.outlets o JOIN distribution_private.private_outlet_grants g ON g.outlet_id=o.id WHERE o.link_id=NEW.link_id AND g.state<>'withdrawn' ORDER BY o.id LOOP
   PERFORM distribution_private.private_outlet_close(v_id,'availability-ended');
  END LOOP;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER private_outlet_deposit_change AFTER UPDATE OF state,sold,returned,lost ON distribution_private.deposits
FOR EACH ROW EXECUTE FUNCTION distribution_private.private_outlet_deposit_change();

CREATE FUNCTION distribution_private.private_outlet_json(l distribution_private.trade_links,o distribution_private.outlets,g distribution_private.private_outlet_grants,s text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE live boolean; point jsonb;
BEGIN
 live:=distribution_private.private_outlet_live(l,o,g);
 -- The retailer reviews its own address. The producer sees it only after
 -- the retailer has explicitly agreed; maps can be opened only after BOTH.
 IF live AND (s='recipient' OR g.state IN ('retailer_ok','accepted')) THEN point:=distribution_private.outlet_projection(o); END IF;
 RETURN jsonb_build_object('id',o.id::text,'linkId',l.id::text,'side',s,'version',g.version,'addressVersion',g.address_version,'state',g.state,'available',live,'mapAllowed',live AND g.state='accepted','point',point,'public',false);
END $$;
CREATE FUNCTION distribution_private.private_outlet_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; o distribution_private.outlets%ROWTYPE; g distribution_private.private_outlet_grants%ROWTYPE;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 IF l.accepted_at IS NULL THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO o FROM distribution_private.outlets WHERE link_id=l.id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM distribution_private.private_outlet_grants WHERE outlet_id=o.id AND opened_at IS NOT NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 RETURN distribution_private.private_outlet_json(l,o,g,distribution_private.trade_side(l,p_scope,auth.uid()))||jsonb_build_object('ownerId',auth.uid()::text,'scopeId',p_scope::text);
END $$;
CREATE FUNCTION distribution_private.private_outlet_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; o distribution_private.outlets%ROWTYPE; g distribution_private.private_outlet_grants%ROWTYPE; s text; k text; v_version integer; av integer;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 IF l.accepted_at IS NULL THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 PERFORM distribution_private.keys(p_command,ARRAY['kind','outletId','expectedVersion','addressVersion']);
 k:=p_command->>'kind'; v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646); av:=distribution_private.num(p_command->'addressVersion',1,2147483647);
 SELECT * INTO o FROM distribution_private.outlets WHERE link_id=l.id AND id=distribution_private.id(p_command->'outletId') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM distribution_private.private_outlet_grants WHERE outlet_id=o.id AND enabled AND state<>'withdrawn' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 IF g.version<>v_version OR g.address_version<>av THEN RAISE EXCEPTION 'stale consent' USING ERRCODE='40001'; END IF;
 s:=distribution_private.trade_side(l,p_scope,auth.uid());
 IF k='withdraw' THEN
  PERFORM distribution_private.private_outlet_close(o.id,'withdraw',auth.uid());
  SELECT * INTO g FROM distribution_private.private_outlet_grants WHERE outlet_id=o.id;
 ELSIF NOT distribution_private.private_outlet_live(l,o,g) THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501';
 ELSIF k='retailer-approve' AND s='recipient' AND g.state='staged' THEN
  UPDATE distribution_private.private_outlet_grants SET state='retailer_ok',retailer_approved_at=clock_timestamp(),version=version+1 WHERE outlet_id=o.id RETURNING * INTO g;
  PERFORM distribution_private.private_outlet_event(g,k,auth.uid());
 ELSIF k='producer-approve' AND s='producer' AND g.state='retailer_ok' THEN
  UPDATE distribution_private.private_outlet_grants SET state='accepted',producer_approved_at=clock_timestamp(),version=version+1 WHERE outlet_id=o.id RETURNING * INTO g;
  PERFORM distribution_private.private_outlet_event(g,k,auth.uid());
 ELSE RAISE EXCEPTION 'invalid private map consent' USING ERRCODE='42501';
 END IF;
 RETURN distribution_private.private_outlet_json(l,o,g,s)||jsonb_build_object('ownerId',auth.uid()::text,'scopeId',p_scope::text);
END $$;

CREATE OR REPLACE FUNCTION distribution_private.outlet_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
 (SELECT o.id,distribution_private.outlet_private_json(o,l,distribution_private.trade_side(l,p_scope,u)) AS payload
  FROM distribution_private.outlets o JOIN distribution_private.trade_links l ON l.id=o.link_id
  WHERE NOT EXISTS(SELECT 1 FROM distribution_private.private_outlet_grants g WHERE g.outlet_id=o.id) AND distribution_private.trade_side(l,p_scope,u) IS NOT NULL AND (distribution_private.trade_side(l,p_scope,u)<>'recipient' OR l.state<>'verified') ORDER BY o.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN rows;
END $$;

CREATE FUNCTION public.dalil_distribution_private_outlet_read(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.private_outlet_read(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_private_outlet_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.private_outlet_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION
 distribution_private.private_outlet_delivered(uuid),
 distribution_private.private_outlet_sources(distribution_private.trade_links),
 distribution_private.private_outlet_live(distribution_private.trade_links,distribution_private.outlets,distribution_private.private_outlet_grants),
 distribution_private.private_outlet_event(distribution_private.private_outlet_grants,text,uuid),
 distribution_private.private_outlet_admin_stage(uuid,uuid,uuid,text,numeric,numeric,text,timestamptz),
 distribution_private.private_outlet_admin_open(uuid,uuid,uuid),
 distribution_private.private_outlet_close(uuid,text,uuid),
 distribution_private.private_outlet_admin_close(uuid),
 distribution_private.private_outlet_address_change(),
 distribution_private.private_outlet_link_change(),
 distribution_private.private_outlet_deposit_change(),
 distribution_private.private_outlet_json(distribution_private.trade_links,distribution_private.outlets,distribution_private.private_outlet_grants,text),
 distribution_private.private_outlet_read(text),
 distribution_private.private_outlet_command(text,jsonb),
 public.dalil_distribution_private_outlet_read(text),
 public.dalil_distribution_private_outlet_command(text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.private_outlet_read(text),distribution_private.private_outlet_command(text,jsonb),public.dalil_distribution_private_outlet_read(text),public.dalil_distribution_private_outlet_command(text,jsonb) TO authenticated;
