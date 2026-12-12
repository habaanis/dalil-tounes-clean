-- Private candidate only, outside production migrations.
begin;
create table dalil_communications_internal.campaign_links (
 code text primary key check(code ~ '^[A-Za-z0-9_-]{12}$'),
 scope_id text references public.dalil_communications_pilots(scope_id) on delete set null,
 owner_id uuid references auth.users(id) on delete set null,
 target_id text not null check(target_id ~ '^(showcase|catalogue|(product|service):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'),
 label text not null check(char_length(btrim(label)) between 1 and 80 and char_length(label)<=80),
 redirect_count bigint not null default 0 check(redirect_count between 0 and 1000000000000),
 created_at timestamptz not null default clock_timestamp(), revoked_at timestamptz
);
create index on dalil_communications_internal.campaign_links(owner_id,scope_id,created_at desc);
alter table dalil_communications_internal.campaign_links enable row level security;
revoke all on dalil_communications_internal.campaign_links from public,anon,authenticated,service_role;
grant select on dalil_communications_internal.campaign_links to service_role;
grant insert(code,scope_id,owner_id,target_id,label) on dalil_communications_internal.campaign_links to service_role;
grant update(revoked_at,redirect_count) on dalil_communications_internal.campaign_links to service_role;
create function dalil_communications_internal.prevent_campaign_reactivation() returns trigger language plpgsql security invoker set search_path='' as $f$
begin
 if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then raise exception 'campaign already revoked'; end if;
 return new;
end $f$;
create trigger campaign_no_reactivation before update of revoked_at on dalil_communications_internal.campaign_links for each row execute function dalil_communications_internal.prevent_campaign_reactivation();
create function dalil_communications_internal.campaign_eligible(p_owner uuid,p_scope text) returns boolean language sql stable security invoker set search_path='' as $f$
 select exists(select 1 from public.professional_profile_access a where a.user_id=p_owner and a.entreprise_id=p_scope)
 and exists(select 1 from public.dalil_business_connect_pilots p where p.scope_id=p_scope and p.enabled)
 and exists(select 1 from public.dalil_communications_pilots p where p.scope_id=p_scope and p.enabled);
$f$;
create function dalil_communications_internal.create_campaign_link(p_code text,p_scope text,p_owner uuid,p_target text,p_label text) returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if p_scope is null or p_owner is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil_communications_internal:campaign:'||p_scope::text,0));
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 if (select count(*) from dalil_communications_internal.campaign_links where owner_id=p_owner and scope_id=p_scope)>=200
 or (select count(*) from dalil_communications_internal.campaign_links where scope_id=p_scope and revoked_at is null)>=50 then return false; end if;
 insert into dalil_communications_internal.campaign_links(code,scope_id,owner_id,target_id,label) values(p_code,p_scope,p_owner,p_target,p_label) on conflict(code) do nothing;
 return found;
end $f$;
create function dalil_communications_internal.revoke_campaign_link(p_code text,p_scope text,p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 update dalil_communications_internal.campaign_links set revoked_at=coalesce(revoked_at,clock_timestamp()) where code=p_code and owner_id=p_owner and scope_id=p_scope;
 return found;
end $f$;
revoke all on function dalil_communications_internal.prevent_campaign_reactivation(),dalil_communications_internal.campaign_eligible(uuid,text),dalil_communications_internal.create_campaign_link(text,text,uuid,text,text),dalil_communications_internal.revoke_campaign_link(text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.prevent_campaign_reactivation(),dalil_communications_internal.campaign_eligible(uuid,text),dalil_communications_internal.create_campaign_link(text,text,uuid,text,text),dalil_communications_internal.revoke_campaign_link(text,text,uuid) to service_role;
-- Private aggregate of generated redirects, without visitor identifiers.
create function dalil_communications_internal.record_campaign_redirect(p_code text,p_scope text,p_owner uuid,p_target text)
returns boolean language plpgsql security invoker set search_path='' as $f$
begin
 if p_scope is null or p_owner is null or not dalil_communications_internal.campaign_eligible(p_owner,p_scope) then return false; end if;
 update dalil_communications_internal.campaign_links set redirect_count=redirect_count+1
 where code=p_code and scope_id=p_scope and owner_id=p_owner and target_id=p_target and revoked_at is null and redirect_count<1000000000000;
 return found;
end $f$;
create function dalil_communications_internal.prevent_counter_rewrite() returns trigger language plpgsql security invoker set search_path='' as $f$
begin
 if old.revoked_at is not null or new.revoked_at is not null or new.redirect_count<>old.redirect_count+1 then raise exception 'invalid redirect counter change'; end if;
 return new;
end $f$;
create trigger campaign_counter_increment_only before update of redirect_count on dalil_communications_internal.campaign_links for each row execute function dalil_communications_internal.prevent_counter_rewrite();
revoke all on function dalil_communications_internal.record_campaign_redirect(text,text,uuid,text),dalil_communications_internal.prevent_counter_rewrite() from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.record_campaign_redirect(text,text,uuid,text),dalil_communications_internal.prevent_counter_rewrite() to service_role;
commit;
