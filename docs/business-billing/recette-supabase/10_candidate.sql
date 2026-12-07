-- RECETTE ONLY. Candidate, not a migration. No real activation, no fiscal issue.
-- Brand: tn. Execute only on a disposable fixture database.
BEGIN;
CREATE SCHEMA dalil_billing_recipe_private;
REVOKE ALL ON SCHEMA dalil_billing_recipe_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE dalil_billing_recipe_private.pilots (
 scope_id text PRIMARY KEY REFERENCES public.entreprise(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE dalil_billing_recipe_private.drafts (
 scope_id text NOT NULL REFERENCES dalil_billing_recipe_private.pilots(scope_id),
 owner_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 contact_id uuid NOT NULL, source_request_id uuid, revision integer NOT NULL CHECK (revision BETWEEN 1 AND 1000),
 fields jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(scope_id,id), UNIQUE(scope_id,source_request_id)
);
CREATE INDEX ON dalil_billing_recipe_private.drafts(scope_id,owner_id,contact_id,id);
CREATE TABLE dalil_billing_recipe_private.revisions (
 scope_id text NOT NULL, draft_id uuid NOT NULL, revision integer NOT NULL, snapshot jsonb NOT NULL,
 PRIMARY KEY(scope_id,draft_id,revision), FOREIGN KEY(scope_id,draft_id) REFERENCES dalil_billing_recipe_private.drafts(scope_id,id)
);
CREATE TABLE dalil_billing_recipe_private.operations (
 scope_id text NOT NULL, owner_id uuid NOT NULL, operation_id uuid NOT NULL, action text NOT NULL CHECK(action IN ('create','edit')),
 input jsonb NOT NULL, draft_id uuid NOT NULL, revision integer NOT NULL,
 PRIMARY KEY(scope_id,owner_id,operation_id), FOREIGN KEY(scope_id,draft_id,revision) REFERENCES dalil_billing_recipe_private.revisions(scope_id,draft_id,revision)
);
ALTER TABLE dalil_billing_recipe_private.pilots ENABLE ROW LEVEL SECURITY;
ALTER TABLE dalil_billing_recipe_private.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dalil_billing_recipe_private.revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dalil_billing_recipe_private.operations ENABLE ROW LEVEL SECURITY;
-- No direct API access or write privileges; all operations via the narrow server RPC.
REVOKE ALL ON ALL TABLES IN SCHEMA dalil_billing_recipe_private FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION dalil_billing_recipe_private.immutable_revision() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN RAISE EXCEPTION 'immutable revision' USING ERRCODE='42501'; END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.immutable_revision() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON dalil_billing_recipe_private.revisions FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.immutable_revision();
CREATE FUNCTION dalil_billing_recipe_private.exact_keys(v jsonb, required text[]) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
 SELECT CASE WHEN jsonb_typeof(v)='object' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(v) k) IS NOT DISTINCT FROM (SELECT array_agg(k ORDER BY k) FROM unnest(required) k) ELSE false END;
$$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.exact_keys(jsonb,text[]) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION dalil_billing_recipe_private.uuid_value(v jsonb) RETURNS uuid LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
BEGIN
 IF jsonb_typeof(v) IS DISTINCT FROM 'string' OR (v#>>'{}') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN RAISE EXCEPTION 'invalid identifier' USING ERRCODE='22023'; END IF;
 RETURN (v#>>'{}')::uuid;
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.uuid_value(jsonb) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION dalil_billing_recipe_private.normalize(v jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE ln jsonb; lines jsonb:='[]'; amounts jsonb:='[]'; description text; q text; p text; dis text; qn numeric; pn numeric; gross numeric; subtotal numeric:=0; reduction numeric; expires numeric; max_safe constant numeric:=9007199254740991;
BEGIN
 IF NOT dalil_billing_recipe_private.exact_keys(v,ARRAY['title','expiresAt','lines','discountPercent']) OR jsonb_typeof(v->'title') IS DISTINCT FROM 'string' OR length(btrim(v->>'title')) NOT BETWEEN 1 AND 180 OR (v->>'title') ~ '[[:cntrl:]]' OR jsonb_typeof(v->'expiresAt') IS DISTINCT FROM 'number' OR jsonb_typeof(v->'lines') IS DISTINCT FROM 'array' OR jsonb_typeof(v->'discountPercent') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'invalid fields' USING ERRCODE='22023'; END IF;
 expires:=(v->>'expiresAt')::numeric;
 IF expires<>trunc(expires) OR expires>max_safe OR expires<=extract(epoch from clock_timestamp())*1000 OR expires>extract(epoch from clock_timestamp()+interval '366 days')*1000 THEN RAISE EXCEPTION 'invalid expiry' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(v->'lines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid lines' USING ERRCODE='22023'; END IF;
 dis:=v->>'discountPercent';
 IF length(dis)>24 OR dis !~ '^[0-9]+(\.[0-9]{1,2})?$' OR dis::numeric>100 THEN RAISE EXCEPTION 'invalid discount' USING ERRCODE='22023'; END IF;
 FOR ln IN SELECT value FROM jsonb_array_elements(v->'lines') LOOP
  IF NOT dalil_billing_recipe_private.exact_keys(ln,ARRAY['description','quantity','unitPrice']) OR jsonb_typeof(ln->'description') IS DISTINCT FROM 'string' OR jsonb_typeof(ln->'quantity') IS DISTINCT FROM 'string' OR jsonb_typeof(ln->'unitPrice') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'invalid line' USING ERRCODE='22023'; END IF;
  description:=btrim(ln->>'description'); q:=ln->>'quantity'; p:=ln->>'unitPrice';
  IF length(description) NOT BETWEEN 1 AND 180 OR description~'[[:cntrl:]]' OR length(q)>24 OR length(p)>24 OR q !~ '^[0-9]+(\.[0-9]{1,3})?$' OR p !~ '^[0-9]+(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'invalid line amount' USING ERRCODE='22023'; END IF;
  qn:=q::numeric; pn:=p::numeric*1000; gross:=round(qn*pn);
  IF qn<=0 OR pn>max_safe OR gross>max_safe THEN RAISE EXCEPTION 'invalid line amount' USING ERRCODE='22023'; END IF;
  subtotal:=subtotal+gross; IF subtotal>max_safe THEN RAISE EXCEPTION 'amount too large' USING ERRCODE='22023'; END IF;
  lines:=lines||jsonb_build_array(jsonb_build_object('description',description,'quantity',q,'unitPrice',p));
  amounts:=amounts||jsonb_build_array(jsonb_build_object('description',description,'quantity',q,'unitPriceMinor',pn,'grossMinor',gross));
 END LOOP;
 reduction:=round(subtotal*dis::numeric/100);
 RETURN jsonb_build_object('title',btrim(v->>'title'),'expiresAt',expires,'lines',lines,'discountPercent',dis,'amounts',jsonb_build_object('lines',amounts,'subtotalMinor',subtotal,'discountMinor',reduction,'netMinor',subtotal-reduction));
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.normalize(jsonb) FROM PUBLIC, anon, authenticated, service_role;
-- This is intentionally a private SECURITY DEFINER: the server needs a narrow,
-- atomic access path to auth.sessions and source rows, not broad table grants.
-- Only a verified server is allowed to supply actor/session, never the browser.
CREATE FUNCTION dalil_billing_recipe_private.dispatch(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE d dalil_billing_recipe_private.drafts%ROWTYPE; o dalil_billing_recipe_private.operations%ROWTYPE; op uuid; cid uuid; rid uuid; did uuid; rev integer; expected numeric; normalized jsonb; result jsonb; seed record;
BEGIN
 IF p_actor IS NULL OR p_session IS NULL OR p_scope IS NULL OR p_input IS NULL OR octet_length(p_input::text)>32768 THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 -- Revalidate the actual session and ownership at the transaction boundary.
 PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND u.is_anonymous IS FALSE FOR SHARE OF s,u;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.professional_profile_access a WHERE a.user_id=p_actor AND a.entreprise_id=p_scope FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 -- Explicit billing pilot grant, separate from Contacts. Serialize writes per scope.
 PERFORM 1 FROM dalil_billing_recipe_private.pilots b WHERE b.scope_id=p_scope AND b.enabled FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.dalil_business_connect_pilots b WHERE b.scope_id=p_scope AND b.enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 IF p_action='sources' THEN
  IF p_input<>'{}'::jsonb THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('currency','TND','contacts',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (SELECT id,coalesce(nullif(btrim(name),''),company) AS label,company FROM public.dalil_business_connect_contacts WHERE scope_id=p_scope ORDER BY id LIMIT 100) x),'requests',(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (SELECT id,product_title AS title,quantity::text AS quantity,currency FROM public.dalil_boutique_customer_orders WHERE entreprise_id=p_scope AND kind='quote' AND status IN ('received','in_progress') AND currency='TND' AND archived_at IS NULL AND merchant_removed_at IS NULL AND deleted_at IS NULL ORDER BY id LIMIT 100) x),'complete',false);
 ELSIF p_action='create' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['selection','fields','operationId']) OR NOT dalil_billing_recipe_private.exact_keys(p_input->'selection',ARRAY['contactId','requestId','confirmed']) OR (p_input->'selection'->'confirmed') IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
  cid:=dalil_billing_recipe_private.uuid_value(p_input->'selection'->'contactId');
  IF p_input->'selection'->'requestId'<>'null'::jsonb THEN rid:=dalil_billing_recipe_private.uuid_value(p_input->'selection'->'requestId'); END IF;
 ELSIF p_action='edit' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','expectedRevision','fields','operationId']) OR jsonb_typeof(p_input->'expectedRevision') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
  did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId'); expected:=(p_input->>'expectedRevision')::numeric;
  IF expected<>trunc(expected) OR expected NOT BETWEEN 1 AND 999 THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
 ELSIF p_action IN ('read','history') THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId']) THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
  did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId');
  SELECT * INTO d FROM dalil_billing_recipe_private.drafts WHERE scope_id=p_scope AND owner_id=p_actor AND id=did;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
  IF p_action='read' THEN SELECT snapshot INTO result FROM dalil_billing_recipe_private.revisions WHERE scope_id=p_scope AND draft_id=did AND revision=d.revision;
  ELSE SELECT coalesce(jsonb_agg(snapshot ORDER BY revision),'[]'::jsonb) INTO result FROM dalil_billing_recipe_private.revisions WHERE scope_id=p_scope AND draft_id=did; END IF;
  RETURN result;
 ELSIF p_action='list' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['contactId']) THEN RAISE EXCEPTION 'invalid input' USING ERRCODE='22023'; END IF;
  cid:=dalil_billing_recipe_private.uuid_value(p_input->'contactId');
  RETURN (SELECT coalesce(jsonb_agg(x.snapshot ORDER BY x.updated_at DESC,x.id),'[]'::jsonb) FROM (SELECT r.snapshot,qrow.updated_at,qrow.id FROM dalil_billing_recipe_private.drafts qrow JOIN dalil_billing_recipe_private.revisions r ON r.scope_id=qrow.scope_id AND r.draft_id=qrow.id AND r.revision=qrow.revision WHERE qrow.scope_id=p_scope AND qrow.owner_id=p_actor AND qrow.contact_id=cid ORDER BY qrow.updated_at DESC,qrow.id LIMIT 100) x);
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 op:=dalil_billing_recipe_private.uuid_value(p_input->'operationId');
 SELECT * INTO o FROM dalil_billing_recipe_private.operations WHERE scope_id=p_scope AND owner_id=p_actor AND operation_id=op;
 IF FOUND THEN
  IF o.action<>p_action OR o.input<>p_input THEN RAISE EXCEPTION 'operation conflict' USING ERRCODE='23505'; END IF;
  RETURN (SELECT snapshot FROM dalil_billing_recipe_private.revisions WHERE scope_id=p_scope AND draft_id=o.draft_id AND revision=o.revision);
 END IF;
 normalized:=dalil_billing_recipe_private.normalize(p_input->'fields');
 IF p_action='edit' THEN
  SELECT * INTO d FROM dalil_billing_recipe_private.drafts WHERE scope_id=p_scope AND owner_id=p_actor AND id=did FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
  IF d.revision<>expected THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='23505'; END IF;
  cid:=d.contact_id; rid:=d.source_request_id;
 END IF;
 PERFORM 1 FROM public.dalil_business_connect_contacts c WHERE c.id=cid AND c.scope_id=p_scope FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'source unavailable' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
  IF rid IS NOT NULL THEN
   SELECT product_title,quantity INTO seed FROM public.dalil_boutique_customer_orders WHERE id=rid AND entreprise_id=p_scope AND kind='quote' AND status IN ('received','in_progress') AND currency='TND' AND archived_at IS NULL AND merchant_removed_at IS NULL AND deleted_at IS NULL FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'source unavailable' USING ERRCODE='22023'; END IF;
   IF normalized->>'title' IS DISTINCT FROM btrim(seed.product_title) OR (normalized->'lines'->0->>'quantity')::numeric IS DISTINCT FROM seed.quantity::numeric THEN RAISE EXCEPTION 'source mismatch' USING ERRCODE='22023'; END IF;
  END IF;
  INSERT INTO dalil_billing_recipe_private.drafts(scope_id,owner_id,contact_id,source_request_id,revision,fields) VALUES(p_scope,p_actor,cid,rid,1,normalized) RETURNING * INTO d;
 ELSE
  UPDATE dalil_billing_recipe_private.drafts SET fields=normalized,revision=revision+1,updated_at=clock_timestamp() WHERE scope_id=p_scope AND owner_id=p_actor AND id=did AND revision=expected RETURNING * INTO d;
  IF NOT FOUND THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='23505'; END IF;
 END IF;
 result:=d.fields||jsonb_build_object('id',d.id,'ownerId',d.owner_id,'profileId',d.scope_id,'contactId',d.contact_id,'sourceRequestId',d.source_request_id,'revision',d.revision,'brand','tn','currency','TND','status','draft','createdAt',floor(extract(epoch from d.created_at)*1000),'updatedAt',floor(extract(epoch from d.updated_at)*1000),'environment','simulation','canIssue',false,'canTransmit',false);
 INSERT INTO dalil_billing_recipe_private.revisions VALUES(p_scope,d.id,d.revision,result);
 INSERT INTO dalil_billing_recipe_private.operations VALUES(p_scope,p_actor,op,p_action,p_input,d.id,d.revision);
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.dispatch(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA dalil_billing_recipe_private TO service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.dispatch(uuid,uuid,text,text,jsonb) TO service_role;
-- Narrow invoker wrapper for server-only PostgREST RPC. No authenticated/anon grant.
CREATE FUNCTION public.dalil_billing_draft_recipe(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$ SELECT dalil_billing_recipe_private.dispatch(p_actor,p_session,p_scope,p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_draft_recipe(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_draft_recipe(uuid,uuid,text,text,jsonb) TO service_role;
-- No pilot inserted and no migration applied. Deliberately only draft status.
COMMIT;
