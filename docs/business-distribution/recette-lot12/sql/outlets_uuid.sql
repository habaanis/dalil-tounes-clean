-- FIXTURE ONLY. Never apply on hosted Supabase or to production migrations.
BEGIN;
DO $$ BEGIN IF current_database()<>'distribution_auth_test_uuid' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
-- Trusted verification: the admin fixture validates a business address, never a private home.
-- No public visibility until both parties have approved that exact verified address.
CREATE TABLE distribution_private.outlets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 link_id uuid NOT NULL UNIQUE REFERENCES distribution_private.trade_links(id),
 business_name text NOT NULL CHECK(length(btrim(business_name)) BETWEEN 1 AND 160),
 business_address text NOT NULL CHECK(length(btrim(business_address)) BETWEEN 1 AND 300),
 latitude numeric(9,6) NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude numeric(9,6) NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 verification_ref text NOT NULL CHECK(length(btrim(verification_ref)) BETWEEN 1 AND 300),
 verified_until timestamptz NOT NULL,
 recipient_ok boolean NOT NULL DEFAULT false,
 producer_ok boolean NOT NULL DEFAULT false,
 published_until timestamptz,
 version integer NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 2147483647),
 CHECK(NOT producer_ok OR recipient_ok),
 CHECK((published_until IS NOT NULL)=producer_ok),
 CHECK(published_until IS NULL OR published_until<=verified_until)
);
CREATE TABLE distribution_private.outlet_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),outlet_id uuid NOT NULL REFERENCES distribution_private.outlets(id),
 actor_id uuid NOT NULL,action text NOT NULL CHECK(action IN ('approve','publish','withdraw')),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE distribution_private.outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_private.outlet_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.outlets,distribution_private.outlet_events FROM PUBLIC,anon,authenticated;
CREATE FUNCTION distribution_private.outlet_live(o distribution_private.outlets,l distribution_private.trade_links)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(o.verified_until>clock_timestamp() AND o.link_id=l.id AND l.state='accepted' AND distribution_private.trade_live(l)
 AND (EXISTS(SELECT 1 FROM distribution_private.trade_orders x WHERE x.link_id=l.id AND x.stage='shipped')
 OR EXISTS(SELECT 1 FROM distribution_private.deposits x WHERE x.link_id=l.id AND x.state='deposited' AND x.quantity>x.sold+x.returned+x.lost)),false)
$$;
CREATE FUNCTION distribution_private.outlet_projection(o distribution_private.outlets)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('name',o.business_name,'address',o.business_address,'latitude',o.latitude,'longitude',o.longitude)
$$;
CREATE FUNCTION distribution_private.outlet_private_json(o distribution_private.outlets,l distribution_private.trade_links,s text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT distribution_private.outlet_projection(o)||jsonb_build_object('id',o.id::text,'side',s,'verifiedUntil',o.verified_until,
 'recipientApproved',o.recipient_ok,'producerApproved',o.producer_ok,'publishedUntil',o.published_until,'version',o.version,
 'published',coalesce(o.recipient_ok AND o.producer_ok AND o.published_until>clock_timestamp() AND distribution_private.outlet_live(o,l),false))
$$;
CREATE FUNCTION distribution_private.outlet_read(p_scope uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; rows jsonb;
BEGIN
 u:=distribution_private.require_owner(p_scope,false);
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') INTO rows FROM
 (SELECT o.id,distribution_private.outlet_private_json(o,l,distribution_private.trade_side(l,p_scope,u)) AS payload
  FROM distribution_private.outlets o JOIN distribution_private.trade_links l ON l.id=o.link_id
  WHERE distribution_private.trade_side(l,p_scope,u) IS NOT NULL AND (distribution_private.trade_side(l,p_scope,u)<>'recipient' OR l.state<>'verified') ORDER BY o.id LIMIT 201) x;
 IF jsonb_array_length(rows)>200 THEN RAISE EXCEPTION 'pilot result limit reached' USING ERRCODE='54000'; END IF;
 RETURN rows;
END $$;
CREATE FUNCTION distribution_private.outlet_command(p_scope uuid,p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid; o distribution_private.outlets%ROWTYPE; l distribution_private.trade_links%ROWTYPE; s text; k text; v_id uuid; v_version integer;
BEGIN
 u:=distribution_private.require_owner(p_scope,true);
 PERFORM distribution_private.keys(p_command,ARRAY['kind','outletId','expectedVersion']);
 k:=p_command->>'kind'; v_id:=distribution_private.id(p_command->'outletId'); v_version:=distribution_private.num(p_command->'expectedVersion',1,2147483646);
 SELECT * INTO o FROM distribution_private.outlets x WHERE x.id=v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM distribution_private.trade_links x WHERE x.id=o.link_id FOR SHARE;
 SELECT * INTO o FROM distribution_private.outlets x WHERE x.id=v_id FOR UPDATE;
 s:=distribution_private.trade_side(l,p_scope,u);
 IF s IS NULL OR (s='recipient' AND l.state='verified') THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501'; END IF;
 IF o.version<>v_version THEN RAISE EXCEPTION 'stale version' USING ERRCODE='40001'; END IF;
 IF k='withdraw' THEN
  UPDATE distribution_private.outlets x SET recipient_ok=false,producer_ok=false,published_until=NULL,version=v_version+1 WHERE x.id=o.id RETURNING * INTO o;
 ELSIF NOT distribution_private.outlet_live(o,l) THEN RAISE EXCEPTION 'outlet unavailable' USING ERRCODE='42501';
 ELSIF k='approve' AND s='recipient' THEN
  UPDATE distribution_private.outlets x SET recipient_ok=true,producer_ok=false,published_until=NULL,version=v_version+1 WHERE x.id=o.id RETURNING * INTO o;
 ELSIF k='publish' AND s='producer' AND o.recipient_ok AND NOT o.producer_ok THEN
  UPDATE distribution_private.outlets x SET producer_ok=true,published_until=least(o.verified_until,l.valid_until,clock_timestamp()+interval '30 days'),version=v_version+1 WHERE x.id=o.id RETURNING * INTO o;
 ELSE RAISE EXCEPTION 'invalid publication transition' USING ERRCODE='42501'; END IF;
 INSERT INTO distribution_private.outlet_events(outlet_id,actor_id,action) VALUES(o.id,u,k);
 RETURN distribution_private.outlet_private_json(o,l,s);
END $$;
-- Only intentionally public, whitelisted business fields. No internal IDs, contact, price or private notes.
CREATE FUNCTION distribution_private.outlet_public(p_scope uuid,p_product uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(x.payload ORDER BY x.id),'[]') FROM
 (SELECT o.id,distribution_private.outlet_projection(o) AS payload FROM distribution_private.outlets o
 JOIN distribution_private.trade_links l ON l.id=o.link_id
 WHERE l.producer_scope=p_scope AND l.product_id=p_product AND o.recipient_ok AND o.producer_ok AND o.published_until>clock_timestamp()
 AND distribution_private.outlet_live(o,l) ORDER BY o.id LIMIT 100) x
$$;
-- Consent is tied to the exact trusted address and proof. Re-verification never republishes by itself.
CREATE FUNCTION distribution_private.outlet_address_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF ROW(NEW.business_name,NEW.business_address,NEW.latitude,NEW.longitude,NEW.verification_ref,NEW.verified_until)
  IS DISTINCT FROM ROW(OLD.business_name,OLD.business_address,OLD.latitude,OLD.longitude,OLD.verification_ref,OLD.verified_until) THEN
   NEW.recipient_ok:=false; NEW.producer_ok:=false; NEW.published_until:=NULL; NEW.version:=OLD.version+1;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER outlet_verified_address_change BEFORE UPDATE ON distribution_private.outlets FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_address_changed();
-- Invalidate publication durably on changes to the pilot, professional grant, source product,
-- company publication, relation/candidate/contact, or partnership itself. These are fixture triggers.
CREATE FUNCTION distribution_private.outlet_source_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE oldrow jsonb:=to_jsonb(OLD); typ text:=TG_ARGV[0]; v_scope text; v_id uuid; v_owner uuid;
BEGIN
 IF TG_OP='UPDATE' AND to_jsonb(NEW)=oldrow THEN RETURN NEW; END IF;
 IF typ='link' THEN
  v_id:=(oldrow->>'id')::uuid;
  UPDATE distribution_private.outlets o SET recipient_ok=false,producer_ok=false,published_until=NULL,version=o.version+1 WHERE o.link_id=v_id AND (o.recipient_ok OR o.producer_ok);
 ELSIF typ='product' THEN
  v_id:=(oldrow->>'id')::uuid;
  UPDATE distribution_private.outlets o SET recipient_ok=false,producer_ok=false,published_until=NULL,version=o.version+1 FROM distribution_private.trade_links l WHERE o.link_id=l.id AND l.product_id=v_id AND (o.recipient_ok OR o.producer_ok);
 ELSIF typ IN ('scope','pilot','grant') THEN
  v_scope:=oldrow->>TG_ARGV[1]; v_owner:=CASE WHEN typ='pilot' THEN (oldrow->>'owner_id')::uuid WHEN typ='grant' THEN (oldrow->>'user_id')::uuid ELSE NULL END;
  UPDATE distribution_private.outlets o SET recipient_ok=false,producer_ok=false,published_until=NULL,version=o.version+1 FROM distribution_private.trade_links l
   WHERE o.link_id=l.id AND (o.recipient_ok OR o.producer_ok) AND ((l.producer_scope::text=v_scope AND (v_owner IS NULL OR l.producer_owner=v_owner)) OR (l.recipient_scope::text=v_scope AND (v_owner IS NULL OR l.recipient_owner=v_owner)));
 ELSIF typ IN ('relation','candidate','contact') THEN
  v_id:=(oldrow->>'id')::uuid;
  UPDATE distribution_private.outlets o SET recipient_ok=false,producer_ok=false,published_until=NULL,version=o.version+1 FROM distribution_private.trade_links l
  WHERE o.link_id=l.id AND (o.recipient_ok OR o.producer_ok) AND (
    (typ='relation' AND l.relation_id=v_id) OR
    (typ IN ('candidate','contact') AND EXISTS(SELECT 1 FROM distribution_private.relations r WHERE r.scope_id=l.producer_scope AND r.owner_id=l.producer_owner AND r.id=l.relation_id AND ((typ='candidate' AND r.candidate_id=v_id) OR (typ='contact' AND r.contact_id=v_id)))));
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER outlet_trade_changed AFTER UPDATE OF state,valid_until ON distribution_private.trade_links FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('link');
CREATE TRIGGER outlet_pilot_changed AFTER UPDATE OF enabled ON distribution_private.pilots FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('pilot','scope_id');
CREATE TRIGGER outlet_grant_changed AFTER UPDATE OR DELETE ON public.sample_profile_access FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('grant','profile_id');
CREATE TRIGGER outlet_connect_changed AFTER UPDATE OR DELETE ON public.sample_business_connect_pilots FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('scope','scope_id');
CREATE TRIGGER outlet_profile_changed AFTER UPDATE OR DELETE ON public.sample_profiles FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('scope','id');
CREATE TRIGGER outlet_product_changed AFTER UPDATE OF status,approved_at,catalogue_kind,profile_id OR DELETE ON public.sample_boutique_products FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('product');
CREATE TRIGGER outlet_relation_changed AFTER UPDATE OF stage,contact_id OR DELETE ON distribution_private.relations FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('relation');
CREATE TRIGGER outlet_candidate_changed AFTER UPDATE OR DELETE ON distribution_private.candidates FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('candidate');
CREATE TRIGGER outlet_contact_changed AFTER UPDATE OR DELETE ON public.sample_business_connect_contacts FOR EACH ROW EXECUTE FUNCTION distribution_private.outlet_source_changed('contact');
CREATE FUNCTION public.sample_distribution_outlet_read(p_scope uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.outlet_read(p_scope) $$;
CREATE FUNCTION public.sample_distribution_outlet_command(p_scope uuid,p_command jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.outlet_command(p_scope,p_command) $$;
CREATE FUNCTION public.sample_distribution_outlet_public(p_scope uuid,p_product uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT distribution_private.outlet_public(p_scope,p_product) $$;
REVOKE ALL ON FUNCTION distribution_private.outlet_live(distribution_private.outlets,distribution_private.trade_links),distribution_private.outlet_projection(distribution_private.outlets),distribution_private.outlet_private_json(distribution_private.outlets,distribution_private.trade_links,text),distribution_private.outlet_address_changed(),distribution_private.outlet_source_changed() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION distribution_private.outlet_read(uuid),distribution_private.outlet_command(uuid,jsonb),distribution_private.outlet_public(uuid,uuid),public.sample_distribution_outlet_read(uuid),public.sample_distribution_outlet_command(uuid,jsonb),public.sample_distribution_outlet_public(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION distribution_private.outlet_read(uuid),distribution_private.outlet_command(uuid,jsonb),public.sample_distribution_outlet_read(uuid),public.sample_distribution_outlet_command(uuid,jsonb) TO authenticated;
GRANT USAGE ON SCHEMA distribution_private TO anon;
GRANT EXECUTE ON FUNCTION distribution_private.outlet_public(uuid,uuid),public.sample_distribution_outlet_public(uuid,uuid) TO anon,authenticated;
COMMIT;
