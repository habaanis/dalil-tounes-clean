-- Additional closed-by-default hosted candidate. Apply only to an isolated test database.
-- The rev2 follower core is NOT rewritten. No active release row is seeded.
begin;
create table lienora_follow_internal.hosted_release (
 scope_id uuid primary key references lienora_follow_internal.pilot_scopes(scope_id),
 approved_at timestamptz not null,
 expires_at timestamptz not null,
 legacy_pilot_exception boolean not null default false,
 check(expires_at>approved_at and expires_at<=approved_at+interval '24 hours')
);
alter table lienora_follow_internal.hosted_release enable row level security;
revoke all on lienora_follow_internal.hosted_release from public,anon,authenticated,service_role;
-- SELECT + limited UPDATE are required by PostgreSQL row-locking syntax. No
-- approved/expiry/exception fields may be modified by the runtime role through this grant.
grant select on lienora_follow_internal.hosted_release to service_role;
grant update(scope_id) on lienora_follow_internal.hosted_release to service_role;
grant update(scope_id) on lienora_follow_internal.pilot_scopes to service_role;
create function lienora_follow_internal.hosted_scope_allowed(p_scope uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare release_row lienora_follow_internal.hosted_release%rowtype;
begin
 if p_scope is distinct from '4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid then return false; end if;
 -- A release can be closed/expired independently of the original QR and contacts pilots.
 select * into release_row from lienora_follow_internal.hosted_release where scope_id=p_scope for share;
 if not found or release_row.approved_at>clock_timestamp() or release_row.expires_at<=clock_timestamp() then return false; end if;
 -- Existing profile, QR pilot, communications pilot and maintenance are checked in this transaction.
 perform 1 from public.business_profiles b where b.id=p_scope and b.status='published' and b.published_at is not null and b.published_at<=clock_timestamp() for share;
 if not found then return false; end if;
 perform 1 from public.lienora_business_connect_pilots b where b.scope_id=p_scope and b.enabled and b.qr_enabled for share;
 if not found then return false; end if;
 perform 1 from public.lienora_communications_pilots c join public.lienora_client_access a on a.profile_id=c.scope_id where c.scope_id=p_scope and c.enabled for share of c,a;
 if not found then return false; end if;
 perform 1 from public.lienora_service_terms t where t.profile_id=p_scope and not t.test_mode for share;
 if found then
  if (select count(*) from public.lienora_service_terms t where t.profile_id=p_scope and not t.test_mode)<>1 or exists(select 1 from public.lienora_service_terms t where t.profile_id=p_scope and not t.test_mode and (t.is_paid is distinct from true or t.service_ends_at<=clock_timestamp())) then return false; end if;
 elsif not release_row.legacy_pilot_exception then return false; end if;
 perform 1 from lienora_follow_internal.pilot_scopes where scope_id=p_scope and email_enabled for share;
 return found and release_row.expires_at>clock_timestamp();
end $$;
revoke all on function lienora_follow_internal.hosted_scope_allowed(uuid) from public,anon,authenticated;
grant execute on function lienora_follow_internal.hosted_scope_allowed(uuid) to service_role;
-- Wrappers are exclusively for the new Edge route. Cancellation and withdrawal
-- intentionally do NOT use this guard and stay functional after closure.
create function public.lienora_follow_hosted_start(p_scope uuid,p_channel text,p_key text,p_id uuid,p_digest text,p_envelope jsonb,p_notice text,p_locale text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not lienora_follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unavailable'); end if;
 r:=public.lienora_follow_start(p_scope,p_channel,p_key,p_id,p_digest,p_envelope,p_notice,p_locale,p_withdraw);
 if r->>'status'='pending' and not lienora_follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
create function public.lienora_follow_hosted_confirm(p_scope uuid,p_channel text,p_key text,p_id uuid,p_digest text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not lienora_follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unconfirmed'); end if;
 r:=public.lienora_follow_confirm(p_scope,p_channel,p_key,p_id,p_digest,p_withdraw);
 if r->>'status'='allowed' and not lienora_follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
-- Separate reader for the Edge readiness check; no entitlement data or release timestamps exposed.
create function public.lienora_follow_hosted_ready(p_scope uuid)
returns boolean language sql security invoker set search_path=pg_catalog as $$
 select lienora_follow_internal.hosted_scope_allowed(p_scope);
$$;
revoke all on function public.lienora_follow_hosted_start(uuid,text,text,uuid,text,jsonb,text,text,text),public.lienora_follow_hosted_confirm(uuid,text,text,uuid,text,text),public.lienora_follow_hosted_ready(uuid) from public,anon,authenticated;
grant execute on function public.lienora_follow_hosted_start(uuid,text,text,uuid,text,jsonb,text,text,text),public.lienora_follow_hosted_confirm(uuid,text,text,uuid,text,text),public.lienora_follow_hosted_ready(uuid) to service_role;
commit;
