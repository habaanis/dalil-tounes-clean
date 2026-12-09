-- Seed from two genuine GoTrue signups (UUIDs passed by the test harness).
BEGIN;
DO $$ BEGIN IF current_database() <> 'distribution_auth_test_tn' THEN RAISE EXCEPTION 'fixture database required'; END IF; END $$;
INSERT INTO public.entreprise(id) VALUES ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO public.professional_profile_access(user_id,entreprise_id) VALUES (:'owner_a','10000000-0000-4000-8000-000000000001'),(:'owner_b','10000000-0000-4000-8000-000000000002'),(:'owner_b','10000000-0000-4000-8000-000000000001');
INSERT INTO public.dalil_business_connect_pilots VALUES ('10000000-0000-4000-8000-000000000001',true),('10000000-0000-4000-8000-000000000002',true);
INSERT INTO distribution_private.pilots VALUES ('10000000-0000-4000-8000-000000000001',:'owner_a',true),('10000000-0000-4000-8000-000000000002',:'owner_b',true),('10000000-0000-4000-8000-000000000001',:'owner_b',true);
INSERT INTO public.dalil_boutique_products(id,entreprise_id,title,description,status,catalogue_kind) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Fixture product A','Fictitious','approved','product'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Fixture product B','Fictitious','approved','product'),
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Archived','Fictitious','archived','product'),
 ('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Service','Fictitious','approved','service');
INSERT INTO public.dalil_business_connect_contacts(id,scope_id,name,company) VALUES ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Fixture contact','Fixture shop'),('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Fixture contact B','Fixture shop B');
INSERT INTO distribution_private.candidates(scope_id,owner_id,id,provider,external_id,establishment,evidence,verified_until,contact_id) VALUES
 ('10000000-0000-4000-8000-000000000001',:'owner_a','40000000-0000-4000-8000-000000000001','fixture','one','Fixture retailer','Fictitious proof',now()+interval '1 day','30000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000001',:'owner_a','40000000-0000-4000-8000-000000000002','fixture','two','Expired retailer','Fictitious proof',now()-interval '1 day',NULL),
 ('10000000-0000-4000-8000-000000000001',:'owner_a','40000000-0000-4000-8000-000000000003','fixture','three','Foreign contact','Fictitious proof',now()+interval '1 day','30000000-0000-4000-8000-000000000002');
COMMIT;
