-- Candidate only. Apply after targeted validation and record the actual hosted migration version.
-- Preserve existing permissions, guards, rows, scope and workers.
begin;
create or replace function public.dalil_essential_materialize_draft(p_request_id uuid,p_token uuid,p_airtable_id text) returns text
language plpgsql security invoker set search_path='' as $$
declare w dalil_essential_private.workflow%rowtype; a jsonb; d jsonb; s public.suggestions_entreprises%rowtype; e public.entreprise%rowtype; category text[]; pages text[]; phone text; nm text; city text; rating numeric; reviews integer;
begin
 if not dalil_essential_private.scope_allows(p_request_id) then return null; end if;
 select * into w from dalil_essential_private.workflow where request_id=p_request_id for update;
 if not found or p_token is null or w.lease_token is distinct from p_token or w.lease_until<=clock_timestamp() or w.phase<>'airtable_draft' or w.state->>'airtableId' is distinct from p_airtable_id or coalesce(p_airtable_id,'') !~ '^rec[A-Za-z0-9]{14}$' then return null; end if;
 a:=w.state->'approval'; d:=a->'draft';
 if p_airtable_id=a->>'sourceAirtableId' then return null; end if;
 select * into s from public.suggestions_entreprises where id=p_request_id for update;
 if not found or s.statut is distinct from 'en_attente' or s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise' or coalesce(s.pack_type,'')<>'' or s.synced_to_airtable is distinct from true or s.airtable_record_id is distinct from a->>'sourceAirtableId' or a->>'sourceVersion' is distinct from encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex') or not exists(select 1 from public.admins x where x.id=(a->>'adminId')::uuid and x.role in ('admin','super_admin')) then return null; end if;
 phone:=d->>'telephone'; nm:=d->>'nom'; city:=d->>'ville'; rating:=(d->>'Note Google Globale')::numeric; reviews:=(d->>'Compteur Avis Google')::integer;
 if coalesce(phone,'') !~ '^\+216[0-9]{8}$' or coalesce(btrim(nm),'')='' or coalesce(btrim(city),'')='' or rating is null or rating not between 4 and 5 or reviews is null or reviews<5 or d->'approved' is distinct from 'false'::jsonb or d->>'statut_publication' is distinct from 'Brouillon' or d->>'statut_validation' is distinct from 'terminer la saisi' or d->>'cv_business_status' is distinct from 'none' or d->'is_premium' is distinct from 'false'::jsonb then return null; end if;
 if jsonb_typeof(d->'categorie') is distinct from 'array' or jsonb_typeof(d->'liste_pages') is distinct from 'array' then return null; end if;
 select array_agg(v) into category from jsonb_array_elements_text(d->'categorie') v;
 select array_agg(v) into pages from jsonb_array_elements_text(d->'liste_pages') v;
 if cardinality(category) is distinct from 1 or cardinality(pages) is distinct from 1 or not exists(select 1 from (values ('Artisanal & Terroir','commerces & magasins'),('Commerce & Matériaux','commerces & magasins'),('Services à la personne','services citoyens'),('Artisans & BTP','entreprises'),('Automobile','entreprises'),('Medical','santé'),('Beauté & Bien-être','commerces & magasins'),('Alimentation','commerces & magasins'),('Education & Formation','éducation'),('Transport & Logistique','entreprises'),('Informatique & Télécom','entreprises'),('agence architecture','entreprises')) as p(c,p) where p.c=category[1] and p.p=pages[1]) then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(nm))||'|'||lower(btrim(city)),0));
 if exists(select 1 from public.entreprise x where x.id_airtable is distinct from p_airtable_id and ((lower(btrim(x.nom))=lower(btrim(nm)) and lower(btrim(x.ville))=lower(btrim(city))) or right(regexp_replace(coalesce(x.telephone,''),'[^0-9]','','g'),8)=right(phone,8) or right(regexp_replace(coalesce(x.telephone2,''),'[^0-9]','','g'),8)=right(phone,8))) then return null; end if;
 -- Never update an existing enterprise, even a draft. An incomplete legacy sync is a review case.
 insert into public.entreprise(id_airtable,nom,ville,telephone,categorie,liste_pages,"Note Google Globale","Compteur Avis Google",approved,statut_validation,statut_publication,formule_commerciale,statut_abonnement,cv_business_status,is_premium)
 values(p_airtable_id,nm,city,phone,category,pages,rating,reviews,false,'terminer la saisi','Brouillon','Présence essentielle','Gratuit','none',false)
 on conflict(id_airtable) do nothing;
 select * into e from public.entreprise where id_airtable=p_airtable_id for update;
 if not found or e.nom is distinct from nm or e.ville is distinct from city or e.telephone is distinct from phone or e.categorie is distinct from category or e.liste_pages is distinct from pages or e."Note Google Globale" is distinct from rating or e."Compteur Avis Google" is distinct from reviews or e.approved is distinct from false or e.statut_validation is distinct from 'terminer la saisi' or e.statut_publication is distinct from 'Brouillon' or e.formule_commerciale is distinct from 'Présence essentielle' or e.statut_abonnement is distinct from 'Gratuit' or e.cv_business_status is distinct from 'none' or e.is_premium is distinct from false then return null; end if;
 return e.id;
end; $$;
revoke all on function public.dalil_essential_materialize_draft(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.dalil_essential_materialize_draft(uuid,uuid,text) to service_role;
commit;
