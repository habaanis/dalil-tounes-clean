-- Private candidate only, not a production migration. No new customer table or copied personal data.
begin;
create function dalil_communications_internal.read_boutique_results(p_scope text,p_owner uuid,p_session uuid) returns jsonb
language sql stable security invoker set search_path='' as $f$
 select case when dalil_communications_internal.campaign_eligible(p_owner,p_scope)
 and exists(select 1 from auth.sessions a where a.id=p_session and a.user_id=p_owner and (a.not_after is null or a.not_after>statement_timestamp()))
 then (select jsonb_build_object(
   'quotes',count(*) filter(where kind='quote'),
   'orders',count(*) filter(where kind='order'),
   'completedOrders',count(*) filter(where kind='order' and status='completed'))
 from public.dalil_boutique_customer_orders
 where entreprise_id=p_scope and created_at>=statement_timestamp()-interval '30 days' and created_at<=statement_timestamp()
 and merchant_removed_at is null and deleted_at is null) else null end
$f$;
revoke all on function dalil_communications_internal.read_boutique_results(text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function dalil_communications_internal.read_boutique_results(text,uuid,uuid) to service_role;
commit;
