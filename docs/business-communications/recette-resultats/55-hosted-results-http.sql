-- Candidate only. Fixed pilot, service-only, no additional table access.
begin;
create function public.dalil_communications_boutique_results(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.read_boutique_results(p_scope,p_owner,p_session) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_boutique_results(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_boutique_results(text,uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
