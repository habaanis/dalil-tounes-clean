-- Isolated recipe only. Static RPCs, no dynamic SQL, no anonymous/browser grants.
begin;
do $guard$ begin
 if current_database()<>'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if;
end $guard$;
create function public.dalil_opportunities_pilot_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $body$
declare answer jsonb;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 case p_action
 when 'balance' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.credit_balance((p_args->>0)::uuid,(p_args->>1)::text) as result) row_result;
 when 'list' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select request_id,title,description,category,governorate,city,urgency,deadline,budget_min,budget_max,expires_at,slots_used,unlock_status from dalil_opportunities_pilot.list_opportunities((p_args->>0)::uuid,(p_args->>1)::text)) row_result;
 when 'notifications' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select request_id,category,governorate,city,urgency,invited_at,read_at,expires_at from dalil_opportunities_pilot.list_notifications((p_args->>0)::uuid,(p_args->>1)::text)) row_result;
 when 'mark_notification_read' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.mark_notification_read((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 when 'push_config' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_config((p_args->>0)::uuid,(p_args->>1)::text) as result) row_result;
 when 'push_status' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_status((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text) as result) row_result;
 when 'push_subscribe' then
  if jsonb_array_length(p_args)<>7 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_subscribe((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text,(p_args->>3)::text,(p_args->>4)::text,(p_args->>5)::text,(p_args->>6)::boolean) as result) row_result;
 when 'push_unsubscribe' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_unsubscribe((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text) as result) row_result;
 when 'unlock' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.unlock((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 when 'report' then
  if jsonb_array_length(p_args)<>4 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.report((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text,(p_args->>3)::text) as result) row_result;
 when 'enroll' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.enroll((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::boolean) as result) row_result;
 when 'set_enrollment' then
  if jsonb_array_length(p_args)<>4 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.set_enrollment((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::boolean,(p_args->>3)::boolean) as result) row_result;
 when 'approve' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.approve((p_args->>0)::uuid,(p_args->>1)::uuid,array(select jsonb_array_elements_text(p_args->2))) as result) row_result;
 when 'submit' then
  if jsonb_array_length(p_args)<>18 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.submit((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text,(p_args->>3)::text,(p_args->>4)::text,(p_args->>5)::text,(p_args->>6)::text,(p_args->>7)::text,(p_args->>8)::text,(p_args->>9)::date,(p_args->>10)::numeric,(p_args->>11)::numeric,(p_args->>12)::text,(p_args->>13)::text,(p_args->>14)::text,(p_args->>15)::text,(p_args->>16)::text,(p_args->>17)::boolean) as result) row_result;
 when 'decide_report' then
  if jsonb_array_length(p_args)<>5 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.decide_report((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::boolean,(p_args->>3)::text,(p_args->>4)::text) as result) row_result;
 when 'close_request' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.close_request((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::boolean) as result) row_result;
 else raise exception 'invalid_input';
 end case;
 return answer;
end $body$;
revoke all on function public.dalil_opportunities_pilot_dispatch(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_pilot_dispatch(text,jsonb) to service_role;

create function public.dalil_opportunities_worker_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $body$
declare answer jsonb;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 case p_action
 when 'push_tick' then
  if jsonb_array_length(p_args)<>0 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_tick() as result) row_result;
 when 'push_claim' then
  if jsonb_array_length(p_args)<>0 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_claim() as result) row_result;
 when 'push_prepare' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_prepare((p_args->>0)::uuid,(p_args->>1)::uuid) as result) row_result;
 when 'push_ack' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_ack((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 else raise exception 'invalid_input';
 end case;
 return answer;
end $body$;
revoke all on function public.dalil_opportunities_worker_dispatch(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_worker_dispatch(text,jsonb) to service_role;

commit;
