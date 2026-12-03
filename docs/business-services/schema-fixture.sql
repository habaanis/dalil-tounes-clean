\set ON_ERROR_STOP on
-- Run ONLY against a fresh disposable PostgreSQL instance; not against either production project.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.entreprise(id text PRIMARY KEY, approved boolean, statut_publication text, statut_validation text);
ALTER TABLE public.entreprise ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_public_profile ON public.entreprise FOR SELECT TO anon,authenticated USING (true);
CREATE TABLE public.dalil_boutique_products(id uuid PRIMARY KEY, entreprise_id text NOT NULL REFERENCES public.entreprise(id), status text NOT NULL, approved_at timestamptz, mode text NOT NULL, currency text NOT NULL, price numeric);
ALTER TABLE public.dalil_boutique_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Only approved Dalil products on approved public companies" ON public.dalil_boutique_products FOR SELECT TO anon,authenticated USING
(status='approved' AND approved_at<=now() AND EXISTS (SELECT 1 FROM public.entreprise b WHERE b.id=dalil_boutique_products.entreprise_id AND b.approved IS TRUE AND b.statut_publication = 'Publié' AND b.statut_validation = 'publie'));
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.professional_profile_access(user_id uuid NOT NULL,entreprise_id text NOT NULL REFERENCES public.entreprise(id),PRIMARY KEY(user_id,entreprise_id));
GRANT SELECT ON public.professional_profile_access TO authenticated;
ALTER TABLE public.professional_profile_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_access_self ON public.professional_profile_access FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE TABLE public.dalil_boutique_product_requests(id uuid PRIMARY KEY,user_id uuid NOT NULL,entreprise_id text NOT NULL,status text NOT NULL DEFAULT 'pending');
ALTER TABLE public.dalil_boutique_product_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Merchant proposes only for assigned company" ON public.dalil_boutique_product_requests FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND status='pending' AND EXISTS (SELECT 1 FROM public.professional_profile_access a WHERE a.user_id=auth.uid() AND a.entreprise_id=dalil_boutique_product_requests.entreprise_id));
GRANT INSERT ON public.dalil_boutique_product_requests TO authenticated;
CREATE TABLE public.dalil_boutique_customer_orders(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, entreprise_id text NOT NULL REFERENCES public.entreprise(id), product_id uuid NOT NULL REFERENCES public.dalil_boutique_products(id), kind text NOT NULL, currency text NOT NULL, unit_price numeric, amount_total numeric);
ALTER TABLE public.dalil_boutique_customer_orders ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.fixture_push(id uuid);
CREATE FUNCTION public.dalil_dispatch_push_on_approval() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN INSERT INTO public.fixture_push VALUES(NEW.id); RETURN NEW; END$$;
CREATE TRIGGER dalil_push_on_boutique_approval AFTER INSERT OR UPDATE OF status ON public.dalil_boutique_products FOR EACH ROW EXECUTE FUNCTION public.dalil_dispatch_push_on_approval();
GRANT SELECT ON public.entreprise, public.dalil_boutique_products TO anon,authenticated,service_role;
GRANT INSERT,SELECT ON public.dalil_boutique_customer_orders TO service_role;
INSERT INTO public.entreprise VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,'Publié','publie'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,'Publié','publie');
INSERT INTO public.dalil_boutique_products VALUES ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','approved',now()-interval '1 day','order','TND',20);
\ir schema-proposed.sql
DO $$BEGIN
 IF (SELECT catalogue_kind FROM public.dalil_boutique_products WHERE id='11111111-1111-4111-8111-111111111111') IS DISTINCT FROM 'product' THEN RAISE EXCEPTION 'Legacy product changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.entreprise WHERE business_services_enabled OR business_services_available) THEN RAISE EXCEPTION 'Unexpected automatic activation'; END IF;
END$$;
INSERT INTO public.dalil_boutique_products(id,entreprise_id,status,approved_at,mode,currency,price,catalogue_kind) VALUES
('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','approved',now()-interval '1 day','order','TND',40,'service'),
('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','draft',NULL,'quote','TND',NULL,'service');
DO $$BEGIN
 IF (SELECT count(*) FROM public.fixture_push)<>1 THEN RAISE EXCEPTION 'Service push must not fire'; END IF;
 IF has_function_privilege('anon','business_services_private.dalil_guard_service_request()','EXECUTE') OR has_function_privilege('authenticated','business_services_private.dalil_guard_service_request()','EXECUTE') THEN RAISE EXCEPTION 'Trigger must not be callable'; END IF;
END$$;
SET ROLE anon;
DO $$BEGIN IF (SELECT count(*) FROM public.dalil_boutique_products)<>1 THEN RAISE EXCEPTION 'Disabled service visible'; END IF; END$$;
RESET ROLE;
SET ROLE service_role;
DO $$BEGIN
 BEGIN INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','order','TND',40,40); RAISE EXCEPTION 'Disabled service accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','order','TND',20,20);
END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_available=true,business_services_enabled=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE anon;
DO $$BEGIN IF (SELECT count(*) FROM public.dalil_boutique_products)<>2 THEN RAISE EXCEPTION 'Enabled service not visible or draft leaked'; END IF; END$$;
RESET ROLE;
SET ROLE service_role;
DO $$BEGIN
 BEGIN INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','order','TND',40,40); RAISE EXCEPTION 'Cross-profile service accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','quote','TND',NULL,NULL); RAISE EXCEPTION 'Draft accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','order','TND',1,1); RAISE EXCEPTION 'Changed price accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','quote','TND',NULL,NULL); RAISE EXCEPTION 'Wrong request kind accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.dalil_boutique_customer_orders(entreprise_id,product_id,kind,currency,unit_price,amount_total) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','order','TND',40,40);
END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_enabled=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE authenticated;
DO $$BEGIN
 IF (SELECT count(*) FROM public.dalil_boutique_products)<>1 THEN RAISE EXCEPTION 'Disabled service still visible'; END IF;
 BEGIN UPDATE public.entreprise SET business_services_enabled=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; RAISE EXCEPTION 'Client can change protected setting directly'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
DO $$BEGIN IF (SELECT count(*) FROM public.dalil_boutique_customer_orders)<>2 THEN RAISE EXCEPTION 'History changed'; END IF; END$$;
\echo 'Business Services disposable database fixture passed'

-- Owner activation authorization: fictional auth session and scoped access.

INSERT INTO public.professional_profile_access VALUES('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

\ir owner-settings-proposed.sql
DO $$BEGIN
 IF has_function_privilege('anon','public.dalil_owner_set_services_enabled(text,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous activation granted'; END IF;
END$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 IF public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true) IS NOT TRUE THEN RAISE EXCEPTION 'Owner activation not confirmed'; END IF;
 BEGIN PERFORM public.dalil_owner_set_services_enabled('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true); RAISE EXCEPTION 'Other profile activation accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL); RAISE EXCEPTION 'Null preference accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false) IS NOT FALSE THEN RAISE EXCEPTION 'Owner deactivation not confirmed'; END IF;
END$$;
SELECT set_config('request.jwt.claim.sub','',false);
DO $$BEGIN BEGIN PERFORM public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true); RAISE EXCEPTION 'Missing identity accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END$$;
RESET ROLE;

DO $$BEGIN IF EXISTS(SELECT 1 FROM public.entreprise WHERE business_services_enabled) THEN RAISE EXCEPTION 'Unexpected settings changes'; END IF; END$$;
-- A second account assignment alone does not grant the optional module.
INSERT INTO public.professional_profile_access VALUES('cccccccc-cccc-4ccc-8ccc-cccccccccccc','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 BEGIN PERFORM public.dalil_owner_set_services_enabled('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true); RAISE EXCEPTION 'Unapproved module activated'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
DO $$BEGIN
 IF EXISTS(SELECT 1 FROM public.entreprise WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' AND (business_services_available OR business_services_enabled)) THEN RAISE EXCEPTION 'Non-pilot changed'; END IF;
END$$;
\echo 'Business Services owner settings fixture passed'
\echo 'Business Services optional module approval fixture passed'

-- Service proposal insert uses the assigned account and both activation gates.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 INSERT INTO public.dalil_boutique_product_requests(id,user_id,entreprise_id) VALUES('44444444-4444-4444-8444-444444444444','cccccccc-cccc-4ccc-8ccc-cccccccccccc','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
 BEGIN INSERT INTO public.dalil_boutique_product_requests(id,user_id,entreprise_id,catalogue_kind) VALUES('55555555-5555-4555-8555-555555555555','cccccccc-cccc-4ccc-8ccc-cccccccccccc','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','service'); RAISE EXCEPTION 'Non-pilot service proposal accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 INSERT INTO public.dalil_boutique_product_requests(id,user_id,entreprise_id,catalogue_kind) VALUES('66666666-6666-4666-8666-666666666666','cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','service');
 PERFORM public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
END$$;
RESET ROLE;
\echo 'Business Services proposal permission fixture passed'

-- Label storage: fictitious owners and published scopes only.
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('is_anonymous',COALESCE(current_setting('request.jwt.claim.anonymous',true),'false')='true')$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON public.professional_profile_access TO authenticated;

\ir labels-proposed.sql
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 IF public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fr','Nos missions') IS DISTINCT FROM 'Nos missions' THEN RAISE EXCEPTION 'Label not saved'; END IF;
 PERFORM public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ar','خدماتنا');
 IF (SELECT count(*) FROM public.dalil_business_services_labels)<>2 THEN RAISE EXCEPTION 'Owner cannot read saved languages'; END IF;
 BEGIN PERFORM public.dalil_owner_set_services_label('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','fr','Invalid'); RAISE EXCEPTION 'Non-pilot label accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','xx','Invalid'); RAISE EXCEPTION 'Invalid locale accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN PERFORM public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fr',repeat('x',29)); RAISE EXCEPTION 'Long label accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN PERFORM public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fr','<script>'); RAISE EXCEPTION 'Markup accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE public.dalil_business_services_labels SET label='Direct write'; RAISE EXCEPTION 'Direct write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SELECT set_config('request.jwt.claim.anonymous','true',false);
DO $$BEGIN BEGIN PERFORM public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fr','Invalid'); RAISE EXCEPTION 'Anonymous session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END$$;
SELECT set_config('request.jwt.claim.anonymous','false',false);
RESET ROLE;
SET ROLE anon;
DO $$BEGIN IF EXISTS(SELECT 1 FROM public.dalil_business_services_labels) THEN RAISE EXCEPTION 'Hidden labels public'; END IF; END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_enabled=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE anon;
DO $$BEGIN IF (SELECT count(*) FROM public.dalil_business_services_labels)<>2 THEN RAISE EXCEPTION 'Published labels unavailable'; END IF; END$$;
RESET ROLE;
SET ROLE authenticated;
DO $$BEGIN
 IF public.dalil_owner_set_services_label('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fr','') IS DISTINCT FROM '' THEN RAISE EXCEPTION 'Reset not confirmed'; END IF;
 IF (SELECT count(*) FROM public.dalil_business_services_labels)<>1 THEN RAISE EXCEPTION 'Reset affected other language'; END IF;
END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_enabled=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
\echo 'Business Services label permissions and reset fixture passed'

-- Pilot allowlist, tested against simulated existing staff UPDATE privileges.
UPDATE public.entreprise SET business_services_available=false,business_services_enabled=false;
\ir pilot-authorization-proposed.sql
INSERT INTO business_services_private.dalil_pilot_allowlist(scope_id) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
DO $$BEGIN
 BEGIN UPDATE public.entreprise SET business_services_available=true WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; RAISE EXCEPTION 'Unlisted pilot enabled'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.entreprise SET business_services_available=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
END$$;
GRANT UPDATE ON public.entreprise TO authenticated;
CREATE POLICY fixture_staff_update ON public.entreprise FOR UPDATE TO authenticated USING(true) WITH CHECK(true);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 BEGIN UPDATE public.entreprise SET business_services_available=true WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; RAISE EXCEPTION 'Staff bypass accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.entreprise SET business_services_enabled=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; RAISE EXCEPTION 'Direct toggle accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.entreprise SET business_services_enabled=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 IF public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true) IS NOT TRUE THEN RAISE EXCEPTION 'Authorized RPC blocked'; END IF;
 IF public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false) IS NOT FALSE THEN RAISE EXCEPTION 'Authorized hide blocked'; END IF;
END$$;
RESET ROLE;
\echo 'Business Services pilot allowlist and direct-update protection fixture passed'

-- Existing clients use the table, current clients request services explicitly.
ALTER TABLE public.dalil_boutique_products ADD COLUMN title text DEFAULT 'Fixture',
 ADD COLUMN description text DEFAULT '', ADD COLUMN category text DEFAULT '',
 ADD COLUMN image_url text DEFAULT 'https://example.invalid/fixture.png',
 ADD COLUMN position integer DEFAULT 0, ADD COLUMN updated_at timestamptz DEFAULT now();
-- Simulate even a broad legacy administrator SELECT policy.
CREATE POLICY fixture_admin_select ON public.dalil_boutique_products FOR SELECT TO authenticated USING(true);
\ir legacy-compatibility.sql
SET ROLE anon;
DO $$BEGIN
 IF (SELECT count(*) FROM public.dalil_boutique_products)<>1 THEN RAISE EXCEPTION 'Legacy catalogue altered'; END IF;
 IF EXISTS(SELECT 1 FROM public.dalil_public_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')) THEN RAISE EXCEPTION 'Hidden service exposed'; END IF;
 BEGIN PERFORM public.dalil_owner_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); RAISE EXCEPTION 'Anon owner reader accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 IF (SELECT count(*) FROM public.dalil_owner_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'))<>1 THEN RAISE EXCEPTION 'Hidden service not manageable'; END IF;
 IF EXISTS(SELECT 1 FROM public.dalil_owner_services('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')) THEN RAISE EXCEPTION 'Unlisted scope visible'; END IF;
 IF public.dalil_owner_set_services_enabled('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true) IS NOT TRUE THEN RAISE EXCEPTION 'Enable failed'; END IF;
 IF (SELECT count(*) FROM public.dalil_boutique_products)<>1 THEN RAISE EXCEPTION 'Legacy authenticated catalogue leaked service'; END IF;
 IF (SELECT count(*) FROM public.dalil_public_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'))<>1 THEN RAISE EXCEPTION 'New reader missing service'; END IF;
END$$;
SELECT set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false);
DO $$BEGIN IF EXISTS(SELECT 1 FROM public.dalil_owner_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')) THEN RAISE EXCEPTION 'Other owner read service'; END IF; END$$;
RESET ROLE;
SET ROLE anon;
DO $$BEGIN
 IF (SELECT count(*) FROM public.dalil_boutique_products)<>1 THEN RAISE EXCEPTION 'Legacy anonymous catalogue leaked service'; END IF;
 IF (SELECT count(*) FROM public.dalil_public_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'))<>1 THEN RAISE EXCEPTION 'Public reader wrong number'; END IF;
 IF EXISTS(SELECT 1 FROM public.dalil_public_services('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')) THEN RAISE EXCEPTION 'Other scope exposed'; END IF;
 IF EXISTS(SELECT 1 FROM public.dalil_public_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0)) THEN RAISE EXCEPTION 'Invalid limit'; END IF;
END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_enabled=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
\echo 'Business Services legacy separation and owner reader fixture passed'

-- Service image may be null; product image still mandatory.
ALTER TABLE public.dalil_boutique_products ALTER COLUMN image_url SET NOT NULL;
\ir optional-photo-proposed.sql
UPDATE public.dalil_boutique_products SET image_url=NULL WHERE catalogue_kind='service';
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.dalil_boutique_products WHERE catalogue_kind='service' AND image_url IS NULL) THEN RAISE EXCEPTION 'Missing text-only service'; END IF;
 BEGIN UPDATE public.dalil_boutique_products SET image_url=NULL WHERE catalogue_kind='product'; RAISE EXCEPTION 'Product photo requirement bypassed'; EXCEPTION WHEN check_violation THEN NULL; END;
END$$;
\echo 'Business Services optional photo fixture passed'

-- Complete the text-only moderation transaction in the disposable fixture.
ALTER TABLE public.dalil_boutique_products ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN source_request_id uuid UNIQUE;
ALTER TABLE public.dalil_boutique_product_requests ADD COLUMN title text, ADD COLUMN description text, ADD COLUMN category text, ADD COLUMN mode text, ADD COLUMN price numeric, ADD COLUMN photo_path text, ADD COLUMN reviewed_at timestamptz;
CREATE SCHEMA storage;
CREATE TABLE storage.objects(bucket_id text NOT NULL,name text NOT NULL,PRIMARY KEY(bucket_id,name));
CREATE FUNCTION public.dalil_boutique_is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT auth.uid() IS NOT DISTINCT FROM 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid$$;
\ir moderation-proposed.sql
REVOKE ALL ON FUNCTION public.dalil_publish_moderated_boutique_product(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.dalil_publish_moderated_boutique_product(uuid,text) TO authenticated;
INSERT INTO public.dalil_boutique_product_requests(id,user_id,entreprise_id,title,description,category,mode,price,catalogue_kind,photo_path) VALUES
('44444444-4444-4444-8444-444444444444','cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Text-only fixture','','','quote',NULL,'service',NULL),
('55555555-5555-4555-8555-555555555555','cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Product fixture','','','order',20,'product',NULL),
('66666666-6666-4666-8666-666666666666','cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Service with image','','','quote',NULL,'service','cccccccc-cccc-4ccc-8ccc-cccccccccccc/photo.jpg');
INSERT INTO storage.objects VALUES ('dalil-boutique-submissions','cccccccc-cccc-4ccc-8ccc-cccccccccccc/photo.jpg'),('dalil-boutique-approved','boutique-approved/66666666-6666-4666-8666-666666666666.jpg');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
DO $$BEGIN
 BEGIN PERFORM public.dalil_publish_moderated_boutique_product('44444444-4444-4444-8444-444444444444',NULL); RAISE EXCEPTION 'Non-admin published'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SELECT set_config('request.jwt.claim.sub','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false);
DO $$BEGIN
 BEGIN PERFORM public.dalil_publish_moderated_boutique_product('44444444-4444-4444-8444-444444444444',NULL); RAISE EXCEPTION 'Disabled service published'; EXCEPTION WHEN check_violation THEN NULL; END;
END$$;
RESET ROLE;
UPDATE public.entreprise SET business_services_enabled=true WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false);
DO $$DECLARE first_id uuid; BEGIN
 BEGIN PERFORM public.dalil_publish_moderated_boutique_product('55555555-5555-4555-8555-555555555555',NULL); RAISE EXCEPTION 'Product without photo published'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN PERFORM public.dalil_publish_moderated_boutique_product('44444444-4444-4444-8444-444444444444','unexpected.jpg'); RAISE EXCEPTION 'Unexpected photo accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN PERFORM public.dalil_publish_moderated_boutique_product('66666666-6666-4666-8666-666666666666',NULL); RAISE EXCEPTION 'Missing image path accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 first_id:=public.dalil_publish_moderated_boutique_product('44444444-4444-4444-8444-444444444444',NULL);
 IF first_id IS NULL OR first_id IS DISTINCT FROM public.dalil_publish_moderated_boutique_product('44444444-4444-4444-8444-444444444444',NULL) THEN RAISE EXCEPTION 'Idempotence failed'; END IF;
 PERFORM public.dalil_publish_moderated_boutique_product('66666666-6666-4666-8666-666666666666','boutique-approved/66666666-6666-4666-8666-666666666666.jpg');
END$$;
RESET ROLE;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.dalil_boutique_products WHERE source_request_id='44444444-4444-4444-8444-444444444444' AND image_url IS NULL AND catalogue_kind='service' AND status='approved') THEN RAISE EXCEPTION 'Text-only service not published'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.dalil_boutique_products WHERE source_request_id='66666666-6666-4666-8666-666666666666' AND image_url LIKE 'https://%') THEN RAISE EXCEPTION 'Service with photo not published'; END IF;
 IF (SELECT count(*) FROM public.dalil_boutique_product_requests WHERE id IN ('44444444-4444-4444-8444-444444444444','66666666-6666-4666-8666-666666666666') AND status='approved' AND reviewed_at IS NOT NULL)<>2 THEN RAISE EXCEPTION 'Requests not reviewed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.dalil_boutique_product_requests WHERE id='55555555-5555-4555-8555-555555555555' AND status='pending') THEN RAISE EXCEPTION 'Rejected product changed'; END IF;
END$$;
SET ROLE anon;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.dalil_public_services('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') WHERE title='Text-only fixture' AND image_url IS NULL) THEN RAISE EXCEPTION 'Public RPC hides text-only service'; END IF;
END$$;
RESET ROLE;
\echo 'Business Services full optional-photo moderation fixture passed'
