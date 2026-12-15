-- Targeted new reader tests only. Existing SQL base installed unmodified in a disposable fixture.
begin;
do $$ begin
 if has_function_privilege('anon','public.lienora_follow_pilot_status(uuid)','execute') or has_function_privilege('authenticated','public.lienora_follow_pilot_status(uuid)','execute') or has_function_privilege('anon','public.lienora_follow_cross_status(uuid,text,text)','execute') or has_function_privilege('authenticated','public.lienora_follow_cross_status(uuid,text,text)','execute') or not has_function_privilege('service_role','public.lienora_follow_pilot_status(uuid)','execute') or not has_function_privilege('service_role','public.lienora_follow_cross_status(uuid,text,text)','execute') then raise exception 'reader ACL mismatch'; end if;
 if exists(select 1 from pg_proc where oid in ('public.lienora_follow_pilot_status(uuid)'::regprocedure,'public.lienora_follow_cross_status(uuid,text,text)'::regprocedure) and prosecdef) then raise exception 'reader must be security invoker'; end if;
 raise notice 'PASS lienora: reader ACL and invoker';
end $$;
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.lienora_follow_pilot_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid); if r->>'status' is distinct from 'unavailable' then raise exception 'empty pilot opened'; end if;
 r:=public.lienora_follow_cross_status('00000000-0000-4000-8000-000000000099'::uuid,repeat('a',64),repeat('b',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'other scope opened'; end if;
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,repeat('a',64),repeat('a',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'equal keys accepted'; end if;
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'invalid',repeat('b',64)); if r->>'status' is distinct from 'unavailable' then raise exception 'invalid key accepted'; end if;
 raise notice 'PASS lienora: empty pilot, scope and HMAC gates';
end $$;
reset role;
insert into lienora_follow_internal.pilot_scopes(scope_id,email_enabled) values ('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,false),('00000000-0000-4000-8000-000000000099'::uuid,true);
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.lienora_follow_pilot_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid); if r->>'status' is distinct from 'available' or r->'followEnabled' is distinct from 'false'::jsonb or r->'emailEnabled' is distinct from 'false'::jsonb then raise exception 'disabled pilot misreported'; end if;
 r:=public.lienora_follow_pilot_status('00000000-0000-4000-8000-000000000099'::uuid); if r->>'status' is distinct from 'unavailable' then raise exception 'non-pilot scope misreported'; end if;
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'false'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb or r->'current' is distinct from 'null'::jsonb then raise exception 'empty registry misreported'; end if;
 raise notice 'PASS lienora: disabled pilot and no fabricated proof';
end $$;
reset role;
update lienora_follow_internal.pilot_scopes set email_enabled=true where scope_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
insert into lienora_communications_internal.consent_events values('00000000-0000-4000-8000-000000000099'::uuid,'email',repeat('a',64),'revoked','marketing',clock_timestamp()),('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'whatsapp',repeat('a',64),'revoked','marketing',clock_timestamp());
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.lienora_follow_pilot_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid); if r->'emailEnabled' is distinct from 'true'::jsonb then raise exception 'enabled pilot misreported'; end if;
 r:=public.lienora_follow_start('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('b',64),'00000000-0000-4000-8000-000000000033',repeat('c',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('d',64)); if r->>'status' is distinct from 'pending' then raise exception 'fixture start'; end if;
 r:=public.lienora_follow_confirm('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('b',64),'00000000-0000-4000-8000-000000000033',repeat('c',64),repeat('d',64)); if r->>'status' is distinct from 'allowed' then raise exception 'fixture confirmation'; end if;
end $$;
-- Separate statement, after the write; avoid the temporal/snapshot issue found in rev1.
do $$ declare r jsonb; begin
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'false'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb or r#>>'{current,state}' is distinct from 'allowed' or r#>>'{current,proofId}' is distinct from '00000000-0000-4000-8000-000000000033' or r#>'{current,explicit}' is distinct from 'true'::jsonb or r->'current' ? 'envelope' or r->'current' ? 'destination_key' then raise exception 'proof or isolation mismatch'; end if;
 raise notice 'PASS lienora: current proof, unrelated channel/scope isolation, minimal data';
end $$;
reset role;
insert into lienora_communications_internal.consent_events values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('a',64),'revoked','marketing',clock_timestamp());
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'true'::jsonb or r->'followBlocked' is distinct from 'false'::jsonb then raise exception 'legacy withdrawal missed'; end if;
 r:=public.lienora_follow_withdraw(repeat('d',64)); if r->>'status' is distinct from 'revoked' then raise exception 'fixture withdraw'; end if;
end $$;
do $$ declare r jsonb; begin
 r:=public.lienora_follow_cross_status('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,repeat('a',64),repeat('b',64)); if r->'legacyBlocked' is distinct from 'true'::jsonb or r->'followBlocked' is distinct from 'true'::jsonb or r#>>'{current,state}' is distinct from 'revoked' then raise exception 'cross withdrawal missed'; end if;
 raise notice 'PASS lienora: both withdrawals visible in one read';
end $$;
reset role;
rollback;
