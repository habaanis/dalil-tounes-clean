-- Proposition de raccordement Emploi, uniquement pour la base temporaire.
-- Ne pas installer en production. Réutilise les données et le filtre d'alertes existants.
-- Aucun changement aux alertes existantes, aux CV, aux coordonnées, aux crédits ou aux paiements.
begin;
do $guard$
begin
  if current_database() <> 'dalil_opportunities_recipe' then raise exception 'isolated_recipe_database_required'; end if;
end $guard$;

-- Offres vérifiées disponibles, selon des critères choisis librement par le chercheur.
-- La vue et le filtre sont ceux du système gratuit d'alertes déjà en place.
create function dalil_opportunities_pilot.recommend_jobs(keyword text,region text,contract_filter text)
returns table(job_id uuid,title text,company text,city text,governorate text,contract text,sector text,skills text[])
language plpgsql stable security invoker set search_path=pg_catalog as $f$
begin
  if char_length(coalesce(keyword,''))>120 or char_length(coalesce(region,''))>80 or char_length(coalesce(contract_filter,''))>80 then raise exception 'invalid_criteria'; end if;
  return query
    select j.id,j.title,j.company,j.city,j.governorate,j.contract,j.sector,j.skills
    from public.emploi_alert_eligible_jobs j
    where j.eligible_since<=statement_timestamp()
      and public.emploi_alert_matches(keyword,region,contract_filter,j.title,j.sector,j.skills,j.city,j.governorate,j.contract)
    order by j.eligible_since desc,j.id limit 10;
end $f$;

-- Le futur serveur doit vérifier le jeton Supabase et dériver actor du user.id.
-- L'emploi n'est pas conditionné à un portefeuille commercial ou à Business Connect.
-- Aucun accès à la table privée candidates : uniquement la CVthèque publique autorisée.
create function dalil_opportunities_pilot.recommend_talents(actor uuid,scope text,requested_job uuid)
returns table(candidate_id uuid,city text,category text,skills text[],experience_years integer,desired_contracts text[],availability text)
language plpgsql security invoker set search_path=pg_catalog as $f$
declare job public.job_postings%rowtype;
begin
  perform 1 from public.professional_profile_access a join public.entreprise e on e.id=a.entreprise_id
    where a.user_id=actor and a.entreprise_id=scope and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended'
    for share of a,e;
  if not found then raise exception 'forbidden'; end if;
  select j.* into job from public.job_postings j where j.id=requested_job and j.created_by=actor and j.statut='active' for share of j;
  if not found then raise exception 'forbidden'; end if;
  if nullif(btrim(coalesce(job.ville,'')),'') is null then return; end if;
  return query with eligible as (
    select t.id,t.city,t.category,t.skills,t.experience_years,t.desired_contracts,t.availability,t.approved_at,
      (nullif(btrim(coalesce(job.secteur_emploi,'')),'') is not null and
       public.unaccent(lower(btrim(coalesce(t.category,''))))=public.unaccent(lower(btrim(job.secteur_emploi)))) as same_sector,
      (select count(distinct public.unaccent(lower(btrim(s.value))))
         from unnest(coalesce(job.competences_cles,array[]::text[])) as s(value)
         where nullif(btrim(s.value),'') is not null and exists(
           select 1 from unnest(coalesce(t.skills,array[]::text[])) as k(value)
           where public.unaccent(lower(btrim(k.value)))=public.unaccent(lower(btrim(s.value)))
         )) as shared_skills
    from public.emploi_public_talents t
    where t.consent_at<=statement_timestamp() and t.approved_at<=statement_timestamp()
      and public.unaccent(lower(btrim(coalesce(t.city,''))))=public.unaccent(lower(btrim(job.ville)))
      and (nullif(btrim(coalesce(job.type_contrat,'')),'') is null or coalesce(cardinality(t.desired_contracts),0)=0
        or exists(select 1 from regexp_split_to_table(coalesce(job.type_contrat,''),'[/,;]') as jc(value)
          cross join unnest(coalesce(t.desired_contracts,array[]::text[])) as tc(value)
          where nullif(btrim(jc.value),'') is not null
            and public.unaccent(lower(btrim(jc.value)))=public.unaccent(lower(btrim(tc.value)))))
  )
  select t.id,t.city,t.category,t.skills,t.experience_years,t.desired_contracts,t.availability
  from eligible t where t.same_sector or t.shared_skills>0
  order by t.same_sector desc,t.shared_skills desc,t.approved_at desc,t.id limit 10;
end $f$;

revoke all on function dalil_opportunities_pilot.recommend_jobs(text,text,text) from public,anon,authenticated;
revoke all on function dalil_opportunities_pilot.recommend_talents(uuid,text,uuid) from public,anon,authenticated;
grant execute on function dalil_opportunities_pilot.recommend_jobs(text,text,text) to service_role;
grant execute on function dalil_opportunities_pilot.recommend_talents(uuid,text,uuid) to service_role;
commit;
