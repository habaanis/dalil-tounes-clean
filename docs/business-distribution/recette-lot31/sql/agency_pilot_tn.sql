-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision e869e78b625dcee3a5917df3560cfc9cadc03abc.
-- LOT 27A — multi-brand agency, disposable Tunisia rehearsal only.
-- Reuse agent_connections, mandates and agency_events. Neither old command
-- grants nor the individual or bilateral releases are enlarged.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regprocedure('distribution_private.bilateral_reconcile_closed(jsonb)') IS NULL THEN RAISE EXCEPTION '27A fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.agent_connections) OR EXISTS(SELECT 1 FROM distribution_private.mandates) OR EXISTS(SELECT 1 FROM distribution_private.agent_referrals) THEN RAISE EXCEPTION 'unexpected initial agency state'; END IF;
END $guard$;
CREATE TABLE distribution_private.agency_pilot_grants (
 connection_id uuid PRIMARY KEY REFERENCES distribution_private.agent_connections(id),
 product_id uuid NOT NULL,
 territory text NOT NULL CHECK(territory ~ '^[A-Z0-9][A-Z0-9-]{1,39}$'),
 producer_evidence text NOT NULL CHECK(length(producer_evidence) BETWEEN 10 AND 160),
 agent_evidence text NOT NULL CHECK(length(agent_evidence) BETWEEN 10 AND 160 AND lower(agent_evidence)<>lower(producer_evidence)),
 offer_version integer CHECK(offer_version>0),
 enabled boolean NOT NULL DEFAULT false,
 opened_at timestamptz,
 closed_at timestamptz,
 CHECK(NOT enabled OR (opened_at IS NOT NULL AND closed_at IS NULL))
);
ALTER TABLE distribution_private.agency_pilot_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.agency_pilot_grants FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION distribution_private.agency_pilot_auth(p_scope text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); claims jsonb:=auth.jwt(); sid uuid;
BEGIN
 IF p_scope IS NULL OR u IS NULL OR claims->>'role' IS DISTINCT FROM 'authenticated' OR claims->>'is_anonymous' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 BEGIN sid:=(claims->>'session_id')::uuid; EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END;
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_party(p_scope,u);
 PERFORM distribution_private.bilateral_require_session(u,sid);
 RETURN u;
END $$;
CREATE FUNCTION distribution_private.agency_pilot_connection(p_scope text,p_owner uuid,p_connection uuid)
RETURNS distribution_private.agent_connections LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c distribution_private.agent_connections%ROWTYPE;
BEGIN
 SELECT x.* INTO c FROM distribution_private.agent_connections x JOIN distribution_private.agency_pilot_grants g ON g.connection_id=x.id
 WHERE x.id=p_connection AND g.enabled AND g.closed_at IS NULL AND distribution_private.agent_side(x,p_scope,p_owner) IS NOT NULL FOR UPDATE OF g,x;
 IF NOT FOUND THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 RETURN c;
END $$;
CREATE FUNCTION distribution_private.agency_pilot_sources(c distribution_private.agent_connections,p_product uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF c.verified_until<=clock_timestamp() THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 IF c.producer_scope<c.agent_scope THEN
  PERFORM distribution_private.bilateral_require_party(c.producer_scope,c.producer_owner);
  PERFORM distribution_private.bilateral_require_party(c.agent_scope,c.agent_owner);
 ELSE
  PERFORM distribution_private.bilateral_require_party(c.agent_scope,c.agent_owner);
  PERFORM distribution_private.bilateral_require_party(c.producer_scope,c.producer_owner);
 END IF;
 IF NOT distribution_private.bilateral_maintenance_ok(c.producer_scope) OR NOT distribution_private.bilateral_maintenance_ok(c.agent_scope) OR NOT distribution_private.valid_contact(c.producer_scope,c.contact_id) THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.require_product(c.producer_scope,p_product);
END $$;
CREATE FUNCTION distribution_private.agency_pilot_live(c distribution_private.agent_connections)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE p uuid;
BEGIN
 SELECT g.product_id INTO p FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=c.id AND g.enabled AND g.closed_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 BEGIN PERFORM distribution_private.agency_pilot_sources(c,p);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false;
 END;
 RETURN true;
END $$;
CREATE FUNCTION distribution_private.agency_pilot_offer(c distribution_private.agent_connections,p_version integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t jsonb;
BEGIN
 -- No new tariff, stock or transaction may be written by this module.
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=c.producer_scope AND p.owner_id=c.producer_owner FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('priceMinor',o.price_minor,'minimumUnits',o.minimum_units,'version',o.version,'currency','TND')
 INTO t FROM distribution_private.offers o JOIN distribution_private.agency_pilot_grants g ON g.connection_id=c.id AND g.product_id=o.product_id
 WHERE o.scope_id=c.producer_scope AND o.owner_id=c.producer_owner AND (p_version IS NULL OR o.version=p_version) FOR SHARE OF o;
 RETURN t;
END $$;
CREATE FUNCTION distribution_private.agency_pilot_admin_stage(p_producer_scope text,p_producer_owner uuid,p_producer_session uuid,p_agent_scope text,p_agent_owner uuid,p_agent_session uuid,p_contact uuid,p_product uuid,p_territory text,p_producer_evidence text,p_agent_evidence text,p_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE g distribution_private.release_gate%ROWTYPE; v_id uuid;
BEGIN
 SELECT * INTO g FROM distribution_private.release_gate WHERE singleton FOR UPDATE;
 IF NOT FOUND OR g.mode<>'single_pilot' OR g.public_enabled OR (SELECT count(*) FROM distribution_private.agency_pilot_grants)>=2 THEN RAISE EXCEPTION 'agency staging unavailable' USING ERRCODE='42501'; END IF;
 IF p_producer_scope IS NULL OR p_agent_scope IS NULL OR p_producer_owner IS NULL OR p_agent_owner IS NULL OR p_producer_scope=p_agent_scope OR p_producer_owner=p_agent_owner OR p_territory IS NULL OR p_territory !~ '^[A-Z0-9][A-Z0-9-]{1,39}$' OR p_until IS NULL OR p_until<=clock_timestamp() OR p_until>clock_timestamp()+interval '30 days' OR p_producer_evidence IS NULL OR p_agent_evidence IS NULL OR btrim(p_producer_evidence)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$' OR btrim(p_agent_evidence)!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{9,159}$' OR lower(btrim(p_producer_evidence))=lower(btrim(p_agent_evidence)) THEN RAISE EXCEPTION 'invalid verified agency scope' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.agent_connections c LEFT JOIN distribution_private.agency_pilot_grants ag ON ag.connection_id=c.id WHERE ag.connection_id IS NULL OR c.agent_scope<>p_agent_scope OR c.agent_owner<>p_agent_owner OR c.producer_scope=p_producer_scope OR c.producer_owner=p_producer_owner) THEN RAISE EXCEPTION 'pilot permits two distinct producers and one exact agent' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.pilots p WHERE (p.scope_id=p_producer_scope AND p.owner_id<>p_producer_owner) OR (p.scope_id=p_agent_scope AND p.owner_id<>p_agent_owner)) THEN RAISE EXCEPTION 'different owner' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_party(p_producer_scope,p_producer_owner);
 PERFORM distribution_private.bilateral_require_party(p_agent_scope,p_agent_owner);
 PERFORM distribution_private.bilateral_require_session(p_producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(p_agent_owner,p_agent_session);
 PERFORM distribution_private.require_product(p_producer_scope,p_product);
 IF NOT distribution_private.valid_contact(p_producer_scope,p_contact) OR NOT distribution_private.bilateral_maintenance_ok(p_producer_scope) OR NOT distribution_private.bilateral_maintenance_ok(p_agent_scope) THEN RAISE EXCEPTION 'verified contact and maintenance required' USING ERRCODE='42501'; END IF;
 INSERT INTO distribution_private.pilots(scope_id,owner_id,enabled) VALUES(p_producer_scope,p_producer_owner,false),(p_agent_scope,p_agent_owner,false) ON CONFLICT DO NOTHING;
 INSERT INTO distribution_private.agent_connections(producer_scope,producer_owner,agent_scope,agent_owner,contact_id,verified_until)
 VALUES(p_producer_scope,p_producer_owner,p_agent_scope,p_agent_owner,p_contact,p_until) RETURNING id INTO v_id;
 INSERT INTO distribution_private.agency_pilot_grants(connection_id,product_id,territory,producer_evidence,agent_evidence) VALUES(v_id,p_product,p_territory,btrim(p_producer_evidence),btrim(p_agent_evidence));
 RETURN v_id;
END $$;
CREATE FUNCTION distribution_private.agency_pilot_admin_open(p_connection uuid,p_producer_session uuid,p_agent_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c distribution_private.agent_connections%ROWTYPE; p uuid;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'agency release closed' USING ERRCODE='42501'; END IF;
 SELECT x.* INTO c FROM distribution_private.agent_connections x JOIN distribution_private.agency_pilot_grants g ON g.connection_id=x.id WHERE x.id=p_connection AND NOT g.enabled AND g.opened_at IS NULL AND g.closed_at IS NULL FOR UPDATE OF g,x;
 IF NOT FOUND THEN RAISE EXCEPTION 'staged agency grant required' USING ERRCODE='42501'; END IF;
 SELECT g.product_id INTO p FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=c.id;
 PERFORM distribution_private.agency_pilot_sources(c,p);
 PERFORM distribution_private.bilateral_require_session(c.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(c.agent_owner,p_agent_session);
 UPDATE distribution_private.agency_pilot_grants SET enabled=true,opened_at=clock_timestamp() WHERE connection_id=c.id;
 RETURN 'open';
END $$;
CREATE FUNCTION distribution_private.agency_pilot_admin_close(p_connection uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton FOR SHARE;
 PERFORM 1 FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=p_connection FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'agency grant unavailable' USING ERRCODE='42501'; END IF;
 UPDATE distribution_private.agency_pilot_grants SET enabled=false,closed_at=clock_timestamp() WHERE connection_id=p_connection AND closed_at IS NULL;
 UPDATE distribution_private.mandates SET state='revoked',version=version+1 WHERE connection_id=p_connection AND state<>'revoked';
 RETURN 'closed';
END $$;
CREATE FUNCTION distribution_private.agency_pilot_global_close()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF NEW.mode<>'single_pilot' OR NEW.scope_id IS DISTINCT FROM OLD.scope_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
  FOR v_id IN SELECT g.connection_id FROM distribution_private.agency_pilot_grants g WHERE g.closed_at IS NULL ORDER BY g.connection_id LOOP
   PERFORM distribution_private.agency_pilot_admin_close(v_id);
  END LOOP;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER agency_pilot_close_with_individual AFTER UPDATE ON distribution_private.release_gate FOR EACH ROW EXECUTE FUNCTION distribution_private.agency_pilot_global_close();

CREATE FUNCTION distribution_private.agency_pilot_mandate_json(m distribution_private.mandates,c distribution_private.agent_connections,s text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE g distribution_private.agency_pilot_grants%ROWTYPE; live boolean; terms jsonb; peer text; name text; title text;
BEGIN
 SELECT * INTO g FROM distribution_private.agency_pilot_grants WHERE connection_id=c.id;
 live:=FOUND AND m.connection_id=c.id AND m.product_id=g.product_id AND m.territory=g.territory AND m.state<>'revoked' AND m.valid_until>clock_timestamp() AND distribution_private.agency_pilot_live(c);
 IF live THEN
  peer:=CASE WHEN s='producer' THEN c.agent_scope ELSE c.producer_scope END;
  SELECT btrim(b.nom) INTO name FROM public.entreprise b WHERE b.id=peer FOR SHARE;
  SELECT b.title INTO title FROM public.dalil_boutique_products b WHERE b.id=m.product_id AND b.entreprise_id=c.producer_scope FOR SHARE;
  IF name IS NULL OR length(name) NOT BETWEEN 1 AND 200 OR title IS NULL OR length(title) NOT BETWEEN 1 AND 500 THEN live:=false; name:=NULL; title:=NULL; END IF;
  IF live AND m.state='accepted' AND m.price_allowed AND g.offer_version IS NOT NULL THEN terms:=distribution_private.agency_pilot_offer(c,g.offer_version); END IF;
 END IF;
 RETURN jsonb_build_object('id',m.id::text,'connectionId',c.id::text,'side',s,'peerName',name,'productTitle',title,'territory',m.territory,'validUntil',m.valid_until,'state',m.state,'active',live AND m.state='accepted','available',live,'priceAllowed',m.price_allowed,'terms',terms,'version',m.version);
END $$;
CREATE FUNCTION distribution_private.agency_pilot_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; c distribution_private.agent_connections%ROWTYPE; g distribution_private.agency_pilot_grants%ROWTYPE; m distribution_private.mandates%ROWTYPE; s text; live boolean; name text; title text; own_offer jsonb; peer text; conns jsonb:='[]'; rows jsonb:='[]';
BEGIN
 u:=distribution_private.agency_pilot_auth(p_scope);
 FOR c IN SELECT x.* FROM distribution_private.agent_connections x JOIN distribution_private.agency_pilot_grants ag ON ag.connection_id=x.id WHERE ag.enabled AND ag.closed_at IS NULL AND distribution_private.agent_side(x,p_scope,u) IS NOT NULL ORDER BY x.id FOR UPDATE OF ag,x LOOP
  SELECT * INTO g FROM distribution_private.agency_pilot_grants WHERE connection_id=c.id;
  s:=distribution_private.agent_side(c,p_scope,u);live:=distribution_private.agency_pilot_live(c);name:=NULL;title:=NULL;own_offer:=NULL;
  IF live THEN
   peer:=CASE WHEN s='producer' THEN c.agent_scope ELSE c.producer_scope END;
   SELECT btrim(b.nom) INTO name FROM public.entreprise b WHERE b.id=peer FOR SHARE;
   SELECT b.title INTO title FROM public.dalil_boutique_products b WHERE b.id=g.product_id AND b.entreprise_id=c.producer_scope FOR SHARE;
   IF name IS NULL OR length(name) NOT BETWEEN 1 AND 200 OR title IS NULL OR length(title) NOT BETWEEN 1 AND 500 THEN live:=false; name:=NULL; title:=NULL; END IF;
   IF live AND s='producer' THEN own_offer:=distribution_private.agency_pilot_offer(c); END IF;
  END IF;
  conns:=conns||jsonb_build_array(jsonb_build_object('id',c.id::text,'side',s,'peerName',name,'productTitle',title,'productId',CASE WHEN live AND s='producer' THEN g.product_id::text ELSE NULL END,'territory',g.territory,'validUntil',c.verified_until,'available',live,'ownOffer',own_offer));
  FOR m IN SELECT * FROM distribution_private.mandates x WHERE x.connection_id=c.id AND x.product_id=g.product_id AND x.territory=g.territory ORDER BY x.id FOR SHARE LOOP
   rows:=rows||jsonb_build_array(distribution_private.agency_pilot_mandate_json(m,c,s));
  END LOOP;
 END LOOP;
 IF jsonb_array_length(conns) NOT BETWEEN 1 AND 2 OR jsonb_array_length(rows)>2 THEN RAISE EXCEPTION 'agency unavailable' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('ownerId',u::text,'scopeId',p_scope::text,'connections',conns,'mandates',rows);
END $$;

CREATE FUNCTION distribution_private.agency_pilot_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; c distribution_private.agent_connections%ROWTYPE; m distribution_private.mandates%ROWTYPE;
 k text; s text; v_id uuid; v_product uuid; v_days integer; v_version integer; v_territory text; v_price boolean; v_title text; g distribution_private.agency_pilot_grants%ROWTYPE; v_offer integer; v_terms jsonb;
BEGIN
 u:=distribution_private.agency_pilot_auth(p_scope);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 IF k='propose' THEN
  PERFORM distribution_private.keys(p_command,ARRAY['kind','connectionId','productId','territory','durationDays','priceAllowed','expectedOfferVersion']);
  v_id:=distribution_private.id(p_command->'connectionId');
  c:=distribution_private.agency_pilot_connection(p_scope,u,v_id);
  SELECT * INTO g FROM distribution_private.agency_pilot_grants WHERE connection_id=c.id;
  IF distribution_private.agent_side(c,p_scope,u) IS DISTINCT FROM 'producer' OR NOT distribution_private.agency_pilot_live(c) THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  v_product:=distribution_private.id(p_command->'productId');
  IF v_product<>g.product_id THEN RAISE EXCEPTION 'product outside mandate grant' USING ERRCODE='42501'; END IF;
  PERFORM distribution_private.require_product(c.producer_scope,v_product);
  v_days:=distribution_private.num(p_command->'durationDays',1,30);
  v_territory:=p_command->>'territory';
  IF v_territory IS DISTINCT FROM g.territory THEN RAISE EXCEPTION 'territory outside mandate grant' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_command->'territory') IS DISTINCT FROM 'string' OR v_territory !~ '^[A-Z0-9][A-Z0-9-]{1,39}$' OR jsonb_typeof(p_command->'priceAllowed') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'invalid mandate terms' USING ERRCODE='22023'; END IF;
  IF clock_timestamp()+make_interval(days=>v_days)>c.verified_until THEN RAISE EXCEPTION 'verification expires first' USING ERRCODE='22023'; END IF;
  v_price:=(p_command->>'priceAllowed')::boolean;
  IF v_price THEN
   v_offer:=distribution_private.num(p_command->'expectedOfferVersion',1,2147483647);
   IF distribution_private.agency_pilot_offer(c,v_offer) IS NULL THEN RAISE EXCEPTION 'stale offer' USING ERRCODE='40001'; END IF;
  ELSIF p_command->'expectedOfferVersion' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'unexpected price version' USING ERRCODE='22023'; END IF;
  UPDATE distribution_private.agency_pilot_grants SET offer_version=v_offer WHERE connection_id=c.id;
  SELECT title INTO v_title FROM public.dalil_boutique_products b WHERE b.id=v_product AND b.entreprise_id=c.producer_scope;
  INSERT INTO distribution_private.mandates(connection_id,product_id,product_title,territory,price_allowed,valid_until)
  VALUES(c.id,v_product,v_title,v_territory,v_price,clock_timestamp()+make_interval(days=>v_days)) RETURNING * INTO m;
  s:='producer';
 ELSIF k IN ('accept','revoke') THEN
  PERFORM distribution_private.keys(p_command,ARRAY['kind','mandateId','expectedVersion']);
  v_id:=distribution_private.id(p_command->'mandateId');
  v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
  SELECT * INTO m FROM distribution_private.mandates x WHERE x.id=v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  c:=distribution_private.agency_pilot_connection(p_scope,u,m.connection_id);
  SELECT * INTO g FROM distribution_private.agency_pilot_grants WHERE connection_id=c.id;
  SELECT * INTO m FROM distribution_private.mandates x WHERE x.id=v_id AND x.connection_id=c.id AND x.product_id=g.product_id AND x.territory=g.territory FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  s:=distribution_private.agent_side(c,p_scope,u);
  IF s IS NULL THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  IF m.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
  IF k='accept' THEN
   IF s<>'agent' OR m.state<>'offered' OR m.valid_until<=clock_timestamp() OR NOT distribution_private.agency_pilot_live(c) THEN RAISE EXCEPTION 'invalid mandate acceptance' USING ERRCODE='42501'; END IF;
   PERFORM distribution_private.require_product(c.producer_scope,m.product_id);
   IF m.price_allowed AND (g.offer_version IS NULL OR distribution_private.agency_pilot_offer(c,g.offer_version) IS NULL) THEN RAISE EXCEPTION 'stale offered price authorization' USING ERRCODE='40001'; END IF;
   UPDATE distribution_private.mandates x SET state='accepted',accepted_at=clock_timestamp(),version=v_version+1 WHERE x.id=m.id RETURNING * INTO m;
  ELSE
   IF m.state NOT IN ('offered','accepted') THEN RAISE EXCEPTION 'invalid mandate withdrawal' USING ERRCODE='42501'; END IF;
   UPDATE distribution_private.mandates x SET state='revoked',version=v_version+1 WHERE x.id=m.id RETURNING * INTO m;
   UPDATE distribution_private.agent_referrals x SET state='revoked',version=x.version+1 WHERE x.mandate_id=m.id AND x.state<>'revoked';
  END IF;
 ELSE RAISE EXCEPTION 'command not connected' USING ERRCODE='0A000'; END IF;
 INSERT INTO distribution_private.agency_events(entity_id,actor_id,action) VALUES(m.id,u,k);
 RETURN distribution_private.agency_pilot_mandate_json(m,c,s);
END $$;
CREATE OR REPLACE FUNCTION distribution_private.agency_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb; conn jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
  (SELECT m.id,distribution_private.mandate_json(m,c,distribution_private.agent_side(c,p_scope,u)) AS payload
   FROM distribution_private.mandates m JOIN distribution_private.agent_connections c ON c.id=m.connection_id
   WHERE NOT EXISTS(SELECT 1 FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=c.id) AND distribution_private.agent_side(c,p_scope,u) IS NOT NULL ORDER BY m.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 -- Connection IDs are only shared with the exact two enrolled participants; no copied contact details.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id::text,'side',distribution_private.agent_side(c,p_scope,u),'verified',distribution_private.agent_connection_live(c)) ORDER BY c.id),'[]') INTO conn
 FROM (SELECT * FROM distribution_private.agent_connections x WHERE NOT EXISTS(SELECT 1 FROM distribution_private.agency_pilot_grants g WHERE g.connection_id=x.id) AND distribution_private.agent_side(x,p_scope,u) IS NOT NULL ORDER BY x.id LIMIT 201) c;
 IF jsonb_array_length(conn)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('mandates',rows,'connections',conn);
END $$;

CREATE FUNCTION public.dalil_distribution_agency_pilot_read(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.agency_pilot_read(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_agency_pilot_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.agency_pilot_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION
 distribution_private.agency_pilot_auth(text),
 distribution_private.agency_pilot_connection(text,uuid,uuid),
 distribution_private.agency_pilot_sources(distribution_private.agent_connections,uuid),
 distribution_private.agency_pilot_live(distribution_private.agent_connections),
 distribution_private.agency_pilot_offer(distribution_private.agent_connections,integer),
 distribution_private.agency_pilot_admin_stage(text,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,timestamptz),
 distribution_private.agency_pilot_admin_open(uuid,uuid,uuid),
 distribution_private.agency_pilot_admin_close(uuid),
 distribution_private.agency_pilot_global_close(),
 distribution_private.agency_pilot_mandate_json(distribution_private.mandates,distribution_private.agent_connections,text),
 distribution_private.agency_pilot_read(text),
 distribution_private.agency_pilot_command(text,jsonb),
 public.dalil_distribution_agency_pilot_read(text),
 public.dalil_distribution_agency_pilot_command(text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.agency_pilot_read(text),distribution_private.agency_pilot_command(text,jsonb),public.dalil_distribution_agency_pilot_read(text),public.dalil_distribution_agency_pilot_command(text,jsonb) TO authenticated;
