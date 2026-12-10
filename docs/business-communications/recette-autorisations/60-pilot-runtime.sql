-- Private pilot runtime candidate. No production migration, public RPC, scheduler or credentials.
begin;
create function dalil_communications_internal.pilot_session_active(p_scope text,p_owner uuid,p_session uuid) returns boolean
language sql stable security invoker set search_path='' as $f$
 select dalil_communications_internal.campaign_eligible(p_owner,p_scope) and exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>statement_timestamp()))
$f$;
create function dalil_communications_internal.pilot_campaign_find(p_scope text,p_code text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('brand','Dalil Tounes','code',c.code,'scopeId',c.scope_id::text,'ownerId',c.owner_id,'targetId',c.target_id,'label',c.label,'active',c.revoked_at is null,'redirectCount',c.redirect_count)
 from dalil_communications_internal.campaign_links c where c.scope_id=p_scope and c.code=p_code
$f$;
create function dalil_communications_internal.pilot_campaign_list(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then
 (select coalesce(jsonb_agg(dalil_communications_internal.pilot_campaign_find(p_scope,c.code) order by c.created_at desc,c.code),'[]'::jsonb) from dalil_communications_internal.campaign_links c where c.scope_id=p_scope and c.owner_id=p_owner) else null end
$f$;
create function dalil_communications_internal.pilot_campaign_change(p_scope text,p_owner uuid,p_session uuid,p_operation text,p_code text,p_target text,p_label text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 if not dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session) then return false;end if;
 if p_operation='create' then return dalil_communications_internal.create_campaign_link(p_code,p_scope,p_owner,p_target,p_label);
 elsif p_operation='revoke' then return dalil_communications_internal.revoke_campaign_link(p_code,p_scope,p_owner);end if;
 return false;
end $f$;
-- Only the configured scope is enumerated. No endpoint, credentials, contacts or content in the batch.
create function dalil_communications_internal.pilot_due_reminders(p_scope text,p_limit integer) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select coalesce(jsonb_agg(jsonb_build_object('brand','Dalil Tounes','scopeId',q.scope_id::text,'ownerId',q.owner_id,'deviceId',q.device_id,'sessionId',q.session_id) order by q.consented_at,q.device_id),'[]'::jsonb)
 from (select o.scope_id,o.owner_id,o.device_id,o.session_id,o.consented_at
 from dalil_communications_internal.reminder_optins o where o.scope_id=p_scope and o.enabled and p_limit between 1 and 5
 and dalil_communications_internal.reminder_device_allowed(o.scope_id,o.owner_id,o.device_id)
 and dalil_communications_internal.reminder_due_count(o.scope_id,o.owner_id)>0
 and not exists(select 1 from dalil_communications_internal.reminder_daily_claims c where c.scope_id=o.scope_id and c.owner_id=o.owner_id and c.device_id=o.device_id and c.market_day=dalil_communications_internal.reminder_market_day())
 order by o.consented_at,o.device_id limit greatest(0,least(coalesce(p_limit,0),5))) q
$f$;
-- Reserve a single attempt against the exact subscription read by the worker.
create function dalil_communications_internal.pilot_begin_reminder(p_id uuid,p_scope text,p_owner uuid,p_device uuid,p_session uuid,p_endpoint text,p_key text,p_auth text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 update dalil_communications_internal.reminder_daily_claims c set state='dispatching'
 where c.id=p_id and c.scope_id=p_scope and c.owner_id=p_owner and c.device_id=p_device and c.state='claimed'
 and c.market_day=dalil_communications_internal.reminder_market_day() and c.claimed_at>statement_timestamp()-interval '5 minutes'
 and dalil_communications_internal.reminder_device_allowed(p_scope,p_owner,p_device)
 and dalil_communications_internal.reminder_due_count(p_scope,p_owner)>0
 and exists(select 1 from dalil_communications_internal.reminder_optins o join business_agenda_private.agenda_push_devices d on d.id=o.device_id and d.entreprise_id=o.scope_id and d.user_id=o.owner_id
 where o.scope_id=p_scope and o.owner_id=p_owner and o.device_id=p_device and o.session_id=p_session and o.enabled
 and d.endpoint=p_endpoint and d.p256dh=p_key and d.auth=p_auth
 and o.registration_hash=dalil_communications_internal.reminder_registration_hash(p_endpoint,p_key,p_auth));
 return found;
end $f$;
revoke all on function dalil_communications_internal.pilot_session_active(text,uuid,uuid),dalil_communications_internal.pilot_campaign_find(text,text),dalil_communications_internal.pilot_campaign_list(text,uuid,uuid),dalil_communications_internal.pilot_campaign_change(text,uuid,uuid,text,text,text,text),dalil_communications_internal.pilot_due_reminders(text,integer),dalil_communications_internal.pilot_begin_reminder(uuid,text,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.pilot_session_active(text,uuid,uuid),dalil_communications_internal.pilot_campaign_find(text,text),dalil_communications_internal.pilot_campaign_list(text,uuid,uuid),dalil_communications_internal.pilot_campaign_change(text,uuid,uuid,text,text,text,text),dalil_communications_internal.pilot_due_reminders(text,integer),dalil_communications_internal.pilot_begin_reminder(uuid,text,uuid,uuid,uuid,text,text,text) to service_role;
commit;
