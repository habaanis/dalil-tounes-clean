-- RECETTE ONLY. Extension of the tested draft registry; never apply to a hosted database.
BEGIN;
CREATE TABLE dalil_billing_recipe_private.shares (
 scope_id text NOT NULL, draft_id uuid NOT NULL, revision integer NOT NULL,
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token_hash bytea UNIQUE NOT NULL CHECK(octet_length(token_hash)=32),
 proof_hash bytea NOT NULL CHECK(octet_length(proof_hash)=32),
 status text NOT NULL DEFAULT 'prepared' CHECK(status IN ('prepared','shared','accepted','refused','revoked')),
 expires_at timestamptz NOT NULL, prepared_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 shared_at timestamptz, response_at timestamptz, revoked_at timestamptz,
 FOREIGN KEY(scope_id,draft_id,revision) REFERENCES dalil_billing_recipe_private.revisions(scope_id,draft_id,revision),
 CHECK((status IN ('accepted','refused')) = (response_at IS NOT NULL))
);
CREATE INDEX ON dalil_billing_recipe_private.shares(scope_id,draft_id,revision);
CREATE UNIQUE INDEX billing_one_response_per_revision ON dalil_billing_recipe_private.shares(scope_id,draft_id,revision) WHERE status IN ('accepted','refused');
CREATE UNIQUE INDEX billing_one_acceptance_per_draft ON dalil_billing_recipe_private.shares(scope_id,draft_id) WHERE status='accepted';
CREATE UNIQUE INDEX billing_one_live_share ON dalil_billing_recipe_private.shares(scope_id,draft_id) WHERE status IN ('prepared','shared');
ALTER TABLE dalil_billing_recipe_private.shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dalil_billing_recipe_private.shares FROM PUBLIC,anon,authenticated,service_role;
-- Existing dispatch locks the pilot before editing. A customer response takes the same lock.
CREATE FUNCTION dalil_billing_recipe_private.prevent_accepted_edit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM dalil_billing_recipe_private.shares s WHERE s.scope_id=OLD.scope_id AND s.draft_id=OLD.id AND s.status='accepted') THEN RAISE EXCEPTION 'accepted revision cannot be changed' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.prevent_accepted_edit() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER billing_accepted_edit BEFORE UPDATE ON dalil_billing_recipe_private.drafts FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.prevent_accepted_edit();
CREATE FUNCTION dalil_billing_recipe_private.share_hash(v jsonb) RETURNS bytea LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF jsonb_typeof(v) IS DISTINCT FROM 'string' OR (v#>>'{}') !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invalid credential' USING ERRCODE='22023'; END IF;
 RETURN decode(v#>>'{}','hex');
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.share_hash(jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION dalil_billing_recipe_private.share_summary(s dalil_billing_recipe_private.shares,current_revision integer) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('shareId',s.id,'revision',s.revision,'status',CASE WHEN s.status IN ('accepted','refused','revoked') THEN s.status WHEN s.revision<>current_revision THEN 'superseded' WHEN s.expires_at<=clock_timestamp() THEN 'expired' ELSE s.status END,'expiresAt',floor(extract(epoch from s.expires_at)*1000),'sharedAt',s.shared_at,'responseAt',s.response_at,'environment','simulation','canIssue',false,'canTransmit',false)
$$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.share_summary(dalil_billing_recipe_private.shares,integer) FROM PUBLIC,anon,authenticated,service_role;
-- Owner operations reuse the established authenticated draft RPC and ownership check.
CREATE FUNCTION dalil_billing_recipe_private.share_owner(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE snap jsonb; sid uuid; did uuid; rev integer; s dalil_billing_recipe_private.shares%ROWTYPE; th bytea; ph bytea;
BEGIN
 IF p_input IS NULL OR octet_length(p_input::text)>4096 THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 IF p_action='prepare' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','expectedRevision','tokenHash','proofHash']) OR jsonb_typeof(p_input->'expectedRevision') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
  th:=dalil_billing_recipe_private.share_hash(p_input->'tokenHash'); ph:=dalil_billing_recipe_private.share_hash(p_input->'proofHash');
 ELSIF p_action IN ('mark_shared','revoke') THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','shareId']) THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
  sid:=dalil_billing_recipe_private.uuid_value(p_input->'shareId');
 ELSIF p_action='status' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId']) THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId');
 -- Acquires the same scope lock as all edits and validates live owner/session/pilot.
 snap:=dalil_billing_recipe_private.dispatch(p_actor,p_session,p_scope,'read',jsonb_build_object('draftId',did));
 rev:=(snap->>'revision')::int;
 IF p_action='status' THEN
  RETURN (SELECT coalesce(jsonb_agg(dalil_billing_recipe_private.share_summary(q.srow,rev) ORDER BY (q.srow).prepared_at DESC,(q.srow).id),'[]'::jsonb) FROM (SELECT a AS srow FROM dalil_billing_recipe_private.shares a WHERE a.scope_id=p_scope AND a.draft_id=did ORDER BY a.prepared_at DESC,a.id LIMIT 100) q);
 ELSIF p_action='prepare' THEN
  IF (p_input->>'expectedRevision')::numeric IS DISTINCT FROM rev::numeric THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='23505'; END IF;
  IF (snap->>'expiresAt')::numeric<=extract(epoch from clock_timestamp())*1000 THEN RAISE EXCEPTION 'expired draft' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM dalil_billing_recipe_private.shares a WHERE a.scope_id=p_scope AND a.draft_id=did AND (a.status='accepted' OR (a.revision=rev AND a.status='refused'))) THEN RAISE EXCEPTION 'decision already recorded' USING ERRCODE='23505'; END IF;
  UPDATE dalil_billing_recipe_private.shares SET status='revoked',revoked_at=clock_timestamp() WHERE scope_id=p_scope AND draft_id=did AND status IN ('prepared','shared');
  INSERT INTO dalil_billing_recipe_private.shares(scope_id,draft_id,revision,token_hash,proof_hash,expires_at) VALUES(p_scope,did,rev,th,ph,least(to_timestamp((snap->>'expiresAt')::numeric/1000),clock_timestamp()+interval '14 days')) RETURNING * INTO s;
 ELSE
  SELECT * INTO s FROM dalil_billing_recipe_private.shares a WHERE a.scope_id=p_scope AND a.draft_id=did AND a.id=sid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
  IF p_action='mark_shared' THEN
   IF s.revision<>rev OR s.expires_at<=clock_timestamp() OR s.status NOT IN ('prepared','shared') THEN RAISE EXCEPTION 'not shareable' USING ERRCODE='23505'; END IF;
   IF s.status='prepared' THEN UPDATE dalil_billing_recipe_private.shares SET status='shared',shared_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s; END IF;
  ELSE
   IF s.status IN ('accepted','refused') THEN RAISE EXCEPTION 'decision immutable' USING ERRCODE='23505'; END IF;
   IF s.status<>'revoked' THEN UPDATE dalil_billing_recipe_private.shares SET status='revoked',revoked_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s; END IF;
  END IF;
 END IF;
 RETURN dalil_billing_recipe_private.share_summary(s,rev);
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.share_owner(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.share_owner(uuid,uuid,text,text,jsonb) TO service_role;
CREATE FUNCTION public.dalil_billing_share_owner_recipe(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$ SELECT dalil_billing_recipe_private.share_owner(p_actor,p_session,p_scope,p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_share_owner_recipe(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_share_owner_recipe(uuid,uuid,text,text,jsonb) TO service_role;
-- Recipient capability: both independent secrets required. No account or direct table access.
-- No customer identity, contact identifiers or internal notes in the response.
CREATE FUNCTION dalil_billing_recipe_private.share_recipient(p_action text,p_input jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE s dalil_billing_recipe_private.shares%ROWTYPE; th bytea; ph bytea; snap jsonb; draft dalil_billing_recipe_private.drafts%ROWTYPE; decision text;
BEGIN
 IF p_input IS NULL OR octet_length(p_input::text)>4096 THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 IF p_action='view' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['tokenHash','proofHash']) THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 ELSIF p_action='respond' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['tokenHash','proofHash','decision','confirmed','revision']) OR (p_input->'confirmed') IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_input->'revision') IS DISTINCT FROM 'number' OR coalesce(p_input->>'decision','') NOT IN ('accepted','refused') THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
  decision:=p_input->>'decision';
 ELSE RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 th:=dalil_billing_recipe_private.share_hash(p_input->'tokenHash'); ph:=dalil_billing_recipe_private.share_hash(p_input->'proofHash');
 SELECT * INTO s FROM dalil_billing_recipe_private.shares a WHERE a.token_hash=th AND a.proof_hash=ph;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 -- Same lock order as draft changes. Recheck capability after locking.
 PERFORM 1 FROM dalil_billing_recipe_private.pilots p WHERE p.scope_id=s.scope_id AND p.enabled FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.dalil_business_connect_pilots p WHERE p.scope_id=s.scope_id AND p.enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 SELECT * INTO s FROM dalil_billing_recipe_private.shares a WHERE a.token_hash=th AND a.proof_hash=ph FOR UPDATE;
 IF NOT FOUND OR s.status NOT IN ('shared','accepted','refused') OR s.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 SELECT * INTO draft FROM dalil_billing_recipe_private.drafts d WHERE d.scope_id=s.scope_id AND d.id=s.draft_id AND d.revision=s.revision;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 -- Owner need not be logged in, but must still be entitled. Do not rely on JWT metadata.
 PERFORM 1 FROM public.professional_profile_access a JOIN auth.users u ON u.id=a.user_id WHERE a.entreprise_id=s.scope_id AND a.user_id=draft.owner_id AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND u.is_anonymous IS FALSE FOR SHARE OF a,u;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.dalil_business_connect_contacts c WHERE c.scope_id=s.scope_id AND c.id=draft.contact_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 SELECT r.snapshot INTO STRICT snap FROM dalil_billing_recipe_private.revisions r WHERE r.scope_id=s.scope_id AND r.draft_id=s.draft_id AND r.revision=s.revision;
 IF p_action='respond' THEN
  IF (p_input->>'revision')::numeric IS DISTINCT FROM s.revision::numeric THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='23505'; END IF;
  IF s.status IN ('accepted','refused') THEN
   IF s.status<>decision THEN RAISE EXCEPTION 'decision immutable' USING ERRCODE='23505'; END IF;
  ELSE UPDATE dalil_billing_recipe_private.shares SET status=decision,response_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
  END IF;
 END IF;
 RETURN jsonb_build_object('title',snap->'title','lines',snap->'lines','discountPercent',snap->'discountPercent','amounts',snap->'amounts','currency',snap->'currency','revision',s.revision,'status',s.status,'expiresAt',floor(extract(epoch from s.expires_at)*1000),'responseAt',s.response_at,'environment','simulation','canIssue',false,'canTransmit',false);
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.share_recipient(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.share_recipient(text,jsonb) TO service_role;
CREATE FUNCTION public.dalil_billing_share_recipient_recipe(p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$ SELECT dalil_billing_recipe_private.share_recipient(p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_share_recipient_recipe(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_share_recipient_recipe(text,jsonb) TO service_role;
COMMIT;
