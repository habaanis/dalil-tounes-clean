-- CANDIDATE ONLY: do not apply before disposable SQL/Auth recipe and review.
-- Service-only fixed-scope bridges; no new table grants, no pilot activation, no sending.
-- Withdrawal intentionally does not depend on an enabled professional or campaign.
begin;

-- Hosted-only preflight: the release hold remains in place.
do $release_guard$
begin
 if not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))')
 or exists(select 1 from public.dalil_communications_pilots)
 or exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled)
 or exists(select 1 from dalil_communications_internal.consent_challenges)
 or exists(select 1 from dalil_communications_internal.consent_events)
 then raise exception 'inactive communications installation guard failed'; end if;
end $release_guard$;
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
-- Remove inherited default grants from the ten integration roles ONLY on
-- the exact 26 Communications RPCs and five empty Communications tables.
-- Preserve role defaults and all unrelated Whalesync objects and permissions.
do $isolate_whalesync$
declare f record; t record; r record; a record;
begin
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('dalil_communications_campaign_find','dalil_communications_campaign_list','dalil_communications_campaign_change','dalil_communications_campaign_publication','dalil_communications_campaign_redirect','dalil_communications_campaign_public_rate','dalil_communications_manual_base','dalil_communications_manual_snapshot','dalil_communications_withdraw_challenge','dalil_communications_withdraw_descriptor','dalil_communications_withdraw_consent','dalil_communications_recipient_rate','dalil_communications_boutique_results','dalil_communications_create_draft','dalil_communications_reminder_access','dalil_communications_reminder_confirm','dalil_communications_reminder_issue','dalil_communications_reminder_rate','dalil_communications_reminder_session','dalil_communications_reminder_status','dalil_communications_worker_ack','dalil_communications_worker_begin','dalil_communications_worker_claim','dalil_communications_worker_consume','dalil_communications_worker_due','dalil_communications_worker_read'))<>26 then raise exception 'unexpected communications RPC inventory'; end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname in ('dalil_communications_drafts','dalil_communications_draft_recipients','dalil_communications_history','dalil_communications_opportunities','dalil_communications_pilots'))<>5 then raise exception 'unexpected communications table inventory'; end if;
 if exists(select 1 from public.dalil_communications_drafts) or exists(select 1 from public.dalil_communications_draft_recipients) or exists(select 1 from public.dalil_communications_history) or exists(select 1 from public.dalil_communications_opportunities) then raise exception 'communications tables no longer empty'; end if;
 for r in select oid,rolname from pg_roles where rolname like 'whalesync_service_account_%' loop
  for f in select p.oid,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('dalil_communications_campaign_find','dalil_communications_campaign_list','dalil_communications_campaign_change','dalil_communications_campaign_publication','dalil_communications_campaign_redirect','dalil_communications_campaign_public_rate','dalil_communications_manual_base','dalil_communications_manual_snapshot','dalil_communications_withdraw_challenge','dalil_communications_withdraw_descriptor','dalil_communications_withdraw_consent','dalil_communications_recipient_rate','dalil_communications_boutique_results','dalil_communications_create_draft','dalil_communications_reminder_access','dalil_communications_reminder_confirm','dalil_communications_reminder_issue','dalil_communications_reminder_rate','dalil_communications_reminder_session','dalil_communications_reminder_status','dalil_communications_worker_ack','dalil_communications_worker_begin','dalil_communications_worker_claim','dalil_communications_worker_consume','dalil_communications_worker_due','dalil_communications_worker_read') loop
   if exists(select 1 from pg_proc p cross join lateral aclexplode(p.proacl) acl where p.oid=f.oid and acl.grantee=r.oid) then
    execute format('revoke all privileges on function public.%I(%s) from %I restrict',f.proname,f.args,r.rolname);
   end if;
   if has_function_privilege(r.oid,f.oid,'execute') then raise exception 'unexpected remaining integration function access'; end if;
  end loop;
  for t in select c.oid,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname in ('dalil_communications_drafts','dalil_communications_draft_recipients','dalil_communications_history','dalil_communications_opportunities','dalil_communications_pilots') loop
   if exists(select 1 from pg_class c cross join lateral aclexplode(c.relacl) acl where c.oid=t.oid and acl.grantee=r.oid) then
    execute format('revoke all privileges on table public.%I from %I restrict',t.relname,r.rolname);
   end if;
   if has_table_privilege(r.oid,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') or has_any_column_privilege(r.oid,t.oid,'SELECT,INSERT,UPDATE,REFERENCES') then raise exception 'unexpected remaining integration table access'; end if;
  end loop;
 end loop;
end $isolate_whalesync$;

-- Fail closed if hosted default privileges differ from the disposable fixture.
do $role_guard$
declare f oid;
begin
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('dalil_communications_campaign_find','dalil_communications_campaign_list','dalil_communications_campaign_change','dalil_communications_campaign_publication','dalil_communications_campaign_redirect','dalil_communications_campaign_public_rate','dalil_communications_manual_base','dalil_communications_manual_snapshot','dalil_communications_withdraw_challenge','dalil_communications_withdraw_descriptor','dalil_communications_withdraw_consent','dalil_communications_recipient_rate'))<>12 then raise exception 'unexpected bridge count'; end if;
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('dalil_communications_campaign_find','dalil_communications_campaign_list','dalil_communications_campaign_change','dalil_communications_campaign_publication','dalil_communications_campaign_redirect','dalil_communications_campaign_public_rate','dalil_communications_manual_base','dalil_communications_manual_snapshot','dalil_communications_withdraw_challenge','dalil_communications_withdraw_descriptor','dalil_communications_withdraw_consent','dalil_communications_recipient_rate') loop
  if exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f and a.privilege_type='EXECUTE' and a.grantee not in (p.proowner,'service_role'::regrole::oid))
  or has_function_privilege('authenticator',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute') or has_function_privilege('dalil_hosted_reminder_registrar',f,'execute') or not has_function_privilege('service_role',f,'execute')
  or exists(select 1 from pg_proc where oid=f and (prosecdef or not coalesce(proconfig @> array['search_path=""'],false))) then raise exception 'unexpected execute grants on communications RPC'; end if;
 end loop;
end $role_guard$;

commit;
