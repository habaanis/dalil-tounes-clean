-- Separate server-only scheduler entry. Install only after trial migration passes.
-- No cron job is created by this file. No permanent worker token.
begin;
create function public.dalil_opportunity_trial_schedule() returns bigint
language plpgsql security invoker set search_path=pg_catalog as $f$
declare capability text;
begin
 -- Clear credentials when a pilot expires or membership is no longer valid.
 update dalil_opportunity_transport_trial.devices d set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp()
 where d.revoked_at is null and not dalil_opportunity_transport_trial.allowed(d.actor,d.scope_id);
 perform public.dalil_opportunity_trial_worker_dispatch('push_tick','[]'::jsonb);
 capability:=public.dalil_opportunity_trial_issue_token();
 if capability is null then return null; end if;
 return net.http_post(
 url:='https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-opportunities-trial-worker',
 body:='{}'::jsonb,
 headers:=jsonb_build_object('content-type','application/json','x-dalil-opportunities-worker-token',capability),
 timeout_milliseconds:=10000
 );
end $f$;
revoke all on function public.dalil_opportunity_trial_schedule() from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunity_trial_schedule() to service_role;
commit;
