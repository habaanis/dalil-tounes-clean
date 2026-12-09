-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision cce69c15dd4f3dea0ce8ac5a7c7435083dbe9602.
-- LOT 28A: supervised business introduction, Tunisia disposable fixture only.
-- Three independent consents, one exact mandate and one accepted partnership.
-- Never create a trade, invoice, payment, commission or public listing.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regclass('distribution_private.private_outlet_grants') IS NULL OR to_regclass('distribution_private.agency_pilot_grants') IS NULL THEN RAISE EXCEPTION '28A fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.agent_referrals) THEN RAISE EXCEPTION 'initial referral ledger must be empty'; END IF;
END $guard$;
CREATE TABLE distribution_private.referral_pilot_grants (
 referral_id uuid PRIMARY KEY REFERENCES distribution_private.agent_referrals(id),
 mandate_version integer NOT NULL CHECK(mandate_version>0),
 link_version integer NOT NULL CHECK(link_version>0),
 producer_evidence text NOT NULL CHECK(length(producer_evidence) BETWEEN 10 AND 160),
 agent_evidence text NOT NULL CHECK(length(agent_evidence) BETWEEN 10 AND 160),
 recipient_evidence text NOT NULL CHECK(length(recipient_evidence) BETWEEN 10 AND 160),
 enabled boolean NOT NULL DEFAULT false,
 opened_at timestamptz,
 closed_at timestamptz,
 CHECK(lower(producer_evidence)<>lower(agent_evidence) AND lower(producer_evidence)<>lower(recipient_evidence) AND lower(agent_evidence)<>lower(recipient_evidence)),
 CHECK(NOT enabled OR (opened_at IS NOT NULL AND closed_at IS NULL))
);
ALTER TABLE distribution_private.referral_pilot_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.referral_pilot_grants FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION distribution_private.referral_pilot_sources(m distribution_private.mandates,c distribution_private.agent_connections,l distribution_private.trade_links)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF m.connection_id<>c.id OR m.state<>'accepted' OR m.accepted_at IS NULL OR m.valid_until<=clock_timestamp()
 OR l.state<>'accepted' OR l.accepted_at IS NULL OR l.valid_until<=clock_timestamp()
 OR l.producer_scope<>c.producer_scope OR l.producer_owner<>c.producer_owner OR l.product_id<>m.product_id
 OR l.recipient_scope=c.agent_scope OR l.recipient_owner=c.agent_owner
 OR NOT EXISTS(SELECT 1 FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=c.id AND g.product_id=m.product_id AND g.territory=m.territory AND g.enabled AND g.closed_at IS NULL)
 OR NOT EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot bp WHERE bp.singleton AND bp.link_id=l.id AND bp.enabled)
 THEN RAISE EXCEPTION 'referral sources unavailable' USING ERRCODE='42501'; END IF;
 IF NOT distribution_private.agency_pilot_live(c) THEN RAISE EXCEPTION 'referral sources unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_live(l);
 IF NOT distribution_private.bilateral_maintenance_ok(l.producer_scope) OR NOT distribution_private.bilateral_maintenance_ok(l.recipient_scope) THEN RAISE EXCEPTION 'referral sources unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.referral_pilot_live(f distribution_private.agent_referrals,m distribution_private.mandates,c distribution_private.agent_connections,l distribution_private.trade_links,g distribution_private.referral_pilot_grants)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT g.enabled OR g.closed_at IS NOT NULL OR g.referral_id<>f.id OR f.state='revoked' OR f.valid_until<=clock_timestamp() OR f.mandate_id<>m.id OR f.link_id<>l.id OR f.territory<>m.territory OR g.mandate_version<>m.version OR g.link_version<>l.version THEN RETURN false; END IF;
 BEGIN PERFORM distribution_private.referral_pilot_sources(m,c,l);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false; END;
 RETURN true;
END $$;

-- Acquire source locks before the referral row, consistently with the
-- existing mandate and bilateral commands and the invalidation triggers.
CREATE FUNCTION distribution_private.referral_pilot_lock(p_ref uuid)
RETURNS distribution_private.agent_referrals LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE f distribution_private.agent_referrals%ROWTYPE; v_connection uuid;
BEGIN
 SELECT x.* INTO f FROM distribution_private.agent_referrals x JOIN distribution_private.referral_pilot_grants g ON g.referral_id=x.id WHERE x.id=p_ref;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links l ON l.id=bp.link_id WHERE bp.singleton AND l.id=f.link_id FOR UPDATE OF bp,l;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT m.connection_id INTO v_connection FROM distribution_private.mandates m WHERE m.id=f.mandate_id;
 PERFORM 1 FROM distribution_private.agency_pilot_grants g JOIN distribution_private.agent_connections c ON c.id=g.connection_id WHERE c.id=v_connection FOR UPDATE OF g,c;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM distribution_private.mandates m WHERE m.id=f.mandate_id AND m.connection_id=v_connection FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT x.* INTO f FROM distribution_private.agent_referrals x JOIN distribution_private.referral_pilot_grants g ON g.referral_id=x.id WHERE x.id=p_ref FOR UPDATE OF x,g;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 RETURN f;
END $$;

CREATE FUNCTION distribution_private.referral_pilot_admin_stage(p_mandate uuid,p_link uuid,p_producer_session uuid,p_agent_session uuid,p_recipient_session uuid,p_producer_evidence text,p_agent_evidence text,p_recipient_evidence text,p_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE m distribution_private.mandates%ROWTYPE; c distribution_private.agent_connections%ROWTYPE; l distribution_private.trade_links%ROWTYPE; v_id uuid;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM distribution_private.agent_referrals) THEN RAISE EXCEPTION 'referral staging unavailable' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links t ON t.id=bp.link_id WHERE bp.singleton AND bp.enabled AND t.id=p_link FOR UPDATE OF bp,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM distribution_private.mandates WHERE id=p_mandate;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT x.* INTO c FROM distribution_private.agent_connections x JOIN distribution_private.agency_pilot_grants g ON g.connection_id=x.id WHERE x.id=m.connection_id AND g.enabled FOR UPDATE OF x,g;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM distribution_private.mandates WHERE id=p_mandate FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.referral_pilot_sources(m,c,l);
 PERFORM distribution_private.bilateral_require_session(c.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(c.agent_owner,p_agent_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 IF p_until IS NULL OR p_until<=clock_timestamp() OR p_until>least(m.valid_until,l.valid_until,c.verified_until,clock_timestamp()+interval '30 days')
 OR p_producer_evidence IS NULL OR p_agent_evidence IS NULL OR p_recipient_evidence IS NULL
 OR btrim(p_producer_evidence)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$' OR btrim(p_agent_evidence)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$' OR btrim(p_recipient_evidence)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$'
 OR lower(btrim(p_producer_evidence))=lower(btrim(p_agent_evidence)) OR lower(btrim(p_producer_evidence))=lower(btrim(p_recipient_evidence)) OR lower(btrim(p_agent_evidence))=lower(btrim(p_recipient_evidence))
 THEN RAISE EXCEPTION 'three distinct evidence references required' USING ERRCODE='22023'; END IF;
 INSERT INTO distribution_private.agent_referrals(mandate_id,link_id,territory,valid_until) VALUES(m.id,l.id,m.territory,p_until) RETURNING id INTO v_id;
 INSERT INTO distribution_private.referral_pilot_grants(referral_id,mandate_version,link_version,producer_evidence,agent_evidence,recipient_evidence)
 VALUES(v_id,m.version,l.version,btrim(p_producer_evidence),btrim(p_agent_evidence),btrim(p_recipient_evidence));
 RETURN v_id;
END $$;
CREATE FUNCTION distribution_private.referral_pilot_admin_open(p_ref uuid,p_producer_session uuid,p_agent_session uuid,p_recipient_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE f distribution_private.agent_referrals%ROWTYPE; m distribution_private.mandates%ROWTYPE; c distribution_private.agent_connections%ROWTYPE; l distribution_private.trade_links%ROWTYPE; g distribution_private.referral_pilot_grants%ROWTYPE;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 f:=distribution_private.referral_pilot_lock(p_ref);
 SELECT * INTO g FROM distribution_private.referral_pilot_grants WHERE referral_id=f.id;
 SELECT * INTO m FROM distribution_private.mandates WHERE id=f.mandate_id;
 SELECT * INTO c FROM distribution_private.agent_connections WHERE id=m.connection_id;
 SELECT * INTO l FROM distribution_private.trade_links WHERE id=f.link_id;
 IF g.enabled OR g.opened_at IS NOT NULL OR g.closed_at IS NOT NULL OR f.state<>'verified' OR f.valid_until<=clock_timestamp() OR g.mandate_version<>m.version OR g.link_version<>l.version THEN RAISE EXCEPTION 'closed staged referral required' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.referral_pilot_sources(m,c,l);
 PERFORM distribution_private.bilateral_require_session(c.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(c.agent_owner,p_agent_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 UPDATE distribution_private.referral_pilot_grants SET enabled=true,opened_at=clock_timestamp() WHERE referral_id=f.id;
 RETURN 'open';
END $$;
CREATE FUNCTION distribution_private.referral_pilot_admin_close(p_ref uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE f distribution_private.agent_referrals%ROWTYPE;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton FOR SHARE;
 f:=distribution_private.referral_pilot_lock(p_ref);
 UPDATE distribution_private.agent_referrals SET state='revoked',version=version+1 WHERE id=f.id AND state<>'revoked';
 RETURN 'closed';
END $$;
-- Any version change on the exact mandate or agreement retires its dependent
-- introduction. Participant withdrawal and operator closure share one latch.
CREATE FUNCTION distribution_private.referral_pilot_retire()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.state='revoked' THEN
  UPDATE distribution_private.referral_pilot_grants SET enabled=false,closed_at=clock_timestamp() WHERE referral_id=NEW.id AND closed_at IS NULL;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER referral_pilot_retire AFTER UPDATE OF state ON distribution_private.agent_referrals FOR EACH ROW EXECUTE FUNCTION distribution_private.referral_pilot_retire();
CREATE FUNCTION distribution_private.referral_pilot_mandate_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.version IS DISTINCT FROM OLD.version OR NEW.state<>'accepted' OR NEW.valid_until IS DISTINCT FROM OLD.valid_until OR NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.territory IS DISTINCT FROM OLD.territory THEN
  UPDATE distribution_private.agent_referrals f SET state='revoked',version=f.version+1 FROM distribution_private.referral_pilot_grants g WHERE g.referral_id=f.id AND f.mandate_id=NEW.id AND f.state<>'revoked';
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER referral_pilot_mandate_change AFTER UPDATE ON distribution_private.mandates FOR EACH ROW EXECUTE FUNCTION distribution_private.referral_pilot_mandate_change();
CREATE FUNCTION distribution_private.referral_pilot_link_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.version IS DISTINCT FROM OLD.version OR NEW.state<>'accepted' OR NEW.valid_until IS DISTINCT FROM OLD.valid_until OR NEW.product_id IS DISTINCT FROM OLD.product_id THEN
  UPDATE distribution_private.agent_referrals f SET state='revoked',version=f.version+1 FROM distribution_private.referral_pilot_grants g WHERE g.referral_id=f.id AND f.link_id=NEW.id AND f.state<>'revoked';
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER referral_pilot_link_change AFTER UPDATE ON distribution_private.trade_links FOR EACH ROW EXECUTE FUNCTION distribution_private.referral_pilot_link_change();
CREATE FUNCTION distribution_private.referral_pilot_json(f distribution_private.agent_referrals,m distribution_private.mandates,c distribution_private.agent_connections,l distribution_private.trade_links,g distribution_private.referral_pilot_grants,s text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE live boolean; title text; producer text; agent text; retailer text;
BEGIN
 live:=distribution_private.referral_pilot_live(f,m,c,l,g);
 IF live THEN
  SELECT b.title INTO title FROM public.dalil_boutique_products b WHERE b.id=m.product_id AND b.entreprise_id=c.producer_scope FOR SHARE;
  IF title IS NULL OR length(title) NOT BETWEEN 1 AND 500 THEN live:=false;title:=NULL; END IF;
 END IF;
 IF live AND f.state='accepted' THEN
  SELECT btrim(b.nom) INTO producer FROM public.entreprise b WHERE b.id=c.producer_scope FOR SHARE;
  SELECT btrim(b.nom) INTO agent FROM public.entreprise b WHERE b.id=c.agent_scope FOR SHARE;
  SELECT btrim(b.nom) INTO retailer FROM public.entreprise b WHERE b.id=l.recipient_scope FOR SHARE;
  IF producer IS NULL OR agent IS NULL OR retailer IS NULL OR length(producer) NOT BETWEEN 1 AND 200 OR length(agent) NOT BETWEEN 1 AND 200 OR length(retailer) NOT BETWEEN 1 AND 200 THEN live:=false;title:=NULL;producer:=NULL;agent:=NULL;retailer:=NULL; END IF;
 END IF;
 RETURN jsonb_build_object('id',f.id::text,'side',s,'version',f.version,'state',f.state,'available',live,'active',live AND f.state='accepted','productTitle',title,'territory',CASE WHEN live THEN f.territory ELSE NULL END,'validUntil',f.valid_until,'producerName',producer,'agentName',agent,'retailerName',retailer);
END $$;
CREATE FUNCTION distribution_private.referral_pilot_find(p_scope text,p_owner uuid,p_ref uuid DEFAULT NULL)
RETURNS distribution_private.agent_referrals LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid; f distribution_private.agent_referrals%ROWTYPE; s text; g distribution_private.referral_pilot_grants%ROWTYPE;
BEGIN
 SELECT x.id INTO v_id FROM distribution_private.agent_referrals x JOIN distribution_private.referral_pilot_grants ag ON ag.referral_id=x.id
 JOIN distribution_private.mandates m ON m.id=x.mandate_id JOIN distribution_private.agent_connections c ON c.id=m.connection_id JOIN distribution_private.trade_links l ON l.id=x.link_id
 WHERE (p_ref IS NULL OR x.id=p_ref) AND ag.opened_at IS NOT NULL AND distribution_private.referral_side(c,l,p_scope,p_owner) IS NOT NULL AND (distribution_private.referral_side(c,l,p_scope,p_owner)<>'recipient' OR x.disclosed_at IS NOT NULL);
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 f:=distribution_private.referral_pilot_lock(v_id);
 SELECT distribution_private.referral_side(c,l,p_scope,p_owner) INTO s FROM distribution_private.mandates m JOIN distribution_private.agent_connections c ON c.id=m.connection_id CROSS JOIN distribution_private.trade_links l WHERE m.id=f.mandate_id AND l.id=f.link_id;
 SELECT * INTO g FROM distribution_private.referral_pilot_grants WHERE referral_id=f.id;
 IF s IS NULL OR g.opened_at IS NULL OR (s='recipient' AND f.disclosed_at IS NULL) THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 RETURN f;
END $$;
CREATE FUNCTION distribution_private.referral_pilot_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; f distribution_private.agent_referrals%ROWTYPE; m distribution_private.mandates%ROWTYPE; c distribution_private.agent_connections%ROWTYPE; l distribution_private.trade_links%ROWTYPE; g distribution_private.referral_pilot_grants%ROWTYPE;
BEGIN
 u:=distribution_private.agency_pilot_auth(p_scope);
 f:=distribution_private.referral_pilot_find(p_scope,u);
 SELECT * INTO m FROM distribution_private.mandates WHERE id=f.mandate_id;
 SELECT * INTO c FROM distribution_private.agent_connections WHERE id=m.connection_id;
 SELECT * INTO l FROM distribution_private.trade_links WHERE id=f.link_id;
 SELECT * INTO g FROM distribution_private.referral_pilot_grants WHERE referral_id=f.id;
 RETURN distribution_private.referral_pilot_json(f,m,c,l,g,distribution_private.referral_side(c,l,p_scope,u))||jsonb_build_object('ownerId',u::text,'scopeId',p_scope::text);
END $$;

CREATE FUNCTION distribution_private.referral_pilot_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; f distribution_private.agent_referrals%ROWTYPE; m distribution_private.mandates%ROWTYPE; c distribution_private.agent_connections%ROWTYPE; l distribution_private.trade_links%ROWTYPE;
 k text; s text; v_id uuid; v_version integer; v_next text; g distribution_private.referral_pilot_grants%ROWTYPE;
BEGIN
 u:=distribution_private.agency_pilot_auth(p_scope);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 PERFORM distribution_private.keys(p_command,ARRAY['kind','referralId','expectedVersion']);
 k:=p_command->>'kind'; v_id:=distribution_private.id(p_command->'referralId'); v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
 f:=distribution_private.referral_pilot_find(p_scope,u,v_id);
 SELECT * INTO g FROM distribution_private.referral_pilot_grants WHERE referral_id=f.id;
 SELECT * INTO m FROM distribution_private.mandates x WHERE x.id=f.mandate_id;
 SELECT * INTO c FROM distribution_private.agent_connections x WHERE x.id=m.connection_id FOR SHARE;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=f.link_id FOR SHARE;
 s:=distribution_private.referral_side(c,l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND f.disclosed_at IS NULL) THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 IF f.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
 IF k='revoke' AND f.state<>'revoked' THEN v_next:='revoked';
 ELSIF NOT distribution_private.referral_pilot_live(f,m,c,l,g) THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501';
 ELSIF k='request' AND s='agent' AND f.state='verified' THEN v_next:='requested';
 ELSIF k='approve' AND s='producer' AND f.state='requested' THEN v_next:='producer_ok';
 ELSIF k='accept' AND s='recipient' AND f.state='producer_ok' THEN v_next:='accepted';
 ELSE RAISE EXCEPTION 'invalid referral transition' USING ERRCODE='42501'; END IF;
 UPDATE distribution_private.agent_referrals x SET state=v_next,version=v_version+1,disclosed_at=CASE WHEN v_next='producer_ok' THEN clock_timestamp() ELSE x.disclosed_at END WHERE x.id=f.id RETURNING * INTO f;
 INSERT INTO distribution_private.agency_events(entity_id,actor_id,action) VALUES(f.id,u,k);
 SELECT * INTO g FROM distribution_private.referral_pilot_grants WHERE referral_id=f.id;
 RETURN distribution_private.referral_pilot_json(f,m,c,l,g,s)||jsonb_build_object('ownerId',u::text,'scopeId',p_scope::text);
END $$;
CREATE OR REPLACE FUNCTION distribution_private.referral_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
 (SELECT f.id,distribution_private.referral_json(f,m,c,l,distribution_private.referral_side(c,l,p_scope,u)) AS payload
 FROM distribution_private.agent_referrals f JOIN distribution_private.mandates m ON m.id=f.mandate_id
 JOIN distribution_private.agent_connections c ON c.id=m.connection_id JOIN distribution_private.trade_links l ON l.id=f.link_id
 WHERE NOT EXISTS(SELECT 1 FROM distribution_private.referral_pilot_grants g WHERE g.referral_id=f.id) AND distribution_private.referral_side(c,l,p_scope,u) IS NOT NULL
 AND (distribution_private.referral_side(c,l,p_scope,u)<>'recipient' OR f.disclosed_at IS NOT NULL)
 ORDER BY f.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN rows;
END $$;

CREATE FUNCTION public.dalil_distribution_referral_pilot_read(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.referral_pilot_read(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_referral_pilot_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.referral_pilot_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION
 distribution_private.referral_pilot_sources(distribution_private.mandates,distribution_private.agent_connections,distribution_private.trade_links),
 distribution_private.referral_pilot_live(distribution_private.agent_referrals,distribution_private.mandates,distribution_private.agent_connections,distribution_private.trade_links,distribution_private.referral_pilot_grants),
 distribution_private.referral_pilot_lock(uuid),
 distribution_private.referral_pilot_admin_stage(uuid,uuid,uuid,uuid,uuid,text,text,text,timestamptz),
 distribution_private.referral_pilot_admin_open(uuid,uuid,uuid,uuid),
 distribution_private.referral_pilot_admin_close(uuid),
 distribution_private.referral_pilot_retire(),
 distribution_private.referral_pilot_mandate_change(),
 distribution_private.referral_pilot_link_change(),
 distribution_private.referral_pilot_json(distribution_private.agent_referrals,distribution_private.mandates,distribution_private.agent_connections,distribution_private.trade_links,distribution_private.referral_pilot_grants,text),
 distribution_private.referral_pilot_find(text,uuid,uuid),
 distribution_private.referral_pilot_read(text),
 distribution_private.referral_pilot_command(text,jsonb),
 public.dalil_distribution_referral_pilot_read(text),
 public.dalil_distribution_referral_pilot_command(text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.referral_pilot_read(text),distribution_private.referral_pilot_command(text,jsonb),public.dalil_distribution_referral_pilot_read(text),public.dalil_distribution_referral_pilot_command(text,jsonb) TO authenticated;
