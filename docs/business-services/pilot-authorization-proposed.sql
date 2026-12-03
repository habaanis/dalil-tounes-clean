-- PROPOSAL ONLY: apply after schema-proposed.sql, owner-settings-proposed.sql and labels-proposed.sql.
-- An empty allowlist means no pilot can be enabled. Only trusted deployment administration
-- may grant availability. Do not populate with any production scope before owner validation.
BEGIN;
CREATE TABLE business_services_private.dalil_pilot_allowlist (
  scope_id text PRIMARY KEY REFERENCES public.entreprise(id) ON DELETE CASCADE
);
ALTER TABLE business_services_private.dalil_pilot_allowlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON business_services_private.dalil_pilot_allowlist FROM PUBLIC,anon,authenticated;
-- The trigger is invoker to distinguish normal Data API updates from the checked owner RPC.
-- The private lookup runs as definer, without exposing the allowlist to the Data API.
CREATE FUNCTION business_services_private.dalil_pilot_is_allowed(p_scope text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT EXISTS(SELECT 1 FROM business_services_private.dalil_pilot_allowlist WHERE scope_id=p_scope);
$body$;
REVOKE ALL ON FUNCTION business_services_private.dalil_pilot_is_allowed(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION business_services_private.dalil_pilot_is_allowed(text) TO service_role;
CREATE FUNCTION business_services_private.dalil_protect_pilot_flags()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $body$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.business_services_available IS NOT DISTINCT FROM OLD.business_services_available
      AND NEW.business_services_enabled IS NOT DISTINCT FROM OLD.business_services_enabled THEN RETURN NEW; END IF;
 ELSE
   IF NEW.business_services_available IS FALSE AND NEW.business_services_enabled IS FALSE THEN RETURN NEW; END IF;
 END IF;
 -- Normal authenticated staff and owners must not modify these flags directly.
 -- The existing checked owner RPC executes as the function owner; admin provisioning
 -- is an explicit trusted server-side action, not an ordinary profile edit.
 IF current_user NOT IN ('postgres','service_role') THEN
   RAISE EXCEPTION 'Module configuration requires privileged administration' USING ERRCODE='42501';
 END IF;
 IF (NEW.business_services_available OR NEW.business_services_enabled)
    AND NOT business_services_private.dalil_pilot_is_allowed(NEW.id) THEN
   RAISE EXCEPTION 'Profile is not authorized for this pilot' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END;
$body$;
REVOKE ALL ON FUNCTION business_services_private.dalil_protect_pilot_flags() FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA business_services_private TO service_role;
CREATE TRIGGER dalil_protect_pilot_flags
BEFORE INSERT OR UPDATE OF business_services_available,business_services_enabled ON public.entreprise
FOR EACH ROW EXECUTE FUNCTION business_services_private.dalil_protect_pilot_flags();
COMMIT;
