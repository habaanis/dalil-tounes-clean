-- FIXTURE ONLY. Never apply to a hosted project or production migration.
BEGIN;
DO $$ BEGIN IF current_database() <> 'distribution_auth_test_uuid' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
CREATE SCHEMA distribution_private;
REVOKE ALL ON SCHEMA distribution_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA distribution_private TO authenticated;
CREATE TABLE distribution_private.pilots (
 scope_id uuid NOT NULL, owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false, PRIMARY KEY(scope_id,owner_id)
);
CREATE TABLE distribution_private.offers (
 scope_id uuid NOT NULL, owner_id uuid NOT NULL, product_id uuid NOT NULL,
 price_minor bigint NOT NULL CHECK(price_minor BETWEEN 0 AND 100000*100),
 minimum_units integer NOT NULL CHECK(minimum_units BETWEEN 1 AND 100000),
 version integer NOT NULL CHECK(version BETWEEN 1 AND 2147483647),
 PRIMARY KEY(scope_id,owner_id,product_id),
 FOREIGN KEY(scope_id,owner_id) REFERENCES distribution_private.pilots ON DELETE CASCADE
);
CREATE TABLE distribution_private.candidates (
 scope_id uuid NOT NULL, owner_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 provider text NOT NULL CHECK(length(btrim(provider)) BETWEEN 1 AND 80),
 external_id text NOT NULL CHECK(length(btrim(external_id)) BETWEEN 1 AND 200),
 establishment text NOT NULL CHECK(length(btrim(establishment)) BETWEEN 1 AND 200),
 evidence text NOT NULL CHECK(length(btrim(evidence)) BETWEEN 1 AND 500),
 verified_until timestamptz, contact_id uuid,
 PRIMARY KEY(scope_id,owner_id,id), UNIQUE(scope_id,owner_id,provider,external_id),
 FOREIGN KEY(scope_id,owner_id) REFERENCES distribution_private.pilots ON DELETE CASCADE
);
CREATE TABLE distribution_private.relations (
 scope_id uuid NOT NULL, owner_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 candidate_id uuid NOT NULL, contact_id uuid,
 stage text NOT NULL DEFAULT 'identified' CHECK(stage IN ('identified','interested','negotiating','declined')),
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 PRIMARY KEY(scope_id,owner_id,id), UNIQUE(scope_id,owner_id,candidate_id),
 FOREIGN KEY(scope_id,owner_id,candidate_id) REFERENCES distribution_private.candidates ON DELETE CASCADE
);
CREATE TABLE distribution_private.inventory (
 scope_id uuid NOT NULL, owner_id uuid NOT NULL, product_id uuid NOT NULL,
 on_hand integer NOT NULL CHECK(on_hand BETWEEN 0 AND 1000000),
 reserved integer NOT NULL DEFAULT 0 CHECK(reserved BETWEEN 0 AND on_hand),
 threshold integer NOT NULL CHECK(threshold BETWEEN 0 AND 1000000),
 version integer NOT NULL CHECK(version BETWEEN 1 AND 2147483647),
 PRIMARY KEY(scope_id,owner_id,product_id),
 FOREIGN KEY(scope_id,owner_id) REFERENCES distribution_private.pilots ON DELETE CASCADE
);
CREATE TABLE distribution_private.events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope_id uuid NOT NULL, owner_id uuid NOT NULL,
 entity_id uuid NOT NULL, operation text NOT NULL CHECK(operation IN ('offer','select','relation-stage','stock')),
 reason text CHECK(reason IS NULL OR length(reason) BETWEEN 3 AND 240),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(scope_id,owner_id) REFERENCES distribution_private.pilots ON DELETE CASCADE
);
ALTER TABLE distribution_private.pilots ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA distribution_private FROM PUBLIC, anon, authenticated;
-- Internal SECURITY DEFINER functions deliberately reside in a non-exposed schema.
-- No direct table policy/grant; all access via strict per-call checks. Never expose this schema.
CREATE FUNCTION distribution_private.require_owner(p_scope uuid, p_write boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid := auth.uid(); v_session uuid; v_claims jsonb := auth.jwt();
BEGIN
 IF p_scope IS NULL OR v_user IS NULL OR v_claims->>'role' IS DISTINCT FROM 'authenticated' OR v_claims->>'is_anonymous' IS DISTINCT FROM 'false' THEN
   RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501';
 END IF;
 BEGIN v_session := (v_claims->>'session_id')::uuid; EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END;
 IF v_session IS NULL THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM auth.users u WHERE u.id=v_user AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM auth.sessions s WHERE s.id=v_session AND s.user_id=v_user AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.sample_profile_access a WHERE a.profile_id=p_scope AND a.user_id=v_user FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.sample_profiles b WHERE b.id=p_scope AND b.status='published' and b.published_at is not null and b.published_at<=statement_timestamp() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.sample_business_connect_pilots b WHERE b.scope_id=p_scope AND b.enabled IS TRUE FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 IF p_write THEN
   PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=p_scope AND p.owner_id=v_user AND p.enabled IS TRUE FOR UPDATE;
 ELSE
   PERFORM 1 FROM distribution_private.pilots p WHERE p.scope_id=p_scope AND p.owner_id=v_user AND p.enabled IS TRUE FOR SHARE;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
 RETURN v_user;
END $$;
CREATE FUNCTION distribution_private.require_product(p_scope uuid, p_product uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN
 PERFORM 1 FROM public.sample_boutique_products b WHERE b.id=p_product AND b.profile_id=p_scope AND b.status='approved' AND b.approved_at<=statement_timestamp() AND b.catalogue_kind='product' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'product unavailable' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.valid_contact(p_scope uuid, p_contact uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN
 IF p_contact IS NULL THEN RETURN false; END IF;
 PERFORM 1 FROM public.sample_business_connect_contacts c WHERE c.scope_id=p_scope AND c.id=p_contact FOR SHARE;
 RETURN FOUND;
END $$;
CREATE FUNCTION distribution_private.num(p_value jsonb,p_min bigint,p_max bigint)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v numeric;
BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid number' USING ERRCODE='22023'; END IF;
 v:=(p_value#>>'{}')::numeric;
 IF v<>trunc(v) OR v<p_min OR v>p_max THEN RAISE EXCEPTION 'invalid number' USING ERRCODE='22023'; END IF;
 RETURN v::bigint;
END $$;
CREATE FUNCTION distribution_private.keys(p_command jsonb,p_keys text[])
RETURNS void LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$ BEGIN
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR NOT (p_command ?& p_keys) OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_command) AS k(key) WHERE NOT (k.key=ANY(p_keys))) THEN RAISE EXCEPTION 'invalid command fields' USING ERRCODE='22023'; END IF;
END $$;
CREATE FUNCTION distribution_private.id(p_value jsonb)
RETURNS uuid LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$ BEGIN
 IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' OR length(p_value#>>'{}')<>36 THEN RAISE EXCEPTION 'invalid identifier' USING ERRCODE='22023'; END IF;
 RETURN (p_value#>>'{}')::uuid;
EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'invalid identifier' USING ERRCODE='22023'; END $$;
CREATE FUNCTION distribution_private.access(p_scope uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid;
BEGIN u:=distribution_private.require_owner(p_scope,false);
 RETURN jsonb_build_object('status','allowed','enabled',true,'market','UUID','scopeId',p_scope::text,'ownerId',u::text);
END $$;
CREATE FUNCTION distribution_private.read(p_scope uuid, p_resource text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; a jsonb; b jsonb; c jsonb; d jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 IF p_resource='workspace' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id::text,'title',p.title,'description',p.description) || CASE WHEN o.product_id IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('b2b',jsonb_build_object('priceMinor',o.price_minor,'minimumUnits',o.minimum_units,'version',o.version,'currency','EUR')) END ORDER BY p.id),'[]') INTO a
   FROM public.sample_boutique_products p LEFT JOIN distribution_private.offers o ON o.scope_id=p_scope AND o.owner_id=u AND o.product_id=p.id
   WHERE p.profile_id=p_scope AND p.status='approved' AND p.approved_at<=statement_timestamp() AND p.catalogue_kind='product';
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id::text,'name',x.name,'company',x.company,'kind',x.kind) ORDER BY x.id),'[]') INTO b FROM public.sample_business_connect_contacts x WHERE x.scope_id=p_scope;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id::text,'establishment',x.establishment,'provider',x.provider,'evidence',x.evidence,'verified',coalesce(x.verified_until>clock_timestamp(),false)) ORDER BY x.id),'[]') INTO c FROM distribution_private.candidates x WHERE x.scope_id=p_scope AND x.owner_id=u;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id::text,'candidate',r.candidate_id::text,'contact',ct.id::text,'stage',r.stage,'version',r.version) ORDER BY r.id),'[]') INTO d FROM distribution_private.relations r LEFT JOIN public.sample_business_connect_contacts ct ON ct.scope_id=p_scope AND ct.id=r.contact_id WHERE r.scope_id=p_scope AND r.owner_id=u;
   IF greatest(jsonb_array_length(a),jsonb_array_length(b),jsonb_array_length(c),jsonb_array_length(d))>1000 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
   RETURN jsonb_build_object('market','UUID','currency','EUR','products',a,'contacts',b,'candidates',c,'relations',d,'drafts','[]'::jsonb);
 ELSIF p_resource='network' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id::text,'candidate',r.candidate_id::text,'contact',ct.id::text,'stage',r.stage,'version',r.version) ORDER BY r.id),'[]') INTO a FROM distribution_private.relations r LEFT JOIN public.sample_business_connect_contacts ct ON ct.scope_id=p_scope AND ct.id=r.contact_id WHERE r.scope_id=p_scope AND r.owner_id=u;
   SELECT coalesce(jsonb_agg(jsonb_build_object('productId',p.id::text,'product',p.title,'onHand',coalesce(i.on_hand,0),'available',coalesce(i.on_hand,0)-coalesce(i.reserved,0),'reserved',coalesce(i.reserved,0),'threshold',coalesce(i.threshold,0),'version',coalesce(i.version,0),'replenishUnits',greatest(0,coalesce(i.threshold,0)-coalesce(i.on_hand,0)+coalesce(i.reserved,0))) ORDER BY p.id),'[]') INTO b FROM public.sample_boutique_products p LEFT JOIN distribution_private.inventory i ON i.scope_id=p_scope AND i.owner_id=u AND i.product_id=p.id WHERE p.profile_id=p_scope AND p.status='approved' AND p.approved_at<=statement_timestamp() AND p.catalogue_kind='product';
   IF greatest(jsonb_array_length(a),jsonb_array_length(b))>1000 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
   -- No fabricated order statistics. Stock count pilot is not commercial ordering.
   RETURN jsonb_build_object('market','UUID','currency','EUR','relations',a,'inventory',b,'orders','[]'::jsonb,'stats','{}'::jsonb,'capabilities',jsonb_build_object('orders',false,'stock',true,'stages',true));
 ELSIF p_resource='consignments' THEN
   RETURN jsonb_build_object('market','UUID','currency','EUR','deposits','[]'::jsonb,'capabilities',jsonb_build_object('consignments',false));
 ELSE
   -- Never return invented data or report unsupported resources as operational.
   RAISE EXCEPTION 'resource not connected in PostgreSQL pilot' USING ERRCODE='0A000';
 END IF;
END $$;
CREATE FUNCTION distribution_private.command(p_scope uuid, p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; v_kind text; v_id uuid; v_version integer; v_old integer; v_price bigint; v_min integer; v_hand integer; v_threshold integer; v_reason text; v_stage text; r distribution_private.relations%ROWTYPE; c distribution_private.candidates%ROWTYPE;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 IF jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR pg_column_size(p_command)>4096 THEN RAISE EXCEPTION 'invalid command' USING ERRCODE='22023'; END IF;
 v_kind:=p_command->>'kind';
 CASE v_kind
 WHEN 'offer' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','productId','priceMinor','minimumUnits','expectedVersion']);
   v_id:=distribution_private.id(p_command->'productId'); PERFORM distribution_private.require_product(p_scope,v_id);
   v_price:=distribution_private.num(p_command->'priceMinor',0,100000*100);
   v_min:=distribution_private.num(p_command->'minimumUnits',1,100000);
   v_version:=distribution_private.num(p_command->'expectedVersion',0,2147483646);
   SELECT o.version INTO v_old FROM distribution_private.offers o WHERE o.scope_id=p_scope AND o.owner_id=u AND o.product_id=v_id;
   IF coalesce(v_old,0)<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   INSERT INTO distribution_private.offers(scope_id,owner_id,product_id,price_minor,minimum_units,version) VALUES(p_scope,u,v_id,v_price,v_min,v_version+1) ON CONFLICT(scope_id,owner_id,product_id) DO UPDATE SET price_minor=excluded.price_minor,minimum_units=excluded.minimum_units,version=excluded.version;
   INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation) VALUES(p_scope,u,v_id,'offer');
   RETURN jsonb_build_object('version',v_version+1);
 WHEN 'select' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','candidateId']);
   v_id:=distribution_private.id(p_command->'candidateId');
   SELECT * INTO c FROM distribution_private.candidates x WHERE x.scope_id=p_scope AND x.owner_id=u AND x.id=v_id AND x.verified_until>clock_timestamp() FOR SHARE;
   IF NOT FOUND OR (c.contact_id IS NOT NULL AND NOT distribution_private.valid_contact(p_scope,c.contact_id)) THEN RAISE EXCEPTION 'candidate unavailable' USING ERRCODE='42501'; END IF;
   SELECT * INTO r FROM distribution_private.relations x WHERE x.scope_id=p_scope AND x.owner_id=u AND x.candidate_id=v_id;
   IF FOUND THEN RETURN jsonb_build_object('id',r.id::text,'existing',true); END IF;
   INSERT INTO distribution_private.relations(scope_id,owner_id,candidate_id,contact_id) VALUES(p_scope,u,v_id,c.contact_id) RETURNING * INTO r;
   INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation) VALUES(p_scope,u,r.id,'select');
   RETURN jsonb_build_object('id',r.id::text,'existing',false);
 WHEN 'relation-stage' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','relationId','stage','expectedVersion','reason']);
   v_id:=distribution_private.id(p_command->'relationId'); v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
   v_reason:=btrim(p_command->>'reason'); v_stage:=p_command->>'stage';
   IF jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' OR length(v_reason) NOT BETWEEN 3 AND 240 THEN RAISE EXCEPTION 'reason required' USING ERRCODE='22023'; END IF;
   SELECT * INTO r FROM distribution_private.relations x WHERE x.scope_id=p_scope AND x.owner_id=u AND x.id=v_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'relation unavailable' USING ERRCODE='42501'; END IF;
   IF r.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   IF NOT coalesce((r.stage='identified' AND v_stage IN ('interested','declined')) OR (r.stage='interested' AND v_stage IN ('negotiating','declined')) OR (r.stage='negotiating' AND v_stage='declined'),false) THEN RAISE EXCEPTION 'invalid transition; active requires separate consent' USING ERRCODE='22023'; END IF;
   UPDATE distribution_private.relations x SET stage=v_stage,version=v_version+1 WHERE x.scope_id=p_scope AND x.owner_id=u AND x.id=v_id;
   INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation,reason) VALUES(p_scope,u,v_id,'relation-stage',v_reason);
   RETURN jsonb_build_object('id',v_id::text,'stage',v_stage,'version',v_version+1);
 WHEN 'stock' THEN
   PERFORM distribution_private.keys(p_command,ARRAY['kind','productId','onHand','threshold','expectedVersion','reason']);
   v_id:=distribution_private.id(p_command->'productId'); PERFORM distribution_private.require_product(p_scope,v_id);
   v_hand:=distribution_private.num(p_command->'onHand',0,1000000); v_threshold:=distribution_private.num(p_command->'threshold',0,1000000);
   v_version:=distribution_private.num(p_command->'expectedVersion',0,2147483646); v_reason:=btrim(p_command->>'reason');
   IF jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' OR length(v_reason) NOT BETWEEN 3 AND 240 THEN RAISE EXCEPTION 'reason required' USING ERRCODE='22023'; END IF;
   SELECT i.version INTO v_old FROM distribution_private.inventory i WHERE i.scope_id=p_scope AND i.owner_id=u AND i.product_id=v_id;
   IF coalesce(v_old,0)<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
   INSERT INTO distribution_private.inventory(scope_id,owner_id,product_id,on_hand,threshold,version) VALUES(p_scope,u,v_id,v_hand,v_threshold,v_version+1) ON CONFLICT(scope_id,owner_id,product_id) DO UPDATE SET on_hand=excluded.on_hand,threshold=excluded.threshold,version=excluded.version;
   INSERT INTO distribution_private.events(scope_id,owner_id,entity_id,operation,reason) VALUES(p_scope,u,v_id,'stock',v_reason);
   RETURN jsonb_build_object('productId',v_id::text,'version',v_version+1,'onHand',v_hand,'threshold',v_threshold);
 ELSE RAISE EXCEPTION 'command not connected' USING ERRCODE='0A000';
 END CASE;
END $$;
-- API functions invoker only. Role may execute just the three private entry points.
CREATE FUNCTION public.sample_distribution_access(p_scope uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.access(p_scope) $$;
CREATE FUNCTION public.sample_distribution_read(p_scope uuid,p_resource text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.read(p_scope,p_resource) $$;
CREATE FUNCTION public.sample_distribution_command(p_scope uuid,p_command jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.command(p_scope,p_command) $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA distribution_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sample_distribution_access(uuid),public.sample_distribution_read(uuid,text),public.sample_distribution_command(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.access(uuid),distribution_private.read(uuid,text),distribution_private.command(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sample_distribution_access(uuid),public.sample_distribution_read(uuid,text),public.sample_distribution_command(uuid,jsonb) TO authenticated;
COMMIT;
