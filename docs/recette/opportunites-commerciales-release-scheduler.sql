-- Permanent schedule entry, no network request unless an eligible approved opportunity exists.
-- Does NOT install a cron job. The commercial release stays closed until explicitly opened.
begin;
create function public.dalil_opportunities_release_schedule() returns bigint
language plpgsql security invoker set search_path=pg_catalog as $f$
declare token text;
begin
 token:=dalil_opportunities_pilot.release_issue_token();
 if token is null then return null;end if;
 return net.http_post(
 url:='https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-opportunities-release-worker',
 body:='{}'::jsonb,
 headers:=jsonb_build_object('content-type','application/json','x-dalil-opportunities-worker-token',token),
 timeout_milliseconds:=10000
 );
end $f$;
revoke all on function public.dalil_opportunities_release_schedule() from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_release_schedule() to service_role;
commit;
