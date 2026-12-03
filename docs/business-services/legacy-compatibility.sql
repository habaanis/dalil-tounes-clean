-- Legacy clients must never receive services from the old products table endpoint.
-- All existing product policies remain in force. New readers explicitly request services.
BEGIN;
CREATE POLICY "dalil_legacy_catalogue_products_only" ON public.dalil_boutique_products
 AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(catalogue_kind='product');
GRANT USAGE ON SCHEMA business_services_private TO anon;
CREATE FUNCTION business_services_private.dalil_read_services(p_scope text,p_limit integer,p_owner boolean)
RETURNS TABLE(id uuid,entreprise_id text,title text,description text,category text,image_url text,mode text,currency text,price numeric,"position" integer,approved_at timestamptz,updated_at timestamptz,catalogue_kind text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT p.id,p.entreprise_id,p.title,p.description,p.category,p.image_url,p.mode,p.currency,p.price,p.position,p.approved_at,p.updated_at,p.catalogue_kind
 FROM public.dalil_boutique_products p JOIN public.entreprise b ON b.id=p.entreprise_id
 JOIN business_services_private.dalil_pilot_allowlist a ON a.scope_id=b.id
 WHERE p.entreprise_id=p_scope AND p.catalogue_kind='service' AND p.status='approved'
   AND p.approved_at IS NOT NULL AND p.approved_at<=now()
   AND b.business_services_available IS TRUE AND (b.approved IS TRUE AND b.statut_publication='Publié' AND b.statut_validation='publie')
   AND (
     (p_owner IS FALSE AND b.business_services_enabled IS TRUE)
     OR (p_owner IS TRUE AND auth.uid() IS NOT NULL
       AND COALESCE((auth.jwt()->>'is_anonymous')='true',false) IS FALSE
       AND EXISTS(SELECT 1 FROM public.professional_profile_access x WHERE x.entreprise_id=p_scope AND x.user_id=auth.uid()))
   )
 ORDER BY p.position,p.id LIMIT greatest(0,least(coalesce(p_limit,100),100))
$body$;
REVOKE ALL ON FUNCTION business_services_private.dalil_read_services(text,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION business_services_private.dalil_read_services(text,integer,boolean) TO anon,authenticated;
CREATE FUNCTION public.dalil_public_services(p_scope text,p_limit integer DEFAULT 100)
RETURNS TABLE(id uuid,entreprise_id text,title text,description text,category text,image_url text,mode text,currency text,price numeric,"position" integer,approved_at timestamptz,updated_at timestamptz,catalogue_kind text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $body$
 SELECT * FROM business_services_private.dalil_read_services(p_scope,p_limit,false)
$body$;
REVOKE ALL ON FUNCTION public.dalil_public_services(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dalil_public_services(text,integer) TO anon,authenticated;
CREATE FUNCTION public.dalil_owner_services(p_scope text,p_limit integer DEFAULT 100)
RETURNS TABLE(id uuid,entreprise_id text,title text,description text,category text,image_url text,mode text,currency text,price numeric,"position" integer,approved_at timestamptz,updated_at timestamptz,catalogue_kind text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $body$
 SELECT * FROM business_services_private.dalil_read_services(p_scope,p_limit,true)
$body$;
REVOKE ALL ON FUNCTION public.dalil_owner_services(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dalil_owner_services(text,integer) TO authenticated;
COMMIT;
