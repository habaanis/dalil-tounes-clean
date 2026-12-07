-- RECIPE ONLY. All documents are fictional, no fiscal number, payment or transmission.
BEGIN;
CREATE TABLE dalil_billing_recipe_private.fiscal_fixture_approvals (
 scope_id text NOT NULL, draft_id uuid NOT NULL, plan_revision integer NOT NULL,
 rate_bp integer NOT NULL CHECK(rate_bp BETWEEN 0 AND 10000),
 accepted_net_minor bigint NOT NULL CHECK(accepted_net_minor>0), accepted_total_minor bigint NOT NULL CHECK(accepted_total_minor>=accepted_net_minor AND accepted_total_minor<=9007199254740991),
 seller_snapshot jsonb NOT NULL CHECK(jsonb_typeof(seller_snapshot)='object' AND coalesce(seller_snapshot->>'name','') LIKE 'TEST-%' AND coalesce(seller_snapshot->>'address','') LIKE 'TEST-%' AND coalesce(seller_snapshot->>'fiscalId','') LIKE 'TEST-%'),
 buyer_snapshot jsonb NOT NULL CHECK(jsonb_typeof(buyer_snapshot)='object' AND coalesce(buyer_snapshot->>'name','') LIKE 'TEST-%' AND coalesce(buyer_snapshot->>'address','') LIKE 'TEST-%' AND coalesce(buyer_snapshot->>'fiscalId','') LIKE 'TEST-%'),
 evidence_id uuid NOT NULL UNIQUE, tax_note text NOT NULL CHECK(length(btrim(tax_note)) BETWEEN 1 AND 240),
 PRIMARY KEY(scope_id,draft_id,plan_revision),
 FOREIGN KEY(scope_id,draft_id,plan_revision) REFERENCES dalil_billing_recipe_private.invoice_plans(scope_id,draft_id,plan_revision) ON DELETE RESTRICT
);
CREATE TABLE dalil_billing_recipe_private.fiscal_recipe_documents (
 scope_id text NOT NULL, draft_id uuid NOT NULL, plan_revision integer NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE, seq bigint NOT NULL CHECK(seq>0),
 operation_id uuid NOT NULL, input jsonb NOT NULL, actor_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('deposit','balance','credit')),
 allocation_index integer, original_id uuid REFERENCES dalil_billing_recipe_private.fiscal_recipe_documents(id) ON DELETE RESTRICT,
 net_minor bigint NOT NULL CHECK(net_minor>0), tax_minor bigint NOT NULL CHECK(tax_minor>=0),
 issued_at timestamptz NOT NULL, snapshot jsonb NOT NULL,
 PRIMARY KEY(scope_id,seq), UNIQUE(scope_id,operation_id),
 CHECK((kind='credit' AND original_id IS NOT NULL AND allocation_index IS NULL) OR (kind IN ('deposit','balance') AND original_id IS NULL AND allocation_index BETWEEN 1 AND 21)),
 FOREIGN KEY(scope_id,draft_id,plan_revision) REFERENCES dalil_billing_recipe_private.fiscal_fixture_approvals(scope_id,draft_id,plan_revision) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX one_recipe_invoice_per_allocation ON dalil_billing_recipe_private.fiscal_recipe_documents(scope_id,draft_id,allocation_index) WHERE kind IN ('deposit','balance');
ALTER TABLE dalil_billing_recipe_private.fiscal_fixture_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dalil_billing_recipe_private.fiscal_recipe_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dalil_billing_recipe_private.fiscal_fixture_approvals,dalil_billing_recipe_private.fiscal_recipe_documents FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER fiscal_fixture_immutable BEFORE UPDATE OR DELETE ON dalil_billing_recipe_private.fiscal_fixture_approvals FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.immutable_revision();
CREATE TRIGGER fiscal_document_immutable BEFORE UPDATE OR DELETE ON dalil_billing_recipe_private.fiscal_recipe_documents FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.immutable_revision();
CREATE FUNCTION dalil_billing_recipe_private.fiscal_lock_plan() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=NEW.scope_id AND d.draft_id=NEW.draft_id) THEN RAISE EXCEPTION 'recipe plan already documented' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.fiscal_lock_plan() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER fiscal_lock_plan BEFORE INSERT ON dalil_billing_recipe_private.invoice_plans FOR EACH ROW EXECUTE FUNCTION dalil_billing_recipe_private.fiscal_lock_plan();
CREATE FUNCTION dalil_billing_recipe_private.fiscal_owner(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE did uuid; op uuid; plan jsonb; approval dalil_billing_recipe_private.fiscal_fixture_approvals%ROWTYPE; prior dalil_billing_recipe_private.fiscal_recipe_documents%ROWTYPE; orig dalil_billing_recipe_private.fiscal_recipe_documents%ROWTYPE;
 v_pr integer; expected numeric; idx integer; count_deposits integer; n_alloc integer; done_count integer; amount bigint; tax bigint; net bigint; gross bigint; prev_net bigint; prev_tax bigint; credited_net bigint; credited_tax bigint; requested numeric; seqno bigint; now_at timestamptz; prev_at timestamptz; docid uuid; doc_kind text; reason text; result jsonb;
BEGIN
 IF p_input IS NULL OR octet_length(p_input::text)>4096 THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 IF p_action='read' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId']) THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 ELSIF p_action='rehearse_invoice' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','expectedPlanRevision','allocationIndex','operationId','event','confirmed']) OR p_input->'confirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_input->'allocationIndex') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'explicit confirmation required' USING ERRCODE='22023'; END IF;
  requested:=(p_input->>'allocationIndex')::numeric;
  IF requested<>trunc(requested) OR requested NOT BETWEEN 1 AND 21 THEN RAISE EXCEPTION 'invalid allocation' USING ERRCODE='22023'; END IF;
  idx:=requested::int;
 ELSIF p_action='rehearse_credit' THEN
  IF NOT dalil_billing_recipe_private.exact_keys(p_input,ARRAY['draftId','expectedPlanRevision','originalId','netMinor','operationId','reason','confirmed']) OR p_input->'confirmed' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_input->'netMinor') IS DISTINCT FROM 'number' OR jsonb_typeof(p_input->'reason') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'explicit confirmation required' USING ERRCODE='22023'; END IF;
  requested:=(p_input->>'netMinor')::numeric; reason:=btrim(p_input->>'reason');
  IF requested<>trunc(requested) OR requested NOT BETWEEN 1 AND 9007199254740991 OR length(reason) NOT BETWEEN 1 AND 180 OR reason~'[[:cntrl:]]' THEN RAISE EXCEPTION 'invalid credit' USING ERRCODE='22023'; END IF;
 ELSE RAISE EXCEPTION 'official issuance and transmission are disabled' USING ERRCODE='22023'; END IF;
 did:=dalil_billing_recipe_private.uuid_value(p_input->'draftId');
 -- Existing owner/session/pilot and scope transaction lock, including immutable order check.
 plan:=dalil_billing_recipe_private.invoice_plan_owner(p_actor,p_session,p_scope,'read',jsonb_build_object('draftId',did));
 IF plan IS NULL THEN RAISE EXCEPTION 'confirmed plan required' USING ERRCODE='23505'; END IF;
 v_pr:=(plan->>'planRevision')::int; net:=(plan->>'netMinor')::bigint;
 IF p_action='read' THEN
  RETURN (SELECT coalesce(jsonb_agg(d.snapshot ORDER BY d.seq),'[]'::jsonb) FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope AND d.draft_id=did);
 END IF;
 IF jsonb_typeof(p_input->'expectedPlanRevision') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
 expected:=(p_input->>'expectedPlanRevision')::numeric;
 IF expected<>v_pr THEN RAISE EXCEPTION 'plan conflict' USING ERRCODE='23505'; END IF;
 op:=dalil_billing_recipe_private.uuid_value(p_input->'operationId');
 SELECT * INTO prior FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope AND d.operation_id=op;
 IF FOUND THEN
  IF prior.draft_id<>did OR prior.actor_id<>p_actor OR prior.input<>p_input OR (p_action='rehearse_credit') IS DISTINCT FROM (prior.kind='credit') THEN RAISE EXCEPTION 'operation conflict' USING ERRCODE='23505'; END IF;
  RETURN prior.snapshot;
 END IF;
 -- Only a fixture administrator can supply synthetic approval. No customer data, no legal validation.
 SELECT * INTO approval FROM dalil_billing_recipe_private.fiscal_fixture_approvals a WHERE a.scope_id=p_scope AND a.draft_id=did AND a.plan_revision=v_pr FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'fiscal fixture approval missing' USING ERRCODE='42501'; END IF;
 gross:=approval.accepted_total_minor;
 IF approval.accepted_net_minor<>net OR gross::numeric<>net::numeric+round(net::numeric*approval.rate_bp/10000) THEN RAISE EXCEPTION 'accepted tax basis conflict' USING ERRCODE='23505'; END IF;
 count_deposits:=jsonb_array_length(plan->'depositsMinor');
 n_alloc:=count_deposits+CASE WHEN (plan->>'balanceMinor')::bigint>0 THEN 1 ELSE 0 END;
 SELECT count(*),coalesce(sum(d.net_minor),0),coalesce(sum(d.tax_minor),0) INTO done_count,prev_net,prev_tax FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope AND d.draft_id=did AND d.kind IN ('deposit','balance');
 IF p_action='rehearse_invoice' THEN
  IF idx<>done_count+1 OR idx>n_alloc THEN RAISE EXCEPTION 'allocation already documented or out of order' USING ERRCODE='23505'; END IF;
  IF idx<=count_deposits THEN doc_kind:='deposit'; amount:=((plan->'depositsMinor'->(idx-1))#>>'{}')::bigint;
   IF p_input->>'event' IS DISTINCT FROM 'simulated_deposit_received' THEN RAISE EXCEPTION 'simulated deposit evidence required' USING ERRCODE='22023'; END IF;
  ELSE doc_kind:='balance'; amount:=(plan->>'balanceMinor')::bigint;
   IF p_input->>'event' IS DISTINCT FROM 'simulated_supply_completed' THEN RAISE EXCEPTION 'simulated supply evidence required' USING ERRCODE='22023'; END IF;
  END IF;
  -- Single uniform rate only. Cumulative rounding keeps all allocations reconciled.
  tax:=round((prev_net+amount)::numeric*approval.rate_bp/10000)::bigint-prev_tax;
  IF amount<=0 OR tax<0 OR prev_net+amount>net OR (idx=n_alloc AND (prev_net+amount<>net OR prev_tax+tax<>gross-net)) THEN RAISE EXCEPTION 'allocation conflict' USING ERRCODE='23505'; END IF;
 ELSE
  IF done_count<>n_alloc THEN RAISE EXCEPTION 'finish simulated invoice schedule before credit' USING ERRCODE='23505'; END IF;
  SELECT * INTO orig FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope AND d.draft_id=did AND d.id=dalil_billing_recipe_private.uuid_value(p_input->'originalId') AND d.kind IN ('deposit','balance');
  IF NOT FOUND THEN RAISE EXCEPTION 'original not found' USING ERRCODE='P0002'; END IF;
  SELECT coalesce(sum(d.net_minor),0),coalesce(sum(d.tax_minor),0) INTO credited_net,credited_tax FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope AND d.draft_id=did AND d.original_id=orig.id;
  amount:=requested::bigint; doc_kind:='credit';
  IF amount>orig.net_minor-credited_net THEN RAISE EXCEPTION 'credit exceeds original' USING ERRCODE='23505'; END IF;
  -- Cumulative proration of original tax; full credit reverses exact original minor units.
  tax:=round((credited_net+amount)::numeric*orig.tax_minor/orig.net_minor)::bigint-credited_tax;
  IF tax<0 OR tax>orig.tax_minor-credited_tax THEN RAISE EXCEPTION 'credit tax conflict' USING ERRCODE='23505'; END IF;
 END IF;
 -- The existing scope lock serializes the whole sequence. No SQL sequence gaps on rollback.
 SELECT coalesce(max(d.seq),0)+1,max(d.issued_at) INTO seqno,prev_at FROM dalil_billing_recipe_private.fiscal_recipe_documents d WHERE d.scope_id=p_scope;
 now_at:=greatest(clock_timestamp(),coalesce(prev_at,'-infinity'::timestamptz)); docid:=gen_random_uuid();
 result:=jsonb_build_object('id',docid,'recipeNumber','RECETTE-'||lpad(seqno::text,greatest(8,length(seqno::text)),'0'),'sequence',seqno,'kind',doc_kind,'quoteId',did,'quoteRevision',plan->'quoteRevision','planRevision',v_pr,'orderId',plan->'orderId','contactId',plan->'contactId','currency',plan->'currency','brand',plan->'brand','issuedAt',now_at,'netMinor',amount,'taxMinor',tax,'totalMinor',amount+tax,'direction',CASE WHEN doc_kind='credit' THEN -1 ELSE 1 END,'rateBasisPoints',approval.rate_bp,'seller',approval.seller_snapshot,'buyer',approval.buyer_snapshot,'taxNote',approval.tax_note,'fixtureEvidenceId',approval.evidence_id,'allocationIndex',idx,'originalId',orig.id,'originalRecipeNumber',orig.snapshot->'recipeNumber','originalIssuedAt',orig.snapshot->'issuedAt','creditReason',reason,'status','simulation_only','officialNumber',NULL,'canIssue',false,'canTransmit',false,'paymentStatus','not_recorded','environment','simulation');
 INSERT INTO dalil_billing_recipe_private.fiscal_recipe_documents(scope_id,draft_id,plan_revision,id,seq,operation_id,input,actor_id,kind,allocation_index,original_id,net_minor,tax_minor,issued_at,snapshot) VALUES(p_scope,did,v_pr,docid,seqno,op,p_input,p_actor,doc_kind,idx,orig.id,amount,tax,now_at,result);
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION dalil_billing_recipe_private.fiscal_owner(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dalil_billing_recipe_private.fiscal_owner(uuid,uuid,text,text,jsonb) TO service_role;
CREATE FUNCTION public.dalil_billing_fiscal_recipe(p_actor uuid,p_session uuid,p_scope text,p_action text,p_input jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $$ SELECT dalil_billing_recipe_private.fiscal_owner(p_actor,p_session,p_scope,p_action,p_input); $$;
REVOKE ALL ON FUNCTION public.dalil_billing_fiscal_recipe(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dalil_billing_fiscal_recipe(uuid,uuid,text,text,jsonb) TO service_role;
COMMIT;
