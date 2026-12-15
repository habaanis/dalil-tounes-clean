-- Close only the new release and remove new RPCs; retain release history and all consent data.
begin;
update lienora_follow_internal.pilot_scopes set email_enabled=false where scope_id in (select scope_id from lienora_follow_internal.hosted_release);
revoke update(scope_id) on lienora_follow_internal.pilot_scopes from service_role;
revoke update(scope_id) on lienora_follow_internal.hosted_release from service_role;
drop function if exists public.lienora_follow_hosted_start(uuid,text,text,uuid,text,jsonb,text,text,text);
drop function if exists public.lienora_follow_hosted_confirm(uuid,text,text,uuid,text,text);
drop function if exists public.lienora_follow_hosted_ready(uuid);
drop function if exists lienora_follow_internal.hosted_scope_allowed(uuid);
-- Hosted release table retained (all new writes disabled by removal of hosted wrappers).
commit;
