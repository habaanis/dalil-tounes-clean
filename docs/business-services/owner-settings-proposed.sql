-- PROPOSAL ONLY: owner preference; depends on schema-proposed.sql.
-- Run only after deciding module availability and preparing the real public UI.
-- Existing account assignment remains authoritative; no public write grant on the profile.
BEGIN;
CREATE FUNCTION business_services_private.dalil_set_services_enabled(p_scope text, p_enabled boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
DECLARE uid uuid := auth.uid(); saved boolean;
BEGIN
  IF uid IS NULL OR p_scope IS NULL OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.professional_profile_access a
    WHERE a.user_id=uid AND a.entreprise_id=p_scope FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.entreprise b WHERE b.id=p_scope AND (b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie') AND b.business_services_available IS TRUE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable' USING ERRCODE='42501'; END IF;
  -- Same assigned-published-business boundary as the existing Boutique owner flow.
  UPDATE public.entreprise SET business_services_enabled=p_enabled WHERE id=p_scope
    RETURNING business_services_enabled INTO saved;
  IF saved IS DISTINCT FROM p_enabled THEN RAISE EXCEPTION 'Preference not saved'; END IF;
  RETURN saved;
END;
$body$;
REVOKE ALL ON FUNCTION business_services_private.dalil_set_services_enabled(text,boolean) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA business_services_private TO authenticated;
GRANT EXECUTE ON FUNCTION business_services_private.dalil_set_services_enabled(text,boolean) TO authenticated;
-- Public wrapper is INVOKER, not a publicly exposed SECURITY DEFINER endpoint.
CREATE FUNCTION public.dalil_owner_set_services_enabled(p_scope text,p_enabled boolean)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $body$
 SELECT business_services_private.dalil_set_services_enabled(p_scope,p_enabled);
$body$;
REVOKE ALL ON FUNCTION public.dalil_owner_set_services_enabled(text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dalil_owner_set_services_enabled(text,boolean) TO authenticated;
COMMIT;
