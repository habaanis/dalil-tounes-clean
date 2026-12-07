-- Private candidate only. No visitor identifier, IP, cookie, message or recipient stored.
-- Provisional pilot caps per brand: three fixed rows, 120 public, 60 professional and 120 separate recipient requests per minute.
begin;
create table dalil_communications_internal.request_limits(
 bucket text primary key check(bucket in ('public-links','professional','recipient-consent')),
 window_start timestamptz not null,
 used integer not null check(used between 1 and 120 and (bucket<>'professional' or used<=60))
);
alter table dalil_communications_internal.request_limits enable row level security;
revoke all on dalil_communications_internal.request_limits from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.request_limits to service_role;
grant insert(bucket,window_start,used),update(window_start,used) on dalil_communications_internal.request_limits to service_role;
create function dalil_communications_internal.take_request_slot(p_bucket text) returns boolean
language plpgsql volatile security invoker set search_path='' as $f$
declare v_window timestamptz:=date_trunc('minute',statement_timestamp()); v_limit integer;
begin
 if p_bucket in ('public-links','recipient-consent') then v_limit:=120;
 elsif p_bucket='professional' then v_limit:=60;
 else return false;end if;
 insert into dalil_communications_internal.request_limits as existing(bucket,window_start,used)
 values(p_bucket,v_window,1)
 on conflict(bucket) do update set window_start=excluded.window_start,
 used=case when existing.window_start<excluded.window_start then 1 else existing.used+1 end
 where existing.window_start<excluded.window_start
 or (existing.window_start=excluded.window_start and existing.used<v_limit);
 return found;
end $f$;
revoke all on function dalil_communications_internal.take_request_slot(text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.take_request_slot(text) to service_role;
commit;
