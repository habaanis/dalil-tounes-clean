-- Targeted new reader tests only. Existing SQL base installed unmodified in a disposable fixture.
begin;
do $$ begin
 if has_function_privilege('anon','public.dalil_follow_pilot_status(text)','execute') or has_function_privilege('authenticated','public.dalil_follow_pilot_status(text)','execute') or has_function_privilege('anon','public.dalil_follow_cross_status(text,text,text)','execute') or has_function_privilege('authenticated','public.dalil_follow_cross_status(text,text,text)','execute') or not has_function_privilege('service_role','public.dalil_follow_pilot_status(text)','execute') or not has_function_privilege('service_role','public.dalil_follow_cross_status(text,text,text)','execute') then raise exception 'reader ACL mismatch'; end if;
 if exists(select 1 from pg_proc where oid in ('public.dalil_follow_pilot_status(text)'::regprocedure,'public.dalil_follow_cross_status(text,text,text)'::regprocedure) and prosecdef) then raise exception 'reader must be security invoker'; end if;
 raise notice 'PASS dalil: reader ACL and invoker';
end $$;
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.dalil_follow_pilot_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text); if r->>'status' is distinct from 'unavailable' then raise exception 'empty pilot opened'; end if;
 r:=public.dalil_follow_cross_status('00000000-0000-4000-8000-000000000099'::text,repeat('a',64),repeat('b',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'other scope opened'; end if;
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,repeat('a',64),repeat('a',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'equal keys accepted'; end if;
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'invalid',repeat('b',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'invalid key accepted'; end if;
 raise notice 'PASS dalil: empty pilot, scope and HMAC gates';
end $$;
reset role;
insert into dalil_follow_internal.pilot_scopes(scope_id,email_enabled) values ('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,false),('00000000-0000-4000-8000-000000000099'::text,true);
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.dalil_follow_pilot_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text); if r->>'status' is distinct from 'available' or r->'followEnabled' is distinct from 'false'::jsonb or r->'emailEnabled' is distinct from 'false'::jsonb then raise exception 'disabled pilot misreported'; end if;
 r:=public.dalil_follow_pilot_status('00000000-0000-4000-8000-000000000099'::text); if r->>'status' is distinct from 'unavailable' then raise exception 'non-pilot scope misreported'; end if;
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'false'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb or r->'current' is distinct from 'null'::jsonb then raise exception 'empty registry misreported'; end if;
 raise notice 'PASS dalil: disabled pilot and no fabricated proof';
end $$;
reset role;
update dalil_follow_internal.pilot_scopes set email_enabled=true where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text;
insert into dalil_communications_internal.consent_events values('00000000-0000-4000-8000-000000000099'::text,'email',repeat('a',64),'revoked','marketing',clock_timestamp()),('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'whatsapp',repeat('a',64),'revoked','marketing',clock_timestamp());
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.dalil_follow_pilot_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text); if r->'emailEnabled' is distinct from 'true'::jsonb then raise exception 'enabled pilot misreported'; end if;
 r:=public.dalil_follow_start('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('b',64),'00000000-0000-4000-8000-000000000033',repeat('c',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('d',64)); if r->>'status' is distinct from 'pending' then raise exception 'fixture start'; end if;
 r:=public.dalil_follow_confirm('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('b',64),'00000000-0000-4000-8000-000000000033',repeat('c',64),repeat('d',64)); if r->>'status' is distinct from 'allowed' then raise exception 'fixture confirmation'; end if;
end $$;
-- Separate statement, after the write; avoid the temporal/snapshot issue found in rev1.
do $$ declare r jsonb; begin
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'false'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb or r#>>'{current,state}' is distinct from 'allowed' or r#>>'{current,proofId}' is distinct from '00000000-0000-4000-8000-000000000033' or r#>'{current,explicit}' is distinct from 'true'::jsonb or r->'current' ? 'envelope' or r->'current' ? 'destination_key' then raise exception 'proof or isolation mismatch'; end if;
 raise notice 'PASS dalil: current proof, unrelated channel/scope isolation, minimal data';
end $$;
reset role;
insert into dalil_communications_internal.consent_events values('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('a',64),'revoked','marketing',clock_timestamp());
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'true'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb then raise exception 'legacy withdrawal missed'; end if;
 r:=public.dalil_follow_withdraw(repeat('d',64)); if r->>'status' is distinct from 'revoked' then raise exception 'fixture withdraw'; end if;
end $$;
do $$ declare r jsonb; begin
 r:=public.dalil_follow_cross_status('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'true'::jsonb or r->'followBlocked' is distinct from 'true'::jsonb or r#>>'{current,state}' is distinct from 'revoked' then raise exception 'cross withdrawal missed'; end if;
 raise notice 'PASS dalil: both withdrawals visible in one read';
end $$;
reset role;
rollback;
