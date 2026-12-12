-- Installation only. Does not enable the job or send a request.
begin;
do $install$
declare j bigint;
begin
  if exists(select 1 from cron.job where jobname='dalil-registration-airtable-retry-v1') then
    raise exception 'Existing retry job: inspect before replacing';
  end if;
  select cron.schedule('dalil-registration-airtable-retry-v1','*/5 * * * *',$command$
    with eligible as materialized (
      select 1 from public.dalil_registration_integration_jobs
      where channel='airtable' and (
        (status='pending' and attempts=0 and updated_at<=now()-interval '5 minutes')
        or (status in ('failed','running') and attempts between 1 and 4
            and (status='failed' or lease_expires_at<=now())
            and updated_at<=now()-make_interval(mins=>case attempts when 1 then 5 when 2 then 15 when 3 then 30 when 4 then 60 end))
        or (status='running' and attempts>=5 and lease_expires_at<=now())
        or (status='failed' and attempts>=5 and coalesce(last_error,'') not like 'retry\_alert\_%' escape '\')
      ) limit 1
    ), credentials as materialized (
      select max(decrypted_secret) filter(where name='dalil_registration_retry_scheduler_secret') as scheduler,
             max(decrypted_secret) filter(where name='dalil_registration_retry_gateway_jwt') as gateway
      from vault.decrypted_secrets
      where name in ('dalil_registration_retry_scheduler_secret','dalil_registration_retry_gateway_jwt')
      having count(*) filter(where name='dalil_registration_retry_scheduler_secret')=1
         and count(*) filter(where name='dalil_registration_retry_gateway_jwt')=1
    )
    select net.http_post(
      url:='https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-registration-airtable-retry-worker',
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway,'x-dalil-registration-retry-secret',scheduler),
      body:='{}'::jsonb,timeout_milliseconds:=110000
    ) from credentials cross join eligible
    where length(scheduler) between 32 and 256 and gateway ~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$';
  $command$) into j;
  perform cron.alter_job(j,active:=false);
  if not exists(select 1 from cron.job where jobid=j and not active) then
    raise exception 'Job was not disabled';
  end if;
end
$install$;
commit;
-- Separate authorized activation after hosted validation:
-- select cron.alter_job(jobid,active:=true) from cron.job where jobname='dalil-registration-airtable-retry-v1';
-- Emergency stop:
-- select cron.alter_job(jobid,active:=false) from cron.job where jobname='dalil-registration-airtable-retry-v1';
