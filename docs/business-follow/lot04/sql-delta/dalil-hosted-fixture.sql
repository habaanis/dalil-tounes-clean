-- Disposable fixture based on verified hosted column types, never applied to a real database.
create table public.entreprise(id text primary key,approved boolean,statut_publication text,statut_validation text,cv_business_status text,formule_commerciale text,statut_abonnement text);
create table public.dalil_business_connect_pilots(scope_id text primary key,enabled boolean,qr_enabled boolean);
create table public.dalil_communications_pilots(scope_id text primary key,enabled boolean,pilot_owner_id uuid);
create table public.professional_profile_access(entreprise_id text,user_id uuid,primary key(entreprise_id,user_id));
create table public.abonnements(entreprise_id uuid);
grant select,update on public.entreprise,public.dalil_business_connect_pilots,public.dalil_communications_pilots,public.professional_profile_access,public.abonnements to service_role;
insert into public.entreprise values('36f84b99-2c37-47d1-91ba-4c35cda8c1af',true,'Publié','publie','draft','Premium','Actif');
insert into public.dalil_business_connect_pilots values('36f84b99-2c37-47d1-91ba-4c35cda8c1af',true,true);
insert into public.dalil_communications_pilots values('36f84b99-2c37-47d1-91ba-4c35cda8c1af',true,'00000000-0000-4000-8000-000000000001');
insert into public.professional_profile_access values('36f84b99-2c37-47d1-91ba-4c35cda8c1af','00000000-0000-4000-8000-000000000001');
