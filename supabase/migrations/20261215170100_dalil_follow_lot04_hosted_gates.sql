-- Additional closed-by-default hosted candidate. Apply only to an isolated test database.
-- The rev2 follower core is NOT rewritten. No active release row is seeded.
begin;
create table dalil_follow_internal.hosted_release (
 scope_id text primary key references dalil_follow_internal.pilot_scopes(scope_id),
 approved_at timestamptz not null,
 expires_at timestamptz not null,
 legacy_pilot_exception boolean not null default false,
 check(expires_at>approved_at and expires_at<=approved_at+interval '24 hours')
);
alter table dalil_follow_internal.hosted_release enable row level security;
revoke all on dalil_follow_internal.hosted_release from public,anon,authenticated,service_role;
-- SELECT + limited UPDATE are required by PostgreSQL row-locking syntax. No
-- approved/expiry/exception fields may be modified by the runtime role through this grant.
grant select on dalil_follow_internal.hosted_release to service_role;
grant update(scope_id) on dalil_follow_internal.hosted_release to service_role;
grant update(scope_id) on dalil_follow_internal.pilot_scopes to service_role;
create function dalil_follow_internal.hosted_scope_allowed(p_scope text)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare release_row dalil_follow_internal.hosted_release%rowtype;
begin
 if p_scope is distinct from '36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text then return false; end if;
 -- A release can be closed/expired independently of the original QR and contacts pilots.
 select * into release_row from dalil_follow_internal.hosted_release where scope_id=p_scope for share;
 if not found or release_row.approved_at>clock_timestamp() or release_row.expires_at<=clock_timestamp() then return false; end if;
 -- Existing profile, QR pilot, communications pilot and maintenance are checked in this transaction.
 perform 1 from public.entreprise b where b.id=p_scope and b.approved is true and b.statut_publication='Publié' and b.statut_validation='publie' and (b.cv_business_status='published' or lower(btrim(coalesce(case when btrim(coalesce(b.formule_commerciale,'')) ~* '^(artisan|premium|[eé]lite|custom|pack personnalis)' then b.formule_commerciale else b.statut_abonnement end,''))) ~ '(artisan|premium|elite|custom|personnalis)') for share;
 if not found then return false; end if;
 perform 1 from public.dalil_business_connect_pilots b where b.scope_id=p_scope and b.enabled and b.qr_enabled for share;
 if not found then return false; end if;
 perform 1 from public.dalil_communications_pilots c join public.professional_profile_access a on a.entreprise_id=c.scope_id and a.user_id=c.pilot_owner_id where c.scope_id=p_scope and c.enabled for share of c,a;
 if not found then return false; end if;
 -- No authoritative DT maintenance mapping was established. Never infer payment
 -- from a QR tier or an old billing row; only an explicit temporary legacy test.
 if not release_row.legacy_pilot_exception or exists(select 1 from public.abonnements x where x.entreprise_id=p_scope::uuid) then return false; end if;
 perform 1 from dalil_follow_internal.pilot_scopes where scope_id=p_scope and email_enabled for share;
 return found and release_row.expires_at>clock_timestamp();
end $$;
revoke all on function dalil_follow_internal.hosted_scope_allowed(text) from public,anon,authenticated;
grant execute on function dalil_follow_internal.hosted_scope_allowed(text) to service_role;
-- Wrappers are exclusively for the new Edge route. Cancellation and withdrawal
-- intentionally do NOT use this guard and stay functional after closure.
create function public.dalil_follow_hosted_start(p_scope text,p_channel text,p_key text,p_id uuid,p_digest text,p_envelope jsonb,p_notice text,p_locale text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not dalil_follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unavailable'); end if;
 r:=public.dalil_follow_start(p_scope,p_channel,p_key,p_id,p_digest,p_envelope,p_notice,p_locale,p_withdraw);
 if r->>'status'='pending' and not dalil_follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
create function public.dalil_follow_hosted_confirm(p_scope text,p_channel text,p_key text,p_id uuid,p_digest text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare r jsonb;
begin
 if not dalil_follow_internal.hosted_scope_allowed(p_scope) then return jsonb_build_object('status','unconfirmed'); end if;
 r:=public.dalil_follow_confirm(p_scope,p_channel,p_key,p_id,p_digest,p_withdraw);
 if r->>'status'='allowed' and not dalil_follow_internal.hosted_scope_allowed(p_scope) then raise exception 'follow_release_closed' using errcode='42501'; end if;
 return r;
end $$;
-- Separate reader for the Edge readiness check; no entitlement data or release timestamps exposed.
create function public.dalil_follow_hosted_ready(p_scope text)
returns boolean language sql security invoker set search_path=pg_catalog as $$
 select dalil_follow_internal.hosted_scope_allowed(p_scope);
$$;
revoke all on function public.dalil_follow_hosted_start(text,text,text,uuid,text,jsonb,text,text,text),public.dalil_follow_hosted_confirm(text,text,text,uuid,text,text),public.dalil_follow_hosted_ready(text) from public,anon,authenticated;
grant execute on function public.dalil_follow_hosted_start(text,text,text,uuid,text,jsonb,text,text,text),public.dalil_follow_hosted_confirm(text,text,text,uuid,text,text),public.dalil_follow_hosted_ready(text) to service_role;
commit;
