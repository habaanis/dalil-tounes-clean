-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision 0877fe35154e2355f3e2e313e8f502f4caad0fb4.
-- LOT 26B / deposit-vente, fixture only. No hosted installation authorized.
-- Derived order/deposit engine bodies from archived lot 24 blob
-- 87c850656a2f64ad527f9262616d3abe2c07b939. Existing tables are the sole ledger.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regclass('distribution_private.bilateral_pilot') IS NULL OR to_regprocedure('distribution_private.bilateral_view(text)') IS NULL THEN RAISE EXCEPTION 'bilateral fulfillment fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot) OR EXISTS(SELECT 1 FROM distribution_private.trade_orders) OR EXISTS(SELECT 1 FROM distribution_private.deposits) THEN RAISE EXCEPTION 'unexpected initial business state'; END IF;
END $guard$;
ALTER TABLE distribution_private.bilateral_pilot
 ADD COLUMN orders_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN deposits_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN orders_review text CHECK(orders_review IS NULL OR length(orders_review) BETWEEN 10 AND 500),
 ADD COLUMN deposits_review text CHECK(deposits_review IS NULL OR length(deposits_review) BETWEEN 10 AND 500),
 ADD COLUMN orders_reviewed_at timestamptz,
 ADD COLUMN deposits_reviewed_at timestamptz,
 ADD CHECK(NOT orders_enabled OR (enabled AND orders_review IS NOT NULL AND orders_reviewed_at IS NOT NULL)),
 ADD CHECK(NOT deposits_enabled OR (enabled AND deposits_review IS NOT NULL AND deposits_reviewed_at IS NOT NULL));
CREATE FUNCTION distribution_private.bilateral_fulfillment_reset()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT NEW.enabled THEN NEW.orders_enabled:=false; NEW.deposits_enabled:=false; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER bilateral_reset_fulfillment BEFORE UPDATE OF enabled ON distribution_private.bilateral_pilot
FOR EACH ROW EXECUTE FUNCTION distribution_private.bilateral_fulfillment_reset();

-- Only the separately consented, unchanged tariff and eligible parties may start new
-- commercial operations. Lock the same producer ownership row before reading the offer.
CREATE FUNCTION distribution_private.bilateral_fulfillment_live(l distribution_private.trade_links,p_domain text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_invited integer; v_allowed boolean;
BEGIN
 IF l.state<>'accepted' OR p_domain NOT IN ('orders','deposits','stock') THEN RETURN false; END IF;
 SELECT b.invited_offer_version,CASE p_domain WHEN 'orders' THEN b.orders_enabled WHEN 'deposits' THEN b.deposits_enabled ELSE b.orders_enabled OR b.deposits_enabled END
 INTO v_invited,v_allowed FROM distribution_private.bilateral_pilot b WHERE b.link_id=l.id AND b.enabled FOR SHARE;
 IF NOT FOUND OR NOT v_allowed OR v_invited IS NULL THEN RETURN false; END IF;
 BEGIN
  PERFORM distribution_private.bilateral_require_live(l);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false;
 END;
 IF NOT distribution_private.bilateral_maintenance_ok(l.producer_scope) OR NOT distribution_private.bilateral_maintenance_ok(l.recipient_scope) THEN RETURN false; END IF;
 PERFORM 1 FROM distribution_private.offers o WHERE o.scope_id=l.producer_scope AND o.owner_id=l.producer_owner AND o.product_id=l.product_id AND o.version=v_invited FOR SHARE;
 RETURN FOUND;
END $$;
CREATE FUNCTION distribution_private.bilateral_fulfillment_admin_enable(p_domain text,p_producer_session uuid,p_recipient_session uuid,p_evidence text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; b distribution_private.bilateral_pilot%ROWTYPE;
BEGIN
 IF p_domain IS NULL OR p_domain NOT IN ('orders','deposits') OR p_evidence IS NULL OR length(btrim(p_evidence)) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'separate documented review required' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND mode='single_pilot' AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'release closed' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links t ON t.id=bp.link_id WHERE bp.singleton AND bp.enabled AND t.state='accepted' FOR UPDATE OF bp,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'accepted pair required' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM distribution_private.bilateral_pilot WHERE singleton;
 IF (p_domain='orders' AND b.orders_review IS NOT NULL) OR (p_domain='deposits' AND b.deposits_review IS NOT NULL) THEN RAISE EXCEPTION 'capability already reviewed' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.bilateral_require_live(l);
 PERFORM distribution_private.bilateral_require_session(l.producer_owner,p_producer_session);
 PERFORM distribution_private.bilateral_require_session(l.recipient_owner,p_recipient_session);
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'producer unavailable' USING ERRCODE='42501'; END IF;
 IF p_domain='orders' THEN
  UPDATE distribution_private.bilateral_pilot SET orders_enabled=true,orders_review=btrim(p_evidence),orders_reviewed_at=clock_timestamp() WHERE singleton;
 ELSE
  UPDATE distribution_private.bilateral_pilot SET deposits_enabled=true,deposits_review=btrim(p_evidence),deposits_reviewed_at=clock_timestamp() WHERE singleton;
 END IF;
 -- Any failure rolls the entire enable transaction back.
 IF NOT distribution_private.bilateral_fulfillment_live(l,p_domain) THEN RAISE EXCEPTION 'current consent unavailable' USING ERRCODE='42501'; END IF;
 RETURN 'enabled';
END $$;
CREATE FUNCTION distribution_private.bilateral_fulfillment_admin_stop(p_domain text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_domain IS NULL OR p_domain NOT IN ('orders','deposits') THEN RAISE EXCEPTION 'invalid domain' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton FOR SHARE;
 PERFORM 1 FROM distribution_private.bilateral_pilot WHERE singleton FOR UPDATE;
 IF p_domain='orders' THEN UPDATE distribution_private.bilateral_pilot SET orders_enabled=false WHERE singleton;
 ELSE UPDATE distribution_private.bilateral_pilot SET deposits_enabled=false WHERE singleton; END IF;
 RETURN 'stopped';
END $$;
-- Read-only operator report, including after emergency closure; no implicit commercial
-- cancellation, stock release, payment or movement on consent withdrawal.
CREATE FUNCTION distribution_private.bilateral_fulfillment_admin_report()
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('pairEnabled',coalesce(b.enabled,false),'ordersEnabled',coalesce(b.orders_enabled,false),'depositsEnabled',coalesce(b.deposits_enabled,false),
 'requestedOrders',(SELECT count(*) FROM distribution_private.trade_orders o WHERE o.link_id=b.link_id AND o.stage='requested'),
 'confirmedOrders',(SELECT count(*) FROM distribution_private.trade_orders o WHERE o.link_id=b.link_id AND o.stage='confirmed'),
 'confirmedUnits',(SELECT coalesce(sum(o.quantity),0) FROM distribution_private.trade_orders o WHERE o.link_id=b.link_id AND o.stage='confirmed'),
 'pendingDeposits',(SELECT count(*) FROM distribution_private.deposits d WHERE d.link_id=b.link_id AND d.state IN ('proposed','accepted')),
 'entrustedDeposits',(SELECT count(*) FROM distribution_private.deposits d WHERE d.link_id=b.link_id AND d.state='deposited'),
 'entrustedRemainingUnits',(SELECT coalesce(sum(d.quantity-d.sold-d.returned-d.lost),0) FROM distribution_private.deposits d WHERE d.link_id=b.link_id AND d.state='deposited'),
 'declaredOutstandingMinor',(SELECT coalesce(sum(d.sold*d.unit_price_minor-((d.sold*d.unit_price_minor*d.commission_bps+5000)/10000)-d.paid_minor),0) FROM distribution_private.deposits d WHERE d.link_id=b.link_id AND d.state='deposited'))
 FROM distribution_private.bilateral_pilot b WHERE b.singleton
$$;

CREATE FUNCTION distribution_private.bilateral_order_engine(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; o distribution_private.trade_orders%ROWTYPE;
 v_kind text; v_side text; v_link uuid; v_order uuid; v_request uuid; v_version integer; v_quantity integer;
 v_offer_version integer; v_stage text; v_next text; v_price bigint; v_min integer; v_title text;
BEGIN
 u:=auth.uid(); l:=distribution_private.bilateral_actor(p_scope);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 v_kind:=p_command->>'kind'; v_link:=distribution_private.id(p_command->'linkId');
 IF v_link<>l.id THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 v_side:=distribution_private.trade_side(l,p_scope,u);
 IF v_side IS NULL OR (v_side='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'link unavailable' USING ERRCODE='42501'; END IF;
 -- Serialize with ordinary offer and stock commands. Conflicting transactions fail atomically.
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=v_link FOR UPDATE;
 IF v_kind='order-request' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','quantity','offerVersion']);
   IF v_side<>'recipient' OR l.state<>'accepted' OR NOT distribution_private.bilateral_fulfillment_live(l,'orders') THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
   v_quantity:=distribution_private.num(p_command->'quantity',1,100000);
   v_offer_version:=distribution_private.num(p_command->'offerVersion',1,2147483647);
   v_request:=distribution_private.id(p_command->'requestId');
   SELECT * INTO o FROM distribution_private.trade_orders x WHERE x.link_id=l.id AND x.request_id=v_request;
   IF FOUND THEN
     IF o.quantity<>v_quantity OR o.offer_version<>v_offer_version THEN RAISE EXCEPTION 'request id conflict' USING ERRCODE='22023'; END IF;
     RETURN distribution_private.trade_order_json(o);
   END IF;
   SELECT f.price_minor,f.minimum_units,p.title INTO v_price,v_min,v_title
   FROM distribution_private.offers f JOIN public.dalil_boutique_products p ON p.id=f.product_id
   WHERE f.scope_id=l.producer_scope AND f.owner_id=l.producer_owner AND f.product_id=l.product_id AND f.version=v_offer_version;
   IF NOT FOUND THEN RAISE EXCEPTION 'stale offer' USING ERRCODE='40001'; END IF;
   IF v_quantity<v_min THEN RAISE EXCEPTION 'minimum units not met' USING ERRCODE='22023'; END IF;
   INSERT INTO distribution_private.trade_orders(link_id,request_id,quantity,unit_price_minor,offer_version,product_title,currency)
   VALUES(l.id,v_request,v_quantity,v_price,v_offer_version,v_title,'TND') RETURNING * INTO o;
   RETURN distribution_private.trade_order_json(o);
 ELSIF v_kind='order-transition' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','orderId','stage','expectedVersion']);
   v_order:=distribution_private.id(p_command->'orderId');
   v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
   v_stage:=p_command->>'stage';
   SELECT * INTO o FROM distribution_private.trade_orders x WHERE x.link_id=l.id AND x.id=v_order FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
   IF o.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   IF v_side='producer' AND v_stage='confirmed' AND o.stage='requested' AND l.state='accepted' AND o.offer_version=(SELECT bp.invited_offer_version FROM distribution_private.bilateral_pilot bp WHERE bp.link_id=l.id) AND distribution_private.bilateral_fulfillment_live(l,'orders') THEN
     UPDATE distribution_private.inventory i SET reserved=i.reserved+o.quantity,version=i.version+1
     WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.on_hand-i.reserved>=o.quantity;
     IF NOT FOUND THEN RAISE EXCEPTION 'insufficient stock' USING ERRCODE='22023'; END IF;
   ELSIF v_side='producer' AND v_stage='shipped' AND o.stage='confirmed' AND l.state='accepted' AND distribution_private.bilateral_fulfillment_live(l,'orders') THEN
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
CREATE FUNCTION distribution_private.bilateral_deposit_engine(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; d distribution_private.deposits%ROWTYPE; e distribution_private.deposit_events%ROWTYPE;
 s text; k text; v_link uuid; v_request uuid; v_deposit uuid; v_version integer; v_qty integer; v_sellable integer; v_price bigint; v_bps integer; v_amount bigint; v_due bigint; v_remaining integer; v_title text; v_lot text; v_reason text; out_json jsonb;
BEGIN
 u:=auth.uid(); l:=distribution_private.bilateral_actor(p_scope);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 v_link:=distribution_private.id(p_command->'linkId');
 v_request:=distribution_private.id(p_command->'requestId');
 IF v_link<>l.id THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 s:=distribution_private.trade_side(l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 -- Same lock as ordinary B2B commands and stock adjustments, on the same physical inventory.
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=v_link FOR UPDATE;
 s:=distribution_private.trade_side(l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM distribution_private.deposit_events x WHERE x.link_id=l.id AND x.request_id=v_request;
 IF FOUND THEN
   IF e.actor_id<>u OR e.command<>p_command THEN RAISE EXCEPTION 'request id conflict' USING ERRCODE='22023'; END IF;
   RETURN e.result;
 END IF;
 IF k='propose' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','linkVersion','quantity','unitPriceMinor','commissionBps','lotRef']);
   IF s<>'producer' OR l.state<>'accepted' OR NOT distribution_private.bilateral_fulfillment_live(l,'deposits') THEN RAISE EXCEPTION 'deposit consent required' USING ERRCODE='42501'; END IF;
   v_version:=distribution_private.num(p_command->'linkVersion',1,2147483647);
   IF l.version<>v_version THEN RAISE EXCEPTION 'stale link version' USING ERRCODE='40001'; END IF;
   v_qty:=distribution_private.num(p_command->'quantity',1,100000);
   v_price:=distribution_private.num(p_command->'unitPriceMinor',1,100000*1000);
   v_bps:=distribution_private.num(p_command->'commissionBps',0,10000);
   v_lot:=btrim(p_command->>'lotRef');
   IF jsonb_typeof(p_command->'lotRef') IS DISTINCT FROM 'string' OR length(v_lot) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'lot reference required' USING ERRCODE='22023'; END IF;
   PERFORM distribution_private.require_product(l.producer_scope,l.product_id);
   SELECT b.title INTO v_title FROM public.dalil_boutique_products b WHERE b.id=l.product_id AND b.entreprise_id=l.producer_scope;
   IF NOT FOUND THEN RAISE EXCEPTION 'product unavailable' USING ERRCODE='42501'; END IF;
   INSERT INTO distribution_private.deposits(link_id,product_title,lot_ref,quantity,unit_price_minor,commission_bps,currency)
   VALUES(l.id,v_title,v_lot,v_qty,v_price,v_bps,'TND') RETURNING * INTO d;
 ELSE
   IF k IN ('accept','cancel','dispatch','close') THEN
     PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','depositId','expectedVersion']);
   ELSIF k IN ('sale','loss','count') THEN
     PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','depositId','expectedVersion','quantity','reason']);
   ELSIF k='return' THEN
     PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','depositId','expectedVersion','quantity','resellable','reason']);
   ELSIF k='settle' THEN
     PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','requestId','depositId','expectedVersion','amountMinor','reason']);
   ELSE RAISE EXCEPTION 'command not connected' USING ERRCODE='0A000'; END IF;
   v_deposit:=distribution_private.id(p_command->'depositId');
   v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
   SELECT * INTO d FROM distribution_private.deposits x WHERE x.id=v_deposit AND x.link_id=l.id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
   IF d.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   IF k='accept' THEN
     IF s<>'recipient' OR d.state<>'proposed' OR l.state<>'accepted' OR NOT distribution_private.bilateral_fulfillment_live(l,'deposits') THEN RAISE EXCEPTION 'invalid deposit consent' USING ERRCODE='42501'; END IF;
     d.state:='accepted';
   ELSIF k='cancel' THEN
     IF d.state NOT IN ('proposed','accepted') THEN RAISE EXCEPTION 'deposit already handed over' USING ERRCODE='42501'; END IF;
     d.state:='cancelled';
   ELSIF k='dispatch' THEN
     IF s<>'producer' OR d.state<>'accepted' OR l.state<>'accepted' OR NOT distribution_private.bilateral_fulfillment_live(l,'deposits') THEN RAISE EXCEPTION 'invalid deposit dispatch' USING ERRCODE='42501'; END IF;
     PERFORM distribution_private.require_product(l.producer_scope,l.product_id);
     UPDATE distribution_private.inventory i SET on_hand=i.on_hand-d.quantity,version=i.version+1
     WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.on_hand-i.reserved>=d.quantity;
     IF NOT FOUND THEN RAISE EXCEPTION 'insufficient stock' USING ERRCODE='22023'; END IF;
     d.state:='deposited'; d.handed_at:=clock_timestamp();
   ELSE
     -- Producer may reconcile goods already entrusted after withdrawal; no new consignments.
     IF s<>'producer' OR d.state<>'deposited' THEN RAISE EXCEPTION 'invalid deposit movement' USING ERRCODE='42501'; END IF;
     v_remaining:=d.quantity-d.sold-d.returned-d.lost;
     v_due:=d.sold*d.unit_price_minor-((d.sold*d.unit_price_minor*d.commission_bps+5000)/10000)-d.paid_minor;
     IF k='close' THEN
       IF v_remaining<>0 OR v_due<>0 OR d.discrepancy THEN RAISE EXCEPTION 'deposit reconciliation required' USING ERRCODE='22023'; END IF;
       d.state:='closed';
     ELSE
       v_reason:=btrim(p_command->>'reason');
       IF jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' OR length(v_reason) NOT BETWEEN 3 AND 240 THEN RAISE EXCEPTION 'reason required' USING ERRCODE='22023'; END IF;
       IF k='settle' THEN
         v_amount:=distribution_private.num(p_command->'amountMinor',1,10000000000000);
         IF v_amount>v_due THEN RAISE EXCEPTION 'settlement exceeds balance' USING ERRCODE='22023'; END IF;
         d.paid_minor:=d.paid_minor+v_amount;
       ELSIF k='count' THEN
         v_qty:=distribution_private.num(p_command->'quantity',0,1000000);
         d.last_count:=v_qty; d.discrepancy:=v_qty<>v_remaining;
       ELSE
         v_qty:=distribution_private.num(p_command->'quantity',1,100000);
         IF v_qty>v_remaining THEN RAISE EXCEPTION 'quantity exceeds entrusted stock' USING ERRCODE='22023'; END IF;
         IF k='sale' THEN d.sold:=d.sold+v_qty;
         ELSIF k='loss' THEN d.lost:=d.lost+v_qty;
         ELSIF k='return' THEN
           v_sellable:=distribution_private.num(p_command->'resellable',0,v_qty);
           IF v_sellable>0 THEN
             UPDATE distribution_private.inventory i SET on_hand=i.on_hand+v_sellable,version=i.version+1
             WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.on_hand+v_sellable<=1000000;
             IF NOT FOUND THEN RAISE EXCEPTION 'stock reconciliation required' USING ERRCODE='22023'; END IF;
           END IF;
           d.returned:=d.returned+v_qty; d.resellable:=d.resellable+v_sellable;
         END IF;
       END IF;
     END IF;
   END IF;
   UPDATE distribution_private.deposits x SET state=d.state,handed_at=d.handed_at,sold=d.sold,returned=d.returned,resellable=d.resellable,lost=d.lost,
    paid_minor=d.paid_minor,last_count=d.last_count,discrepancy=d.discrepancy,version=v_version+1 WHERE x.id=d.id RETURNING * INTO d;
 END IF;
 out_json:=distribution_private.deposit_json(d);
 INSERT INTO distribution_private.deposit_events(link_id,deposit_id,request_id,actor_id,action,command,result)
 VALUES(l.id,d.id,v_request,u,k,p_command,out_json);
 RETURN out_json;
END $$;

-- Narrow entry point for the selected producer's exact product only. The existing
-- inventory row and stock event journal remain shared with the individual module.
CREATE FUNCTION distribution_private.bilateral_stock_engine(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; u uuid:=auth.uid(); v_version integer; v_old integer; v_hand integer; v_threshold integer; v_reason text; inv distribution_private.inventory%ROWTYPE;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 PERFORM distribution_private.keys(p_command,ARRAY['kind','linkId','expectedVersion','onHand','threshold','reason']);
 IF distribution_private.id(p_command->'linkId')<>l.id OR distribution_private.trade_side(l,p_scope,u)<>'producer' THEN RAISE EXCEPTION 'stock unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 IF NOT FOUND OR NOT distribution_private.bilateral_fulfillment_live(l,'stock') THEN RAISE EXCEPTION 'stock unavailable' USING ERRCODE='42501'; END IF;
 v_hand:=distribution_private.num(p_command->'onHand',0,1000000); v_threshold:=distribution_private.num(p_command->'threshold',0,1000000);
 v_version:=distribution_private.num(p_command->'expectedVersion',0,2147483646); v_reason:=btrim(p_command->>'reason');
 IF jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' OR length(v_reason) NOT BETWEEN 3 AND 240 THEN RAISE EXCEPTION 'reason required' USING ERRCODE='22023'; END IF;
 SELECT i.version INTO v_old FROM distribution_private.inventory i WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id FOR UPDATE;
 IF coalesce(v_old,0)<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
 INSERT INTO distribution_private.inventory(scope_id,owner_id,product_id,on_hand,threshold,version) VALUES(l.producer_scope,l.producer_owner,l.product_id,v_hand,v_threshold,v_version+1)
 ON CONFLICT(scope_id,owner_id,product_id) DO UPDATE SET on_hand=excluded.on_hand,threshold=excluded.threshold,version=excluded.version RETURNING * INTO inv;
 INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation,reason) VALUES(l.producer_scope,l.producer_owner,l.product_id,'stock',v_reason);
 RETURN jsonb_build_object('onHand',inv.on_hand,'reserved',inv.reserved,'available',inv.on_hand-inv.reserved,'threshold',inv.threshold,'version',inv.version);
END $$;
CREATE FUNCTION distribution_private.bilateral_fulfillment_read(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; s text; v_orders boolean; v_deposits boolean; v_stock jsonb; orders jsonb; deposits jsonb;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 IF l.accepted_at IS NULL THEN RAISE EXCEPTION 'fulfillment unavailable' USING ERRCODE='42501'; END IF;
 s:=distribution_private.trade_side(l,p_scope,auth.uid());
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'fulfillment unavailable' USING ERRCODE='42501'; END IF;
 v_orders:=distribution_private.bilateral_fulfillment_live(l,'orders');
 v_deposits:=distribution_private.bilateral_fulfillment_live(l,'deposits');
 IF s='producer' AND (v_orders OR v_deposits) THEN
  SELECT jsonb_build_object('onHand',i.on_hand,'reserved',i.reserved,'available',i.on_hand-i.reserved,'threshold',i.threshold,'version',i.version) INTO v_stock
  FROM distribution_private.inventory i WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id;
 END IF;
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.created_at DESC,x.id),'[]') INTO orders FROM
 (SELECT o.id,o.created_at,distribution_private.trade_order_json(o) AS payload FROM distribution_private.trade_orders o WHERE o.link_id=l.id ORDER BY o.created_at DESC,o.id LIMIT 201) x;
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.created_at DESC,x.id),'[]') INTO deposits FROM
 (SELECT d.id,d.created_at,distribution_private.deposit_json(d) AS payload FROM distribution_private.deposits d WHERE d.link_id=l.id ORDER BY d.created_at DESC,d.id LIMIT 201) x;
 IF greatest(jsonb_array_length(orders),jsonb_array_length(deposits))>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('linkId',l.id::text,'side',s,'ownerId',auth.uid()::text,'scopeId',p_scope::text,'ordersEnabled',v_orders,'depositsEnabled',v_deposits,'stock',v_stock,'orders',orders,'deposits',deposits);
END $$;
CREATE FUNCTION distribution_private.bilateral_fulfillment_command(p_scope text,p_domain text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; k text;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 IF l.accepted_at IS NULL THEN RAISE EXCEPTION 'fulfillment unavailable' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 IF k IS NULL OR distribution_private.id(p_command->'linkId')<>l.id THEN RAISE EXCEPTION 'fulfillment unavailable' USING ERRCODE='42501'; END IF;
 IF p_domain='orders' AND k IN ('order-request','order-transition') THEN
  RETURN distribution_private.bilateral_order_engine(p_scope,p_command);
 ELSIF p_domain='deposits' AND k IN ('propose','accept','cancel','dispatch','sale','return','loss','count','settle','close') THEN
  RETURN distribution_private.bilateral_deposit_engine(p_scope,p_command);
 ELSIF p_domain='stock' AND k='set-stock' THEN
  RETURN distribution_private.bilateral_stock_engine(p_scope,p_command);
 ELSE RAISE EXCEPTION 'command not available' USING ERRCODE='0A000'; END IF;
END $$;
CREATE FUNCTION public.dalil_distribution_bilateral_fulfillment_read(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_fulfillment_read(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_bilateral_fulfillment_command(p_scope text,p_domain text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_fulfillment_command(p_scope,p_domain,p_command) $$;
REVOKE ALL ON FUNCTION
 distribution_private.bilateral_fulfillment_reset(),
 distribution_private.bilateral_fulfillment_live(distribution_private.trade_links,text),
 distribution_private.bilateral_fulfillment_admin_enable(text,uuid,uuid,text),
 distribution_private.bilateral_fulfillment_admin_stop(text),
 distribution_private.bilateral_fulfillment_admin_report(),
 distribution_private.bilateral_order_engine(text,jsonb),
 distribution_private.bilateral_deposit_engine(text,jsonb),
 distribution_private.bilateral_stock_engine(text,jsonb),
 distribution_private.bilateral_fulfillment_read(text),
 distribution_private.bilateral_fulfillment_command(text,text,jsonb),
 public.dalil_distribution_bilateral_fulfillment_read(text),
 public.dalil_distribution_bilateral_fulfillment_command(text,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.bilateral_fulfillment_read(text),distribution_private.bilateral_fulfillment_command(text,text,jsonb),public.dalil_distribution_bilateral_fulfillment_read(text),public.dalil_distribution_bilateral_fulfillment_command(text,text,jsonb) TO authenticated;
