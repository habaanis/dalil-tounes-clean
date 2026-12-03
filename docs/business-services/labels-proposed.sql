-- PROPOSAL ONLY: apply after schema and owner-settings proposals in an isolated database.
BEGIN;
CREATE TABLE public.dalil_business_services_labels (
  scope_id text NOT NULL REFERENCES public.entreprise(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK(locale IN ('fr','en','ar')),
  label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 28 AND label=btrim(label)
    AND label !~ '[[:cntrl:]]' AND label !~ '[<>]' AND label !~ U&'[\202A-\202E\2066-\2069]'),
  PRIMARY KEY(scope_id,locale)
);
ALTER TABLE public.dalil_business_services_labels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dalil_business_services_labels FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.dalil_business_services_labels TO anon,authenticated;
CREATE POLICY "Public labels for enabled services" ON public.dalil_business_services_labels
FOR SELECT TO anon,authenticated USING (
 EXISTS(SELECT 1 FROM public.entreprise b WHERE b.id=scope_id AND (b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie')
 AND b.business_services_available IS TRUE AND b.business_services_enabled IS TRUE));
CREATE POLICY "Assigned owner reads saved labels" ON public.dalil_business_services_labels
FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.professional_profile_access a WHERE a.entreprise_id=scope_id AND a.user_id=(SELECT auth.uid()))
 AND EXISTS(SELECT 1 FROM public.entreprise b WHERE b.id=scope_id AND b.business_services_available IS TRUE));
CREATE FUNCTION business_services_private.dalil_set_services_label(p_scope text,p_locale text,p_label text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE uid uuid := auth.uid(); clean text; saved text;
BEGIN
 IF uid IS NULL OR p_scope IS NULL OR COALESCE((auth.jwt()->>'is_anonymous')='true',false) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_locale IS NULL OR p_locale NOT IN ('fr','en','ar') OR p_label IS NULL THEN
  RAISE EXCEPTION 'Invalid label' USING ERRCODE='23514';
 END IF;
 clean:=btrim(p_label);
 IF char_length(clean)>28 OR clean ~ '[[:cntrl:]]' OR clean ~ '[<>]' OR clean ~ U&'[\202A-\202E\2066-\2069]' THEN
  RAISE EXCEPTION 'Invalid label' USING ERRCODE='23514';
 END IF;
  PERFORM 1 FROM public.professional_profile_access a
    WHERE a.user_id=uid AND a.entreprise_id=p_scope FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.entreprise b WHERE b.id=p_scope AND (b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie') AND b.business_services_available IS TRUE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable' USING ERRCODE='42501'; END IF;
  -- Same assigned-published-business boundary as the existing Boutique owner flow.

 IF clean='' THEN
  DELETE FROM public.dalil_business_services_labels WHERE scope_id=p_scope AND locale=p_locale;
  RETURN '';
 END IF;
 INSERT INTO public.dalil_business_services_labels(scope_id,locale,label) VALUES(p_scope,p_locale,clean)
 ON CONFLICT(scope_id,locale) DO UPDATE SET label=EXCLUDED.label RETURNING label INTO saved;
 RETURN saved;
END;
$body$;
REVOKE ALL ON FUNCTION business_services_private.dalil_set_services_label(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION business_services_private.dalil_set_services_label(text,text,text) TO authenticated;
CREATE FUNCTION public.dalil_owner_set_services_label(p_scope text,p_locale text,p_label text)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path='' AS $body$
 SELECT business_services_private.dalil_set_services_label(p_scope,p_locale,p_label);
$body$;
REVOKE ALL ON FUNCTION public.dalil_owner_set_services_label(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dalil_owner_set_services_label(text,text,text) TO authenticated;
COMMIT;
