-- RECETTE ONLY. Extend the existing accepted quote registry, not the catalogue orders.
-- No customer message, product fabrication, stock operation, payment or fiscal issue.
BEGIN;
CREATE TABLE dalil_billing_recipe_private.converted_orders (
 scope_id text NOT NULL, draft_id uuid NOT NULL, revision integer NOT NULL,
 order_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 accepted_share_id uuid NOT NULL UNIQUE REFERENCES dalil_billing_recipe_private.shares(id) ON DELETE RESTRICT,
 confirmed_by uuid NOT NULL, confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(scope_id,draft_id),
 FOREIGN KEY(scope_id,draft_id,revision) REFERENCES dalil_billing_recipe_private.revisions(scope_id,draft_id,revision) ON DELETE RESTRICT
);
ALTER TABLE dalil_billing_recipe_private.converted_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dalil_billing_recipe_private.converted_orders FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER billing_order_immutable BEFORE UPDATE OR DELETE ON dalil_billing_recipe_private.converted_orders FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.immutable_revision();
CREATE FUNCTION dalil_billing_recipe_private.order_owner(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE did uuid; snap jsonb; rev integer; expected numeric; accepted_share dalil_billing_recipe_private.shares%ROWTYPE; order_row dalil_billing_recipe_private.converted_orders%ROWTYPE;
BEGIN
 IF p_input IS NULL OR octet_length(p_input::text)>4096 THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 IF p_action='convert' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','expectedRevision','confirmed']) OR jsonb_typeof(p_input->'expectedRevision') IS DISTINCT FROM 'number' OR p_input->'confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'confirmation required' USING ERRCODE='22023'; END IF;
  expected:=(p_input->>'expectedRevision')::numeric;
  IF expected<>trunc(expected) OR expected NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
 ELSIF p_action='read' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId']) THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId');
 -- Reuse the existing session/owner/pilot checks and transaction-wide scope lock.
 snap:=dalil_billing_recipe_private.dispatch(p_actor,p_session,p_scope,'read',jsonb_build_object('draftId',did));
 rev:=(snap->>'revision')::int;
 IF p_action='convert' AND expected IS DISTINCT FROM rev::numeric THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='23505'; END IF;
 SELECT * INTO order_row FROM dalil_billing_recipe_private.converted_orders o WHERE o.scope_id=p_scope AND o.draft_id=did;
 IF NOT FOUND AND p_action='read' THEN RETURN NULL; END IF;
 SELECT * INTO accepted_share FROM dalil_billing_recipe_private.shares s WHERE s.scope_id=p_scope AND s.draft_id=did AND s.revision=rev AND s.status='accepted' AND s.response_at IS NOT NULL AND s.response_at<=s.expires_at FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'accepted revision required' USING ERRCODE='23505'; END IF;
 IF order_row.order_id IS NULL THEN
  -- A unique immutable association is the command record. The accepted revision
  -- remains the sole source of all lines, amounts and contact/request references.
  INSERT INTO dalil_billing_recipe_private.converted_orders(scope_id,draft_id,revision,accepted_share_id,confirmed_by)
  VALUES(p_scope,did,rev,accepted_share.id,p_actor) RETURNING * INTO order_row;
 ELSIF order_row.revision<>rev OR order_row.accepted_share_id<>accepted_share.id OR order_row.confirmed_by<>p_actor THEN
  RAISE EXCEPTION 'order conflict' USING ERRCODE='23505';
 END IF;
 RETURN jsonb_build_object('orderId',order_row.order_id,'quoteId',did,'quoteRevision',rev,'ownerId',p_actor,'profileId',p_scope,'brand',snap->'brand','currency',snap->'currency','contactId',snap->'contactId','sourceRequestId',snap->'sourceRequestId','netMinor',snap->'amounts'->'netMinor','acceptedAt',floor(extract(epoch from accepted_share.response_at)*1000),'confirmedAt',floor(extract(epoch from order_row.confirmed_at)*1000),'status','confirmed_in_recipe','environment','simulation','boutiqueOrderId',NULL,'officialNumber',NULL,'paymentStatus','not_requested','canIssue',false,'canTransmit',false);
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.order_owner(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.order_owner(uuid,uuid,text,text,jsonb) TO service_role;
CREATE FUNCTION public.dalil_billing_order_recipe(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$ SELECT dalil_billing_recipe_private.order_owner(p_actor,p_session,p_scope,p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_order_recipe(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_order_recipe(uuid,uuid,text,text,jsonb) TO service_role;
COMMIT;
