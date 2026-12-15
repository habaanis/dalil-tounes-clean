begin;
do $$ begin
 if has_function_privilege('anon','public.lienora_follow_hosted_ready(uuid)','execute') or has_function_privilege('authenticated','public.lienora_follow_hosted_ready(uuid)','execute') or has_function_privilege('anon','public.lienora_follow_hosted_start(uuid,text,text,uuid,text,jsonb,text,text,text)','execute') or has_function_privilege('authenticated','public.lienora_follow_hosted_confirm(uuid,text,text,uuid,text,text)','execute') or not has_function_privilege('service_role','public.lienora_follow_hosted_ready(uuid)','execute') or has_column_privilege('service_role','lienora_follow_internal.hosted_release','expires_at','update') or has_column_privilege('service_role','lienora_follow_internal.pilot_scopes','email_enabled','update') then raise exception 'hosted ACL mismatch'; end if;
end $$;
insert into lienora_follow_internal.pilot_scopes(scope_id,email_enabled) values ('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,true);
set local role service_role;
do $$ declare r jsonb; begin
 if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'release missing accepted'; end if;
 r:=public.lienora_follow_hosted_start('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'unavailable' then raise exception 'no release start'; end if;
 raise notice 'PASS lienora: hosted ACL and no implicit release';
end $$;
reset role;
insert into lienora_follow_internal.hosted_release(scope_id,approved_at,expires_at,legacy_pilot_exception) values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',false);
set local role service_role;
do $$ begin if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'missing entitlement accepted'; end if;end $$;
reset role;
update lienora_follow_internal.hosted_release set legacy_pilot_exception=true where scope_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
set local role service_role;
do $$ declare r jsonb;begin
 if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from true then raise exception 'explicit pilot gate failed'; end if;
 if public.lienora_follow_hosted_ready('00000000-0000-4000-8000-000000000099'::uuid) is distinct from false then raise exception 'other scope'; end if;
 r:=public.lienora_follow_hosted_start('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),'{"v":1}'::jsonb,'business-follow-v1','fr',repeat('3',64));if r->>'status' is distinct from 'pending' then raise exception 'hosted start failed'; end if;
 raise notice 'PASS lienora: explicit temporary legacy pilot, guarded start';
end $$;
reset role;
update public.business_profiles set status='draft' where id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
set local role service_role;
do $$ declare r jsonb;begin
 if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'unpublished accepted'; end if;
 r:=public.lienora_follow_hosted_confirm('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'unconfirmed' then raise exception 'unpublished confirmed'; end if;
end $$;
reset role;
update public.business_profiles set status='published' where id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
insert into public.lienora_service_terms values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,true,clock_timestamp()-interval '1 day',false);
set local role service_role;
do $$ begin if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'incompatible maintenance overridden';end if;end $$;
reset role;
delete from public.lienora_service_terms where profile_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
update public.lienora_business_connect_pilots set qr_enabled=false where scope_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
set local role service_role;
do $$ begin if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'closed QR accepted';end if;end $$;
reset role;
update public.lienora_business_connect_pilots set qr_enabled=true where scope_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
set local role service_role;
do $$ declare r jsonb;begin
 r:=public.lienora_follow_hosted_confirm('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid,'email',repeat('1',64),'00000000-0000-4000-8000-000000000041',repeat('2',64),repeat('3',64));if r->>'status' is distinct from 'allowed' then raise exception 'valid hosted confirmation failed'; end if;
 raise notice 'PASS lienora: publication, QR and entitlement checked at confirmation';
end $$;
reset role;
update lienora_follow_internal.hosted_release set expires_at=clock_timestamp()-interval '1 second' where scope_id='4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid;
set local role service_role;
do $$ declare r jsonb;begin
 if public.lienora_follow_hosted_ready('4e86d9c2-b44a-4d94-867e-e491c2f67a1a'::uuid) is distinct from false then raise exception 'expired release accepted';end if;
 r:=public.lienora_follow_withdraw(repeat('3',64));if r->>'status' is distinct from 'revoked' then raise exception 'withdrawal disabled with release';end if;
 raise notice 'PASS lienora: expired release closed, withdrawal independent';
end $$;
reset role;
rollback;
