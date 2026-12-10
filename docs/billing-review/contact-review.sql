-- LOT 61 REVIEW ONLY. Exact hosted definitions verified read-only. DO NOT apply to production.
-- No contact creation, no pilot registration, no grants, no activation. Rollback by design.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
DO $guard$ BEGIN
 IF md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)'::regprocedure)) <> 'e902b50f45d07cc08b9a4e5eddecbf04'
 OR md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_preview_check_contact()'::regprocedure)) <> '4fc75a6eeee351a3724331cfc13a855c' THEN RAISE EXCEPTION 'Source drift'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='dalil_billing_internal.dalil_billing_preview_pilots'::regclass AND conname='billing_foundation_sealed' AND convalidated AND pg_get_constraintdef(oid)='CHECK (false)')
 OR EXISTS (SELECT 1 FROM dalil_billing_internal.dalil_billing_preview_pilots) OR EXISTS (SELECT 1 FROM dalil_billing_internal.dalil_billing_preview_quotes) OR EXISTS (SELECT 1 FROM dalil_billing_internal.dalil_billing_preview_quote_events) OR EXISTS (SELECT 1 FROM dalil_billing_internal.dalil_billing_preview_conversion_events) THEN RAISE EXCEPTION 'Foundation no longer empty/sealed'; END IF;
END $guard$;
-- One exact contact per pilot. The only external row restricted from deletion is that explicitly chosen fixture.
ALTER TABLE dalil_billing_internal.dalil_billing_preview_pilots ADD COLUMN allowed_contact_id uuid NOT NULL REFERENCES public.dalil_business_connect_contacts(id) ON DELETE RESTRICT;
ALTER TABLE dalil_billing_internal.dalil_billing_preview_pilots ADD CONSTRAINT billing_pilot_scope_contact_unique UNIQUE(scope_id,allowed_contact_id);
ALTER TABLE dalil_billing_internal.dalil_billing_preview_quotes ADD CONSTRAINT billing_quote_pilot_contact_fk FOREIGN KEY(scope_id,contact_id) REFERENCES dalil_billing_internal.dalil_billing_preview_pilots(scope_id,allowed_contact_id) ON DELETE RESTRICT;
ALTER TABLE dalil_billing_internal.dalil_billing_preview_quotes ADD CONSTRAINT billing_quote_external_contact_fk FOREIGN KEY(contact_id) REFERENCES public.dalil_business_connect_contacts(id) ON DELETE RESTRICT;
-- Exact anchors are checked, including the existing definer/auth/session guards; do not broaden them.
DO $patch$
DECLARE src text; pair text[]; oldtext text; newtext text;
BEGIN
 src:=pg_get_functiondef('dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)'::regprocedure);
 FOREACH pair SLICE 1 IN ARRAY ARRAY[
  array[$old$actor uuid:=auth.uid();$old$, $new$allowed_contact uuid; actor uuid:=auth.uid();$new$],
  array[$old$'conversion-command')$old$, $new$'conversion-command','creation-status')$new$],
  array[$old$ if p_action='readiness' then
   if p_payload<>'{}'::jsonb$old$, $new$ select p.allowed_contact_id into allowed_contact from dalil_billing_internal.dalil_billing_preview_pilots p
 join public.dalil_business_connect_contacts c on c.id=p.allowed_contact_id and c.scope_id::text=p_profile
 where p.scope_id=scope and c.name='RECETTE FACTURATION - CONTACT FICTIF' and c.email='billing-preview@example.invalid' and c.phone='' for share of c;
 if not found or allowed_contact is null then
   if p_action='readiness' then return denied; end if;
   raise exception using errcode='42501',message='Billing unavailable';
 end if;
 if p_action='readiness' then
   if p_payload<>'{}'::jsonb$new$],
  array[$old$'scopeId',scope,'market'$old$, $new$'scopeId',scope,'allowedContactId',allowed_contact,'market'$new$],
  array[$old$   contact:=(p_payload->>'contactId')::uuid;$old$, $new$   contact:=(p_payload->>'contactId')::uuid;
   if contact is distinct from allowed_contact then raise exception using errcode='42501',message='Billing unavailable'; end if;$new$],
  array[$old$   result:=dalil_billing_internal.dalil_billing_preview_quote_command(scope,actor,op,$old$, $new$   if p_payload->>'action' in ('create','edit') and (p_payload->'fields'->>'contactId')::uuid is distinct from allowed_contact then
     raise exception using errcode='42501',message='Billing unavailable';
   end if;
   if p_payload->>'action'<>'create' and not exists(select 1 from dalil_billing_internal.dalil_billing_preview_quotes q where q.scope_id=scope and q.id=quote and q.contact_id=allowed_contact) then
     raise exception using errcode='42501',message='Billing unavailable';
   end if;
   result:=dalil_billing_internal.dalil_billing_preview_quote_command(scope,actor,op,$new$],
  array[$old$ elsif p_action='conversion-read' then$old$, $new$ elsif p_action='creation-status' then
   if p_payload-array['operationId']<>'{}'::jsonb or jsonb_typeof(p_payload->'operationId') is distinct from 'string' then raise exception using errcode='22023',message='Invalid billing request'; end if;
   op:=(p_payload->>'operationId')::uuid;
   select jsonb_build_object('status','committed','operationId',op,'quoteId',q.id,'environment','simulation','canIssue',false,'canTransmit',false)
   into result from dalil_billing_internal.dalil_billing_preview_quote_events e join dalil_billing_internal.dalil_billing_preview_quotes q on q.scope_id=e.scope_id and q.id=e.quote_id
   where e.scope_id=scope and e.operation_id=op and e.actor_id=actor and e.action='create' and q.contact_id=allowed_contact;
   return coalesce(result,jsonb_build_object('status','unknown','operationId',op,'environment','simulation','canIssue',false,'canTransmit',false));
 elsif p_action='conversion-read' then$new$],
  array[$old$   quote:=(p_payload->>'quoteId')::uuid;
   select to_jsonb(o)$old$, $new$   quote:=(p_payload->>'quoteId')::uuid;
   if not exists(select 1 from dalil_billing_internal.dalil_billing_preview_quotes q where q.scope_id=scope and q.id=quote and q.contact_id=allowed_contact) then raise exception using errcode='42501',message='Billing unavailable'; end if;
   select to_jsonb(o)$new$],
  array[$old$from dalil_billing_internal.dalil_billing_preview_orders o where o.scope_id=scope and o.quote_id=quote;$old$, $new$from dalil_billing_internal.dalil_billing_preview_orders o where o.scope_id=scope and o.quote_id=quote and o.contact_id=allowed_contact;$new$],
  array[$old$   result:=dalil_billing_internal.dalil_billing_preview_convert_quote(scope,actor,$old$, $new$   quote:=(p_payload->>'quoteId')::uuid;
   if not exists(select 1 from dalil_billing_internal.dalil_billing_preview_quotes q where q.scope_id=scope and q.id=quote and q.contact_id=allowed_contact) then raise exception using errcode='42501',message='Billing unavailable'; end if;
   result:=dalil_billing_internal.dalil_billing_preview_convert_quote(scope,actor,$new$]
 ] LOOP
  oldtext:=pair[1]; newtext:=pair[2];
  IF (length(src)-length(replace(src,oldtext,''))) <> length(oldtext) THEN RAISE EXCEPTION 'Missing/non-unique dispatch anchor'; END IF;
  src:=replace(src,oldtext,newtext);
 END LOOP;
 EXECUTE src;
 src:=pg_get_functiondef('dalil_billing_internal.dalil_billing_preview_check_contact()'::regprocedure);
 oldtext:=$old$  return new;$old$; newtext:=$new$  if not exists (select 1 from dalil_billing_internal.dalil_billing_preview_pilots p join public.dalil_business_connect_contacts c on c.id=p.allowed_contact_id and c.scope_id=p.entreprise_id
    where p.scope_id=new.scope_id and p.allowed_contact_id=new.contact_id and c.name='RECETTE FACTURATION - CONTACT FICTIF' and c.email='billing-preview@example.invalid' and c.phone='') then
    raise exception 'Billing contact unavailable';
  end if;
  return new;$new$;
 IF (length(src)-length(replace(src,oldtext,''))) <> length(oldtext) THEN RAISE EXCEPTION 'Missing/non-unique trigger anchor'; END IF;
 EXECUTE replace(src,oldtext,newtext);
END $patch$;
DO $verify$ BEGIN
 IF EXISTS (SELECT 1 FROM (VALUES ('anon'),('authenticated'),('service_role'),('authenticator')) r(role_name)
 WHERE has_function_privilege(role_name,'dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)','EXECUTE') OR has_function_privilege(role_name,'public.dalil_billing_port_request(text,text,jsonb)','EXECUTE')) THEN RAISE EXCEPTION 'Unexpected bridge grant'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='dalil_billing_internal.dalil_billing_preview_pilots'::regclass AND conname='billing_foundation_sealed' AND convalidated AND pg_get_constraintdef(oid)='CHECK (false)') OR EXISTS (SELECT 1 FROM dalil_billing_internal.dalil_billing_preview_pilots) THEN RAISE EXCEPTION 'Seal changed'; END IF;
END $verify$;
ROLLBACK;
