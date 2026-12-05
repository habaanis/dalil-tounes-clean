-- Fixture for an isolated PostgreSQL database only. Run after the business recipe.
\set ON_ERROR_STOP on
do $guard$
begin
  if current_database() <> 'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if;
end $guard$;
create extension if not exists unaccent with schema public;
-- Minimal synthetic equivalents of the actual employment tables, without real CVs.
create table public.verified_job_offers(
 id uuid primary key default gen_random_uuid(),title text,company text,city text,governorate text,contract text,sector text,skills text[],
 verified_at date,review_until date,status text,source_url text
);
create table public.emploi_alert_source_checks(job_id uuid primary key,checked_at timestamptz,available_until date,eligible_since timestamptz);
create view public.emploi_alert_eligible_jobs as
 select j.id,j.title,j.company,j.city,j.governorate,j.contract,j.sector,j.skills,s.eligible_since
 from public.verified_job_offers j join public.emploi_alert_source_checks s on s.job_id=j.id
 where j.status='published' and j.verified_at<=(now() at time zone 'Africa/Tunis')::date
   and j.review_until>=(now() at time zone 'Africa/Tunis')::date
   and s.available_until>=(now() at time zone 'Africa/Tunis')::date
   and s.checked_at>=now()-interval '48 hours' and s.checked_at<=now() and j.source_url like 'https://%';
-- Actual matching predicate as read from production, copied only into this synthetic fixture.
create function public.emploi_alert_matches(p_keyword text,p_governorate text,p_contract text,p_title text,p_sector text,p_skills text[],p_city text,p_job_governorate text,p_job_contract text)
returns boolean language sql stable set search_path to '' as $f$
 select (nullif(btrim(p_keyword),'') is not null or nullif(btrim(p_governorate),'') is not null or nullif(btrim(p_contract),'') is not null)
 and not exists(select 1 from regexp_split_to_table(public.unaccent(lower(btrim(coalesce(p_keyword,'')))),'[[:space:]]+') as term where term<>'' and strpos(public.unaccent(lower(concat_ws(' ',p_title,p_sector,array_to_string(p_skills,' ')))),term)=0)
 and (coalesce(btrim(p_governorate),'')='' or public.unaccent(lower(btrim(p_governorate))) in (public.unaccent(lower(btrim(coalesce(p_job_governorate,'')))),public.unaccent(lower(btrim(coalesce(p_city,''))))))
 and (coalesce(btrim(p_contract),'')='' or exists(select 1 from regexp_split_to_table(public.unaccent(lower(coalesce(p_job_contract,''))),'[/,;]') as c where btrim(c)=public.unaccent(lower(btrim(p_contract)))));
$f$;
create table public.job_postings(id uuid primary key,created_by uuid,statut text,titre_poste text,ville text,secteur_emploi text,competences_cles text[],type_contrat text);
create table public.emploi_public_talents(id uuid primary key default gen_random_uuid(),city text,category text,skills text[],experience_years integer,desired_contracts text[],availability text,consent_at timestamptz,approved_at timestamptz);
grant select on public.emploi_alert_eligible_jobs,public.emploi_public_talents to service_role;
grant select,update on public.job_postings to service_role;
\ir emploi-recommandations.sql

begin;
insert into public.verified_job_offers(title,company,city,governorate,contract,sector,skills,verified_at,review_until,status,source_url)
 select 'Cuisinier fictif '||i,'Démo','Sousse','Sousse','CDD','Restauration',array['Cuisine'],(now() at time zone 'Africa/Tunis')::date,(now() at time zone 'Africa/Tunis')::date+7,'published','https://fixture.invalid/'||i from generate_series(1,13)i;
insert into public.verified_job_offers(title,company,city,governorate,contract,sector,skills,verified_at,review_until,status,source_url)
 values
 ('Cuisinier expiré','Démo','Sousse','Sousse','CDD','Restauration',array['Cuisine'],current_date-2,current_date-1,'published','https://fixture.invalid/expired'),
 ('Cuisinier brouillon','Démo','Sousse','Sousse','CDD','Restauration',array['Cuisine'],current_date-1,current_date+7,'draft','https://fixture.invalid/draft'),
 ('Cuisinier hors zone','Démo','Tunis','Tunis','CDD','Restauration',array['Cuisine'],current_date-1,current_date+7,'published','https://fixture.invalid/region'),
 ('Cuisinier autre contrat','Démo','Sousse','Sousse','CDI','Restauration',array['Cuisine'],current_date-1,current_date+7,'published','https://fixture.invalid/contract'),
 ('Cuisinier non revérifié','Démo','Sousse','Sousse','CDD','Restauration',array['Cuisine'],current_date-1,current_date+7,'published','https://fixture.invalid/stale');
insert into public.emploi_alert_source_checks
 select id,case when source_url like '%/stale' then now()-interval '3 days' else now()-interval '1 hour' end,current_date+7,now()-interval '1 minute' from public.verified_job_offers;
insert into public.job_postings values
 ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000002','active','Cuisinier fictif','Sousse','Restauration',array['Cuisine'],'CDD'),
 ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000002','archived','Cuisinier fictif','Sousse','Restauration',array['Cuisine'],'CDD');
insert into public.emploi_public_talents(city,category,skills,experience_years,desired_contracts,availability,consent_at,approved_at)
 select 'Sousse','Restauration',array['Cuisine'],i,array['CDD'],'Disponible',now()-interval '1 day',now()-interval '1 hour' from generate_series(1,12)i;
insert into public.emploi_public_talents(city,category,skills,experience_years,desired_contracts,availability,consent_at,approved_at) values
 ('Sousse','Restauration',array['Cuisine'],999,array['CDD'],'Sans accord',null,now()),
 ('Sousse','Restauration',array['Cuisine'],999,array['CDD'],'Non validé',now(),now()+interval '1 day'),
 ('Tunis','Restauration',array['Cuisine'],999,array['CDD'],'Autre ville',now(),now()),
 ('Sousse','Comptabilité',array['Comptabilité'],999,array['CDD'],'Autre métier',now(),now()),
 ('Sousse','Restauration',array['Cuisine'],999,array['CDI'],'Autre contrat',now(),now());
set local role service_role;
do $tests$
declare
 actor constant uuid:='00000000-0000-0000-0000-000000000002';
 other_actor constant uuid:='00000000-0000-0000-0000-000000000003';
 job_id constant uuid:='00000000-0000-0000-0000-000000000101';
 before_ledger bigint;
begin
 select count(*) into before_ledger from dalil_opportunities_pilot.ledger;
 if (select count(*) from dalil_opportunities_pilot.recommend_jobs('cuisinier','Sousse','CDD'))<>10 then raise exception 'job_limit_failed'; end if;
 if exists(select 1 from dalil_opportunities_pilot.recommend_jobs('cuisinier','Sousse','CDD') j where j.title not like 'Cuisinier fictif %') then raise exception 'ineligible_offer'; end if;
 if (select count(*) from dalil_opportunities_pilot.recommend_jobs('','',''))<>0 then raise exception 'missing_criteria'; end if;
 if (select count(*) from dalil_opportunities_pilot.recommend_talents(actor,'demo-1',job_id))<>10 then raise exception 'talent_limit_failed'; end if;
 if exists(select 1 from dalil_opportunities_pilot.recommend_talents(actor,'demo-1',job_id) t where t.availability<>'Disponible' or t.experience_years=999 or to_jsonb(t)?'phone' or to_jsonb(t)?'email' or to_jsonb(t)?'full_name') then raise exception 'ineligible_or_private_talent'; end if;
 begin perform * from dalil_opportunities_pilot.recommend_talents(other_actor,'demo-1',job_id); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform * from dalil_opportunities_pilot.recommend_talents(other_actor,'demo-2',job_id); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform * from dalil_opportunities_pilot.recommend_talents(actor,'demo-1','00000000-0000-0000-0000-000000000102'); raise exception 'expected_failure'; exception when others then if sqlerrm<>'forbidden' then raise; end if; end;
 if before_ledger<>(select count(*) from dalil_opportunities_pilot.ledger) then raise exception 'employment_credit_debit'; end if;
 raise notice 'All employment recommendations assertions passed';
end $tests$;
rollback;
