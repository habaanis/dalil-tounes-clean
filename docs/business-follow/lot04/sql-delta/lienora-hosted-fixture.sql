-- Disposable fixture based on verified hosted column types, never applied to a real database.
create table public.business_profiles(id uuid primary key,status text,published_at timestamptz);
create table public.lienora_business_connect_pilots(scope_id uuid primary key,enabled boolean,qr_enabled boolean);
create table public.lienora_communications_pilots(scope_id uuid primary key,enabled boolean);
create table public.lienora_client_access(profile_id uuid,user_id uuid,primary key(profile_id,user_id));
create table public.lienora_service_terms(profile_id uuid,is_paid boolean,service_ends_at timestamptz,test_mode boolean);
grant select,update on public.business_profiles,public.lienora_business_connect_pilots,public.lienora_communications_pilots,public.lienora_client_access,public.lienora_service_terms to service_role;
insert into public.business_profiles values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a','published',clock_timestamp()-interval '1 day');
insert into public.lienora_business_connect_pilots values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a',true,true);
insert into public.lienora_communications_pilots values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a',true);
insert into public.lienora_client_access values('4e86d9c2-b44a-4d94-867e-e491c2f67a1a','00000000-0000-4000-8000-000000000001');
