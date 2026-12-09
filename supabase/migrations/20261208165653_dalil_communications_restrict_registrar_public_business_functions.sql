REVOKE EXECUTE ON FUNCTION
  public.bump_annonce(uuid,uuid),
  public.get_business_analytics(text,timestamptz,timestamptz),
  public.handle_new_user(),
  public.increment_entreprise_views(uuid),
  public.increment_interview_views(uuid),
  public.notify_new_suggestion(),
  public.search_debug(),
  public.search_entreprise_home(text,text,integer),
  public.set_urgent(uuid,uuid,boolean)
FROM PUBLIC;
DO $check$
DECLARE fn regprocedure;
BEGIN
 FOREACH fn IN ARRAY ARRAY['public.bump_annonce(uuid,uuid)'::regprocedure,'public.get_business_analytics(text,timestamptz,timestamptz)'::regprocedure,'public.handle_new_user()'::regprocedure,'public.increment_entreprise_views(uuid)'::regprocedure,'public.increment_interview_views(uuid)'::regprocedure,'public.notify_new_suggestion()'::regprocedure,'public.search_debug()'::regprocedure,'public.search_entreprise_home(text,text,integer)'::regprocedure,'public.set_urgent(uuid,uuid,boolean)'::regprocedure] LOOP
 IF has_function_privilege('dalil_hosted_reminder_registrar',fn,'EXECUTE') OR NOT (has_function_privilege('anon',fn,'EXECUTE') AND has_function_privilege('authenticated',fn,'EXECUTE') AND has_function_privilege('service_role',fn,'EXECUTE')) THEN RAISE EXCEPTION 'Unexpected function permissions'; END IF;
 END LOOP;
END $check$;
