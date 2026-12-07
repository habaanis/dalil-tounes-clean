-- RECIPE ONLY. Planned billing allocations, never invoices or collected payments.
BEGIN;
CREATE TABLE dalil_billing_recipe_private.invoice_plans (
 scope_id text NOT NULL, draft_id uuid NOT NULL, plan_revision integer NOT NULL CHECK(plan_revision BETWEEN 1 AND 1000),
 operation_id uuid NOT NULL, order_id uuid NOT NULL REFERENCES dalil_billing_recipe_private.converted_orders(order_id) ON DELETE RESTRICT,
 net_minor bigint NOT NULL CHECK(net_minor BETWEEN 1 AND 9007199254740991),
 deposits_minor jsonb NOT NULL CHECK(jsonb_typeof(deposits_minor)='array' AND jsonb_array_length(deposits_minor)<=20),
 balance_minor bigint NOT NULL CHECK(balance_minor BETWEEN 0 AND net_minor),
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(scope_id,draft_id,plan_revision), UNIQUE(scope_id,draft_id,operation_id),
 FOREIGN KEY(scope_id,draft_id) REFERENCES dalil_billing_recipe_private.converted_orders(scope_id,draft_id) ON DELETE RESTRICT
);
ALTER TABLE dalil_billing_recipe_private.invoice_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dalil_billing_recipe_private.invoice_plans FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER billing_plan_immutable BEFORE UPDATE OR DELETE ON dalil_billing_recipe_private.invoice_plans FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.immutable_revision();
CREATE FUNCTION dalil_billing_recipe_private.invoice_plan_owner(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE did uuid; oid uuid; op uuid; expected numeric; net bigint; remaining bigint; val jsonb; amount numeric; deposits jsonb; ord jsonb; latest dalil_billing_recipe_private.invoice_plans%ROWTYPE; prior dalil_billing_recipe_private.invoice_plans%ROWTYPE;
BEGIN
 IF p_input IS NULL OR octet_length(p_input::text)>4096 THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 IF p_action='save' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','orderId','expectedPlanRevision','operationId','depositsMinor','confirmed']) OR p_input->'confirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_input->'expectedPlanRevision') IS DISTINCT FROM 'number' OR jsonb_typeof(p_input->'depositsMinor') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'confirmation and allocation required' USING ERRCODE='22023'; END IF;
  expected:=(p_input->>'expectedPlanRevision')::numeric;
  IF expected<>trunc(expected) OR expected NOT BETWEEN 0 AND 1000 THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
  oid:=dalil_billing_recipe_private.uuid_value(p_input->'orderId'); op:=dalil_billing_recipe_private.uuid_value(p_input->'operationId');
  deposits:=p_input->'depositsMinor';
  IF jsonb_array_length(deposits)>20 THEN RAISE EXCEPTION 'too many allocations' USING ERRCODE='22023'; END IF;
 ELSIF p_action='read' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId']) THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId');
 -- Reuse the same verified owner, live session, pilot and transaction scope lock.
 ord:=dalil_billing_recipe_private.order_owner(p_actor,p_session,p_scope,'read',jsonb_build_object('draftId',did));
 IF ord IS NULL OR ord->>'orderId' IS NULL THEN RAISE EXCEPTION 'confirmed order required' USING ERRCODE='23505'; END IF;
 net:=(ord->>'netMinor')::bigint;
 IF net NOT BETWEEN 1 AND 9007199254740991 THEN RAISE EXCEPTION 'positive amount required' USING ERRCODE='22023'; END IF;
 SELECT * INTO latest FROM dalil_billing_recipe_private.invoice_plans ip WHERE ip.scope_id=p_scope AND ip.draft_id=did ORDER BY ip.plan_revision DESC LIMIT 1;
 IF p_action='read' AND latest.plan_revision IS NULL THEN RETURN NULL; END IF;
 IF p_action='save' THEN
  IF oid::text IS DISTINCT FROM ord->>'orderId' THEN RAISE EXCEPTION 'wrong order' USING ERRCODE='23505'; END IF;
  remaining:=net;
  FOR val IN SELECT value FROM jsonb_array_elements(deposits) LOOP
   IF jsonb_typeof(val) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'integer minor units required' USING ERRCODE='22023'; END IF;
   amount:=(val#>>'{}')::numeric;
   IF amount<>trunc(amount) OR amount NOT BETWEEN 1 AND remaining THEN RAISE EXCEPTION 'invalid allocation' USING ERRCODE='22023'; END IF;
   remaining:=remaining-amount::bigint;
  END LOOP;
  SELECT * INTO prior FROM dalil_billing_recipe_private.invoice_plans ip WHERE ip.scope_id=p_scope AND ip.draft_id=did AND ip.operation_id=op;
  IF prior.plan_revision IS NOT NULL THEN
   IF prior.plan_revision IS DISTINCT FROM latest.plan_revision OR prior.plan_revision<>expected+1 OR prior.deposits_minor IS DISTINCT FROM deposits OR prior.order_id<>oid OR prior.created_by<>p_actor THEN RAISE EXCEPTION 'operation conflict' USING ERRCODE='23505'; END IF;
  ELSE
   IF COALESCE(latest.plan_revision,0)<>expected OR expected>=1000 THEN RAISE EXCEPTION 'plan revision conflict' USING ERRCODE='23505'; END IF;
   INSERT INTO dalil_billing_recipe_private.invoice_plans(scope_id,draft_id,plan_revision,operation_id,order_id,net_minor,deposits_minor,balance_minor,created_by)
   VALUES(p_scope,did,expected+1,op,oid,net,deposits,remaining,p_actor) RETURNING * INTO latest;
  END IF;
 END IF;
 IF latest.order_id::text IS DISTINCT FROM ord->>'orderId' OR latest.net_minor<>net OR latest.created_by<>p_actor THEN RAISE EXCEPTION 'plan conflict' USING ERRCODE='23505'; END IF;
 RETURN jsonb_build_object('orderId',ord->'orderId','quoteId',did,'quoteRevision',ord->'quoteRevision','planRevision',latest.plan_revision,'operationId',latest.operation_id,'ownerId',p_actor,'profileId',p_scope,'brand',ord->'brand','currency',ord->'currency','contactId',ord->'contactId','netMinor',net,'depositsMinor',latest.deposits_minor,'allocatedMinor',net-latest.balance_minor,'balanceMinor',latest.balance_minor,'status','draft_plan','environment','simulation','taxStatus','unverified','taxMinor',NULL,'totalMinor',NULL,'paymentStatus','not_recorded','officialNumber',NULL,'canIssue',false,'canTransmit',false);
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.invoice_plan_owner(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.invoice_plan_owner(uuid,uuid,text,text,jsonb) TO service_role;
CREATE FUNCTION public.dalil_billing_invoice_plan_recipe(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$ SELECT dalil_billing_recipe_private.invoice_plan_owner(p_actor,p_session,p_scope,p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_invoice_plan_recipe(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_invoice_plan_recipe(uuid,uuid,text,text,jsonb) TO service_role;
COMMIT;
