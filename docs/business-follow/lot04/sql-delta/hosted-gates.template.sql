-- Additional closed-by-default hosted candidate. Apply only to an isolated test database.
-- The rev2 follower core is NOT rewritten. No active release row is seeded.
begin;
create table __PREFIX___follow_internal.hosted_release (
 scope_id __SCOPE__ primary key references __PREFIX___follow_internal.pilot_scopes(scope_id),
 approved_at timestamptz not null,
 expires_at timestamptz not null,
 legacy_pilot_exception boolean not null default false,
 check(expires_at>approved_at and expires_at<=approved_at+interval '24 hours')
);
alter table __PREFIX___follow_internal.hosted_release enable row level security;
revoke all on __PREFIX___follow_internal.hosted_release from public,anon,authenticated,service_role;
-- SELECT + limited UPDATE are required by PostgreSQL row-locking syntax. No
-- approved/expiry/exception fields may be modified by the runtime role through this grant.
grant select on __PREFIX___follow_internal.hosted_release to service_role;
grant update(scope_id) on __PREFIX___follow_internal.hosted_release to service_role;
grant update(scope_id) on __PREFIX___follow_internal.pilot_scopes to service_role;
create function __PREFIX___follow_internal.hosted_scope_allowed(p_scope __SCOPE__)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare release_row __PREFIX___follow_internal.hosted_release%rowtype;
begin
 if p_scope is distinct from '__PILOT__'::__SCOPE__ then return false; end if;
 -- A release can be closed/expired independently of the original QR and contacts pilots.
 select * into release_row from __PREFIX___follow_internal.hosted_release where scope_id=p_scope for share;
 if not found or release_row.approved_at>clock_timestamp() or release_row.expires_at<=clock_timestamp() then return false; end if;
 -- Existing profile, QR pilot, communications pilot and maintenance are checked in this transaction.
 __GUARD__
 perform 1 from __PREFIX___follow_internal.pilot_scopes where scope_id=p_scope and email_enabled for share;
 return found and release_row.expires_at>clock_timestamp();
end $$;
revoke all on function __PREFIX___follow_internal.hosted_scope_allowed(__SCOPE__) from public,anon,authenticated;
grant execute on function __PREFIX___follow_internal.hosted_scope_allowed(__SCOPE__) to service_role;
-- Wrappers are exclusively for the new Edge route. Cancellation and withdrawal
-- intentionally do NOT use this guard and stay functional after closure.
create function public.__PREFIX___follow_hosted_start(p_scope __SCOPE__,p_channel text,p_key text,p_id uuid,p_digest text,p_envelope jsonb,p_notice text,p_locale text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not __PREFIX___follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unavailable'); end if;
 r:=public.__PREFIX___follow_start(p_scope,p_channel,p_key,p_id,p_digest,p_envelope,p_notice,p_locale,p_withdraw);
 if r->>'status'='pending' and not __PREFIX___follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
create function public.__PREFIX___follow_hosted_confirm(p_scope __SCOPE__,p_channel text,p_key text,p_id uuid,p_digest text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not __PREFIX___follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unconfirmed'); end if;
 r:=public.__PREFIX___follow_confirm(p_scope,p_channel,p_key,p_id,p_digest,p_withdraw);
 if r->>'status'='allowed' and not __PREFIX___follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
-- Separate reader for the Edge readiness check; no entitlement data or release timestamps exposed.
create function public.__PREFIX___follow_hosted_ready(p_scope __SCOPE__)
returns boolean language sql security invoker set search_path=pg_catalog as $$
 select __PREFIX___follow_internal.hosted_scope_allowed(p_scope);
$$;
revoke all on function public.__PREFIX___follow_hosted_start(__SCOPE__,text,text,uuid,text,jsonb,text,text,text),public.__PREFIX___follow_hosted_confirm(__SCOPE__,text,text,uuid,text,text),public.__PREFIX___follow_hosted_ready(__SCOPE__) from public,anon,authenticated;
grant execute on function public.__PREFIX___follow_hosted_start(__SCOPE__,text,text,uuid,text,jsonb,text,text,text),public.__PREFIX___follow_hosted_confirm(__SCOPE__,text,text,uuid,text,text),public.__PREFIX___follow_hosted_ready(__SCOPE__) to service_role;
commit;
