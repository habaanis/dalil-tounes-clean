-- Additional read-only RPC candidates; NOT applied. Preserve validated base SQL byte-for-byte.
begin;
create function public.__PREFIX___follow_pilot_status(p_scope __SCOPE__)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select coalesce((select jsonb_build_object('status','available','scope',p_scope::text,'followEnabled',email_enabled,'emailEnabled',email_enabled)
 from __PREFIX___follow_internal.pilot_scopes where scope_id=p_scope and p_scope='__PILOT__'::__SCOPE__),jsonb_build_object('status','unavailable'));
$$;
-- One snapshot for confirmed withdrawals across the legacy contact and new follower registries.
-- No contact data, raw addresses, envelopes, or HMAC keys returned. Not an authorization to dispatch.
create function public.__PREFIX___follow_cross_status(p_scope __SCOPE__,p_legacy_key text,p_follow_key text)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select case when p_scope is distinct from '__PILOT__'::__SCOPE__ or p_legacy_key is null or p_legacy_key !~ '^[0-9a-f]{64}$' or p_follow_key is null or p_follow_key !~ '^[0-9a-f]{64}$' or p_legacy_key=p_follow_key then jsonb_build_object('status','unavailable') else
 jsonb_build_object('status','available','scope',p_scope::text,
 'legacyBlocked',exists(select 1 from __PREFIX___communications_internal.consent_events e where e.scope_id=p_scope and e.channel='email' and e.destination_key=p_legacy_key and (e.status is distinct from 'allowed' or e.purpose is distinct from 'marketing' or e.recorded_at>statement_timestamp())),
 'followBlocked',exists(select 1 from __PREFIX___follow_internal.consent_events e where e.scope_id=p_scope and e.channel='email' and e.destination_key=p_follow_key and e.event='revoked'),
 'current',(select jsonb_build_object('state',f.state,'explicit',f.explicit,'notice',f.notice,'proofId',f.proof_id,'confirmedAt',f.confirmed_at,'expiresAt',f.expires_at) from __PREFIX___follow_internal.followers f where f.scope_id=p_scope and f.channel='email' and f.destination_key=p_follow_key)) end;
$$;
revoke all on function public.__PREFIX___follow_pilot_status(__SCOPE__) from public,anon,authenticated;
revoke all on function public.__PREFIX___follow_cross_status(__SCOPE__,text,text) from public,anon,authenticated;
grant execute on function public.__PREFIX___follow_pilot_status(__SCOPE__) to service_role;
grant execute on function public.__PREFIX___follow_cross_status(__SCOPE__,text,text) to service_role;
commit;
