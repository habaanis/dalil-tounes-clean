-- FIXTURE ONLY. Never apply on hosted Supabase or to production migrations.
BEGIN;
DO $$ BEGIN IF current_database()<>'distribution_auth_test_uuid' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
-- Verified producer/agent matching is a trusted administrative operation. Reuse an existing contact.
CREATE TABLE distribution_private.agent_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 producer_scope uuid NOT NULL,producer_owner uuid NOT NULL,
 agent_scope uuid NOT NULL,agent_owner uuid NOT NULL,
 contact_id uuid NOT NULL, verified_until timestamptz NOT NULL,
 CHECK(producer_scope<>agent_scope AND producer_owner<>agent_owner),
 UNIQUE(producer_scope,producer_owner,agent_scope,agent_owner),
 FOREIGN KEY(producer_scope,producer_owner) REFERENCES distribution_private.pilots,
 FOREIGN KEY(agent_scope,agent_owner) REFERENCES distribution_private.pilots
);
CREATE TABLE distribution_private.mandates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 connection_id uuid NOT NULL REFERENCES distribution_private.agent_connections(id),
 product_id uuid NOT NULL, product_title text NOT NULL,
 territory text NOT NULL CHECK(territory ~ '^[A-Z0-9][A-Z0-9-]{1,39}$'),
 price_allowed boolean NOT NULL DEFAULT false,
 valid_until timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'offered' CHECK(state IN ('offered','accepted','revoked')),
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 accepted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(state<>'accepted' OR accepted_at IS NOT NULL),
 UNIQUE(connection_id,product_id,territory)
);
CREATE TABLE distribution_private.agent_referrals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 mandate_id uuid NOT NULL REFERENCES distribution_private.mandates(id),
 link_id uuid NOT NULL REFERENCES distribution_private.trade_links(id),
 territory text NOT NULL CHECK(territory ~ '^[A-Z0-9][A-Z0-9-]{1,39}$'),
 valid_until timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'verified' CHECK(state IN ('verified','requested','producer_ok','accepted','revoked')),
 disclosed_at timestamptz,
 CHECK(state NOT IN ('producer_ok','accepted') OR disclosed_at IS NOT NULL),
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 UNIQUE(mandate_id,link_id)
);
CREATE TABLE distribution_private.agency_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entity_id uuid NOT NULL, actor_id uuid NOT NULL, action text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX agency_events_entity ON distribution_private.agency_events(entity_id,occurred_at);
ALTER TABLE distribution_private.agent_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.mandates ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.agent_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.agency_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.agent_connections,distribution_private.mandates,distribution_private.agent_referrals,distribution_private.agency_events FROM PUBLIC,anon,authenticated;
CREATE FUNCTION distribution_private.agent_side(c distribution_private.agent_connections,p_scope uuid,p_user uuid)
RETURNS text LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN c.producer_scope=p_scope AND c.producer_owner=p_user THEN 'producer' WHEN c.agent_scope=p_scope AND c.agent_owner=p_user THEN 'agent' ELSE NULL END
$$;
CREATE FUNCTION distribution_private.agent_connection_live(c distribution_private.agent_connections)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(c.verified_until>clock_timestamp() AND
 distribution_private.trade_eligible(c.producer_scope,c.producer_owner) AND distribution_private.trade_eligible(c.agent_scope,c.agent_owner)
 AND EXISTS(SELECT 1 FROM public.sample_business_connect_contacts x WHERE x.scope_id=c.producer_scope AND x.id=c.contact_id),false)
$$;
CREATE FUNCTION distribution_private.mandate_live(m distribution_private.mandates,c distribution_private.agent_connections)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(m.state='accepted' AND m.valid_until>clock_timestamp() AND m.connection_id=c.id AND distribution_private.agent_connection_live(c)
 AND EXISTS(SELECT 1 FROM public.sample_boutique_products b WHERE b.id=m.product_id AND b.profile_id=c.producer_scope AND b.status='approved' AND b.approved_at<=statement_timestamp() AND b.catalogue_kind='product'),false)
$$;
CREATE FUNCTION distribution_private.mandate_json(m distribution_private.mandates,c distribution_private.agent_connections,s text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_terms jsonb; live boolean;
BEGIN
 live:=distribution_private.mandate_live(m,c);
 IF live AND m.price_allowed THEN
   SELECT jsonb_build_object('priceMinor',o.price_minor,'minimumUnits',o.minimum_units,'version',o.version,'currency','EUR') INTO v_terms
   FROM distribution_private.offers o WHERE o.scope_id=c.producer_scope AND o.owner_id=c.producer_owner AND o.product_id=m.product_id;
 END IF;
 RETURN jsonb_build_object('id',m.id::text,'side',s,'producerScope',c.producer_scope::text,'productId',m.product_id::text,'productTitle',m.product_title,
 'territory',m.territory,'validUntil',m.valid_until,'state',m.state,'active',live,'priceAllowed',m.price_allowed,'terms',v_terms,'version',m.version);
END $$;
CREATE FUNCTION distribution_private.agency_read(p_scope uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb; conn jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
  (SELECT m.id,distribution_private.mandate_json(m,c,distribution_private.agent_side(c,p_scope,u)) AS payload
   FROM distribution_private.mandates m JOIN distribution_private.agent_connections c ON c.id=m.connection_id
   WHERE distribution_private.agent_side(c,p_scope,u) IS NOT NULL ORDER BY m.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 -- Connection IDs are only shared with the exact two enrolled participants; no copied contact details.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id::text,'side',distribution_private.agent_side(c,p_scope,u),'verified',distribution_private.agent_connection_live(c)) ORDER BY c.id),'[]') INTO conn
 FROM (SELECT * FROM distribution_private.agent_connections x WHERE distribution_private.agent_side(x,p_scope,u) IS NOT NULL ORDER BY x.id LIMIT 201) c;
 IF jsonb_array_length(conn)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('mandates',rows,'connections',conn);
END $$;
CREATE FUNCTION distribution_private.agency_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; c distribution_private.agent_connections%ROWTYPE; m distribution_private.mandates%ROWTYPE;
 k text; s text; v_id uuid; v_product uuid; v_days integer; v_version integer; v_territory text; v_price boolean; v_title text;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 IF k='propose' THEN
  PERFORM distribution_private.keys(p_command,ARRAY['kind','connectionId','productId','territory','durationDays','priceAllowed']);
  v_id:=distribution_private.id(p_command->'connectionId');
  SELECT * INTO c FROM distribution_private.agent_connections x WHERE x.id=v_id FOR UPDATE;
  IF NOT FOUND OR distribution_private.agent_side(c,p_scope,u) IS DISTINCT FROM 'producer' OR NOT distribution_private.agent_connection_live(c) THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  v_product:=distribution_private.id(p_command->'productId');
  PERFORM distribution_private.require_product(c.producer_scope,v_product);
  v_days:=distribution_private.num(p_command->'durationDays',1,180);
  v_territory:=p_command->>'territory';
  IF jsonb_typeof(p_command->'territory') IS DISTINCT FROM 'string' OR v_territory !~ '^[A-Z0-9][A-Z0-9-]{1,39}$' OR jsonb_typeof(p_command->'priceAllowed') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'invalid mandate terms' USING ERRCODE='22023'; END IF;
  IF clock_timestamp()+make_interval(days=>v_days)>c.verified_until THEN RAISE EXCEPTION 'verification expires first' USING ERRCODE='22023'; END IF;
  v_price:=(p_command->>'priceAllowed')::boolean;
  SELECT title INTO v_title FROM public.sample_boutique_products b WHERE b.id=v_product AND b.profile_id=c.producer_scope;
  INSERT INTO distribution_private.mandates(connection_id,product_id,product_title,territory,price_allowed,valid_until)
  VALUES(c.id,v_product,v_title,v_territory,v_price,clock_timestamp()+make_interval(days=>v_days)) RETURNING * INTO m;
  s:='producer';
 ELSIF k IN ('accept','revoke') THEN
  PERFORM distribution_private.keys(p_command,ARRAY['kind','mandateId','expectedVersion']);
  v_id:=distribution_private.id(p_command->'mandateId');
  v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
  SELECT * INTO m FROM distribution_private.mandates x WHERE x.id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO c FROM distribution_private.agent_connections x WHERE x.id=m.connection_id FOR SHARE;
  s:=distribution_private.agent_side(c,p_scope,u);
  IF s IS NULL THEN RAISE EXCEPTION 'mandate unavailable' USING ERRCODE='42501'; END IF;
  IF m.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
  IF k='accept' THEN
   IF s<>'agent' OR m.state<>'offered' OR m.valid_until<=clock_timestamp() OR NOT distribution_private.agent_connection_live(c) THEN RAISE EXCEPTION 'invalid mandate acceptance' USING ERRCODE='42501'; END IF;
   PERFORM distribution_private.require_product(c.producer_scope,m.product_id);
   UPDATE distribution_private.mandates x SET state='accepted',accepted_at=clock_timestamp(),version=v_version+1 WHERE x.id=m.id RETURNING * INTO m;
  ELSE
   IF m.state NOT IN ('offered','accepted') THEN RAISE EXCEPTION 'invalid mandate withdrawal' USING ERRCODE='42501'; END IF;
   UPDATE distribution_private.mandates x SET state='revoked',version=v_version+1 WHERE x.id=m.id RETURNING * INTO m;
   UPDATE distribution_private.agent_referrals x SET state='revoked',version=x.version+1 WHERE x.mandate_id=m.id AND x.state<>'revoked';
  END IF;
 ELSE RAISE EXCEPTION 'command not connected' USING ERRCODE='0A000'; END IF;
 INSERT INTO distribution_private.agency_events(entity_id,actor_id,action) VALUES(m.id,u,k);
 RETURN distribution_private.mandate_json(m,c,s);
END $$;
CREATE FUNCTION distribution_private.referral_side(c distribution_private.agent_connections,l distribution_private.trade_links,p_scope uuid,p_user uuid)
RETURNS text LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN c.producer_scope=p_scope AND c.producer_owner=p_user THEN 'producer'
 WHEN c.agent_scope=p_scope AND c.agent_owner=p_user THEN 'agent'
 WHEN l.recipient_scope=p_scope AND l.recipient_owner=p_user THEN 'recipient' ELSE NULL END
$$;
CREATE FUNCTION distribution_private.referral_live(f distribution_private.agent_referrals,m distribution_private.mandates,c distribution_private.agent_connections,l distribution_private.trade_links)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(f.valid_until>clock_timestamp() AND f.territory=m.territory AND f.mandate_id=m.id AND f.link_id=l.id
 AND l.producer_scope=c.producer_scope AND l.producer_owner=c.producer_owner AND l.product_id=m.product_id
 AND l.state='accepted' AND distribution_private.trade_live(l) AND distribution_private.mandate_live(m,c)
 AND l.recipient_scope<>c.agent_scope AND l.recipient_owner<>c.agent_owner,false)
$$;
CREATE FUNCTION distribution_private.referral_json(f distribution_private.agent_referrals,m distribution_private.mandates,c distribution_private.agent_connections,l distribution_private.trade_links,s text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_name text; live boolean;
BEGIN
 live:=distribution_private.referral_live(f,m,c,l);
 IF f.state='accepted' AND live THEN
  SELECT x.establishment INTO v_name FROM distribution_private.relations r JOIN distribution_private.candidates x ON x.scope_id=r.scope_id AND x.owner_id=r.owner_id AND x.id=r.candidate_id
  WHERE r.scope_id=l.producer_scope AND r.owner_id=l.producer_owner AND r.id=l.relation_id;
 END IF;
 RETURN jsonb_build_object('id',f.id::text,'mandateId',m.id::text,'side',s,'territory',f.territory,'productTitle',m.product_title,'state',f.state,'active',live,'retailerName',v_name,'version',f.version);
END $$;
CREATE FUNCTION distribution_private.referral_read(p_scope uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
 (SELECT f.id,distribution_private.referral_json(f,m,c,l,distribution_private.referral_side(c,l,p_scope,u)) AS payload
 FROM distribution_private.agent_referrals f JOIN distribution_private.mandates m ON m.id=f.mandate_id
 JOIN distribution_private.agent_connections c ON c.id=m.connection_id JOIN distribution_private.trade_links l ON l.id=f.link_id
 WHERE distribution_private.referral_side(c,l,p_scope,u) IS NOT NULL
 AND (distribution_private.referral_side(c,l,p_scope,u)<>'recipient' OR f.disclosed_at IS NOT NULL)
 ORDER BY f.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN rows;
END $$;
CREATE FUNCTION distribution_private.referral_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; f distribution_private.agent_referrals%ROWTYPE; m distribution_private.mandates%ROWTYPE; c distribution_private.agent_connections%ROWTYPE; l distribution_private.trade_links%ROWTYPE;
 k text; s text; v_id uuid; v_version integer; v_next text;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 PERFORM distribution_private.keys(p_command,ARRAY['kind','referralId','expectedVersion']);
 k:=p_command->>'kind'; v_id:=distribution_private.id(p_command->'referralId'); v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
 SELECT * INTO f FROM distribution_private.agent_referrals x WHERE x.id=v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM distribution_private.mandates x WHERE x.id=f.mandate_id FOR SHARE;
 SELECT * INTO f FROM distribution_private.agent_referrals x WHERE x.id=v_id FOR UPDATE;
 SELECT * INTO c FROM distribution_private.agent_connections x WHERE x.id=m.connection_id FOR SHARE;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=f.link_id FOR SHARE;
 s:=distribution_private.referral_side(c,l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND f.disclosed_at IS NULL) THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501'; END IF;
 IF f.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
 IF k='revoke' AND f.state<>'revoked' THEN v_next:='revoked';
 ELSIF NOT distribution_private.referral_live(f,m,c,l) THEN RAISE EXCEPTION 'referral unavailable' USING ERRCODE='42501';
 ELSIF k='request' AND s='agent' AND f.state='verified' THEN v_next:='requested';
 ELSIF k='approve' AND s='producer' AND f.state='requested' THEN v_next:='producer_ok';
 ELSIF k='accept' AND s='recipient' AND f.state='producer_ok' THEN v_next:='accepted';
 ELSE RAISE EXCEPTION 'invalid referral transition' USING ERRCODE='42501'; END IF;
 UPDATE distribution_private.agent_referrals x SET state=v_next,version=v_version+1,disclosed_at=CASE WHEN v_next='producer_ok' THEN clock_timestamp() ELSE x.disclosed_at END WHERE x.id=f.id RETURNING * INTO f;
 INSERT INTO distribution_private.agency_events(entity_id,actor_id,action) VALUES(f.id,u,k);
 RETURN distribution_private.referral_json(f,m,c,l,s);
END $$;
CREATE FUNCTION public.sample_distribution_agency_read(p_scope uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.agency_read(p_scope) $$;
CREATE FUNCTION public.sample_distribution_agency_command(p_scope uuid,p_command jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.agency_command(p_scope,p_command) $$;
CREATE FUNCTION public.sample_distribution_referral_read(p_scope uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.referral_read(p_scope) $$;
CREATE FUNCTION public.sample_distribution_referral_command(p_scope uuid,p_command jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.referral_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION distribution_private.agent_side(distribution_private.agent_connections,uuid,uuid),distribution_private.agent_connection_live(distribution_private.agent_connections),distribution_private.mandate_live(distribution_private.mandates,distribution_private.agent_connections),distribution_private.mandate_json(distribution_private.mandates,distribution_private.agent_connections,text),distribution_private.referral_side(distribution_private.agent_connections,distribution_private.trade_links,uuid,uuid),distribution_private.referral_live(distribution_private.agent_referrals,distribution_private.mandates,distribution_private.agent_connections,distribution_private.trade_links),distribution_private.referral_json(distribution_private.agent_referrals,distribution_private.mandates,distribution_private.agent_connections,distribution_private.trade_links,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION distribution_private.agency_read(uuid),distribution_private.agency_command(uuid,jsonb),distribution_private.referral_read(uuid),distribution_private.referral_command(uuid,jsonb),public.sample_distribution_agency_read(uuid),public.sample_distribution_agency_command(uuid,jsonb),public.sample_distribution_referral_read(uuid),public.sample_distribution_referral_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.agency_read(uuid),distribution_private.agency_command(uuid,jsonb),distribution_private.referral_read(uuid),distribution_private.referral_command(uuid,jsonb),public.sample_distribution_agency_read(uuid),public.sample_distribution_agency_command(uuid,jsonb),public.sample_distribution_referral_read(uuid),public.sample_distribution_referral_command(uuid,jsonb) TO authenticated;
COMMIT;
