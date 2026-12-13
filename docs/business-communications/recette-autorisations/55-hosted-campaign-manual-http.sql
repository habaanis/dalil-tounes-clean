-- CANDIDATE ONLY: do not apply before disposable SQL/Auth recipe and review.
-- Service-only fixed-scope bridges; no new table grants, no pilot activation, no sending.
-- Withdrawal intentionally does not depend on an enabled professional or campaign.
begin;
create function public.dalil_communications_campaign_find(p_scope text,p_code text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.enabled) and p_code ~ '^[A-Za-z0-9_-]{12}$' then dalil_communications_internal.pilot_campaign_find(p_scope,p_code) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_campaign_find(text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_find(text,text) to service_role;

create function public.dalil_communications_campaign_list(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_campaign_list(p_scope,p_owner,p_session) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_campaign_list(text,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_list(text,uuid,uuid) to service_role;

create function public.dalil_communications_campaign_change(p_scope text,p_owner uuid,p_session uuid,p_operation text,p_code text,p_target text,p_label text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p_operation in ('create','revoke') then dalil_communications_internal.pilot_campaign_change(p_scope,p_owner,p_session,p_operation,p_code,p_target,p_label) else false end
$f$;
revoke all on function public.dalil_communications_campaign_change(text,uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_change(text,uuid,uuid,text,text,text,text) to service_role;

create function public.dalil_communications_campaign_publication(p_scope text,p_owner uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.read_campaign_publication(p_scope,p_owner) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_campaign_publication(text,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_publication(text,uuid) to service_role;

create function public.dalil_communications_campaign_redirect(p_scope text,p_code text,p_owner uuid,p_target text,p_snapshot jsonb) returns boolean
language sql security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.record_published_campaign_redirect(p_code,p_scope,p_owner,p_target,p_snapshot) else false end
$f$;
revoke all on function public.dalil_communications_campaign_redirect(text,text,uuid,text,jsonb) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_redirect(text,text,uuid,text,jsonb) to service_role;

create function public.dalil_communications_campaign_public_rate(p_scope text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.enabled) then dalil_communications_internal.take_request_slot('public-links') else false end
$f$;
revoke all on function public.dalil_communications_campaign_public_rate(text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_campaign_public_rate(text) to service_role;

create function public.dalil_communications_manual_base(p_scope text,p_owner uuid,p_session uuid,p_draft uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_manual_base(p_scope,p_owner,p_session,p_draft) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_manual_base(text,uuid,uuid,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_manual_base(text,uuid,uuid,uuid) to service_role;

create function public.dalil_communications_manual_snapshot(p_scope text,p_owner uuid,p_session uuid,p_draft uuid,p_key text,p_coordinate text,p_notice text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_manual_snapshot(p_scope,p_owner,p_session,p_draft,p_key,p_coordinate,p_notice) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_manual_snapshot(text,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_manual_snapshot(text,uuid,uuid,uuid,text,text,text) to service_role;

create function public.dalil_communications_withdraw_challenge(p_scope text,p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.pilot_manual_challenge(p_scope,p_id) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_withdraw_challenge(text,uuid) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_withdraw_challenge(text,uuid) to service_role;

create function public.dalil_communications_withdraw_descriptor(p_scope text,p_digest text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p_digest ~ '^[0-9a-f]{64}$' then dalil_communications_internal.pilot_withdraw_descriptor(p_scope,p_digest) else null::jsonb end
$f$;
revoke all on function public.dalil_communications_withdraw_descriptor(text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_withdraw_descriptor(text,text) to service_role;

create function public.dalil_communications_withdraw_consent(p_scope text,p_digest text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and p_digest ~ '^[0-9a-f]{64}$' then dalil_communications_internal.pilot_withdraw_consent(p_scope,p_digest) else false end
$f$;
revoke all on function public.dalil_communications_withdraw_consent(text,text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_withdraw_consent(text,text) to service_role;

create function public.dalil_communications_recipient_rate(p_scope text) returns boolean
language sql security invoker set search_path='' as $f$
 select case when p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' then dalil_communications_internal.take_request_slot('recipient-consent') else false end
$f$;
revoke all on function public.dalil_communications_recipient_rate(text) from public,anon,authenticated,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_recipient_rate(text) to service_role;

-- Fail the transaction on accidental effective grants or elevated execution.
do $verify$
declare f regprocedure;
begin
 foreach f in array array['public.dalil_communications_campaign_find(text,text)'::regprocedure,'public.dalil_communications_campaign_list(text,uuid,uuid)'::regprocedure,'public.dalil_communications_campaign_change(text,uuid,uuid,text,text,text,text)'::regprocedure,'public.dalil_communications_campaign_publication(text,uuid)'::regprocedure,'public.dalil_communications_campaign_redirect(text,text,uuid,text,jsonb)'::regprocedure,'public.dalil_communications_campaign_public_rate(text)'::regprocedure,'public.dalil_communications_manual_base(text,uuid,uuid,uuid)'::regprocedure,'public.dalil_communications_manual_snapshot(text,uuid,uuid,uuid,text,text,text)'::regprocedure,'public.dalil_communications_withdraw_challenge(text,uuid)'::regprocedure,'public.dalil_communications_withdraw_descriptor(text,text)'::regprocedure,'public.dalil_communications_withdraw_consent(text,text)'::regprocedure,'public.dalil_communications_recipient_rate(text)'::regprocedure] loop
  if has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute') or has_function_privilege('dalil_hosted_reminder_registrar',f,'execute') or not has_function_privilege('service_role',f,'execute') or exists(select 1 from pg_proc where oid=f and prosecdef) then raise exception 'unexpected access to communications RPC'; end if;
 end loop;
end $verify$;
notify pgrst,'reload schema';
commit;
