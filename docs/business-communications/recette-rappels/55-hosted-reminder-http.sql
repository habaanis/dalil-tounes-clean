-- Candidate service-only HTTP RPCs. Existing proof writer remains a distinct role.
-- No changes to the pilot release hold, managed Auth, Agenda or cron.
begin;
create function public.dalil_communications_reminder_session(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) else false end $f$;
revoke all on function public.dalil_communications_reminder_session(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_session(text,uuid,uuid) to service_role;
create function public.dalil_communications_reminder_access(p_scope text,p_owner uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.campaign_eligible(p_owner,p_scope) else false end $f$;
revoke all on function public.dalil_communications_reminder_access(text,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_access(text,uuid) to service_role;
create function public.dalil_communications_reminder_rate(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then dalil_communications_internal.take_request_slot('professional') else false end $f$;
revoke all on function public.dalil_communications_reminder_rate(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_rate(text,uuid,uuid) to service_role;
create function public.dalil_communications_reminder_status(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.hosted_reminder_optin_status(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth) else false end $f$;
revoke all on function public.dalil_communications_reminder_status(text,uuid,uuid,text,text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_status(text,uuid,uuid,text,text,text) to service_role;
create function public.dalil_communications_reminder_issue(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_notice text) returns uuid
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.issue_reminder_registration_proof(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth,p_enabled,p_notice) else null::uuid end $f$;
revoke all on function public.dalil_communications_reminder_issue(text,uuid,uuid,text,text,text,boolean,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_issue(text,uuid,uuid,text,text,text,boolean,text) to service_role;
create function public.dalil_communications_reminder_confirm(p_scope text,p_owner uuid,p_session uuid,p_endpoint text,p_key text,p_auth text,p_enabled boolean,p_proof uuid) returns boolean
language sql security invoker set search_path='' as $f$ select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.confirm_reminder_registration(p_scope,p_owner,p_session,p_endpoint,p_key,p_auth,p_enabled,p_proof) else false end $f$;
revoke all on function public.dalil_communications_reminder_confirm(text,uuid,uuid,text,text,text,boolean,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_reminder_confirm(text,uuid,uuid,text,text,text,boolean,uuid) to service_role;
notify pgrst,'reload schema';
commit;
