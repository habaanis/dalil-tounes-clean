-- LOT 31 TN: disposable SQL candidate; NOT a migration. Source revision bb279e5548f4f807c2dcd1e963c15c508582e10d.
-- LOT 26A UI adapter. Fixture only, applied AFTER the unchanged validated bilateral core.
DO $guard$ BEGIN
 IF current_database()<>'distribution_auth_test_tn' OR current_setting('distribution.bilateral_review',true) IS DISTINCT FROM 'fixture-tn' OR to_regclass('distribution_private.bilateral_pilot') IS NULL THEN RAISE EXCEPTION 'bilateral fixture required'; END IF;
END $guard$;
-- FICTITIOUS MAINTENANCE SWITCH ONLY. Never a real subscription source.
CREATE TABLE distribution_private.fixture_maintenance(
 scope_id text PRIMARY KEY REFERENCES public.entreprise(id),
 enabled boolean NOT NULL DEFAULT false,
 CHECK(current_database()='distribution_auth_test_tn')
);
ALTER TABLE distribution_private.fixture_maintenance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.fixture_maintenance FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION distribution_private.bilateral_maintenance_ok(p_scope text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 -- HTTP calls are separate transactions; the installation latch must not be used here.
 IF current_database()<>'distribution_auth_test_tn' THEN RETURN false; END IF;
 PERFORM 1 FROM distribution_private.fixture_maintenance t WHERE t.scope_id=p_scope AND t.enabled IS TRUE FOR SHARE;
 RETURN FOUND;
END $$;
CREATE FUNCTION distribution_private.bilateral_view(p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; v jsonb; s text; peer text; name text; allowed boolean;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 s:=distribution_private.trade_side(l,p_scope,auth.uid());
 v:=distribution_private.bilateral_read(p_scope);
 peer:=CASE WHEN s='producer' THEN l.recipient_scope ELSE l.producer_scope END;
 allowed:=distribution_private.bilateral_maintenance_ok(l.producer_scope) AND distribution_private.bilateral_maintenance_ok(l.recipient_scope);
 IF (v->>'live')::boolean AND allowed THEN
  SELECT btrim(b.nom) INTO name FROM public.entreprise b WHERE b.id=peer AND b.approved IS TRUE AND b.statut_publication='Publié' AND b.statut_validation='publie' FOR SHARE;
 END IF;
 IF NOT allowed OR name IS NULL OR length(name) NOT BETWEEN 1 AND 200 THEN
  v:=v||jsonb_build_object('live',false,'productTitle',NULL,'offerVersion',NULL,'terms',NULL);
  name:=NULL;
 END IF;
 RETURN v||jsonb_build_object('peerName',name,'ownerId',auth.uid()::text,'scopeId',p_scope::text);
END $$;
CREATE FUNCTION distribution_private.bilateral_action(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE l distribution_private.trade_links%ROWTYPE; v jsonb;
BEGIN
 l:=distribution_private.bilateral_actor(p_scope);
 IF p_command->>'kind' IS DISTINCT FROM 'revoke' THEN
  v:=distribution_private.bilateral_view(p_scope);
  IF (v->>'live') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'partnership unavailable' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN distribution_private.bilateral_command(p_scope,p_command);
END $$;
CREATE FUNCTION public.dalil_distribution_bilateral_view(p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_view(p_scope) $$;
CREATE FUNCTION public.dalil_distribution_bilateral_action(p_scope text,p_command jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.bilateral_action(p_scope,p_command) $$;
REVOKE ALL ON FUNCTION distribution_private.bilateral_maintenance_ok(text),distribution_private.bilateral_view(text),distribution_private.bilateral_action(text,jsonb),public.dalil_distribution_bilateral_view(text),public.dalil_distribution_bilateral_action(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
-- Do not allow direct calls to the earlier fixture contract to bypass the UI adapter.
REVOKE ALL ON FUNCTION distribution_private.bilateral_read(text),distribution_private.bilateral_command(text,jsonb),public.dalil_distribution_bilateral_read(text),public.dalil_distribution_bilateral_command(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION distribution_private.bilateral_view(text),distribution_private.bilateral_action(text,jsonb),public.dalil_distribution_bilateral_view(text),public.dalil_distribution_bilateral_action(text,jsonb) TO authenticated;
