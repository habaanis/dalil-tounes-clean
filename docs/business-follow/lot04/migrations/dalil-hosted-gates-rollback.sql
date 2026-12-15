-- Close only the new release and remove new RPCs; retain release history and all consent data.
begin;
update dalil_follow_internal.pilot_scopes set email_enabled=false where scope_id in (select scope_id from dalil_follow_internal.hosted_release);
revoke update(scope_id) on dalil_follow_internal.pilot_scopes from service_role;
revoke update(scope_id) on dalil_follow_internal.hosted_release from service_role;
drop function if exists public.dalil_follow_hosted_start(text,text,text,uuid,text,jsonb,text,text,text);
drop function if exists public.dalil_follow_hosted_confirm(text,text,text,uuid,text,text);
drop function if exists public.dalil_follow_hosted_ready(text);
drop function if exists dalil_follow_internal.hosted_scope_allowed(text);
-- Hosted release table retained (all new writes disabled by removal of hosted wrappers).
commit;
