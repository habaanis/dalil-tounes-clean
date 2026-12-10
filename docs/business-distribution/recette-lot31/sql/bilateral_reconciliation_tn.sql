-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision c1c7306cbf2a55383bce7eda2e60cbe92045ac58.
-- LOT 26C. Disposable Tunisia rehearsal only. No hosted migration.
-- Privileged, supervised recording of proven facts after TOTAL closure.
-- Never reopen a pair, create an order/deposit, send goods, or initiate payment.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regprocedure('distribution_private.bilateral_fulfillment_admin_report()') IS NULL THEN RAISE EXCEPTION 'closed-pair reconciliation fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot) THEN RAISE EXCEPTION 'expected empty pair at installation'; END IF;
END $guard$;

CREATE TABLE distribution_private.bilateral_reconciliation (
 request_id uuid PRIMARY KEY,
 link_id uuid NOT NULL REFERENCES distribution_private.trade_links(id),
 target_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('order-cancel','order-record-shipped','deposit-cancel','deposit-record-sale','deposit-return','deposit-loss','deposit-count','deposit-record-settlement','deposit-close')),
 producer_evidence text NOT NULL CHECK(length(producer_evidence) BETWEEN 8 AND 160),
 recipient_evidence text NOT NULL CHECK(length(recipient_evidence) BETWEEN 8 AND 160 AND recipient_evidence<>producer_evidence),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 240),
 operator_role text NOT NULL,
 operator_session_role text NOT NULL,
 command jsonb NOT NULL,
 before_state jsonb NOT NULL,
 after_state jsonb NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX bilateral_reconciliation_link_at ON distribution_private.bilateral_reconciliation(link_id,occurred_at,request_id);
ALTER TABLE distribution_private.bilateral_reconciliation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.bilateral_reconciliation FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION distribution_private.bilateral_reconciliation_append_only()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 RAISE EXCEPTION 'reconciliation journal is append only' USING ERRCODE='42501';
END $$;
CREATE TRIGGER bilateral_reconciliation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE
ON distribution_private.bilateral_reconciliation FOR EACH STATEMENT
EXECUTE FUNCTION distribution_private.bilateral_reconciliation_append_only();

CREATE FUNCTION distribution_private.bilateral_reconcile_closed(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; o distribution_private.trade_orders%ROWTYPE; d distribution_private.deposits%ROWTYPE;
 inv distribution_private.inventory%ROWTYPE; previous distribution_private.bilateral_reconciliation%ROWTYPE;
 k text; v_link uuid; v_target uuid; v_request uuid; v_version integer; v_stock_version integer; v_link_version integer;
 v_qty integer; v_sellable integer; v_remaining integer; v_due bigint; v_amount bigint; v_reserved bigint;
 v_proof1 text; v_proof2 text; v_reason text; v_before jsonb; v_after jsonb; v_before_stock jsonb; v_after_stock jsonb; v_keys text[];
BEGIN
 -- No API role is granted execute. This routine runs with the operator's own
 -- existing table privileges, never security definer and never as a party.
 IF current_user IN ('anon','authenticated','service_role','distribution_authenticator','authenticator') THEN RAISE EXCEPTION 'operator required' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 k:=p_command->>'kind';
 v_keys:=ARRAY['kind','linkId','linkVersion','targetId','expectedVersion','stockVersion','requestId','producerEvidence','recipientEvidence','reason'];
 IF k IN ('deposit-record-sale','deposit-loss','deposit-count') THEN v_keys:=v_keys||ARRAY['quantity'];
 ELSIF k='deposit-return' THEN v_keys:=v_keys||ARRAY['quantity','resellable'];
 ELSIF k='deposit-record-settlement' THEN v_keys:=v_keys||ARRAY['amountMinor'];
 ELSIF k IS NULL OR k NOT IN ('order-cancel','order-record-shipped','deposit-cancel','deposit-close') THEN RAISE EXCEPTION 'reconciliation operation not allowed' USING ERRCODE='0A000';
 END IF;
 PERFORM distribution_private.keys(p_command,v_keys);
 v_link:=distribution_private.id(p_command->'linkId');
 v_target:=distribution_private.id(p_command->'targetId');
 v_request:=distribution_private.id(p_command->'requestId');
 v_link_version:=distribution_private.num(p_command->'linkVersion',1,2147483647);
 v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
 v_stock_version:=distribution_private.num(p_command->'stockVersion',0,2147483647);
 v_proof1:=btrim(p_command->>'producerEvidence'); v_proof2:=btrim(p_command->>'recipientEvidence'); v_reason:=btrim(p_command->>'reason');
 IF jsonb_typeof(p_command->'producerEvidence') IS DISTINCT FROM 'string' OR jsonb_typeof(p_command->'recipientEvidence') IS DISTINCT FROM 'string' OR jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' OR v_proof1!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$' OR v_proof2!~'^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$' OR lower(v_proof1)=lower(v_proof2) OR length(v_reason) NOT BETWEEN 10 AND 240 THEN RAISE EXCEPTION 'two distinct evidence references and reason required' USING ERRCODE='22023'; END IF;
 -- Lock ordering matches the ordinary path: global gate, exact pair/link,
 -- producer ownership row, inventory, then target. No change of release state.
 PERFORM 1 FROM distribution_private.release_gate WHERE singleton AND NOT public_enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'release state unavailable' USING ERRCODE='42501'; END IF;
 SELECT t.* INTO l FROM distribution_private.bilateral_pilot bp JOIN distribution_private.trade_links t ON t.id=bp.link_id
 WHERE bp.singleton AND bp.link_id=v_link AND NOT bp.enabled AND NOT bp.orders_enabled AND NOT bp.deposits_enabled AND bp.opened_at IS NOT NULL AND t.state='revoked' AND t.accepted_at IS NOT NULL FOR UPDATE OF bp,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'fully closed accepted pair required' USING ERRCODE='42501'; END IF;
 SELECT * INTO previous FROM distribution_private.bilateral_reconciliation j WHERE j.request_id=v_request;
 IF FOUND THEN
  IF previous.command<>p_command OR previous.link_id<>v_link THEN RAISE EXCEPTION 'request id conflict' USING ERRCODE='22023'; END IF;
  RETURN previous.after_state;
 END IF;
 IF l.version<>v_link_version THEN RAISE EXCEPTION 'stale link version' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=l.producer_scope AND p.owner_id=l.producer_owner FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'producer ledger unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO inv FROM distribution_private.inventory i WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id FOR UPDATE;
 v_before_stock:=CASE WHEN FOUND THEN to_jsonb(inv) ELSE NULL END;
 IF coalesce(inv.version,0)<>v_stock_version THEN RAISE EXCEPTION 'stale inventory version' USING ERRCODE='40001'; END IF;
 -- The physical reservation must equal the outstanding confirmed order ledger.
 SELECT coalesce(sum(x.quantity),0) INTO v_reserved FROM distribution_private.trade_orders x JOIN distribution_private.trade_links t ON t.id=x.link_id WHERE t.producer_scope=l.producer_scope AND t.producer_owner=l.producer_owner AND t.product_id=l.product_id AND x.stage='confirmed';
 IF coalesce(inv.reserved,0)<>v_reserved THEN RAISE EXCEPTION 'reservation reconciliation required' USING ERRCODE='22023'; END IF;
 IF k IN ('order-cancel','order-record-shipped') THEN
  SELECT * INTO o FROM distribution_private.trade_orders x WHERE x.id=v_target AND x.link_id=l.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
  IF o.version<>v_version THEN RAISE EXCEPTION 'stale order version' USING ERRCODE='40001'; END IF;
  v_before:=to_jsonb(o);
  IF k='order-cancel' AND o.stage IN ('requested','confirmed') THEN
   IF o.stage='confirmed' THEN
    UPDATE distribution_private.inventory i SET reserved=i.reserved-o.quantity,version=i.version+1 WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.reserved>=o.quantity;
    IF NOT FOUND THEN RAISE EXCEPTION 'reservation missing' USING ERRCODE='22023'; END IF;
   END IF;
   o.stage:='cancelled';
  ELSIF k='order-record-shipped' AND o.stage='confirmed' THEN
   -- Only record an already physically completed shipment on verified evidence.
   UPDATE distribution_private.inventory i SET reserved=i.reserved-o.quantity,on_hand=i.on_hand-o.quantity,version=i.version+1 WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.reserved>=o.quantity;
   IF NOT FOUND THEN RAISE EXCEPTION 'reservation missing' USING ERRCODE='22023'; END IF;
   o.stage:='shipped';
  ELSE RAISE EXCEPTION 'invalid closed order transition' USING ERRCODE='42501'; END IF;
  UPDATE distribution_private.trade_orders x SET stage=o.stage,version=v_version+1 WHERE x.id=o.id RETURNING * INTO o;
  v_after:=to_jsonb(o);
 ELSE
  SELECT * INTO d FROM distribution_private.deposits x WHERE x.id=v_target AND x.link_id=l.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'deposit unavailable' USING ERRCODE='42501'; END IF;
  IF d.version<>v_version THEN RAISE EXCEPTION 'stale deposit version' USING ERRCODE='40001'; END IF;
  v_before:=to_jsonb(d);
  IF k='deposit-cancel' THEN
   IF d.state NOT IN ('proposed','accepted') THEN RAISE EXCEPTION 'goods already entrusted' USING ERRCODE='42501'; END IF;
   d.state:='cancelled';
  ELSE
   IF d.state<>'deposited' THEN RAISE EXCEPTION 'entrusted goods required' USING ERRCODE='42501'; END IF;
   v_remaining:=d.quantity-d.sold-d.returned-d.lost;
   v_due:=d.sold*d.unit_price_minor-((d.sold*d.unit_price_minor*d.commission_bps+5000)/10000)-d.paid_minor;
   IF k='deposit-close' THEN
    IF v_remaining<>0 OR v_due<>0 OR d.discrepancy OR d.last_count IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'physical count and balance must reconcile' USING ERRCODE='22023'; END IF;
    d.state:='closed';
   ELSIF k='deposit-record-settlement' THEN
    v_amount:=distribution_private.num(p_command->'amountMinor',1,10000000000000);
    IF v_amount>v_due THEN RAISE EXCEPTION 'settlement exceeds balance' USING ERRCODE='22023'; END IF;
    d.paid_minor:=d.paid_minor+v_amount;
   ELSIF k='deposit-count' THEN
    v_qty:=distribution_private.num(p_command->'quantity',0,1000000);
    d.last_count:=v_qty; d.discrepancy:=v_qty<>v_remaining;
   ELSE
    v_qty:=distribution_private.num(p_command->'quantity',1,100000);
    IF v_qty>v_remaining THEN RAISE EXCEPTION 'quantity exceeds entrusted stock' USING ERRCODE='22023'; END IF;
    IF k='deposit-record-sale' THEN d.sold:=d.sold+v_qty;
    ELSIF k='deposit-loss' THEN d.lost:=d.lost+v_qty;
    ELSIF k='deposit-return' THEN
     v_sellable:=distribution_private.num(p_command->'resellable',0,v_qty);
     IF v_sellable>0 THEN
      UPDATE distribution_private.inventory i SET on_hand=i.on_hand+v_sellable,version=i.version+1 WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id AND i.on_hand+v_sellable<=1000000;
      IF NOT FOUND THEN RAISE EXCEPTION 'stock reconciliation required' USING ERRCODE='22023'; END IF;
     END IF;
     d.returned:=d.returned+v_qty; d.resellable:=d.resellable+v_sellable;
    ELSE RAISE EXCEPTION 'invalid deposit operation' USING ERRCODE='22023'; END IF;
    -- New movement requires a new actual count before final closure.
    d.last_count:=NULL;
   END IF;
  END IF;
  UPDATE distribution_private.deposits x SET state=d.state,sold=d.sold,returned=d.returned,resellable=d.resellable,lost=d.lost,paid_minor=d.paid_minor,last_count=d.last_count,discrepancy=d.discrepancy,version=v_version+1 WHERE x.id=d.id RETURNING * INTO d;
  v_after:=to_jsonb(d);
 END IF;
 SELECT to_jsonb(i) INTO v_after_stock FROM distribution_private.inventory i WHERE i.scope_id=l.producer_scope AND i.owner_id=l.producer_owner AND i.product_id=l.product_id;
 v_before:=jsonb_build_object('record',v_before,'inventory',v_before_stock);
 v_after:=jsonb_build_object('record',v_after,'inventory',v_after_stock);
 -- Separate operator journal; never impersonate a participant in deposit_events.
 INSERT INTO distribution_private.bilateral_reconciliation(request_id,link_id,target_id,action,producer_evidence,recipient_evidence,reason,operator_role,operator_session_role,command,before_state,after_state)
 VALUES(v_request,l.id,v_target,k,v_proof1,v_proof2,v_reason,current_user::text,session_user::text,p_command,v_before,v_after);
 RETURN v_after;
END $$;
REVOKE ALL ON FUNCTION distribution_private.bilateral_reconciliation_append_only(),distribution_private.bilateral_reconcile_closed(jsonb) FROM PUBLIC,anon,authenticated,service_role;
