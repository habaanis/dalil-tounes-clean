-- Candidate email OTP extension. Apply only to the loopback disposable fixture.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

alter table dalil_communications_internal.consent_challenges
 add column email_code_ref uuid,
 add column email_code_attempts smallint not null default 0,
 add column email_code_verified_at timestamptz,
 add constraint consent_challenges_email_code_attempts_range check(email_code_attempts between 0 and 5);
create unique index consent_challenges_email_code_ref_unique
 on dalil_communications_internal.consent_challenges(email_code_ref) where email_code_ref is not null;
grant select(email_code_ref,email_code_attempts,email_code_verified_at),update(email_code_ref,email_code_attempts,email_code_verified_at,expires_at)
 on dalil_communications_internal.consent_challenges to service_role;

-- Pending long-code confirmations become unusable, while all consent and withdrawal history remains intact.
update dalil_communications_internal.consent_challenges
 set expires_at=greatest(requested_at+interval '1 microsecond',clock_timestamp())
 where channel='email' and email_code_ref is null and confirmed_at is null and withdrawn_at is null
   and expires_at>clock_timestamp();

-- Consumes the same single-use invitation and creates a short-code challenge atomically.
create function public.dalil_communications_email_code_start(
 p_scope text,p_invitation text,p_contact uuid,p_key text,p_email text,p_notice text,p_confirm text,p_withdraw text,p_code_ref uuid
) returns boolean language plpgsql volatile security invoker set search_path='' as $f$
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or p_code_ref is null
 or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$' or coalesce(p_withdraw,'') !~ '^[0-9a-f]{64}$' then return false;end if;
 -- Match the existing per-scope lock used by email_start before reading the cooldown.
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:scope:'||p_scope::text,0));
 if coalesce(p_key,'') !~ '^[0-9a-f]{64}$' then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||p_scope::text||':email:'||p_key,0));
 if exists(select 1 from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.channel='email'
   and q.destination_key=p_key and q.requested_at>clock_timestamp()-interval '60 seconds') then return false;end if;
 if not public.dalil_communications_email_start(p_scope,p_invitation,p_contact,p_key,p_email,p_notice,p_confirm,p_withdraw) then return false;end if;
 update dalil_communications_internal.consent_challenges set email_code_ref=p_code_ref,email_code_attempts=0,email_code_verified_at=null
  where scope_id=p_scope and channel='email' and confirm_hash=p_confirm and confirmed_at is null and withdrawn_at is null;
 if not found then raise exception 'otp challenge binding failed';end if;
 -- Replacing a request expires older pending codes for this exact destination, not consent or withdrawal history.
 update dalil_communications_internal.consent_challenges set expires_at=greatest(requested_at+interval '1 microsecond',clock_timestamp())
  where scope_id=p_scope and channel='email' and destination_key=p_key and confirm_hash<>p_confirm
   and confirmed_at is null and withdrawn_at is null and expires_at>clock_timestamp();
 return true;
end $f$;

-- Bound verification: destination lock before row lock; at most five attempts can be committed.
create function public.dalil_communications_email_code_verify(p_scope text,p_code_ref uuid,p_confirm text,p_contact uuid,p_email text,p_key text)
 returns boolean language plpgsql volatile security invoker set search_path='' as $f$
declare q dalil_communications_internal.consent_challenges%rowtype;
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or p_code_ref is null or p_contact is null or p_email is null or length(p_email) not between 1 and 254
 or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$' or coalesce(p_key,'') !~ '^[0-9a-f]{64}$' then return false;end if;
 -- A reference belonging to another contact or address must not consume an attempt.
 perform 1 from dalil_communications_internal.consent_challenges where scope_id=p_scope and channel='email' and email_code_ref=p_code_ref and contact_id=p_contact and destination_key=p_key;
 if not found then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||p_scope::text||':email:'||p_key,0));
 perform 1 from public.dalil_business_connect_contacts c where c.id=p_contact and c.scope_id=p_scope and lower(btrim(c.email))=p_email for share;
 if not found then return false;end if;
 if not exists(select 1 from public.dalil_business_connect_pilots where scope_id=p_scope and enabled)
 or not exists(select 1 from public.dalil_communications_pilots where scope_id=p_scope and enabled) then return false;end if;
 select * into q from dalil_communications_internal.consent_challenges where scope_id=p_scope and channel='email' and email_code_ref=p_code_ref and contact_id=p_contact and destination_key=p_key for update;
 if not found or q.confirmed_at is not null or q.withdrawn_at is not null or q.expires_at<=clock_timestamp() then return false;end if;
 if q.email_code_verified_at is not null then return q.confirm_hash=p_confirm and q.email_code_attempts between 1 and 5;end if;
 if q.email_code_attempts>=5 then return false;end if;
 update dalil_communications_internal.consent_challenges
  set email_code_attempts=email_code_attempts+1,
      email_code_verified_at=case when confirm_hash=p_confirm then clock_timestamp() else null end
  where id=q.id;
 return q.confirm_hash=p_confirm;
end $f$;

-- Confirmation rechecks current destination, explicit choice and the successful one-use challenge.
create function public.dalil_communications_email_code_confirm(
 p_scope text,p_code_ref uuid,p_contact uuid,p_email text,p_confirm text,p_key text,p_notice text,p_explicit boolean
) returns boolean language plpgsql volatile security invoker set search_path='' as $f$
declare q dalil_communications_internal.consent_challenges%rowtype;
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or p_explicit is distinct from true or p_code_ref is null
 or p_notice is distinct from 'communications-marketing-v1' or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$'
 or coalesce(p_key,'') !~ '^[0-9a-f]{64}$' or p_email is null or length(p_email) not between 1 and 254 then return false;end if;
 -- Preserve the destination -> contact -> challenge order shared with the existing engine.
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||p_scope::text||':email:'||p_key,0));
 perform 1 from public.dalil_business_connect_contacts c where c.id=p_contact and c.scope_id=p_scope and lower(btrim(c.email))=p_email for share;
 if not found then return false;end if;
 select * into q from dalil_communications_internal.consent_challenges
  where scope_id=p_scope and channel='email' and email_code_ref=p_code_ref and contact_id=p_contact and destination_key=p_key for update;
 if not found or q.contact_id is distinct from p_contact or q.confirm_hash is distinct from p_confirm
 or q.destination_key is distinct from p_key or q.notice_version is distinct from p_notice
 or q.email_code_verified_at is null or q.email_code_attempts not between 1 and 5
 or q.expires_at<=clock_timestamp() or q.confirmed_at is not null or q.withdrawn_at is not null then return false;end if;
 return public.dalil_communications_email_confirm(p_scope,p_contact,p_email,p_confirm,p_key,p_notice,true);
end $f$;

revoke all on function public.dalil_communications_email_code_start(text,text,uuid,text,text,text,text,text,uuid),
 public.dalil_communications_email_code_verify(text,uuid,text,uuid,text,text),
 public.dalil_communications_email_code_confirm(text,uuid,uuid,text,text,text,text,boolean)
 from public,anon,authenticated,authenticator,service_role;
grant execute on function public.dalil_communications_email_code_start(text,text,uuid,text,text,text,text,text,uuid),
 public.dalil_communications_email_code_verify(text,uuid,text,uuid,text,text),
 public.dalil_communications_email_code_confirm(text,uuid,uuid,text,text,text,text,boolean) to service_role;

do $guard$
declare f oid;
begin
 foreach f in array array[
  'public.dalil_communications_email_code_start(text,text,uuid,text,text,text,text,text,uuid)'::regprocedure::oid,
  'public.dalil_communications_email_code_verify(text,uuid,text,uuid,text,text)'::regprocedure::oid,
  'public.dalil_communications_email_code_confirm(text,uuid,uuid,text,text,text,text,boolean)'::regprocedure::oid
 ] loop
  if exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f and a.privilege_type='EXECUTE' and a.grantee not in (p.proowner,'service_role'::regrole::oid))
  or not has_function_privilege('service_role',f,'execute') or has_function_privilege('anon',f,'execute')
  or has_function_privilege('authenticated',f,'execute') or has_function_privilege('authenticator',f,'execute')
  or exists(select 1 from pg_proc where oid=f and (prosecdef or not coalesce(proconfig @> array['search_path=""'],false))) then raise exception 'unsafe email OTP RPC ACL';end if;
 end loop;
end $guard$;
notify pgrst,'reload schema';
commit;
