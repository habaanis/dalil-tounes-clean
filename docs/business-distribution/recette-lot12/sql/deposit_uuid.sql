-- FIXTURE ONLY. Never apply on hosted Supabase or move into production migrations.
BEGIN;
DO $$ BEGIN IF current_database()<>'distribution_auth_test_uuid' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
CREATE TABLE distribution_private.deposits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 link_id uuid NOT NULL REFERENCES distribution_private.trade_links(id),
 product_title text NOT NULL,
 lot_ref text NOT NULL CHECK(length(lot_ref) BETWEEN 1 AND 80),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor BETWEEN 1 AND 100000*100),
 commission_bps integer NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000),
 currency text NOT NULL CHECK(currency='EUR'),
 state text NOT NULL DEFAULT 'proposed' CHECK(state IN ('proposed','accepted','deposited','cancelled','closed')),
 sold integer NOT NULL DEFAULT 0 CHECK(sold>=0),
 returned integer NOT NULL DEFAULT 0 CHECK(returned>=0),
 resellable integer NOT NULL DEFAULT 0 CHECK(resellable BETWEEN 0 AND returned),
 lost integer NOT NULL DEFAULT 0 CHECK(lost>=0),
 paid_minor bigint NOT NULL DEFAULT 0 CHECK(paid_minor>=0),
 discrepancy boolean NOT NULL DEFAULT false,
 last_count integer CHECK(last_count BETWEEN 0 AND 1000000),
 handed_at timestamptz,
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(sold+returned+lost<=quantity),
 CHECK(paid_minor<=sold*unit_price_minor-((sold*unit_price_minor*commission_bps+5000)/10000)),
 CHECK((state IN ('deposited','closed'))=(handed_at IS NOT NULL)),
 CHECK(state IN ('deposited','closed') OR (sold=0 AND returned=0 AND lost=0 AND paid_minor=0 AND NOT discrepancy AND last_count IS NULL)),
 CHECK(state<>'closed' OR (sold+returned+lost=quantity AND NOT discrepancy AND paid_minor=sold*unit_price_minor-((sold*unit_price_minor*commission_bps+5000)/10000))),
 UNIQUE(id,link_id)
);
CREATE INDEX deposits_link_created ON distribution_private.deposits(link_id,created_at,id);
CREATE TABLE distribution_private.deposit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 link_id uuid NOT NULL,
 deposit_id uuid NOT NULL,
 request_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('propose','accept','cancel','dispatch','sale','return','loss','count','settle','close')),
 command jsonb NOT NULL,
 result jsonb NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(deposit_id,link_id) REFERENCES distribution_private.deposits(id,link_id),
 UNIQUE(link_id,request_id)
);
CREATE INDEX deposit_events_history ON distribution_private.deposit_events(deposit_id,occurred_at,id);
ALTER TABLE distribution_private.deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.deposit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.deposits,distribution_private.deposit_events FROM PUBLIC,anon,authenticated;
CREATE FUNCTION distribution_private.deposit_json(d distribution_private.deposits)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
 'id',d.id::text,'linkId',d.link_id::text,'productTitle',d.product_title,'lotRef',d.lot_ref,
 'quantity',d.quantity,'unitPriceMinor',d.unit_price_minor,'commissionBps',d.commission_bps,'currency',d.currency,
 'state',d.state,'sold',d.sold,'returned',d.returned,'resellable',d.resellable,'lost',d.lost,
 'remaining',CASE WHEN d.state IN ('deposited','closed') THEN d.quantity-d.sold-d.returned-d.lost ELSE 0 END,
 'grossMinor',d.sold*d.unit_price_minor,
 'commissionMinor',(d.sold*d.unit_price_minor*d.commission_bps+5000)/10000,
 'paidMinor',d.paid_minor,
 'dueMinor',d.sold*d.unit_price_minor-((d.sold*d.unit_price_minor*d.commission_bps+5000)/10000)-d.paid_minor,
 'lastCount',d.last_count,'discrepancy',d.discrepancy,'version',d.version)
$$;
CREATE FUNCTION distribution_private.deposit_read(p_scope uuid,p_link uuid,p_deposit uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; d distribution_private.deposits%ROWTYPE; s text; records jsonb; n bigint;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=p_link FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 s:=distribution_private.trade_side(l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 -- Historical records are participant-only, even after consent withdrawal. No new terms exposed.
 IF p_deposit IS NULL THEN
   SELECT count(*) INTO n FROM distribution_private.deposits x WHERE x.link_id=l.id;
   SELECT coalesce(jsonb_agg(y.payload ORDER BY y.created_at DESC,y.id),'[]'::jsonb) INTO records FROM
    (SELECT x.id,x.created_at,distribution_private.deposit_json(x) AS payload FROM distribution_private.deposits x WHERE x.link_id=l.id ORDER BY x.created_at DESC,x.id LIMIT 200) y;
   RETURN jsonb_build_object('side',s,'deposits',records,'truncated',n>200);
 END IF;
 SELECT * INTO d FROM distribution_private.deposits x WHERE x.link_id=l.id AND x.id=p_deposit;
 IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO n FROM distribution_private.deposit_events e WHERE e.deposit_id=d.id;
 SELECT coalesce(jsonb_agg(y.payload ORDER BY y.occurred_at DESC,y.id),'[]'::jsonb) INTO records FROM
 (SELECT e.id,e.occurred_at,jsonb_build_object('action',e.action,'at',e.occurred_at,'result',e.result)
  || CASE WHEN s='producer' AND e.command?'reason' THEN jsonb_build_object('reason',e.command->>'reason') ELSE '{}'::jsonb END AS payload
 FROM distribution_private.deposit_events e WHERE e.deposit_id=d.id ORDER BY e.occurred_at DESC,e.id LIMIT 100) y;
 RETURN jsonb_build_object('side',s,'deposit',distribution_private.deposit_json(d),'events',records,'truncated',n>100);
END $$;
CREATE FUNCTION distribution_private.deposit_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; l distribution_private.trade_links%ROWTYPE; d distribution_private.deposits%ROWTYPE; e distribution_private.deposit_events%ROWTYPE;
 s text; k text; v_link uuid; v_request uuid; v_deposit uuid; v_version integer; v_qty integer; v_sellable integer; v_price bigint; v_bps integer; v_amount bigint; v_due bigint; v_remaining integer; v_title text; v_lot text; v_reason text; out_json jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 v_link:=distribution_private.id(p_command->'linkId');
 v_request:=distribution_private.id(p_command->'requestId');
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=v_link;
 IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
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
   IF s<>'producer' OR l.state<>'accepted' OR NOT distribution_private.trade_live(l) THEN RAISE EXCEPTION 'deposit consent required' USING ERRCODE='42501'; END IF;
   v_version:=distribution_private.num(p_command->'linkVersion',1,2147483647);
   IF l.version<>v_version THEN RAISE EXCEPTION 'stale link version' USING ERRCODE='40001'; END IF;
   v_qty:=distribution_private.num(p_command->'quantity',1,100000);
   v_price:=distribution_private.num(p_command->'unitPriceMinor',1,100000*100);
   v_bps:=distribution_private.num(p_command->'commissionBps',0,10000);
   v_lot:=btrim(p_command->>'lotRef');
   IF jsonb_typeof(p_command->'lotRef') IS DISTINCT FROM 'string' OR length(v_lot) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'lot reference required' USING ERRCODE='22023'; END IF;
   PERFORM distribution_private.require_product(l.producer_scope,l.product_id);
   SELECT b.title INTO v_title FROM public.sample_boutique_products b WHERE b.id=l.product_id AND b.profile_id=l.producer_scope;
   IF NOT FOUND THEN RAISE EXCEPTION 'product unavailable' USING ERRCODE='42501'; END IF;
   INSERT INTO distribution_private.deposits(link_id,product_title,lot_ref,quantity,unit_price_minor,commission_bps,currency)
   VALUES(l.id,v_title,v_lot,v_qty,v_price,v_bps,'EUR') RETURNING * INTO d;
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
     IF s<>'recipient' OR d.state<>'proposed' OR l.state<>'accepted' OR NOT distribution_private.trade_live(l) THEN RAISE EXCEPTION 'invalid deposit consent' USING ERRCODE='42501'; END IF;
     d.state:='accepted';
   ELSIF k='cancel' THEN
     IF d.state NOT IN ('proposed','accepted') THEN RAISE EXCEPTION 'deposit already handed over' USING ERRCODE='42501'; END IF;
     d.state:='cancelled';
   ELSIF k='dispatch' THEN
     IF s<>'producer' OR d.state<>'accepted' OR l.state<>'accepted' OR NOT distribution_private.trade_live(l) THEN RAISE EXCEPTION 'invalid deposit dispatch' USING ERRCODE='42501'; END IF;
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
CREATE FUNCTION public.sample_distribution_deposit_read(p_scope uuid,p_link uuid,p_deposit uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.deposit_read(p_scope,p_link,p_deposit) $$;
CREATE FUNCTION public.sample_distribution_deposit_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.deposit_command(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION distribution_private.deposit_json(distribution_private.deposits),distribution_private.deposit_read(uuid,uuid,uuid),distribution_private.deposit_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sample_distribution_deposit_read(uuid,uuid,uuid),public.sample_distribution_deposit_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.deposit_read(uuid,uuid,uuid),distribution_private.deposit_command(uuid,jsonb),public.sample_distribution_deposit_read(uuid,uuid,uuid),public.sample_distribution_deposit_command(uuid,jsonb) TO authenticated;
COMMIT;
