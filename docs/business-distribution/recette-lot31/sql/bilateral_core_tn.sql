-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision b60c38918de614bc699a604ca4ea362c82d0593f.
-- LOT 26A, candidate for the disposable Tunisia rehearsal ONLY.
-- Existing offers, candidates, relations and trade_links are the commercial source of truth.
-- The old release gate and all old commercial command ACLs remain closed to this pair.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' THEN RAISE EXCEPTION 'bilateral fixture required'; END IF;
 IF (SELECT count(*) FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled)<>1 OR (SELECT count(*) FROM distribution_private.pilots WHERE enabled)<>1 OR EXISTS(SELECT 1 FROM distribution_private.trade_links) THEN RAISE EXCEPTION 'expected individual baseline missing'; END IF;
END $guard$;
CREATE TABLE distribution_private.bilateral_pilot (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 link_id uuid NOT NULL UNIQUE REFERENCES distribution_private.trade_links(id),
 enabled boolean NOT NULL DEFAULT false,
 opened_at timestamptz,
 invited_offer_version integer CHECK(invited_offer_version>0),
 CHECK(NOT enabled OR opened_at IS NOT NULL)
);
ALTER TABLE distribution_private.bilateral_pilot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.bilateral_pilot FROM PUBLIC,anon,authenticated,service_role;

-- Party eligibility is checked independently of the original individual pilot.
-- No enabled legacy pilot is granted by staging. Lock source rows before exposing terms.
CREATE FUNCTION distribution_private.bilateral_require_party(p_scope text,p_owner uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM auth.users u WHERE u.id=p_owner AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND u.email_confirmed_at IS NOT NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.professional_profile_access a WHERE a.entreprise_id=p_scope AND a.user_id=p_owner FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.entreprise b WHERE b.id=p_scope AND b.approved IS TRUE AND b.statut_publication='Publié' AND b.statut_validation='publie' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.dalil_business_connect_pilots b WHERE b.scope_id=p_scope AND b.enabled IS TRUE FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.bilateral_require_session(p_owner uuid,p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_owner AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.bilateral_require_live(l distribution_private.trade_links)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF l.valid_until<=clock_timestamp() OR l.state='revoked' THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 -- Lock participant grants in deterministic scope order.
 IF l.producer_scope<l.recipient_scope THEN
  PERFORM distribution_private.bilateral_require_party(l.producer_scope,l.producer_owner);
  PERFORM distribution_private.bilateral_require_party(l.recipient_scope,l.recipient_owner);
 ELSE
  PERFORM distribution_private.bilateral_require_party(l.recipient_scope,l.recipient_owner);
  PERFORM distribution_private.bilateral_require_party(l.producer_scope,l.producer_owner);
 END IF;
 PERFORM 1 FROM distribution_private.relations r
 JOIN distribution_private.candidates c ON c.scope_id=r.scope_id AND c.owner_id=r.owner_id AND c.id=r.candidate_id
 JOIN public.dalil_business_connect_contacts ct ON ct.scope_id=r.scope_id AND ct.id=r.contact_id AND ct.id=c.contact_id
 WHERE r.scope_id=l.producer_scope AND r.owner_id=l.producer_owner AND r.id=l.relation_id
 AND r.stage='negotiating' AND c.verified_until>clock_timestamp() FOR SHARE OF r,c,ct;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.require_product(l.producer_scope,l.product_id);
END $$;

-- Admin staging: explicit independently confirmed owners, genuine sessions, existing
-- contact and product, documented verification. No synthetic contact or commercial price.
-- This first candidate supports exactly one pair, once, for at most 30 days.
CREATE FUNCTION distribution_private.bilateral_admin_stage(
 p_producer_scope text,p_producer_owner uuid,p_producer_session uuid,
 p_recipient_scope text,p_recipient_owner uuid,p_recipient_session uuid,
 p_contact uuid,p_product uuid,p_evidence text,p_valid_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE g distribution_private.release_gate%ROWTYPE; v_name text; v_candidate uuid; v_relation uuid; v_link uuid;
BEGIN
 SELECT * INTO g FROM distribution_private.release_gate WHERE singleton FOR UPDATE;
 IF NOT FOUND OR g.mode<>'single_pilot' OR g.public_enabled OR EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot) OR EXISTS(SELECT 1 FROM distribution_private.trade_links) THEN RAISE EXCEPTION 'staging unavailable' USING ERRCODE='42501'; END IF;
 IF p_producer_scope IS NULL OR p_recipient_scope IS NULL OR p_producer_owner IS NULL OR p_recipient_owner IS NULL OR p_producer_scope=p_recipient_scope OR p_producer_owner=p_recipient_owner OR
 (p_producer_scope=g.scope_id AND p_producer_owner<>g.owner_id) OR (p_recipient_scope=g.scope_id AND p_recipient_owner<>g.owner_id) OR
 p_valid_until IS NULL OR p_valid_until<=clock_timestamp() OR p_valid_until>clock_timestamp()+interval '30 days' OR
 p_evidence IS NULL OR length(btrim(p_evidence)) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'invalid verified pair' USING ERRCODE='22023'; END IF;
 PERFORM distribution_private.bilateral_require_party(p_producer_scope,p_producer_owner);
 PERFORM distribution_private.bilateral_require_party(p_recipient_scope,p_recipient_owner);
 PERFORM distribution_private.bilateral_require_session(p_producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(p_recipient_owner,p_recipient_session);
 PERFORM distribution_private.require_product(p_producer_scope,p_product);
 SELECT left(coalesce(nullif(btrim(c.company),''),nullif(btrim(c.name),'')),200) INTO v_name
 FROM public.dalil_business_connect_contacts c WHERE c.scope_id=p_producer_scope AND c.id=p_contact FOR SHARE;
 IF NOT FOUND OR v_name IS NULL THEN RAISE EXCEPTION 'verified existing contact required' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.pilots p WHERE (p.scope_id=p_producer_scope AND p.owner_id<>p_producer_owner) OR (p.scope_id=p_recipient_scope AND p.owner_id<>p_recipient_owner)) THEN RAISE EXCEPTION 'different pilot owner' USING ERRCODE='42501'; END IF;
 INSERT INTO distribution_private.pilots(scope_id,owner_id,enabled) VALUES(p_producer_scope,p_producer_owner,false),(p_recipient_scope,p_recipient_owner,false) ON CONFLICT DO NOTHING;
 INSERT INTO distribution_private.trade_producers(scope_id,owner_id) VALUES(p_producer_scope,p_producer_owner) ON CONFLICT DO NOTHING;
 INSERT INTO distribution_private.candidates(scope_id,owner_id,provider,external_id,establishment,evidence,verified_until,contact_id)
 VALUES(p_producer_scope,p_producer_owner,'bilateral-operator',p_recipient_scope::text,v_name,btrim(p_evidence),p_valid_until,p_contact) RETURNING id INTO v_candidate;
 INSERT INTO distribution_private.relations(scope_id,owner_id,candidate_id,contact_id,stage)
 VALUES(p_producer_scope,p_producer_owner,v_candidate,p_contact,'negotiating') RETURNING id INTO v_relation;
 INSERT INTO distribution_private.trade_links(producer_scope,producer_owner,recipient_scope,recipient_owner,relation_id,product_id,valid_until)
 VALUES(p_producer_scope,p_producer_owner,p_recipient_scope,p_recipient_owner,v_relation,p_product,p_valid_until) RETURNING id INTO v_link;
 INSERT INTO distribution_private.bilateral_pilot(link_id) VALUES(v_link);
 RETURN v_link;
END $$;
CREATE FUNCTION distribution_private.bilateral_admin_open(p_producer_session uuid,p_recipient_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'individual release closed' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot b JOIN distribution_private.trade_links t ON t.id=b.link_id WHERE b.singleton AND NOT b.enabled AND b.opened_at IS NULL AND t.state='verified' FOR UPDATE OF b,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'staged pair required' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_live(l);
 PERFORM distribution_private.bilateral_require_session(l.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 UPDATE distribution_private.bilateral_pilot SET enabled=true,opened_at=clock_timestamp() WHERE singleton;
 RETURN 'open';
END $$;
CREATE FUNCTION distribution_private.bilateral_admin_close()
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_link uuid;
BEGIN
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton FOR SHARE;
 SELECT b.link_id INTO v_link FROM distribution_private.bilateral_pilot b WHERE singleton FOR UPDATE;
 IF FOUND THEN
  UPDATE distribution_private.bilateral_pilot SET enabled=false WHERE singleton;
  UPDATE distribution_private.trade_links SET state='revoked',version=version+1 WHERE id=v_link AND state<>'revoked';
 END IF;
 RETURN 'closed';
END $$;
CREATE FUNCTION distribution_private.bilateral_on_individual_close()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.mode<>'single_pilot' OR NEW.scope_id IS DISTINCT FROM OLD.scope_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
  PERFORM distribution_private.bilateral_admin_close();
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER bilateral_close_with_individual AFTER UPDATE ON distribution_private.release_gate
FOR EACH ROW EXECUTE FUNCTION distribution_private.bilateral_on_individual_close();

-- Every API call authenticates independently. Pair locking is deliberately serialized
-- (one pilot pair), preventing a stale read or mutation racing a gate close.
CREATE FUNCTION distribution_private.bilateral_actor(p_scope text)
RETURNS distribution_private.trade_links LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); claims jsonb:=auth.jwt(); sid uuid; l distribution_private.trade_links%ROWTYPE;
BEGIN
 IF p_scope IS NULL OR u IS NULL OR claims->>'role' IS DISTINCT FROM 'authenticated' OR claims->>'is_anonymous' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 BEGIN sid:=(claims->>'session_id')::uuid; EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END;
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot b JOIN distribution_private.trade_links t ON t.id=b.link_id
 WHERE b.singleton AND b.enabled AND ((t.producer_scope=p_scope AND t.producer_owner=u) OR (t.recipient_scope=p_scope AND t.recipient_owner=u))
 FOR UPDATE OF b,t;
 IF NOT FOUND OR (distribution_private.trade_side(l,p_scope,u)='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_party(p_scope,u);
 PERFORM distribution_private.bilateral_require_session(u,sid);
 RETURN l;
END $$;
CREATE FUNCTION distribution_private.bilateral_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; s text; live boolean:=true; terms jsonb; title text; offered integer;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 s:=distribution_private.trade_side(l,p_scope,auth.uid());
 BEGIN PERFORM distribution_private.bilateral_require_live(l); EXCEPTION WHEN insufficient_privilege THEN live:=false; END;
 IF live THEN
  SELECT p.title INTO title FROM public.dalil_boutique_products p WHERE p.id=l.product_id AND p.entreprise_id=l.producer_scope;
  SELECT b.invited_offer_version INTO offered FROM distribution_private.bilateral_pilot b WHERE singleton;
  SELECT jsonb_build_object('priceMinor',o.price_minor,'minimumUnits',o.minimum_units,'version',o.version,'currency','TND')
  INTO terms FROM distribution_private.offers o
  WHERE o.scope_id=l.producer_scope AND o.owner_id=l.producer_owner AND o.product_id=l.product_id
  AND ((s='producer' AND l.state='verified') OR (l.state='accepted' AND o.version=offered) OR (s='producer' AND l.state='offered' AND o.version=offered)) FOR SHARE;
  -- Before acceptance the recipient is told only the product and offer revision,
  -- not prices. Acceptance is consent to disclose, not a purchase or payment.
  IF l.state IN ('offered','accepted') AND NOT EXISTS(SELECT 1 FROM distribution_private.offers o WHERE o.scope_id=l.producer_scope AND o.owner_id=l.producer_owner AND o.product_id=l.product_id AND o.version=offered) THEN live:=false; terms:=NULL; END IF;
 END IF;
 RETURN jsonb_build_object('linkId',l.id::text,'side',s,'state',l.state,'version',l.version,'live',live,'productTitle',title,'offerVersion',CASE WHEN live AND l.state IN ('offered','accepted') THEN offered ELSE NULL END,'terms',terms,'ordersEnabled',false,'depositsEnabled',false);
END $$;
CREATE FUNCTION distribution_private.bilateral_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; s text; k text; v_version integer; v_offer integer; v_old integer; v_price bigint; v_min integer; v_next text;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 s:=distribution_private.trade_side(l,p_scope,auth.uid());
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 IF k IS NULL OR k NOT IN ('set-offer','invite','accept','revoke') THEN RAISE EXCEPTION 'command not available' USING ERRCODE='0A000'; END IF;
 IF distribution_private.id(p_command->'linkId')<>l.id THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
 IF l.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
 IF k='revoke' THEN
  PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','expectedVersion']);
  IF l.state NOT IN ('offered','accepted') THEN RAISE EXCEPTION 'invalid consent transition' USING ERRCODE='42501'; END IF;
  v_next:='revoked';
 ELSE
  PERFORM distribution_private.bilateral_require_live(l);
  -- Reuse the same offer table and producer row lock as the individual engine.
  PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'producer unavailable' USING ERRCODE='42501'; END IF;
  SELECT o.version INTO v_old FROM distribution_private.offers o WHERE o.scope_id=l.producer_scope AND o.owner_id=l.producer_owner AND o.product_id=l.product_id FOR UPDATE;
  IF k='set-offer' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','expectedVersion','offerVersion','priceMinor','minimumUnits']);
   IF s<>'producer' OR l.state<>'verified' THEN RAISE EXCEPTION 'offer unavailable' USING ERRCODE='42501'; END IF;
   v_offer:=distribution_private.num(p_command->'offerVersion',0,2147483646);
   IF coalesce(v_old,0)<>v_offer THEN RAISE EXCEPTION 'stale offer' USING ERRCODE='40001'; END IF;
   v_price:=distribution_private.num(p_command->'priceMinor',0,100000*1000);
   v_min:=distribution_private.num(p_command->'minimumUnits',1,100000);
   INSERT INTO distribution_private.offers(scope_id,owner_id,product_id,price_minor,minimum_units,version)
   VALUES(l.producer_scope,l.producer_owner,l.product_id,v_price,v_min,v_offer+1)
   ON CONFLICT(scope_id,owner_id,product_id) DO UPDATE SET price_minor=excluded.price_minor,minimum_units=excluded.minimum_units,version=excluded.version;
   INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation) VALUES(l.producer_scope,l.producer_owner,l.product_id,'offer');
   RETURN jsonb_build_object('linkId',l.id::text,'state',l.state,'version',l.version,'offerVersion',v_offer+1);
  END IF;
  PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','expectedVersion','offerVersion']);
  v_offer:=distribution_private.num(p_command->'offerVersion',1,2147483647);
  IF v_old IS DISTINCT FROM v_offer THEN RAISE EXCEPTION 'stale offer' USING ERRCODE='40001'; END IF;
  IF k='invite' AND s='producer' AND l.state='verified' THEN
   UPDATE distribution_private.bilateral_pilot SET invited_offer_version=v_offer WHERE singleton;
   v_next:='offered';
  ELSIF k='accept' AND s='recipient' AND l.state='offered' AND EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot WHERE singleton AND invited_offer_version=v_offer) THEN
   v_next:='accepted';
  ELSE RAISE EXCEPTION 'invalid consent transition' USING ERRCODE='42501'; END IF;
 END IF;
 UPDATE distribution_private.trade_links SET state=v_next,version=v_version+1,accepted_at=CASE WHEN v_next='accepted' THEN clock_timestamp() ELSE accepted_at END WHERE id=l.id;
 RETURN jsonb_build_object('linkId',l.id::text,'state',v_next,'version',v_version+1);
END $$;

CREATE FUNCTION public.dalil_distribution_bilateral_read(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_read(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_bilateral_command(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION
 distribution_private.bilateral_require_party(text,uuid),
 distribution_private.bilateral_require_session(uuid,uuid),
 distribution_private.bilateral_require_live(distribution_private.trade_links),
 distribution_private.bilateral_admin_stage(text,uuid,uuid,text,uuid,uuid,uuid,uuid,text,timestamptz),
 distribution_private.bilateral_admin_open(uuid,uuid),
 distribution_private.bilateral_admin_close(),
 distribution_private.bilateral_on_individual_close(),
 distribution_private.bilateral_actor(text),
 distribution_private.bilateral_read(text),
 distribution_private.bilateral_command(text,jsonb),
 public.dalil_distribution_bilateral_read(text),
 public.dalil_distribution_bilateral_command(text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.bilateral_read(text),distribution_private.bilateral_command(text,jsonb),public.dalil_distribution_bilateral_read(text),public.dalil_distribution_bilateral_command(text,jsonb) TO authenticated;
