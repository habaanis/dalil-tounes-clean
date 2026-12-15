-- Safe schema rollback for Dalil candidate. Run only after routing is rolled back and on an approved target.
-- Never deletes consent events, challenge hashes, unsubscribe hashes, or user records.
-- After this rollback, restore the pre-deployment expires_at column ACL from the recorded preflight.
-- Revoke its service_role UPDATE grant only if it was absent before the candidate.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
lock table dalil_communications_internal.consent_challenges in access exclusive mode;
do $guard$
begin
 if exists(select 1 from dalil_communications_internal.consent_challenges where email_code_ref is not null
   and confirmed_at is null and withdrawn_at is null and expires_at>clock_timestamp()) then
  raise exception 'active OTP exists; wait until all 15-minute codes expire before rollback';
 end if;
end $guard$;
revoke all on function public.dalil_communications_email_code_start(text,text,uuid,text,text,text,text,text,uuid),
 public.dalil_communications_email_code_verify(text,uuid,text,uuid,text,text),
 public.dalil_communications_email_code_confirm(text,uuid,uuid,text,text,text,text,boolean) from public,anon,authenticated,authenticator,service_role;
drop function public.dalil_communications_email_code_start(text,text,uuid,text,text,text,text,text,uuid);
drop function public.dalil_communications_email_code_verify(text,uuid,text,uuid,text,text);
drop function public.dalil_communications_email_code_confirm(text,uuid,uuid,text,text,text,text,boolean);
drop index if exists dalil_communications_internal.consent_challenges_email_code_ref_unique;
alter table dalil_communications_internal.consent_challenges drop constraint if exists consent_challenges_email_code_attempts_range;
alter table dalil_communications_internal.consent_challenges drop column email_code_ref,drop column email_code_attempts,drop column email_code_verified_at;
notify pgrst,'reload schema';
commit;
