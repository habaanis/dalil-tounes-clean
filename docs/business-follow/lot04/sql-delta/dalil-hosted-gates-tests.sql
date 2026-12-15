begin;
do $$ begin
 if has_function_privilege('anon','public.dalil_follow_hosted_ready(text)','execute') or has_function_privilege('authenticated','public.dalil_follow_hosted_ready(text)','execute') or has_function_privilege('anon','public.dalil_follow_hosted_start(text,text,text,uuid,text,jsonb,text,text,text)','execute') or has_function_privilege('authenticated','public.dalil_follow_hosted_confirm(text,text,text,uuid,text,text)','execute') or not has_function_privilege('service_role','public.dalil_follow_hosted_ready(text)','execute') or has_column_privilege('service_role','dalil_follow_internal.hosted_release','expires_at','update') or has_column_privilege('service_role','dalil_follow_internal.pilot_scopes','email_enabled','update') then raise exception 'hosted ACL mismatch'; end if;
end $$;
insert into dalil_follow_internal.pilot_scopes(scope_id,email_enabled) values ('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,true);
set local role service_role;
do $$ declare r jsonb; begin
 if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'release missing accepted'; end if;
 r:=public.dalil_follow_hosted_start('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'unavailable' then raise exception 'no release start'; end if;
 raise notice 'PASS dalil: hosted ACL and no implicit release';
end $$;
reset role;
insert into dalil_follow_internal.hosted_release(scope_id,approved_at,expires_at,legacy_pilot_exception) values('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',false);
set local role service_role;
do $$ begin if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'missing entitlement accepted'; end if;end $$;
reset role;
update dalil_follow_internal.hosted_release set legacy_pilot_exception=true where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text;
set local role service_role;
do $$ declare r jsonb;begin
 if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from true then raise exception 'explicit pilot gate failed'; end if;
 if public.dalil_follow_hosted_ready('00000000-0000-4000-8000-000000000099'::text) is distinct from false then raise exception 'other scope'; end if;
 r:=public.dalil_follow_hosted_start('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'pending' then raise exception 'hosted start failed'; end if;
 raise notice 'PASS dalil: explicit temporary legacy pilot, guarded start';
end $$;
reset role;
update public.entreprise set approved=false where id='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
set local role service_role;
do $$ declare r jsonb;begin
 if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'unpublished accepted'; end if;
 r:=public.dalil_follow_hosted_confirm('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'unconfirmed' then raise exception 'unpublished confirmed'; end if;
end $$;
reset role;
update public.entreprise set approved=true where id='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
insert into public.abonnements values('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::uuid);
set local role service_role;
do $$ begin if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'incompatible maintenance overridden';end if;end $$;
reset role;
delete from public.abonnements where entreprise_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::uuid;
update public.dalil_business_connect_pilots set qr_enabled=false where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text;
set local role service_role;
do $$ begin if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'closed QR accepted';end if;end $$;
reset role;
update public.dalil_business_connect_pilots set qr_enabled=true where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text;
set local role service_role;
do $$ declare r jsonb;begin
 r:=public.dalil_follow_hosted_confirm('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'allowed' then raise exception 'valid hosted confirmation failed'; end if;
 raise notice 'PASS dalil: publication, QR and entitlement checked at confirmation';
end $$;
reset role;
update dalil_follow_internal.hosted_release set expires_at=clock_timestamp()-interval '1 second' where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text;
set local role service_role;
do $$ declare r jsonb;begin
 if public.dalil_follow_hosted_ready('36f84b99-2c37-47d1-91ba-4c35cda8c1af'::text) is distinct from false then raise exception 'expired release accepted';end if;
 r:=public.dalil_follow_withdraw(repeat('3',64));if r->>'status' is distinct from 'revoked' then raise exception 'withdrawal disabled with release';end if;
 raise notice 'PASS dalil: expired release closed, withdrawal independent';
end $$;
reset role;
rollback;
