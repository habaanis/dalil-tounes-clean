\set ON_ERROR_STOP on
-- Run in a new disposable database only. Never run on hosted Supabase.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,banned_until timestamptz,deleted_at timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.entreprise(id text PRIMARY KEY);
CREATE TABLE public.professional_profile_access(user_id uuid NOT NULL,entreprise_id text NOT NULL,PRIMARY KEY(user_id,entreprise_id));
CREATE TABLE public.dalil_business_connect_pilots(scope_id text PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE public.dalil_business_connect_contacts(id uuid PRIMARY KEY,scope_id text NOT NULL,name text NOT NULL,company text NOT NULL DEFAULT '');
CREATE TABLE public.dalil_boutique_customer_orders(id uuid PRIMARY KEY,entreprise_id text NOT NULL,kind text NOT NULL,status text NOT NULL,currency text NOT NULL,product_title text NOT NULL,quantity numeric NOT NULL,archived_at timestamptz,merchant_removed_at timestamptz ,deleted_at timestamptz);
INSERT INTO auth.users(id) VALUES ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000003');
INSERT INTO auth.sessions VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',now()+interval '1 day'),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',now()+interval '1 day'),('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003',now()-interval '1 day');
INSERT INTO public.entreprise VALUES ('30000000-0000-4000-8000-000000000001'),('30000000-0000-4000-8000-000000000002');
INSERT INTO public.professional_profile_access VALUES ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001');
INSERT INTO public.dalil_business_connect_pilots VALUES ('30000000-0000-4000-8000-000000000001',true),('30000000-0000-4000-8000-000000000002',true);
INSERT INTO public.dalil_business_connect_contacts VALUES ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','Client fictif',''),('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','Client fictif','');
INSERT INTO public.dalil_boutique_customer_orders(id,entreprise_id,kind,status,currency,product_title,quantity) VALUES ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','quote','received','TND','Buffet',2),('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','quote','received','TND','Buffet',2),('50000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','order','received','TND','Buffet',2);
