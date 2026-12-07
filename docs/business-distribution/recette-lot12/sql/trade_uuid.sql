-- FIXTURE ONLY: no hosted deployment or activation.
BEGIN;
DO $$ BEGIN IF current_database()<>'distribution_auth_test_uuid' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
-- One commerce workspace per producer company, explicitly enrolled by trusted administration.
-- The contact-to-recipient correspondence must be verified outside the client. No client can create it.
CREATE TABLE distribution_private.trade_producers (
 scope_id uuid PRIMARY KEY, owner_id uuid NOT NULL,
 UNIQUE(scope_id,owner_id),
 FOREIGN KEY(scope_id,owner_id) REFERENCES distribution_private.pilots
);
CREATE TABLE distribution_private.trade_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 producer_scope uuid NOT NULL,producer_owner uuid NOT NULL,
 recipient_scope uuid NOT NULL,recipient_owner uuid NOT NULL,
 relation_id uuid NOT NULL, product_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'verified' CHECK(state IN ('verified','offered','accepted','revoked')),
 valid_until timestamptz NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 accepted_at timestamptz,
 CHECK(producer_scope<>recipient_scope AND producer_owner<>recipient_owner),
 CHECK(state<>'accepted' OR accepted_at IS NOT NULL),
 UNIQUE(producer_scope,producer_owner,recipient_scope,recipient_owner,relation_id,product_id),
 FOREIGN KEY(producer_scope,producer_owner) REFERENCES distribution_private.trade_producers(scope_id,owner_id),
 FOREIGN KEY(recipient_scope,recipient_owner) REFERENCES distribution_private.pilots(scope_id,owner_id),
 FOREIGN KEY(producer_scope,producer_owner,relation_id) REFERENCES distribution_private.relations(scope_id,owner_id,id)
);
CREATE TABLE distribution_private.trade_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 link_id uuid NOT NULL REFERENCES distribution_private.trade_links(id),
 request_id uuid NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor BETWEEN 0 AND 100000*100),
 offer_version integer NOT NULL CHECK(offer_version>0),
 product_title text NOT NULL,
 currency text NOT NULL CHECK(currency='EUR'),
 stage text NOT NULL DEFAULT 'requested' CHECK(stage IN ('requested','confirmed','shipped','cancelled')),
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(link_id,request_id)
);
ALTER TABLE distribution_private.trade_producers ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.trade_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.trade_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.trade_producers,distribution_private.trade_links,distribution_private.trade_orders FROM PUBLIC,anon,authenticated;
-- All calls are authenticated with the existing live-session gate. Counterparty checks are refreshed
-- at each new operation; never infer identity from user-editable metadata, contact text, or URL.
CREATE FUNCTION distribution_private.trade_eligible(p_scope uuid,p_user uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(
 SELECT 1 FROM distribution_private.pilots p
 JOIN auth.users u ON u.id=p.owner_id
 JOIN public.sample_profile_access a ON a.user_id=p.owner_id AND a.profile_id=p.scope_id
 JOIN public.sample_profiles b ON b.id=p.scope_id
 JOIN public.sample_business_connect_pilots bp ON bp.scope_id=p.scope_id
 WHERE p.scope_id=p_scope AND p.owner_id=p_user AND p.enabled AND bp.enabled
 AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 AND b.status='published' and b.published_at is not null and b.published_at<=statement_timestamp()
 ) $$;
CREATE FUNCTION distribution_private.trade_live(l distribution_private.trade_links)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(l.valid_until>clock_timestamp()
 AND distribution_private.trade_eligible(l.producer_scope,l.producer_owner)
 AND distribution_private.trade_eligible(l.recipient_scope,l.recipient_owner)
 AND EXISTS(SELECT 1 FROM distribution_private.relations r
 JOIN distribution_private.candidates c ON c.scope_id=r.scope_id AND c.owner_id=r.owner_id AND c.id=r.candidate_id
 JOIN public.sample_business_connect_contacts ct ON ct.scope_id=r.scope_id AND ct.id=r.contact_id AND ct.id=c.contact_id
 WHERE r.scope_id=l.producer_scope AND r.owner_id=l.producer_owner AND r.id=l.relation_id
 AND r.stage='negotiating' AND c.verified_until>clock_timestamp())
 AND EXISTS(SELECT 1 FROM public.sample_boutique_products b WHERE b.id=l.product_id AND b.profile_id=l.producer_scope
 AND b.status='approved' AND b.approved_at<=statement_timestamp() AND b.catalogue_kind='product'),false) $$;
CREATE FUNCTION distribution_private.trade_side(l distribution_private.trade_links,p_scope uuid,p_user uuid)
RETURNS text LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN l.producer_scope=p_scope AND l.producer_owner=p_user THEN 'producer'
 WHEN l.recipient_scope=p_scope AND l.recipient_owner=p_user THEN 'recipient' ELSE NULL END $$;
CREATE FUNCTION distribution_private.trade_order_json(o distribution_private.trade_orders)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('id',o.id::text,'quantity',o.quantity,'unitPriceMinor',o.unit_price_minor,
 'totalMinor',o.unit_price_minor*o.quantity,'offerVersion',o.offer_version,'currency',o.currency,
 'productTitle',o.product_title,'stage',o.stage,'version',o.version) $$;
CREATE FUNCTION distribution_private.trade_read(p_scope uuid,p_link uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; v_side text; v_terms jsonb; v_orders jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=p_link FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 v_side:=distribution_private.trade_side(l,p_scope,u);
 IF v_side IS NULL OR (v_side='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 IF l.state='accepted' AND distribution_private.trade_live(l) THEN
   SELECT jsonb_build_object('productId',p.id::text,'title',p.title,'priceMinor',o.price_minor,'minimumUnits',o.minimum_units,'version',o.version,'currency','EUR') INTO v_terms
   FROM distribution_private.offers o JOIN public.sample_boutique_products p ON p.id=o.product_id
   WHERE o.scope_id=l.producer_scope AND o.owner_id=l.producer_owner AND o.product_id=l.product_id;
 END IF;
 SELECT coalesce(jsonb_agg(distribution_private.trade_order_json(o) ORDER BY o.created_at,o.id),'[]') INTO v_orders
 FROM distribution_private.trade_orders o WHERE o.link_id=l.id;
 IF jsonb_array_length(v_orders)>1000 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('id',l.id::text,'side',v_side,'state',l.state,'version',l.version,'terms',v_terms,'orders',v_orders);
END $$;
CREATE FUNCTION distribution_private.trade_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; o distribution_private.trade_orders%ROWTYPE;
 v_kind text; v_side text; v_link uuid; v_order uuid; v_request uuid; v_version integer; v_quantity integer;
 v_offer_version integer; v_stage text; v_next text; v_price bigint; v_min integer; v_title text;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 v_kind:=p_command->>'kind'; v_link:=distribution_private.id(p_command->'linkId');
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=v_link;
 IF NOT FOUND THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 v_side:=distribution_private.trade_side(l,p_scope,u);
 IF v_side IS NULL OR (v_side='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 -- Serialize with ordinary offer and stock commands. Conflicting transactions fail atomically.
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=v_link FOR UPDATE;
 IF v_kind IN ('invite','accept','revoke') THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','expectedVersion']);
   v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
   IF l.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   IF v_kind='invite' AND v_side='producer' AND l.state='verified' AND distribution_private.trade_live(l) THEN v_next:='offered';
   ELSIF v_kind='accept' AND v_side='recipient' AND l.state='offered' AND distribution_private.trade_live(l) THEN v_next:='accepted';
   ELSIF v_kind='revoke' AND l.state IN ('offered','accepted') THEN v_next:='revoked';
   ELSE RAISE EXCEPTION 'invalid consent transition' USING ERRCODE='42501'; END IF;
   UPDATE distribution_private.trade_links x SET state=v_next,version=v_version+1,accepted_at=CASE WHEN v_next='accepted' THEN clock_timestamp() ELSE accepted_at END WHERE x.id=l.id;
   RETURN jsonb_build_object('id',l.id::text,'state',v_next,'version',v_version+1);
 ELSIF v_kind='order-request' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','quantity','offerVersion']);
   IF v_side<>'recipient' OR l.state<>'accepted' OR NOT distribution_private.trade_live(l) THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
   v_quantity:=distribution_private.num(p_command->'quantity',1,100000);
   v_offer_version:=distribution_private.num(p_command->'offerVersion',1,2147483647);
   v_request:=distribution_private.id(p_command->'requestId');
   SELECT * INTO o FROM distribution_private.trade_orders x WHERE x.link_id=l.id AND x.request_id=v_request;
   IF FOUND THEN
     IF o.quantity<>v_quantity OR o.offer_version<>v_offer_version THEN RAISE EXCEPTION 'request id conflict' USING ERRCODE='22023'; END IF;
     RETURN distribution_private.trade_order_json(o);
   END IF;
   SELECT f.price_minor,f.minimum_units,p.title INTO v_price,v_min,v_title
   FROM distribution_private.offers f JOIN public.sample_boutique_products p ON p.id=f.product_id
   WHERE f.scope_id=l.producer_scope AND f.owner_id=l.producer_owner AND f.product_id=l.product_id AND f.version=v_offer_version;
   IF NOT FOUND THEN RAISE EXCEPTION 'stale offer' USING ERRCODE='40001'; END IF;
   IF v_quantity<v_min THEN RAISE EXCEPTION 'minimum units not met' USING ERRCODE='22023'; END IF;
   INSERT INTO distribution_private.trade_orders(link_id,request_id,quantity,unit_price_minor,offer_version,product_title,currency)
   VALUES(l.id,v_request,v_quantity,v_price,v_offer_version,v_title,'EUR') RETURNING * INTO o;
   RETURN distribution_private.trade_order_json(o);
 ELSIF v_kind='order-transition' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','orderId','stage','expectedVersion']);
   v_order:=distribution_private.id(p_command->'orderId');
   v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
   v_stage:=p_command->>'stage';
   SELECT * INTO o FROM distribution_private.trade_orders x WHERE x.link_id=l.id AND x.id=v_order FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
   IF o.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   IF v_side='producer' AND v_stage='confirmed' AND o.stage='requested' AND l.state='accepted' AND distribution_private.trade_live(l) THEN
     UPDATE distribution_private.inventory i SET reserved=i.reserved+o.quantity,version=i.version+1
     WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.on_hand-i.reserved>=o.quantity;
     IF NOT FOUND THEN RAISE EXCEPTION 'insufficient stock' USING ERRCODE='22023'; END IF;
   ELSIF v_side='producer' AND v_stage='shipped' AND o.stage='confirmed' AND l.state='accepted' AND distribution_private.trade_live(l) THEN
     UPDATE distribution_private.inventory i SET reserved=i.reserved-o.quantity,on_hand=i.on_hand-o.quantity,version=i.version+1
     WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.reserved>=o.quantity;
     IF NOT FOUND THEN RAISE EXCEPTION 'reservation missing' USING ERRCODE='22023'; END IF;
   ELSIF v_stage='cancelled' AND (o.stage='requested' OR (v_side='producer' AND o.stage='confirmed')) THEN
     IF o.stage='confirmed' THEN
       UPDATE distribution_private.inventory i SET reserved=i.reserved-o.quantity,version=i.version+1
       WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.reserved>=o.quantity;
       IF NOT FOUND THEN RAISE EXCEPTION 'reservation missing' USING ERRCODE='22023'; END IF;
     END IF;
   ELSE RAISE EXCEPTION 'invalid order transition' USING ERRCODE='42501'; END IF;
   UPDATE distribution_private.trade_orders x SET stage=v_stage,version=v_version+1 WHERE x.id=o.id RETURNING * INTO o;
   RETURN distribution_private.trade_order_json(o);
 ELSE RAISE EXCEPTION 'command not connected' USING ERRCODE='0A000'; END IF;
END $$;
CREATE FUNCTION public.sample_distribution_trade_read(p_scope uuid,p_link uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.trade_read(p_scope,p_link) $$;
CREATE FUNCTION public.sample_distribution_trade_command(p_scope uuid,p_command jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.trade_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION distribution_private.trade_eligible(uuid,uuid),distribution_private.trade_live(distribution_private.trade_links),distribution_private.trade_side(distribution_private.trade_links,uuid,uuid),distribution_private.trade_order_json(distribution_private.trade_orders),distribution_private.trade_read(uuid,uuid),distribution_private.trade_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sample_distribution_trade_read(uuid,uuid),public.sample_distribution_trade_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.trade_read(uuid,uuid),distribution_private.trade_command(uuid,jsonb),public.sample_distribution_trade_read(uuid,uuid),public.sample_distribution_trade_command(uuid,jsonb) TO authenticated;
-- Minimal participant-only list for account navigation. No contact details or private prices.
CREATE FUNCTION distribution_private.trade_list(p_scope uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; data jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO data FROM
 (SELECT l.id,jsonb_build_object('id',l.id::text,'side',distribution_private.trade_side(l,p_scope,u),
  'productId',l.product_id::text,'state',l.state,'version',l.version,
  'active',l.state='accepted' AND distribution_private.trade_live(l)) AS payload
 FROM distribution_private.trade_links l
 WHERE distribution_private.trade_side(l,p_scope,u) IS NOT NULL
 AND (distribution_private.trade_side(l,p_scope,u)<>'recipient' OR l.state<>'verified')
 ORDER BY l.id LIMIT 201) x;
 IF jsonb_array_length(data)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN data;
END $$;
CREATE FUNCTION public.sample_distribution_trade_list(p_scope uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.trade_list(p_scope) $$;
REVOKE ALL ON FUNCTION distribution_private.trade_list(uuid),public.sample_distribution_trade_list(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.trade_list(uuid),public.sample_distribution_trade_list(uuid) TO authenticated;
COMMIT;
