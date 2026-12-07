-- Hosted candidate only. Installs an ADMIN-ONLY function, never a cron job.
-- Prerequisites: validated private communications schema, pg_net, Vault, a separate authorized target.
-- Store the project ref and worker token in Vault using the two fixed names below.
-- Do not put credentials in the SQL source, job command, client, or GitHub.
create function dalil_communications_internal.hosted_reminder_schedule_tick(p_scope text,p_start time,p_end time) returns bigint
language plpgsql security invoker set search_path='' as $f$
declare
 local_time time;
 project_ref text;
 worker_token text;
 request_id bigint;
begin
 if p_scope is null or p_start is null or p_end is null or p_start>=p_end or extract(second from p_start)<>0 or extract(second from p_end)<>0 then return null;end if;
 local_time:=(statement_timestamp() at time zone 'Africa/Tunis')::time;
 if local_time<p_start or local_time>=p_end then return null;end if;
 if jsonb_array_length(dalil_communications_internal.pilot_due_reminders(p_scope,1))=0 then return null;end if;
 select max(decrypted_secret) into project_ref from vault.decrypted_secrets where name='dalil_communications_project_ref' having count(*)=1;
 select max(decrypted_secret) into worker_token from vault.decrypted_secrets where name='dalil_communications_worker_token' having count(*)=1;
 if project_ref is null or project_ref !~ '^[a-z0-9]{20}$' or worker_token is null or worker_token !~ '^[a-f0-9]{64}$' then return null;end if;
 select net.http_post(
 url:='https://'||project_ref||'.supabase.co/functions/v1/dalil-business-communications-reminder-worker',
 body:='{}'::jsonb,
 headers:=jsonb_build_object('Content-Type','application/json','x-communications-worker-token',worker_token),
 timeout_milliseconds:=45000
 ) into request_id;
 return request_id;
end $f$;
revoke all on function dalil_communications_internal.hosted_reminder_schedule_tick(text,time,time) from public,anon,authenticated,service_role;
