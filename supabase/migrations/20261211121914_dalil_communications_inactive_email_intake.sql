-- Dalil Tounes only. REVIEW DRAFT: not a migration, do not install before local SQL/Auth/REST recipe.
-- No activation, credential, email delivery or browser grant.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $preflight$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.dalil_communications_pilots'::regclass and conname='communications_release_hold' and convalidated and pg_get_constraintdef(oid)='CHECK ((NOT enabled))')
 or exists(select 1 from public.dalil_communications_pilots)
 or exists(select 1 from dalil_communications_internal.consent_challenges)
 or exists(select 1 from dalil_communications_internal.consent_events)
 or exists(select 1 from dalil_communications_internal.hosted_reminder_control where enabled or worker_enabled or schedule_enabled)
 or exists(select 1 from cron.job where jobname='dalil-communications-reminders' and active)
 then raise exception 'inactive email installation guard failed'; end if;
end $preflight$;
create table dalil_communications_internal.email_invitations(
 invitation_hash text primary key check(invitation_hash ~ '^[0-9a-f]{64}$'),
 scope_id text not null references public.dalil_communications_pilots(scope_id) on delete restrict,
 contact_id uuid not null references public.dalil_business_connect_contacts(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 destination_key text not null check(destination_key ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default(clock_timestamp()+interval '24 hours'),
 used_at timestamptz,
 check(expires_at>created_at)
);
create index on dalil_communications_internal.email_invitations(scope_id,created_at desc);
alter table dalil_communications_internal.email_invitations enable row level security;
revoke all on dalil_communications_internal.email_invitations from public,anon,authenticated,authenticator,service_role,dalil_hosted_reminder_registrar;
grant select,delete on dalil_communications_internal.email_invitations to service_role;
grant insert(invitation_hash,scope_id,contact_id,owner_id,destination_key),update(used_at) on dalil_communications_internal.email_invitations to service_role;
-- Exact pilot and server-only Auth session. Never exposed to professional clients.
create function public.dalil_communications_email_contact(p_scope text,p_owner uuid,p_session uuid,p_contact uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','scopeId',c.scope_id::text,'id',c.id,'email',c.email)
 from public.dalil_business_connect_contacts c
 where p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and c.scope_id=p_scope and c.id=p_contact
 and c.email is not null and length(btrim(c.email)) between 1 and 254
 and dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session)
$f$;
create function public.dalil_communications_email_issue(p_scope text,p_owner uuid,p_session uuid,p_contact uuid,p_invitation text,p_key text,p_email text) returns boolean
language plpgsql volatile security invoker set search_path='' as $f$
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or coalesce(p_invitation,'') !~ '^[0-9a-f]{64}$' or coalesce(p_key,'') !~ '^[0-9a-f]{64}$'
 or p_email is null or length(p_email) not between 1 and 254 or not dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then return false;end if;
 if not dalil_communications_internal.take_request_slot('professional') then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:scope:'||p_scope::text,0));
 perform 1 from public.dalil_business_connect_contacts c where c.id=p_contact and c.scope_id=p_scope and lower(btrim(c.email))=p_email for share;
 if not found or not dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then return false;end if;
 if (select count(*) from dalil_communications_internal.email_invitations i where i.scope_id=p_scope and i.created_at>clock_timestamp()-interval '24 hours')>=10 then return false;end if;
 delete from dalil_communications_internal.email_invitations where scope_id=p_scope and expires_at<clock_timestamp()-interval '7 days';
 insert into dalil_communications_internal.email_invitations(invitation_hash,scope_id,contact_id,owner_id,destination_key)
 values(p_invitation,p_scope,p_contact,p_owner,p_key) on conflict(invitation_hash) do nothing;
 return found;
end $f$;
-- A bearer invitation binds only to its original address. No contact enumeration.
create function public.dalil_communications_email_invite_read(p_scope text,p_invitation text,p_key text,p_email text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','scopeId',c.scope_id::text,'id',c.id,'email',c.email)
 from dalil_communications_internal.email_invitations i join public.dalil_business_connect_contacts c on c.id=i.contact_id and c.scope_id=i.scope_id
 where p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and i.scope_id=p_scope and i.invitation_hash=p_invitation and i.destination_key=p_key
 and i.used_at is null and i.expires_at>statement_timestamp() and lower(btrim(c.email))=p_email
 and dalil_communications_internal.campaign_eligible(i.owner_id,p_scope)
$f$;
-- Consume the invitation AND create the unconfirmed challenge in one transaction.
-- Both issuing and starting serialize against the existing scope lock.
create function public.dalil_communications_email_start(p_scope text,p_invitation text,p_contact uuid,p_key text,p_email text,p_notice text,p_confirm text,p_withdraw text) returns boolean
language plpgsql volatile security invoker set search_path='' as $f$
declare i dalil_communications_internal.email_invitations%rowtype;
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or coalesce(p_invitation,'') !~ '^[0-9a-f]{64}$' or coalesce(p_key,'') !~ '^[0-9a-f]{64}$'
 or p_email is null or length(p_email) not between 1 and 254 or p_notice is distinct from 'communications-marketing-v1' then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:scope:'||p_scope::text,0));
 select * into i from dalil_communications_internal.email_invitations where invitation_hash=p_invitation and scope_id=p_scope for update;
 if not found or i.used_at is not null or i.expires_at<=clock_timestamp() or i.contact_id is distinct from p_contact or i.destination_key is distinct from p_key
 or not dalil_communications_internal.campaign_eligible(i.owner_id,p_scope) then return false;end if;
 perform 1 from public.dalil_business_connect_contacts c where c.id=p_contact and c.scope_id=p_scope and lower(btrim(c.email))=p_email for share;
 if not found then return false;end if;
 if (select count(*) from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.channel='email' and q.requested_at>clock_timestamp()-interval '24 hours')>=10 then return false;end if;
 if not dalil_communications_internal.start_consent_challenge(p_scope,p_contact,'email',p_key,p_notice,p_confirm,p_withdraw) then return false;end if;
 update dalil_communications_internal.email_invitations set used_at=clock_timestamp() where invitation_hash=p_invitation;
 return true;
end $f$;
create function public.dalil_communications_email_challenge(p_scope text,p_confirm text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('scopeId',q.scope_id::text,'contactId',q.contact_id,'channel','email','email',c.email,'destinationKey',q.destination_key,'confirmHash',q.confirm_hash,'noticeVersion',q.notice_version,'businessName',left(btrim(b.nom),120),'available',true)
 from dalil_communications_internal.consent_challenges q
 join public.dalil_business_connect_contacts c on c.id=q.contact_id and c.scope_id=q.scope_id
 join public.entreprise b on b.id=q.scope_id
 where p_scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and q.scope_id=p_scope and q.confirm_hash=p_confirm and q.channel='email'
 and q.notice_version='communications-marketing-v1' and q.confirmed_at is null and q.withdrawn_at is null and q.expires_at>statement_timestamp()
 and exists(select 1 from public.dalil_business_connect_pilots where scope_id=p_scope and enabled)
 and exists(select 1 from public.dalil_communications_pilots where scope_id=p_scope and enabled)
 and length(btrim(b.nom))>0
$f$;
-- The existing challenge engine controls refusal ordering, expiration and replay.
-- Lock in its existing destination order and recheck the current coordinate.
create function public.dalil_communications_email_confirm(p_scope text,p_contact uuid,p_email text,p_confirm text,p_key text,p_notice text,p_explicit boolean) returns boolean
language plpgsql volatile security invoker set search_path='' as $f$
declare q dalil_communications_internal.consent_challenges%rowtype;
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af' or p_explicit is distinct from true
 or p_notice is distinct from 'communications-marketing-v1' or coalesce(p_confirm,'') !~ '^[0-9a-f]{64}$' or coalesce(p_key,'') !~ '^[0-9a-f]{64}$'
 or p_email is null or length(p_email) not between 1 and 254 then return false;end if;
 select * into q from dalil_communications_internal.consent_challenges where scope_id=p_scope and confirm_hash=p_confirm and channel='email';
 if not found or q.contact_id is distinct from p_contact or q.destination_key is distinct from p_key then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:destination:'||p_scope::text||':email:'||p_key,0));
 perform 1 from public.dalil_business_connect_contacts c where c.id=p_contact and c.scope_id=p_scope and lower(btrim(c.email))=p_email for share;
 if not found then return false;end if;
 return dalil_communications_internal.confirm_consent_challenge(p_confirm,p_key,p_notice,true);
end $f$;
revoke all on function public.dalil_communications_email_contact(text,uuid,uuid,uuid),
 public.dalil_communications_email_issue(text,uuid,uuid,uuid,text,text,text),
 public.dalil_communications_email_invite_read(text,text,text,text),
 public.dalil_communications_email_start(text,text,uuid,text,text,text,text,text),
 public.dalil_communications_email_challenge(text,text),
 public.dalil_communications_email_confirm(text,uuid,text,text,text,text,boolean)
 from public,anon,authenticated,authenticator,service_role,dalil_hosted_reminder_registrar;
grant execute on function public.dalil_communications_email_contact(text,uuid,uuid,uuid),
 public.dalil_communications_email_issue(text,uuid,uuid,uuid,text,text,text),
 public.dalil_communications_email_invite_read(text,text,text,text),
 public.dalil_communications_email_start(text,text,uuid,text,text,text,text,text),
 public.dalil_communications_email_challenge(text,text),
 public.dalil_communications_email_confirm(text,uuid,text,text,text,text,boolean) to service_role;
-- Remove inherited default object grants only on these six newly created RPCs.
do $extra_acl$
declare f oid; g record;
begin
 foreach f in array array['public.dalil_communications_email_contact(text,uuid,uuid,uuid)'::regprocedure::oid,
 'public.dalil_communications_email_issue(text,uuid,uuid,uuid,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_invite_read(text,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_start(text,text,uuid,text,text,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_challenge(text,text)'::regprocedure::oid,
 'public.dalil_communications_email_confirm(text,uuid,text,text,text,text,boolean)'::regprocedure::oid] loop
  for g in select distinct a.grantee from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f and a.grantee not in (p.proowner,'service_role'::regrole::oid) loop
   execute format('REVOKE ALL ON FUNCTION %s FROM %s',f::regprocedure,case when g.grantee=0 then 'PUBLIC' else quote_ident(g.grantee::regrole::text) end);
  end loop;
 end loop;
end $extra_acl$;
do $guard$
declare f oid; r text;
begin
 if not exists(select 1 from pg_class where oid='dalil_communications_internal.email_invitations'::regclass and relrowsecurity) then raise exception 'invitation RLS missing';end if;
 foreach r in array array['anon','authenticated','authenticator','dalil_hosted_reminder_registrar'] loop
  if has_any_column_privilege(r,'dalil_communications_internal.email_invitations','select,insert,update,references') or has_table_privilege(r,'dalil_communications_internal.email_invitations','delete,truncate,trigger') then raise exception 'unsafe invitation table grant';end if;
 end loop;
 foreach f in array array['public.dalil_communications_email_contact(text,uuid,uuid,uuid)'::regprocedure::oid,
 'public.dalil_communications_email_issue(text,uuid,uuid,uuid,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_invite_read(text,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_start(text,text,uuid,text,text,text,text,text)'::regprocedure::oid,
 'public.dalil_communications_email_challenge(text,text)'::regprocedure::oid,
 'public.dalil_communications_email_confirm(text,uuid,text,text,text,text,boolean)'::regprocedure::oid] loop
  if exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=f and a.privilege_type='EXECUTE' and a.grantee not in (p.proowner,'service_role'::regrole::oid))
  or not has_function_privilege('service_role',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute') or has_function_privilege('authenticator',f,'execute') or has_function_privilege('dalil_hosted_reminder_registrar',f,'execute')
  or exists(select 1 from pg_proc where oid=f and (prosecdef or not coalesce(proconfig @> array['search_path=""'],false))) then raise exception 'unsafe email bridge ACL';end if;
 end loop;
end $guard$;
commit;
