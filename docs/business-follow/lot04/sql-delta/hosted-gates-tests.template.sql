begin;
do $$ begin
 if has_function_privilege('anon','public.__PREFIX___follow_hosted_ready(__SCOPE__)','execute') or has_function_privilege('authenticated','public.__PREFIX___follow_hosted_ready(__SCOPE__)','execute') or has_function_privilege('anon','public.__PREFIX___follow_hosted_start(__SCOPE__,text,text,uuid,text,jsonb,text,text,text)','execute') or has_function_privilege('authenticated','public.__PREFIX___follow_hosted_confirm(__SCOPE__,text,text,uuid,text,text)','execute') or not has_function_privilege('service_role','public.__PREFIX___follow_hosted_ready(__SCOPE__)','execute') or has_column_privilege('service_role','__PREFIX___follow_internal.hosted_release','expires_at','update') or has_column_privilege('service_role','__PREFIX___follow_internal.pilot_scopes','email_enabled','update') then raise exception 'hosted ACL mismatch'; end if;
end $$;
insert into __PREFIX___follow_internal.pilot_scopes(scope_id,email_enabled) values ('__PILOT__'::__SCOPE__,true);
set local role service_role;
do $$ declare r jsonb; begin
 if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'release missing accepted'; end if;
 r:=public.__PREFIX___follow_hosted_start('__PILOT__'::__SCOPE__,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'unavailable' then raise exception 'no release start'; end if;
 raise notice 'PASS __PREFIX__: hosted ACL and no implicit release';
end $$;
reset role;
insert into __PREFIX___follow_internal.hosted_release(scope_id,approved_at,expires_at,legacy_pilot_exception) values('__PILOT__'::__SCOPE__,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',false);
set local role service_role;
do $$ begin if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'missing entitlement accepted'; end if;end $$;
reset role;
update __PREFIX___follow_internal.hosted_release set legacy_pilot_exception=true where scope_id='__PILOT__'::__SCOPE__;
set local role service_role;
do $$ declare r jsonb;begin
 if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from true then raise exception 'explicit pilot gate failed'; end if;
 if public.__PREFIX___follow_hosted_ready('00000000-0000-4000-8000-000000000099'::__SCOPE__) is distinct from false then raise exception 'other scope'; end if;
 r:=public.__PREFIX___follow_hosted_start('__PILOT__'::__SCOPE__,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'pending' then raise exception 'hosted start failed'; end if;
 raise notice 'PASS __PREFIX__: explicit temporary legacy pilot, guarded start';
end $$;
reset role;
__UNPUBLISH__
set local role service_role;
do $$ declare r jsonb;begin
 if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'unpublished accepted'; end if;
 r:=public.__PREFIX___follow_hosted_confirm('__PILOT__'::__SCOPE__,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'unconfirmed' then raise exception 'unpublished confirmed'; end if;
end $$;
reset role;
__REPUBLISH__
__BLOCK_MAINTENANCE__
set local role service_role;
do $$ begin if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'incompatible maintenance overridden';end if;end $$;
reset role;
__UNBLOCK_MAINTENANCE__
update public.__PREFIX___business_connect_pilots set qr_enabled=false where scope_id='__PILOT__'::__SCOPE__;
set local role service_role;
do $$ begin if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'closed QR accepted';end if;end $$;
reset role;
update public.__PREFIX___business_connect_pilots set qr_enabled=true where scope_id='__PILOT__'::__SCOPE__;
set local role service_role;
do $$ declare r jsonb;begin
 r:=public.__PREFIX___follow_hosted_confirm('__PILOT__'::__SCOPE__,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'allowed' then raise exception 'valid hosted confirmation failed'; end if;
 raise notice 'PASS __PREFIX__: publication, QR and entitlement checked at confirmation';
end $$;
reset role;
update __PREFIX___follow_internal.hosted_release set expires_at=clock_timestamp()-interval '1 second' where scope_id='__PILOT__'::__SCOPE__;
set local role service_role;
do $$ declare r jsonb;begin
 if public.__PREFIX___follow_hosted_ready('__PILOT__'::__SCOPE__) is distinct from false then raise exception 'expired release accepted';end if;
 r:=public.__PREFIX___follow_withdraw(repeat('3',64));if r->>'status' is distinct from 'revoked' then raise exception 'withdrawal disabled with release';end if;
 raise notice 'PASS __PREFIX__: expired release closed, withdrawal independent';
end $$;
reset role;
rollback;
