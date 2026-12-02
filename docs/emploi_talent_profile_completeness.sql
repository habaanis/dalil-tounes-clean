begin;
-- Require complete profiles, phone rather than contact email. Private drafts unchanged.
CREATE OR REPLACE FUNCTION public.dalil_talent_consent_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at := clock_timestamp();
  -- Managed profiles are never exposed via the old candidate view.
  if new.talent_publish_requested then
    new.visibility := 'private';
    if TG_OP = 'INSERT' then new.talent_consent_at := now();
    elsif not old.talent_publish_requested then new.talent_consent_at := now();
    else new.talent_consent_at := old.talent_consent_at;
    end if;
  else new.talent_consent_at := null;
  end if;
  if new.education_level is not null and new.education_level not in ('none','vocational','secondary','bac','bac2','licence','master','doctorate','other') then
    raise exception 'Invalid education level' using errcode='22023';
  end if;
  if new.talent_publish_requested and (new.created_by is null or coalesce(char_length(btrim(new.full_name)),0)<2 or coalesce(char_length(btrim(new.category)),0)<2 or coalesce(char_length(btrim(new.city)),0)<2 or coalesce(regexp_replace(btrim(new.phone),'[[:space:]().-]','','g'),'') !~ '^([0-9]{8}|[+][0-9]{8,15}|00[0-9]{8,15})
    raise exception 'Incomplete profile' using errcode='22023';
  end if;
  return new;
end $function$
 or coalesce(new.experience_years,-1) not between 0 and 80 or new.education_level is null or new.education_level not in ('none','vocational','secondary','bac','bac2','licence','master','doctorate','other') or coalesce(char_length(btrim(new.availability)),0)<2 or (select count(distinct lower(btrim(s))) from unnest(coalesce(new.skills,'{}'::text[])) s where char_length(btrim(s))>=2)<3) then
    raise exception 'Incomplete profile' using errcode='22023';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.dalil_talent_publish(p_id uuid, p_reviewed_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.candidates%rowtype;
begin
  if (select auth.uid()) is null or not public.dalil_registration_is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
  select * into c from public.candidates where id=p_id for update;
  if not found or c.created_by is null or not c.talent_publish_requested or c.talent_consent_at is null then raise exception 'Consent required' using errcode='22023'; end if;
  if c.updated_at is distinct from p_reviewed_at then raise exception 'Profile changed since review' using errcode='22023'; end if;
  if (c.created_by is null or coalesce(char_length(btrim(c.full_name)),0)<2 or coalesce(char_length(btrim(c.category)),0)<2 or coalesce(char_length(btrim(c.city)),0)<2 or coalesce(regexp_replace(btrim(c.phone),'[[:space:]().-]','','g'),'') !~ '^([0-9]{8}|[+][0-9]{8,15}|00[0-9]{8,15}) using errcode='22023'; end if;
  insert into public.emploi_public_talents(id,city,category,skills,experience_years,languages,desired_contracts,education_level,availability,updated_at,consent_at,approved_at)
  values(c.id,c.city,c.category,coalesce(c.skills,'{}'),c.experience_years,coalesce(c.languages,'{}'),coalesce(c.desired_contracts,'{}'),c.education_level,c.availability,now(),c.talent_consent_at,now())
  on conflict (id) do update set city=excluded.city,category=excluded.category,skills=excluded.skills,experience_years=excluded.experience_years,languages=excluded.languages,desired_contracts=excluded.desired_contracts,education_level=excluded.education_level,availability=excluded.availability,updated_at=excluded.updated_at,consent_at=excluded.consent_at,approved_at=excluded.approved_at;
end $function$
 or coalesce(c.experience_years,-1) not between 0 and 80 or c.education_level is null or c.education_level not in ('none','vocational','secondary','bac','bac2','licence','master','doctorate','other') or coalesce(char_length(btrim(c.availability)),0)<2 or (select count(distinct lower(btrim(s))) from unnest(coalesce(c.skills,'{}'::text[])) s where char_length(btrim(s))>=2)<3) then raise exception 'Incomplete profile' using errcode='22023'; end if;
  insert into public.emploi_public_talents(id,city,category,skills,experience_years,languages,desired_contracts,education_level,availability,updated_at,consent_at,approved_at)
  values(c.id,c.city,c.category,coalesce(c.skills,'{}'),c.experience_years,coalesce(c.languages,'{}'),coalesce(c.desired_contracts,'{}'),c.education_level,c.availability,now(),c.talent_consent_at,now())
  on conflict (id) do update set city=excluded.city,category=excluded.category,skills=excluded.skills,experience_years=excluded.experience_years,languages=excluded.languages,desired_contracts=excluded.desired_contracts,education_level=excluded.education_level,availability=excluded.availability,updated_at=excluded.updated_at,consent_at=excluded.consent_at,approved_at=excluded.approved_at;
end $function$;
commit;
