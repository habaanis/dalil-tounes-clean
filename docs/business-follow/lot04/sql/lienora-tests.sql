\set ON_ERROR_STOP on
-- Each test uses only synthetic IDs. Test script must never point to a remote database.
insert into lienora_follow_internal.pilot_scopes(scope_id,email_enabled) values
 ('00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000002',false),('00000000-0000-4000-8000-000000000003',true);
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002'; c uuid:='00000000-0000-4000-8000-000000000003'; k text:=repeat('a',64); d text:=repeat('b',64); w text:=repeat('c',64); wx text:=repeat('1',64); wy text:=repeat('2',64); wz text:=repeat('3',64); k2 text:=repeat('d',64); x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid(); z uuid:=gen_random_uuid(); n integer; expired_at timestamptz; response jsonb; observed_state text; observed_attempts integer; observed_created timestamptz; observed_expiry timestamptz;
begin
 if has_schema_privilege('anon','lienora_follow_internal','USAGE') or has_schema_privilege('authenticated','lienora_follow_internal','USAGE') then raise exception 'private schema exposed'; end if;
 if exists(select 1 from pg_class cl join pg_namespace ns on ns.oid=cl.relnamespace where ns.nspname='lienora_follow_internal' and cl.relkind='r' and not cl.relrowsecurity) then raise exception 'RLS missing'; end if;
 if exists(select 1 from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname like 'lienora_follow_%' and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or not has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'RPC permissions'; end if;
 raise notice 'PASS private schema RLS and RPC permissions';
 if (public.lienora_follow_start(b,'email',k,x,d,'{"v":1}'::jsonb,'business-follow-v1','fr',wx)->>'status') is distinct from 'unavailable' then raise exception 'disabled scope'; end if;
 if (public.lienora_follow_start(a,'sms',k,x,d,'{"v":1}'::jsonb,'business-follow-v1','fr',wx)->>'status') is distinct from 'unavailable' then raise exception 'disabled channel'; end if;
 if (public.lienora_follow_start(a,'email',k,x,d,'{"v":1}'::jsonb,'bc-recontact-v1','fr',wx)->>'status') is distinct from 'unavailable' then raise exception 'legacy notice accepted'; end if;
 raise notice 'PASS scope/channel/notice gate';
 if (public.lienora_follow_start(a,'email',k,x,d,'{"v":1}'::jsonb,'business-follow-v1','fr',wx)->>'status') is distinct from 'pending' then raise exception 'start'; end if;
 if exists(select 1 from lienora_follow_internal.followers where scope_id=a) then raise exception 'consent before verification'; end if;
 if (public.lienora_follow_confirm(c,'email',k,x,d,wx)->>'status') is distinct from 'unconfirmed' then raise exception 'cross-scope confirmation'; end if;
 if (public.lienora_follow_confirm(a,'email',k2,x,d,wx)->>'status') is distinct from 'unconfirmed' then raise exception 'cross-destination confirmation'; end if;
 if (select attempts from lienora_follow_internal.challenges where id=x) is distinct from 0 then raise exception 'foreign context changed attempts'; end if;
 raise notice 'PASS pending not a follower, isolation';
 for n in 1..5 loop
  if (public.lienora_follow_confirm(a,'email',k,x,repeat('e',64),wx)->>'status') is distinct from 'unconfirmed' then raise exception 'wrong code'; end if;
 end loop;
 response:=public.lienora_follow_confirm(a,'email',k,x,d,wx);
 if response->>'status' is distinct from 'unconfirmed' then raise exception 'limit exceeded: status=%',response->>'status'; end if;
 select attempts into observed_attempts from lienora_follow_internal.challenges where id=x;
 if observed_attempts is distinct from 5 then raise exception 'limit exceeded: attempts=%',observed_attempts; end if;
 raise notice 'PASS five failed attempts maximum';
 if (public.lienora_follow_start(a,'email',k,y,d,'{"v":1}'::jsonb,'business-follow-v1','ar',wy)->>'status') is distinct from 'pending' then raise exception 'second start'; end if;
 if (public.lienora_follow_start(a,'email',k,z,d,'{"v":1}'::jsonb,'business-follow-v1','en',w)->>'status') is distinct from 'pending' then raise exception 'third start'; end if;
 if (public.lienora_follow_confirm(a,'email',k,y,d,wy)->>'status') is distinct from 'unconfirmed' then raise exception 'old code accepted'; end if;
 if (public.lienora_follow_start(a,'email',k,gen_random_uuid(),d,'{"v":1}'::jsonb,'business-follow-v1','fr',wz)->>'status') is distinct from 'unavailable' then raise exception 'fourth request accepted'; end if;
 raise notice 'PASS previous challenge invalidated and rolling rate cap';
 if (public.lienora_follow_confirm(a,'email',k,z,d,w)->>'status') is distinct from 'allowed' then raise exception 'correct code'; end if;
 if (public.lienora_follow_confirm(a,'email',k,z,d,w)->>'status') is distinct from 'unconfirmed' then raise exception 'same valid code replay accepted'; end if;
 if (public.lienora_follow_confirm(a,'email',k,z,d,repeat('f',64))->>'status') is distinct from 'unconfirmed' then raise exception 'replay with wrong withdrawal token accepted'; end if;
 if (select count(*) from lienora_follow_internal.consent_events where scope_id=a and event='allowed') is distinct from 1 then raise exception 'duplicate proof'; end if;
 raise notice 'PASS single use and one proof';
 update lienora_follow_internal.pilot_scopes set email_enabled=false where scope_id=a;
 if (public.lienora_follow_withdraw(w)->>'status') is distinct from 'revoked' then raise exception 'closed intake blocked withdrawal'; end if;
 response:=public.lienora_follow_withdraw(w);
 if response->>'status' is distinct from 'revoked' then raise exception 'repeat withdrawal status=%',response->>'status'; end if;
 if (select count(*) from lienora_follow_internal.consent_events where scope_id=a and event='revoked') is distinct from 1 then raise exception 'withdrawal not idempotent'; end if;
 if (select state from lienora_follow_internal.followers where scope_id=a and destination_key=k) is distinct from 'revoked' then raise exception 'not revoked'; end if;
 raise notice 'PASS withdrawal independent and idempotent';
 update lienora_follow_internal.pilot_scopes set email_enabled=true where scope_id=a;
 x:=gen_random_uuid();
 if (public.lienora_follow_start(c,'email',k2,x,d,'{"v":1}'::jsonb,'business-follow-v1','fr',wz)->>'status') is distinct from 'pending' then raise exception 'expiry fixture start'; end if;
 expired_at:=clock_timestamp()-interval '1 minute';
 update lienora_follow_internal.challenges set created_at=expired_at-interval '15 minutes',expires_at=expired_at where id=x;
 get diagnostics n = row_count;
 if n is distinct from 1 then raise exception 'expiry fixture update count=%',n; end if;
 select created_at,expires_at,state,attempts into observed_created,observed_expiry,observed_state,observed_attempts from lienora_follow_internal.challenges where id=x;
 if observed_created is null or observed_expiry is null or observed_expiry is distinct from expired_at or observed_expiry is distinct from (observed_created+interval '15 minutes') or observed_expiry>clock_timestamp() or observed_state is distinct from 'pending' or observed_attempts is distinct from 0 then raise exception 'expiry fixture invalid: state=%, attempts=%, expires_at=%',observed_state,observed_attempts,observed_expiry; end if;
 -- Execute the writing RPC once, then read the updated table in a separate SQL statement.
 -- An OR expression with a subquery is not a sequencing primitive in PostgreSQL.
 response:=public.lienora_follow_confirm(c,'email',k2,x,d,wz);
 if response->>'status' is distinct from 'unconfirmed' then raise exception 'expired code accepted: actual status=%',response->>'status'; end if;
 select state,attempts into observed_state,observed_attempts from lienora_follow_internal.challenges where id=x;
 if observed_state is distinct from 'expired' then raise exception 'expired challenge not marked: state=%',observed_state; end if;
 if observed_attempts is distinct from 0 then raise exception 'expired code consumed an attempt: attempts=%',observed_attempts; end if;
 if exists(select 1 from lienora_follow_internal.followers where scope_id=c and channel='email' and destination_key=k2) then raise exception 'expired code created a follower'; end if;
 if exists(select 1 from lienora_follow_internal.consent_events where proof_id=x) then raise exception 'expired code created consent evidence'; end if;
 if exists(select 1 from lienora_follow_internal.withdrawals where digest=wz) then raise exception 'expired code created an active withdrawal record'; end if;
 response:=public.lienora_follow_confirm(c,'email',k2,x,d,wz);
 if response->>'status' is distinct from 'unconfirmed' then raise exception 'expired code replay accepted: status=%',response->>'status'; end if;
 select state,attempts into observed_state,observed_attempts from lienora_follow_internal.challenges where id=x;
 if observed_state is distinct from 'expired' or observed_attempts is distinct from 0 then raise exception 'expired code replay changed challenge'; end if;
 raise notice 'PASS expiry 15 minutes, no consent or proof, replay denied';
end $$;
-- Verify the intended service_role can actually use a server RPC (not just an ACL check).
set role service_role;
select public.lienora_follow_start('00000000-0000-4000-8000-000000000003','email',repeat('9',64),'00000000-0000-4000-8000-000000000009',repeat('8',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('9',64));
reset role;
do $$ begin
 if not exists(select 1 from lienora_follow_internal.challenges where id='00000000-0000-4000-8000-000000000009' and state='pending') then raise exception 'service role RPC failed'; end if;
 raise notice 'PASS intended role can write via RPC';
end $$;
do $$
declare r jsonb;
begin
 r:=public.lienora_follow_summary('00000000-0000-4000-8000-000000000001');
 if r->>'status' is distinct from 'available' or jsonb_array_length(r->'channels') is distinct from 4 or not exists(select 1 from jsonb_array_elements(r->'channels') e where e->>'channel'='email' and e->>'revoked'='1' and e->>'active'='0') then raise exception 'incorrect professional summary'; end if;
 if public.lienora_follow_summary('00000000-0000-4000-8000-000000000099')->>'status' is distinct from 'unavailable' then raise exception 'unknown scope exposed'; end if;
 raise notice 'PASS read-only summary and scope isolation';
end $$;

-- Withdrawal directly from the verification email, before confirmation.
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; k text:=repeat('4',64); d text:=repeat('5',64); w text:=repeat('6',64); w2 text:=repeat('7',64); x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid(); response jsonb;
begin
 if (public.lienora_follow_start(a,'email',k,x,d,'{"v":1}'::jsonb,'business-follow-v1','fr',w)->>'status') is distinct from 'pending' then raise exception 'pre-withdraw fixture'; end if;
 if (public.lienora_follow_withdraw(w)->>'status') is distinct from 'revoked' then raise exception 'pre-confirm withdrawal rejected'; end if;
 if (public.lienora_follow_confirm(a,'email',k,x,d,w)->>'status') is distinct from 'unconfirmed' then raise exception 'withdrawn challenge accepted'; end if;
 if exists(select 1 from lienora_follow_internal.followers where scope_id=a and destination_key=k) then raise exception 'created follower despite withdrawal'; end if;
 raise notice 'PASS emailed token withdraws before confirmation';
 if (public.lienora_follow_start(a,'email',k,y,d,'{"v":1}'::jsonb,'business-follow-v1','fr',w2)->>'status') is distinct from 'pending' then raise exception 'reconsent start'; end if;
 if (public.lienora_follow_confirm(a,'email',k,y,d,w2)->>'status') is distinct from 'allowed' then raise exception 'reconsent failed'; end if;
 response:=public.lienora_follow_withdraw(w);
 if response->>'status' is distinct from 'revoked' then raise exception 'old token withdrawal status=%',response->>'status'; end if;
 if (select state from lienora_follow_internal.followers where scope_id=a and destination_key=k) is distinct from 'revoked' then raise exception 'old token failed to withdraw current consent'; end if;
 response:=public.lienora_follow_withdraw(w);
 if response->>'status' is distinct from 'revoked' then raise exception 'old token repeat withdrawal status=%',response->>'status'; end if;
 if (select count(*) from lienora_follow_internal.consent_events where scope_id=a and destination_key=k and event='revoked') is distinct from 1 then raise exception 'old token withdrawal not idempotent'; end if;
 raise notice 'PASS old emailed token withdraws renewed consent only once';
end $$;
