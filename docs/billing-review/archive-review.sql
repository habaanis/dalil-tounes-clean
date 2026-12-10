-- Candidate only, deliberately rolled back. Requires the validated lot73 dispatcher.
BEGIN;
SET LOCAL lock_timeout='500ms';
SET LOCAL statement_timeout='15s';
DO $guard$ BEGIN
 IF md5(pg_get_functiondef('dalil_billing_internal.dalil_billing_port_dispatch(text,text,jsonb)'::regprocedure)) IS DISTINCT FROM '560635f4477c4f888db89aea375a12a4' THEN RAISE EXCEPTION 'Source drift'; END IF;
 IF (SELECT count(*) FROM dalil_billing_internal.dalil_billing_preview_pilots)<>1 OR (SELECT count(*) FROM dalil_billing_internal.dalil_billing_preview_pilots WHERE enabled)<>1 THEN RAISE EXCEPTION 'Unexpected pilot'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='dalil-billing-preview' AND public IS FALSE) THEN RAISE EXCEPTION 'Private bucket unavailable'; END IF;
END $guard$;
CREATE FUNCTION dalil_billing_internal.dalil_billing_archive_finalize(p_actor uuid,p_session uuid,p_scope uuid,p_contact uuid,p_invoice uuid,p_document uuid,p_revision integer,p_size integer,p_sha256 text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='2s' AS $function$
DECLARE existing dalil_billing_internal.dalil_billing_preview_documents%ROWTYPE; finance_revision bigint; object_path text;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION USING errcode='42501',message='Archive unavailable'; END IF;
 IF p_actor IS NULL OR p_session IS NULL OR p_scope IS NULL OR p_contact IS NULL OR p_invoice IS NULL OR p_document IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 1000000 OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 65536 OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION USING errcode='22023',message='Invalid archive'; END IF;
 -- Same lock order as the existing dispatcher: live Auth user/session, then pilot/membership, then contact.
 PERFORM 1 FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id WHERE u.id=p_actor AND s.id=p_session AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp()) AND (s.not_after IS NULL OR s.not_after>statement_timestamp()) FOR SHARE OF u,s;
 IF NOT FOUND THEN RAISE EXCEPTION USING errcode='42501',message='Archive unavailable'; END IF;
 PERFORM 1 FROM dalil_billing_internal.dalil_billing_preview_pilots p JOIN public.professional_profile_access a ON a.entreprise_id=p.entreprise_id AND a.user_id=p_actor JOIN public.dalil_business_connect_pilots c ON c.scope_id=p.entreprise_id WHERE p.scope_id=p_scope AND p.allowed_user_id=p_actor AND p.allowed_contact_id=p_contact AND p.enabled AND c.enabled FOR UPDATE OF p FOR SHARE OF a,c;
 IF NOT FOUND THEN RAISE EXCEPTION USING errcode='42501',message='Archive unavailable'; END IF;
 PERFORM 1 FROM dalil_billing_internal.dalil_billing_preview_pilots p JOIN public.dalil_business_connect_contacts c ON c.id=p_contact AND c.scope_id=p.entreprise_id WHERE p.scope_id=p_scope AND c.name='RECETTE FACTURATION - CONTACT FICTIF' AND c.email='billing-preview@example.invalid' AND c.phone='' FOR SHARE OF c;
 IF NOT FOUND THEN RAISE EXCEPTION USING errcode='42501',message='Archive unavailable'; END IF;
 SELECT v.revision INTO finance_revision FROM dalil_billing_internal.dalil_billing_preview_finance_summary v JOIN dalil_billing_internal.dalil_billing_preview_invoices i ON i.scope_id=v.scope_id AND i.id=v.invoice_id JOIN dalil_billing_internal.dalil_billing_preview_orders o ON o.scope_id=i.scope_id AND o.invoice_id=i.id AND o.contact_id=i.contact_id WHERE v.scope_id=p_scope AND v.invoice_id=p_invoice AND v.contact_id=p_contact AND i.environment='simulation' AND NOT i.can_issue AND NOT i.can_transmit;
 IF NOT FOUND OR finance_revision<>p_revision-1 THEN RAISE EXCEPTION USING errcode='PT409',message='Archive revision changed'; END IF;
 object_path:=p_scope::text||'/'||p_document::text||'.pdf';
 -- Storage API wrote the bytes. Never insert into storage.objects. Worker has also read and hashed them.
 PERFORM 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id WHERE o.bucket_id='dalil-billing-preview' AND b.public IS FALSE AND o.name=object_path AND o.metadata->>'size'=p_size::text AND o.metadata->>'mimetype'='application/pdf' FOR SHARE OF o;
 IF NOT FOUND THEN RAISE EXCEPTION USING errcode='42501',message='Archive unavailable'; END IF;
 SELECT * INTO existing FROM dalil_billing_internal.dalil_billing_preview_documents WHERE scope_id=p_scope AND invoice_id=p_invoice AND format='pdf' AND revision=p_revision;
 IF FOUND THEN
  IF existing.id<>p_document OR existing.sha256<>p_sha256 OR existing.byte_size<>p_size OR existing.object_name<>object_path THEN RAISE EXCEPTION USING errcode='PT409',message='Archive conflict'; END IF;
 ELSE
  IF (SELECT count(*) FROM dalil_billing_internal.dalil_billing_preview_documents WHERE scope_id=p_scope AND invoice_id=p_invoice)>=100 THEN RAISE EXCEPTION USING errcode='PT409',message='Archive limit'; END IF;
  INSERT INTO dalil_billing_internal.dalil_billing_preview_documents(scope_id,id,invoice_id,revision,format,mime_type,byte_size,sha256) VALUES(p_scope,p_document,p_invoice,p_revision,'pdf','application/pdf',p_size,p_sha256);
 END IF;
 RETURN jsonb_build_object('ok',true,'id',p_document,'revision',p_revision,'environment','simulation','canIssue',false,'canTransmit',false);
END $function$;
CREATE FUNCTION public.dalil_billing_archive_finalize(p_actor uuid,p_session uuid,p_scope uuid,p_contact uuid,p_invoice uuid,p_document uuid,p_revision integer,p_size integer,p_sha256 text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $function$
 SELECT dalil_billing_internal.dalil_billing_archive_finalize(p_actor,p_session,p_scope,p_contact,p_invoice,p_document,p_revision,p_size,p_sha256)
$function$;
REVOKE ALL ON FUNCTION dalil_billing_internal.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text),public.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text) FROM PUBLIC,anon,authenticated,service_role,authenticator;
GRANT USAGE ON SCHEMA dalil_billing_internal TO service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_internal.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text),public.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text) TO service_role;
DO $check$ BEGIN
 IF EXISTS(SELECT 1 FROM unnest(array['anon','authenticated','authenticator']) r WHERE has_function_privilege(r,'dalil_billing_internal.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text)','EXECUTE') OR has_function_privilege(r,'public.dalil_billing_archive_finalize(uuid,uuid,uuid,uuid,uuid,uuid,integer,integer,text)','EXECUTE')) THEN RAISE EXCEPTION 'Unexpected archive grant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc f WHERE f.pronamespace='dalil_billing_internal'::regnamespace AND f.proname<>'dalil_billing_archive_finalize' AND has_function_privilege('service_role',f.oid,'EXECUTE')) THEN RAISE EXCEPTION 'Unexpected service function grant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c WHERE c.relnamespace='dalil_billing_internal'::regnamespace AND c.relkind IN ('r','v','m','p') AND EXISTS(SELECT 1 FROM unnest(array['anon','authenticated','service_role','authenticator']) r WHERE has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN RAISE EXCEPTION 'Unexpected table grant'; END IF;
END $check$;
ROLLBACK;
