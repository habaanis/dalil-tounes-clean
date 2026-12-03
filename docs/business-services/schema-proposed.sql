-- PROPOSAL ONLY: run first against a disposable PostgreSQL fixture, never directly in production.
-- Release order: verify all consumers and server endpoints, stage schema, deploy compatible code,
-- keep all services disabled until owner workflow and cross-profile tests are approved.
BEGIN;
ALTER TABLE public.entreprise ADD COLUMN business_services_available boolean NOT NULL DEFAULT false;
ALTER TABLE public.entreprise ADD COLUMN business_services_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.entreprise ADD CONSTRAINT dalil_services_enable_requires_availability CHECK (NOT business_services_enabled OR business_services_available);
ALTER TABLE public.dalil_boutique_products ADD COLUMN catalogue_kind text NOT NULL DEFAULT 'product'
  CHECK (catalogue_kind IN ('product','service'));
ALTER TABLE public.dalil_boutique_product_requests ADD COLUMN catalogue_kind text NOT NULL DEFAULT 'product' CHECK (catalogue_kind IN ('product','service'));
-- Tighten the existing proposal INSERT rule for services only. Historical products unchanged.
ALTER POLICY "Merchant proposes only for assigned company" ON public.dalil_boutique_product_requests
WITH CHECK (
 user_id = (SELECT auth.uid()) AND status = 'pending'
 AND EXISTS (SELECT 1 FROM public.professional_profile_access a
   WHERE a.user_id = (SELECT auth.uid()) AND a.entreprise_id = dalil_boutique_product_requests.entreprise_id)
 AND (catalogue_kind = 'product' OR EXISTS (
   SELECT 1 FROM public.entreprise e WHERE e.id = dalil_boutique_product_requests.entreprise_id
     AND e.business_services_available IS TRUE AND e.business_services_enabled IS TRUE
     AND e.approved IS TRUE AND e.statut_publication = 'Publié' AND e.statut_validation = 'publie'))
);
-- Replace only the named public read policy; keep admin/other policies, grants and RLS.
ALTER POLICY "Only approved Dalil products on approved public companies" ON public.dalil_boutique_products
USING (
 status = 'approved' AND approved_at <= now()
 AND EXISTS (SELECT 1 FROM public.entreprise b WHERE b.id = dalil_boutique_products.entreprise_id
 AND b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie'
 AND (dalil_boutique_products.catalogue_kind = 'product' OR (b.business_services_available IS TRUE AND b.business_services_enabled IS TRUE)))
);
-- Owner settings remain read-only through existing public profile access; no grant of write privileges.
-- Private trigger function: not a callable Data API RPC. Revoke execute explicitly.
CREATE SCHEMA IF NOT EXISTS business_services_private;
REVOKE ALL ON SCHEMA business_services_private FROM PUBLIC, anon, authenticated;
CREATE FUNCTION business_services_private.dalil_guard_service_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $guard$
DECLARE item record; business record;
BEGIN
  -- Same transaction as order insert; row locks serialize with disable/archive.
  SELECT p.catalogue_kind,p.entreprise_id,p.status,p.approved_at,p.mode,p.currency,p.price
    INTO item FROM public.dalil_boutique_products p WHERE p.id = NEW.product_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Catalogue item unavailable' USING ERRCODE='23514'; END IF;
  -- Preserve all legacy product behavior, including the existing checks in the gateway.
  IF item.catalogue_kind = 'product' THEN RETURN NEW; END IF;
  IF item.entreprise_id IS DISTINCT FROM NEW.entreprise_id OR item.status <> 'approved'
     OR item.approved_at IS NULL OR item.approved_at > now()
     OR NEW.kind IS DISTINCT FROM item.mode OR NEW.currency IS DISTINCT FROM item.currency
     OR (item.mode = 'order' AND NEW.unit_price IS DISTINCT FROM item.price)
     OR (item.mode = 'quote' AND (NEW.unit_price IS NOT NULL OR NEW.amount_total IS NOT NULL))
  THEN RAISE EXCEPTION 'Service unavailable' USING ERRCODE='23514'; END IF;
  SELECT b.business_services_available,b.business_services_enabled, (b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie') AS is_public
    INTO business FROM public.entreprise b WHERE b.id = NEW.entreprise_id FOR SHARE;
  IF NOT FOUND OR business.business_services_available IS NOT TRUE OR business.business_services_enabled IS NOT TRUE OR business.is_public IS NOT TRUE
  THEN RAISE EXCEPTION 'Service unavailable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION business_services_private.dalil_guard_service_request() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER dalil_business_services_request_guard
BEFORE INSERT ON public.dalil_boutique_customer_orders FOR EACH ROW
EXECUTE FUNCTION business_services_private.dalil_guard_service_request();
-- Keep existing product notifications intact; service catalogue notifications are deliberately
-- disabled in this lot until the dedicated notification path has been reviewed.
DROP TRIGGER dalil_push_on_boutique_approval ON public.dalil_boutique_products;
CREATE TRIGGER dalil_push_on_boutique_approval
AFTER INSERT OR UPDATE OF status ON public.dalil_boutique_products FOR EACH ROW
WHEN (NEW.catalogue_kind = 'product')
EXECUTE FUNCTION public.dalil_dispatch_push_on_approval();
COMMIT;
