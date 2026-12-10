-- LOT72 REVIEW ONLY. No DDL outside the existing private dispatcher. Rollback by default.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
DO $guard$ BEGIN
 IF md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)'::regprocedure)) IS DISTINCT FROM 'c9a4c3edd268ef451ea9ae4cf2e13267' OR md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_preview_record_event(uuid,uuid,uuid,text,bigint,uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'ca868f62ab3dc6023c53a4d3283a8d86' THEN RAISE EXCEPTION 'Source drift'; END IF;
 IF (SELECT count(*) FROM dalil_billing_internal.dalil_billing_preview_pilots WHERE enabled)<>1 OR (SELECT count(*) FROM dalil_billing_internal.dalil_billing_preview_pilots)<>1 THEN RAISE EXCEPTION 'Unexpected pilot'; END IF;
END $guard$;
DO $patch$
DECLARE src text; oldtext text; newtext text; pair text[];
BEGIN
 src:=pg_get_functiondef('dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)'::regprocedure);
 FOREACH pair SLICE 1 IN ARRAY ARRAY[
  array[$old$allowed_contact uuid; actor uuid:=auth.uid();$old$, $new$allowed_contact uuid; target_invoice uuid; payment_rows jsonb; actor uuid:=auth.uid();$new$],
  array[$old$'conversion-command','creation-status')$old$, $new$'conversion-command','creation-status','finance-read','finance-record','finance-status','documents-read')$new$],
  array[$old$ elsif p_action='conversion-read' then$old$, $new$ elsif p_action in ('finance-read','finance-record','finance-status','documents-read') then
   if jsonb_typeof(p_payload->'invoiceId') is distinct from 'string' then raise exception using errcode='22023',message='Invalid billing request'; end if;
   target_invoice:=(p_payload->>'invoiceId')::uuid;
   if not exists(select 1 from dalil_billing_internal.dalil_billing_preview_invoices i join dalil_billing_internal.dalil_billing_preview_orders o on o.scope_id=i.scope_id and o.invoice_id=i.id and o.contact_id=i.contact_id where i.scope_id=scope and i.id=target_invoice and i.contact_id=allowed_contact and i.environment='simulation' and not i.can_issue and not i.can_transmit) then raise exception using errcode='42501',message='Billing unavailable'; end if;
   if p_action='finance-status' then
     if p_payload-array['invoiceId','operationId']<>'{}'::jsonb or jsonb_typeof(p_payload->'operationId') is distinct from 'string' then raise exception using errcode='22023',message='Invalid billing request'; end if;
     op:=(p_payload->>'operationId')::uuid;
     select jsonb_build_object('status','committed','invoiceId',target_invoice,'operationId',op,'revision',e.revision) into result from dalil_billing_internal.dalil_billing_preview_finance_events e where e.scope_id=scope and e.invoice_id=target_invoice and e.operation_id=op and e.actor_id=actor;
     return coalesce(result,jsonb_build_object('status','unknown','invoiceId',target_invoice,'operationId',op))||'{"environment":"simulation","canIssue":false,"canTransmit":false}'::jsonb;
   elsif p_action='documents-read' then
     if p_payload-array['invoiceId']<>'{}'::jsonb then raise exception using errcode='22023',message='Invalid billing request'; end if;
     select coalesce(jsonb_agg(to_jsonb(d) order by d.revision desc,d.id),'[]'::jsonb) into result from (select d.id,d.invoice_id,d.revision,d.format,d.mime_type,d.object_name,d.byte_size,d.sha256 from dalil_billing_internal.dalil_billing_preview_documents d where d.scope_id=scope and d.invoice_id=target_invoice order by d.revision desc,d.id limit 101) d;
     if jsonb_array_length(result)>100 then raise exception using errcode='PT409',message='Document register limit'; end if;
     return jsonb_build_object('documents',result,'environment','simulation','canIssue',false,'canTransmit',false);
   elsif p_action='finance-record' then
     if p_payload-array['invoiceId','operationId','kind','amountMinor','originalPaymentId','confirmSimulation']<>'{}'::jsonb
       or not (p_payload ?& array['invoiceId','operationId','kind','amountMinor','originalPaymentId','confirmSimulation'])
       or jsonb_typeof(p_payload->'operationId') is distinct from 'string'
       or jsonb_typeof(p_payload->'kind') is distinct from 'string'
       or jsonb_typeof(p_payload->'amountMinor') is distinct from 'number'
       or (p_payload->>'amountMinor') !~ '^[1-9][0-9]{0,15}$'
       or jsonb_typeof(p_payload->'originalPaymentId') not in ('string','null')
       or p_payload->'confirmSimulation' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='Invalid billing request'; end if;
     op:=(p_payload->>'operationId')::uuid;
     -- A bounded journal; permit exact replays at the limit. No partial change on failure.
     if not exists(select 1 from dalil_billing_internal.dalil_billing_preview_finance_events e where e.scope_id=scope and e.operation_id=op) and (select count(*) from dalil_billing_internal.dalil_billing_preview_finance_events e where e.scope_id=scope and e.invoice_id=target_invoice)>=1000 then raise exception using errcode='PT409',message='Financial register limit'; end if;
     result:=dalil_billing_internal.dalil_billing_preview_record_event(scope,target_invoice,op,p_payload->>'kind',(p_payload->>'amountMinor')::bigint,(p_payload->>'originalPaymentId')::uuid,actor);
     return result||'{"ok":true,"environment":"simulation","canIssue":false,"canTransmit":false}'::jsonb;
   else
     if p_payload-array['invoiceId']<>'{}'::jsonb then raise exception using errcode='22023',message='Invalid billing request'; end if;
     select to_jsonb(v) into result from dalil_billing_internal.dalil_billing_preview_finance_summary v where v.scope_id=scope and v.invoice_id=target_invoice and v.contact_id=allowed_contact;
     if result is null then raise exception using errcode='42501',message='Billing unavailable'; end if;
     select coalesce(jsonb_agg(to_jsonb(x) order by x.revision),'[]'::jsonb) into payment_rows from (select e.operation_id as id,e.amount_minor,e.revision,e.amount_minor-coalesce((select sum(r.amount_minor) from dalil_billing_internal.dalil_billing_preview_finance_events r where r.scope_id=e.scope_id and r.invoice_id=e.invoice_id and r.original_payment_id=e.operation_id and r.kind='refund'),0) as remaining_minor from dalil_billing_internal.dalil_billing_preview_finance_events e where e.scope_id=scope and e.invoice_id=target_invoice and e.kind='payment' order by e.revision limit 1001) x;
     if jsonb_array_length(payment_rows)>1000 then raise exception using errcode='PT409',message='Financial register limit'; end if;
     return jsonb_build_object('summary',result,'payments',payment_rows,'environment','simulation','canIssue',false,'canTransmit',false);
   end if;
 elsif p_action='conversion-read' then$new$]
 ] LOOP
  oldtext:=pair[1]; newtext:=pair[2];
  IF (length(src)-length(replace(src,oldtext,''))) <> length(oldtext) THEN RAISE EXCEPTION 'Missing/non-unique dispatch anchor'; END IF;
  src:=replace(src,oldtext,newtext);
 END LOOP;
 EXECUTE src;
END $patch$;
DO $verify$ BEGIN
 IF md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_preview_record_event(uuid,uuid,uuid,text,bigint,uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'ca868f62ab3dc6023c53a4d3283a8d86' THEN RAISE EXCEPTION 'Ledger modified'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(array['anon','service_role','authenticator']) r WHERE has_function_privilege(r,'dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)','EXECUTE') OR has_function_privilege(r,'public.dalil_billing_port_request(text,text,jsonb)','EXECUTE')) THEN RAISE EXCEPTION 'Unexpected bridge grant'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(array['anon','authenticated','service_role','authenticator']) r WHERE has_function_privilege(r,'dalil_billing_internal.dalil_billing_preview_record_event(uuid,uuid,uuid,text,bigint,uuid,uuid)','EXECUTE')) THEN RAISE EXCEPTION 'Ledger exposed'; END IF;
END $verify$;
ROLLBACK;
