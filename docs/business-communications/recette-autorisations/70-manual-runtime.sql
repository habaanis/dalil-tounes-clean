-- Private candidate only. No live grants, migration, positive-consent acquisition or transport.
begin;
grant select(id,scope_id,owner_id,revision,channel,purpose,title,body) on public.dalil_communications_drafts to service_role;
grant select(draft_id,contact_id) on public.dalil_communications_draft_recipients to service_role;
grant select(id,scope_id,email,phone) on public.dalil_business_connect_contacts to service_role;
grant select(id,nom) on public.entreprise to service_role;

create function dalil_communications_internal.pilot_manual_base(p_scope text,p_owner uuid,p_session uuid,p_draft uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object(
 'draft',jsonb_build_object('id',d.id,'scopeId',d.scope_id::text,'ownerId',d.owner_id,'revision',d.revision,'channel',d.channel,'purpose',d.purpose,'title',d.title,'body',d.body,'contactIds',jsonb_build_array(c.id)),
 'contact',jsonb_build_object('brand','Dalil Tounes','scopeId',c.scope_id::text,'id',c.id,'email',case when d.channel='email' then c.email end,'phone',case when d.channel='whatsapp' then c.phone end))
 from public.dalil_communications_drafts d
 join public.dalil_communications_draft_recipients r on r.draft_id=d.id
 join public.dalil_business_connect_contacts c on c.id=r.contact_id and c.scope_id=d.scope_id
 where d.id=p_draft and d.scope_id=p_scope and d.owner_id=p_owner and d.purpose='marketing'
 and d.channel in ('email','whatsapp') and dalil_communications_internal.pilot_session_active(p_scope,p_owner,p_session)
 and (select count(*) from public.dalil_communications_draft_recipients x where x.draft_id=d.id)=1
$f$;
-- The private caller computes the keyed destination from the first read; all evidence,
-- current draft/coordinate and challenge are re-read in one consistent SQL statement.
create function dalil_communications_internal.pilot_manual_snapshot(p_scope text,p_owner uuid,p_session uuid,p_draft uuid,p_key text,p_coordinate text,p_notice text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 with b as (select dalil_communications_internal.pilot_manual_base(p_scope,p_owner,p_session,p_draft) as value),
 relevant as (
  select e.* from dalil_communications_internal.consent_events e,b
  where e.scope_id=p_scope and e.channel=b.value->'draft'->>'channel' and e.destination_key=p_key
  order by e.recorded_at,e.id limit 10001
 ), evidence as (
 select count(*) as n,coalesce(jsonb_agg(jsonb_build_object('id',e.id,'brand','Dalil Tounes','scope',e.scope_id::text,'contactId',e.contact_id,'channel',e.channel,'destinationKey',e.destination_key,'status',e.status,'purpose',e.purpose,'source',e.source,'noticeVersion',e.notice_version,'proofId',e.proof_id,'explicit',e.explicit,'reconsent',e.reconsent,'at',e.recorded_at,'expiresAt',e.expires_at) order by e.recorded_at,e.id),'[]'::jsonb) as events from relevant e
 ), proof as (
 select jsonb_build_object('id',q.id,'confirmed',true,'scopeId',q.scope_id::text,'contactId',q.contact_id,'channel',q.channel,'destinationKey',q.destination_key,'noticeVersion',q.notice_version) as value
 from dalil_communications_internal.consent_challenges q join relevant e on e.proof_id=q.id::text||':confirm',b
 where q.scope_id=p_scope and q.contact_id::text=b.value->'contact'->>'id'
 and q.channel=b.value->'draft'->>'channel' and q.destination_key=p_key and q.notice_version=p_notice
 and q.confirmed_at is not null and e.status='allowed' and e.source='double-opt-in' and e.explicit
 and e.contact_id=q.contact_id and e.expires_at>statement_timestamp() and e.notice_version=p_notice
 order by e.recorded_at desc,e.id limit 1
 )
 select b.value||jsonb_build_object('evidence',jsonb_build_object('complete',true,'destinationKey',p_key,'events',evidence.events),'challenge',(select value from proof))
 from b,evidence where b.value is not null and evidence.n<=10000 and p_key ~ '^[0-9a-f]{64}$'
 and length(p_coordinate) between 1 and 254 and length(p_notice) between 1 and 100
 and p_coordinate=case when b.value->'draft'->>'channel'='email' then b.value->'contact'->>'email' else b.value->'contact'->>'phone' end
$f$;
-- Withdrawal deliberately does not depend on a valid professional session or enabled pilot.
create function dalil_communications_internal.pilot_manual_challenge(p_scope text,p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('id',q.id,'confirmed',true,'withdrawHash',q.withdraw_hash)
 from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.id=p_id and q.confirmed_at is not null
$f$;
create function dalil_communications_internal.pilot_withdraw_descriptor(p_scope text,p_digest text) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select jsonb_build_object('businessName',coalesce(nullif(left(btrim(b.nom),120),''),'Professionnel associe a ce lien'),'channel',q.channel,'noticeVersion',q.notice_version,'available',true)
 from dalil_communications_internal.consent_challenges q left join public.entreprise b on b.id=q.scope_id
 where q.scope_id=p_scope and q.withdraw_hash=p_digest and p_digest ~ '^[0-9a-f]{64}$'
$f$;
create function dalil_communications_internal.pilot_withdraw_consent(p_scope text,p_digest text) returns boolean
language plpgsql security invoker set search_path='' as $f$
begin
 if not exists(select 1 from dalil_communications_internal.consent_challenges q where q.scope_id=p_scope and q.withdraw_hash=p_digest) then return false;end if;
 return dalil_communications_internal.withdraw_consent_challenge(p_digest);
end $f$;
revoke all on function dalil_communications_internal.pilot_manual_base(text,uuid,uuid,uuid),dalil_communications_internal.pilot_manual_snapshot(text,uuid,uuid,uuid,text,text,text),dalil_communications_internal.pilot_manual_challenge(text,uuid),dalil_communications_internal.pilot_withdraw_descriptor(text,text),dalil_communications_internal.pilot_withdraw_consent(text,text) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.pilot_manual_base(text,uuid,uuid,uuid),dalil_communications_internal.pilot_manual_snapshot(text,uuid,uuid,uuid,text,text,text),dalil_communications_internal.pilot_manual_challenge(text,uuid),dalil_communications_internal.pilot_withdraw_descriptor(text,text),dalil_communications_internal.pilot_withdraw_consent(text,text) to service_role;
commit;
