-- Release follow-up: suspension/revocation never silently restores push consent.
begin;
do $guard$ begin
 if to_regnamespace('dalil_opportunities_pilot') is null or to_regclass('dalil_opportunities_pilot.release_scope') is null then raise exception 'release_required';end if;
end $guard$;
create function dalil_opportunities_pilot.revoke_on_suspension() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if not new.enabled or not new.opted_in then
  update dalil_opportunities_pilot.push_devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp()
  where scope_id=new.scope_id and revoked_at is null;
  update dalil_opportunities_pilot.push_queue set state='skipped',resolved_at=clock_timestamp()
  where scope_id=new.scope_id and state in ('pending','retry');
 end if;
 return new;
end $f$;
create trigger revoke_on_suspension after update of enabled,opted_in on dalil_opportunities_pilot.wallets for each row execute function dalil_opportunities_pilot.revoke_on_suspension();
revoke all on function dalil_opportunities_pilot.revoke_on_suspension() from public,anon,authenticated,service_role;
grant execute on function dalil_opportunities_pilot.revoke_on_suspension() to service_role;
commit;
