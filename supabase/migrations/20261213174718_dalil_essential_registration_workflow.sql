-- Dalil Tounes Essentiel: migration candidate, not applied.
-- All objects created together; no cron, external calls or changes to existing rows.
begin;

-- SOURCE essential-persistence-candidate.sql
-- CANDIDAT DE RECETTE, PAS UNE MIGRATION DE PRODUCTION.
-- Private persistence. Only the trusted backend service can access this table.
-- No trigger, cron, publication, customer email, or existing-table modification.
create schema if not exists dalil_essential_private;
revoke all on schema dalil_essential_private from public, anon, authenticated;
create table dalil_essential_private.workflow (
  request_id uuid primary key references public.suggestions_entreprises(id) on delete restrict,
  place_id text not null unique check (length(place_id) between 2 and 250),
  normalized_phone text not null unique check (normalized_phone ~ '^\+216[0-9]{8}$'),
  phase text not null check (phase in ('approved','airtable_draft','synced_draft','publish_requested','published_verified','notification_queued','done','review')),
  version bigint not null default 0 check(version >= 0),
  state jsonb not null,
  last_event jsonb,
  lease_token uuid,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  check ((lease_token is null) = (lease_until is null)),
  check (state->>'phase' is not null and state->>'phase'=phase),
  check (state->>'version' is not null and (state->>'version')::bigint=version),
  check (state#>>'{approval,requestId}' is not null and (state#>>'{approval,requestId}')::uuid=request_id),
  check (state#>>'{approval,placeId}' is not null and state#>>'{approval,placeId}'=place_id),
  check (state#>>'{approval,draft,telephone}' is not null and state#>>'{approval,draft,telephone}'=normalized_phone)
);
alter table dalil_essential_private.workflow enable row level security;
revoke all on table dalil_essential_private.workflow from public, anon, authenticated;
grant usage on schema dalil_essential_private to service_role;

-- Release control: starts closed; only the database administrator may change scope.
create table dalil_essential_private.release_scope (
 singleton boolean primary key default true check(singleton),
 mode text not null check(mode in ('closed','pilot','general')),
 pilot_id uuid references public.suggestions_entreprises(id) on delete restrict,
 check ((mode='pilot')=(pilot_id is not null))
);
alter table dalil_essential_private.release_scope enable row level security;
revoke all on dalil_essential_private.release_scope from public,anon,authenticated,service_role;
grant select on dalil_essential_private.release_scope to service_role;
insert into dalil_essential_private.release_scope(singleton,mode) values(true,'closed');
create function dalil_essential_private.scope_allows(p_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_id is not null and exists(select 1 from dalil_essential_private.release_scope where singleton and (mode='general' or (mode='pilot' and pilot_id=p_id)));
$$;
revoke all on function dalil_essential_private.scope_allows(uuid) from public,anon,authenticated;
grant execute on function dalil_essential_private.scope_allows(uuid) to service_role;

grant select,insert,update on table dalil_essential_private.workflow to service_role;
-- No client grants or client-visible RPCs. Trusted adapter uses a server-side
-- transaction to reserve a verified approval. All transitions preserve approval.
-- Example claim, using bound SQL parameters (not string interpolation):
-- update ... set lease_token=gen_random_uuid(), lease_until=now()+interval '2 minutes'
-- where request_id=$1 and lease_token is null and phase not in ('done','review') returning *;
-- Expired leases: atomic update phase='review', version=version+1, update state
-- consistently and clear lease, no external replay. Reconciliation is manual.
-- Example finish: compare request_id, version, token, lease_until>now(),
-- validate next state via advance(), update phase/version/state/last_event and
-- clear lease in one transaction. Persist notification plan as last_event while
-- phase=notification_queued; retain durable notification evidence separately
-- before production. A future adapter must bind destination and message key.

-- SOURCE essential-postgres-candidate.sql
-- CANDIDAT DE RECETTE UNIQUEMENT, apres essential-persistence-candidate.sql.
-- Aucun cron, appel HTTP, ou modification des tables existantes.
create table dalil_essential_private.outbox (
 request_id uuid primary key references dalil_essential_private.workflow(request_id) on delete restrict,
 message_key text not null unique,
 plan jsonb not null,
 status text not null check(status in ('queued','sending','sent','unknown','manual_whatsapp','no_channel')),
 provider_id text,
 updated_at timestamptz not null default now(),
 check ((status='sent')=(provider_id is not null))
);
alter table dalil_essential_private.outbox enable row level security;
revoke all on dalil_essential_private.outbox from public,anon,authenticated;
grant select,insert,update on dalil_essential_private.outbox to service_role;

-- Service-only reservation; upstream must authenticate admin and verify BOTH
-- directories, identity, classification and Google evidence before calling.
create function public.dalil_essential_reserve(p_state jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
declare s public.suggestions_entreprises%rowtype; a jsonb:=p_state->'approval';
 rid uuid:=(a->>'requestId')::uuid; phone text:=a#>>'{draft,telephone}';
 nm text:=a#>>'{draft,nom}'; vcity text:=a#>>'{draft,ville}';
 inserted integer;
begin
 if not dalil_essential_private.scope_allows(rid) then return false; end if;
 if p_state->>'phase' is distinct from 'approved' or p_state->>'version' is distinct from '0'
 or p_state->'airtableId' is distinct from 'null'::jsonb or p_state->'enterpriseId' is distinct from 'null'::jsonb
 or a#>'{draft,approved}' is distinct from 'false'::jsonb or a#>>'{draft,statut_publication}' is distinct from 'Brouillon'
 or a#>>'{draft,statut_validation}' is distinct from 'terminer la saisi' or a#>>'{draft,cv_business_status}' is distinct from 'none'
 or a#>'{draft,is_premium}' is distinct from 'false'::jsonb or phone is null or phone !~ '^\+216[0-9]{8}$'
 or a->>'key' is distinct from 'dalil-essential/'||rid||'/approval/v1' then return false; end if;
 select * into s from public.suggestions_entreprises where id=rid for update;
 if not found or s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise'
 or coalesce(s.pack_type,'')<>'' or s.statut is distinct from 'en_attente' or s.synced_to_airtable is distinct from true
 or s.airtable_record_id is distinct from a->>'sourceAirtableId' or coalesce(s.airtable_record_id,'') !~ '^rec[A-Za-z0-9]{14}$'
 or a->>'sourceVersion' is distinct from encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex')
 or lower(btrim(s.nom_entreprise)) is distinct from lower(btrim(nm)) or lower(btrim(s.ville)) is distinct from lower(btrim(vcity))
 or right(regexp_replace(coalesce(s.telephone,''),'[^0-9]','','g'),8) is distinct from right(phone,8)
 or not exists(select 1 from public.admins x where x.id=(a->>'adminId')::uuid and x.role in ('admin','super_admin'))
 then return false; end if;
 -- A reservation is not a substitute for rechecking external duplicates before create/publish.
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(nm))||'|'||lower(btrim(vcity)),0));
 if exists(select 1 from public.entreprise e where
 (lower(btrim(e.nom))=lower(btrim(nm)) and lower(btrim(e.ville))=lower(btrim(vcity)))
 or right(regexp_replace(coalesce(e.telephone,''),'[^0-9]','','g'),8)=right(phone,8)
 or right(regexp_replace(coalesce(e.telephone2,''),'[^0-9]','','g'),8)=right(phone,8))
 or exists(select 1 from dalil_essential_private.workflow w where lower(btrim(w.state#>>'{approval,draft,nom}'))=lower(btrim(nm)) and lower(btrim(w.state#>>'{approval,draft,ville}'))=lower(btrim(vcity))) then return false; end if;
 insert into dalil_essential_private.workflow(request_id,place_id,normalized_phone,phase,version,state)
 values(rid,a->>'placeId',phone,'approved',0,p_state) on conflict do nothing;
 get diagnostics inserted=row_count; return inserted=1;
end; $$;

create function public.dalil_essential_claim(p_request_id uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare w dalil_essential_private.workflow%rowtype; tok uuid; expired_state jsonb;
begin
 if not dalil_essential_private.scope_allows(p_request_id) then return null; end if;
 select * into w from dalil_essential_private.workflow where request_id=p_request_id for update;
 if not found or w.phase in ('done','review') then return null; end if;
 if w.lease_token is not null then
  if w.lease_until>clock_timestamp() then return null; end if;
  expired_state:=w.state||jsonb_build_object('phase','review','version',w.version+1,'reason','lease_expired_reconcile');
  if w.phase='notification_queued' then
   expired_state:=expired_state||jsonb_build_object('notificationOutcome','unknown');
   update dalil_essential_private.outbox set status='unknown',updated_at=now() where request_id=p_request_id and status='sending';
  end if;
  update dalil_essential_private.workflow set phase='review',version=w.version+1,state=expired_state,
   last_event=jsonb_build_object('kind','uncertain','reason','lease_expired_reconcile'),lease_token=null,lease_until=null,updated_at=now() where request_id=p_request_id;
  return null;
 end if;
 if w.phase='notification_queued' then
  update dalil_essential_private.outbox set status='sending',updated_at=now() where request_id=p_request_id and status='queued';
  if not found then return null; end if;
 end if;
 tok:=gen_random_uuid();
 update dalil_essential_private.workflow set lease_token=tok,lease_until=clock_timestamp()+interval '2 minutes',updated_at=now() where request_id=p_request_id;
 return jsonb_build_object('state',w.state,'token',tok);
end; $$;

-- The TS domain validates full evidence; SQL independently enforces ordered CAS,
-- immutable approval and exact identifiers. Only trusted service may submit evidence.
create function public.dalil_essential_complete(p_request_id uuid,p_token uuid,p_version bigint,p_next jsonb,p_event jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
declare w dalil_essential_private.workflow%rowtype; k text:=p_event->>'kind'; np text:=p_next->>'phase'; plan jsonb; pk text; expected_key text:='dalil-essential/'||p_request_id||'/published/v1'; source_email text; expected_phase text; updated integer;
begin
 select * into w from dalil_essential_private.workflow where request_id=p_request_id for update;
 if not found or w.lease_token is distinct from p_token or p_token is null or w.version is distinct from p_version or w.lease_until<=clock_timestamp() or w.phase in ('done','review') then return false; end if;
 if p_next->'approval' is distinct from w.state->'approval' or p_next->>'version' is distinct from (w.version+1)::text then return false; end if;
 if w.phase<>'approved' and p_next->'airtableId' is distinct from w.state->'airtableId' then return false; end if;
 if w.phase<>'airtable_draft' and p_next->'enterpriseId' is distinct from w.state->'enterpriseId' then return false; end if;
 if k='uncertain' then
  if np is distinct from 'review' or p_next->'airtableId' is distinct from w.state->'airtableId' or p_next->'enterpriseId' is distinct from w.state->'enterpriseId' then return false; end if;
  if w.phase='notification_queued' then
   if p_next->>'notificationOutcome' is distinct from 'unknown' then return false; end if;
   update dalil_essential_private.outbox set status='unknown',updated_at=now() where request_id=p_request_id and status='sending';
   if not found then return false; end if;
  end if;
 elsif w.phase='approved' and k='airtable_draft' and np='airtable_draft' then
  if coalesce(p_event->>'airtableId','') !~ '^rec[A-Za-z0-9]{14}$' or p_event->>'airtableId'=w.state#>>'{approval,sourceAirtableId}' or p_event->>'sourceRequestId' is distinct from p_request_id::text or p_event->'approved' is distinct from 'false'::jsonb or p_event->>'publication' is distinct from 'Brouillon' or p_next->'airtableId' is distinct from p_event->'airtableId' then return false; end if;
 elsif w.phase='airtable_draft' and k='synced_draft' and np='synced_draft' then
  if p_event->'airtableId' is distinct from w.state->'airtableId' or coalesce(p_event->>'enterpriseId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' or p_next->'enterpriseId' is distinct from p_event->'enterpriseId' or p_event->'approved' is distinct from 'false'::jsonb or p_event->>'publication' is distinct from 'Brouillon' or p_event->'anonymousVisible' is distinct from 'false'::jsonb then return false; end if;
 elsif w.phase='synced_draft' and k='publish_requested' and np='publish_requested' then
  if p_event->'airtableId' is distinct from w.state->'airtableId' or p_event->'enterpriseId' is distinct from w.state->'enterpriseId' or p_event->'approvalStillValid' is distinct from 'true'::jsonb then return false; end if;
 elsif w.phase='publish_requested' and k='public_verified' and np='published_verified' then
  if p_event->'airtableId' is distinct from w.state->'airtableId' or p_event->'enterpriseId' is distinct from w.state->'enterpriseId' or p_event->'approved' is distinct from 'true'::jsonb or p_event->>'publication' is distinct from 'Publié' or p_event->'anonymousVisible' is distinct from 'true'::jsonb or p_event->'directoryVisible' is distinct from 'true'::jsonb or p_event->'essentialOnly' is distinct from 'true'::jsonb then return false; end if;
 elsif w.phase='published_verified' and k='notification_plan' then
  plan:=p_event->'plan'; pk:=plan->>'kind';
  if p_event->'persisted' is distinct from 'true'::jsonb then return false; end if;
  if pk='email' then
   select lower(btrim(email)) into source_email from public.suggestions_entreprises where id=p_request_id;
   if np is distinct from 'notification_queued' or p_next->>'notificationOutcome' is distinct from 'queued' or p_next->>'notificationKey' is distinct from expected_key or plan#>>'{message,key}' is distinct from expected_key or source_email is null or plan->>'recipient' is distinct from source_email or coalesce(plan#>>'{message,text}','')='' then return false; end if;
   insert into dalil_essential_private.outbox(request_id,message_key,plan,status) values(p_request_id,expected_key,plan,'queued');
  elsif pk='manual_whatsapp' then
   if np is distinct from 'done' or p_next->>'notificationOutcome' is distinct from 'manual_whatsapp' or p_next->>'notificationKey' is distinct from expected_key or plan#>>'{message,key}' is distinct from expected_key or coalesce(plan->>'recipient','') !~ '^216[0-9]{8}$' then return false; end if;
   insert into dalil_essential_private.outbox(request_id,message_key,plan,status) values(p_request_id,expected_key,plan,'manual_whatsapp');
  elsif pk='none' and plan->>'reason'='no_authorized_channel' then
   if np is distinct from 'done' or p_next->>'notificationOutcome' is distinct from 'no_channel' then return false; end if;
   insert into dalil_essential_private.outbox(request_id,message_key,plan,status) values(p_request_id,expected_key,plan,'no_channel');
  elsif pk='none' and plan->>'reason'='not_eligible' then
   if np is distinct from 'review' then return false; end if;
  else return false; end if;
 elsif w.phase='notification_queued' and k='notification_sent' and np='done' then
  if p_event->>'key' is distinct from expected_key or p_next->>'notificationKey' is distinct from expected_key or p_next->>'notificationOutcome' is distinct from 'sent' or nullif(btrim(p_event->>'providerId'),'') is null then return false; end if;
  update dalil_essential_private.outbox set status='sent',provider_id=p_event->>'providerId',updated_at=now() where request_id=p_request_id and message_key=expected_key and status='sending';
  if not found then return false; end if;
 else return false; end if;
 update dalil_essential_private.workflow set state=p_next,phase=np,version=w.version+1,last_event=p_event,lease_token=null,lease_until=null,updated_at=now() where request_id=p_request_id;
 return true;
end; $$;

-- Read the committed outbox only with the current unexpired dispatch lease.
create function public.dalil_essential_claimed_notification(p_request_id uuid,p_token uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select o.plan from dalil_essential_private.outbox o join dalil_essential_private.workflow w using(request_id)
 where w.request_id=p_request_id and w.phase='notification_queued' and w.lease_token=p_token and w.lease_until>now() and o.status='sending';
$$;
revoke all on function public.dalil_essential_reserve(jsonb),public.dalil_essential_claim(uuid),public.dalil_essential_complete(uuid,uuid,bigint,jsonb,jsonb),public.dalil_essential_claimed_notification(uuid,uuid) from public,anon,authenticated;
grant execute on function public.dalil_essential_reserve(jsonb),public.dalil_essential_claim(uuid),public.dalil_essential_complete(uuid,uuid,bigint,jsonb,jsonb),public.dalil_essential_claimed_notification(uuid,uuid) to service_role;

-- SOURCE essential-admin-read-candidate.sql
-- CANDIDAT DE RECETTE UNIQUEMENT. Ne pas appliquer en production.
-- Nouvelle lecture privee, reutilisant l'autorite administrative existante.
-- Pas de creation de dossier, publication, mail, modification de politique RLS.
create function public.dalil_admin_essential_list(p_search text default '', p_limit integer default 100)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  term text := pg_catalog.lower(pg_catalog.btrim( coalesce(p_search,'')));
  max_rows integer := greatest(1,least(100,coalesce(p_limit,100)));
  result jsonb;
begin
  if auth.uid() is null or not public.dalil_registration_is_admin() then
    raise exception 'Acces administrateur requis.' using errcode='42501';
  end if;
  if pg_catalog.length(term)>160 then
    raise exception 'Recherche trop longue.' using errcode='22023';
  end if;
  select coalesce(jsonb_agg(dossier order by created_at desc nulls last,id),'[]'::jsonb) into result
  from (
    select s.created_at,s.id,jsonb_build_object(
      'id',s.id,'created_at',s.created_at,'nom_entreprise',s.nom_entreprise,
      'type_demande',s.type_demande,'source_page',s.source_page,'pack_type',s.pack_type,
      'statut',s.statut,'ville',s.ville,'secteur',s.secteur,'telephone',s.telephone,
      'email',s.email,'submission_lang',s.submission_lang,'message',s.message,
      'airtable_record_id',s.airtable_record_id,'synced_to_airtable',s.synced_to_airtable,
      'snapshotVersion',encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex')
    ) as dossier
    from public.suggestions_entreprises s
    where s.type_demande='inscription_entreprise' and s.source_page='inscription-entreprise'
      and coalesce(s.pack_type,'')=''
      and (term='' or strpos(lower(concat_ws(' ',s.id,s.nom_entreprise,s.ville,s.telephone,s.email)),term)>0)
    order by s.created_at desc nulls last,s.id limit max_rows
  ) q;
  return jsonb_build_object('dossiers',result,'limit',max_rows);
end;
$$;
revoke all on function public.dalil_admin_essential_list(text,integer) from public,anon,authenticated;
grant execute on function public.dalil_admin_essential_list(text,integer) to authenticated;

-- SOURCE essential-draft-transfer-candidate.sql
-- Candidate only. Run after the previously validated private workflow SQL.
-- No bulk import, no public listing, no writes without an active worker lease.
create function public.dalil_essential_materialize_draft(p_request_id uuid,p_token uuid,p_airtable_id text) returns text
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
 if cardinality(category) is distinct from 1 or cardinality(pages) is distinct from 1 or not exists(select 1 from (values ('Artisanal & Terroir','commerces & magasins'),('Commerce & Matériaux','commerces & magasins'),('Services à la personne','services citoyens'),('Artisans & BTP','entreprises'),('Automobile','entreprises'),('Medical','santé'),('Beauté & Bien-être','commerces & magasins'),('Alimentation','commerces & magasins'),('Education & Formation','éducation'),('Transport & Logistique','entreprises'),('Informatique & Télécom','entreprises')) as p(c,p) where p.c=category[1] and p.p=pages[1]) then return null; end if;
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

-- SOURCE essential-publish-candidate.sql
-- Candidate only, after workflow and materialize_draft SQL. No automatic execution.
-- Two calls: false checks the exact private row; true commits after independent
-- verification of the linked Airtable publication. Only the server can invoke.
create function public.dalil_essential_publish_exact(p_request_id uuid,p_token uuid,p_airtable_id text,p_enterprise_id text,p_commit boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare w dalil_essential_private.workflow%rowtype; a jsonb; d jsonb; s public.suggestions_entreprises%rowtype; e public.entreprise%rowtype; category text[]; pages text[]; phone text; nm text; city text; rating numeric; reviews integer;
begin
 if not dalil_essential_private.scope_allows(p_request_id) then return false; end if;
 select * into w from dalil_essential_private.workflow where request_id=p_request_id for update;
 if not found or p_commit is null or p_token is null or w.lease_token is distinct from p_token or w.lease_until<=clock_timestamp() or w.phase<>'synced_draft' or w.state->>'airtableId' is distinct from p_airtable_id or w.state->>'enterpriseId' is distinct from p_enterprise_id or coalesce(p_airtable_id,'') !~ '^rec[A-Za-z0-9]{14}$' then return false; end if;
 a:=w.state->'approval'; d:=a->'draft';
 if p_airtable_id=a->>'sourceAirtableId' or a->>'approvedAt' is null or (a->>'approvedAt')::timestamptz < clock_timestamp()-interval '7 days' or (a->>'approvedAt')::timestamptz > clock_timestamp()+interval '1 minute' then return false; end if;
 select * into s from public.suggestions_entreprises where id=p_request_id for update;
 if not found or s.statut is distinct from 'en_attente' or s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise' or coalesce(s.pack_type,'')<>'' or s.synced_to_airtable is distinct from true or s.airtable_record_id is distinct from a->>'sourceAirtableId' or a->>'sourceVersion' is distinct from encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex') or not exists(select 1 from public.admins x where x.id=(a->>'adminId')::uuid and x.role in ('admin','super_admin')) then return false; end if;
 phone:=d->>'telephone'; nm:=d->>'nom'; city:=d->>'ville'; rating:=(d->>'Note Google Globale')::numeric; reviews:=(d->>'Compteur Avis Google')::integer;
 if coalesce(phone,'') !~ '^\+216[0-9]{8}$' or coalesce(btrim(nm),'')='' or coalesce(btrim(city),'')='' or rating is null or rating not between 4 and 5 or reviews is null or reviews<5 or jsonb_typeof(d->'categorie') is distinct from 'array' or jsonb_typeof(d->'liste_pages') is distinct from 'array' then return false; end if;
 select array_agg(v) into category from jsonb_array_elements_text(d->'categorie') v;
 select array_agg(v) into pages from jsonb_array_elements_text(d->'liste_pages') v;
 if cardinality(category) is distinct from 1 or cardinality(pages) is distinct from 1 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(nm))||'|'||lower(btrim(city)),0));
 if exists(select 1 from public.entreprise x where x.id is distinct from p_enterprise_id and ((lower(btrim(x.nom))=lower(btrim(nm)) and lower(btrim(x.ville))=lower(btrim(city))) or right(regexp_replace(coalesce(x.telephone,''),'[^0-9]','','g'),8)=right(phone,8) or right(regexp_replace(coalesce(x.telephone2,''),'[^0-9]','','g'),8)=right(phone,8))) then return false; end if;
 select * into e from public.entreprise where id=p_enterprise_id and id_airtable=p_airtable_id for update;
 if not found or e.nom is distinct from nm or e.ville is distinct from city or e.telephone is distinct from phone or e.categorie is distinct from category or e.liste_pages is distinct from pages or e."Note Google Globale" is distinct from rating or e."Compteur Avis Google" is distinct from reviews or e.formule_commerciale is distinct from 'Présence essentielle' or e.statut_abonnement is distinct from 'Gratuit' or e.cv_business_status is distinct from 'none' or e.is_premium is distinct from false then return false; end if;
 -- A preflight is always read-only; a legacy sync that changed even one status
 -- results in manual reconciliation. Never convert or repair an existing listing.
 if e.approved is distinct from false or e.statut_validation is distinct from 'terminer la saisi' or e.statut_publication is distinct from 'Brouillon' then return false; end if;
 if not p_commit then return true; end if;
 update public.entreprise set approved=true,statut_validation='publie',statut_publication='Publié' where id=e.id and id_airtable=p_airtable_id;
 return found;
end; $$;
revoke all on function public.dalil_essential_publish_exact(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.dalil_essential_publish_exact(uuid,uuid,text,text,boolean) to service_role;

-- SOURCE essential-close-candidate.sql
-- Candidat non deploye. Cloture distincte du suivi de notification.
-- La preuve externe (Airtable + annuaire) doit etre recueillie par le serveur,
-- jamais par le navigateur. Les dossiers en review ne sont pas clos automatiquement.
create table dalil_essential_private.closure (
 request_id uuid primary key references dalil_essential_private.workflow(request_id) on delete restrict,
 source_airtable_id text not null,
 enterprise_id text not null,
 notification_outcome text not null check(notification_outcome in ('sent','manual_whatsapp','no_channel')),
 closed_source_hash text not null,
 closed_at timestamptz not null default now()
);
alter table dalil_essential_private.closure enable row level security;
revoke all on dalil_essential_private.closure from public,anon,authenticated;
grant select,insert on dalil_essential_private.closure to service_role;
create function public.dalil_essential_close_request(p_request_id uuid,p_source_airtable_id text,p_commit boolean) returns boolean
language plpgsql security invoker set search_path='' as $$
declare w dalil_essential_private.workflow%rowtype; a jsonb; d jsonb; s public.suggestions_entreprises%rowtype; e public.entreprise%rowtype; o dalil_essential_private.outbox%rowtype; c dalil_essential_private.closure%rowtype; outcome text; source_hash text;
begin
 if not dalil_essential_private.scope_allows(p_request_id) then return false; end if;
 if p_commit is null or coalesce(p_source_airtable_id,'') !~ '^rec[A-Za-z0-9]{14}$' then return false; end if;
 select * into w from dalil_essential_private.workflow where request_id=p_request_id for update;
 if not found or w.phase<>'done' or w.lease_token is not null or w.state->>'airtableId'=p_source_airtable_id then return false; end if;
 a:=w.state->'approval'; d:=a->'draft'; outcome:=w.state->>'notificationOutcome';
 if a->>'sourceAirtableId' is distinct from p_source_airtable_id or outcome is null or outcome not in ('sent','manual_whatsapp','no_channel') then return false; end if;
 select * into s from public.suggestions_entreprises where id=p_request_id for update;
 if not found or s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise' or coalesce(s.pack_type,'')<>'' or s.synced_to_airtable is distinct from true or s.airtable_record_id is distinct from p_source_airtable_id then return false; end if;
 if not exists(select 1 from public.admins x where x.id=(a->>'adminId')::uuid and x.role in ('admin','super_admin')) then return false; end if;
 select * into e from public.entreprise where id=w.state->>'enterpriseId' and id_airtable=w.state->>'airtableId' for update;
 if not found or e.approved is distinct from true or e.statut_publication is distinct from 'Publié' or e.statut_validation is distinct from 'publie' or e.formule_commerciale is distinct from 'Présence essentielle' or e.statut_abonnement is distinct from 'Gratuit' or e.cv_business_status is distinct from 'none' or e.is_premium is distinct from false or e.nom is distinct from d->>'nom' or e.ville is distinct from d->>'ville' or e.telephone is distinct from d->>'telephone' or to_jsonb(e.categorie) is distinct from d->'categorie' or to_jsonb(e.liste_pages) is distinct from d->'liste_pages' then return false; end if;
 select * into o from dalil_essential_private.outbox where request_id=p_request_id for update;
 if not found or o.status is distinct from outcome or o.message_key is distinct from 'dalil-essential/'||p_request_id||'/published/v1' or (outcome='sent' and nullif(btrim(o.provider_id),'') is null) then return false; end if;
 source_hash:=encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex');
 select * into c from dalil_essential_private.closure where request_id=p_request_id;
 if found then return c.closed_source_hash=source_hash and s.statut='termine' and c.enterprise_id=e.id and c.notification_outcome=outcome and c.source_airtable_id=p_source_airtable_id; end if;
 if s.statut is distinct from 'en_attente' or a->>'sourceVersion' is distinct from source_hash then return false; end if;
 if not p_commit then return true; end if;
 update public.suggestions_entreprises set statut='termine' where id=p_request_id returning * into s;
 insert into dalil_essential_private.closure(request_id,source_airtable_id,enterprise_id,notification_outcome,closed_source_hash)
 values(p_request_id,p_source_airtable_id,e.id,outcome,encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex'));
 return true;
end; $$;
revoke all on function public.dalil_essential_close_request(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.dalil_essential_close_request(uuid,text,boolean) to service_role;

-- SOURCE essential-scheduler-candidate.sql
-- Candidat local. Aucune creation de cron, aucun appel reseau.
create function public.dalil_essential_due(p_limit integer) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_limit is null or p_limit<1 or p_limit>3 then raise exception 'invalid limit'; end if;
 select coalesce(jsonb_agg(q.request_id order by q.updated_at,q.request_id),'[]'::jsonb) into result from (
  select request_id,updated_at from dalil_essential_private.workflow
  where dalil_essential_private.scope_allows(request_id) and phase not in ('done','review') and (lease_token is null or lease_until<=now())
  order by updated_at,request_id limit p_limit
 ) q;
 return result;
end; $$;
-- Missing closure is a durable review condition, including process crashes.
-- No replay or customer message is scheduled for these rows.
create function public.dalil_essential_attention_counts() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('review',(select count(*) from dalil_essential_private.workflow where phase='review'),
 'closurePending',(select count(*) from dalil_essential_private.workflow w where w.phase='done' and not exists(select 1 from dalil_essential_private.closure c where c.request_id=w.request_id)),
 'expiredLease',(select count(*) from dalil_essential_private.workflow where phase not in ('done','review') and lease_until<=now()));
$$;
-- Independently check the same committed source and current lease before external work.
create function public.dalil_essential_live_lease(p_request_id uuid,p_token uuid,p_version bigint) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from dalil_essential_private.workflow w join public.suggestions_entreprises s on s.id=w.request_id
 where w.request_id=p_request_id and dalil_essential_private.scope_allows(w.request_id) and w.lease_token=p_token and w.version=p_version and w.lease_until>now()
 and w.phase not in ('done','review') and s.statut='en_attente' and s.type_demande='inscription_entreprise'
 and s.source_page='inscription-entreprise' and coalesce(s.pack_type,'')='' and s.synced_to_airtable is true
 and s.airtable_record_id=w.state#>>'{approval,sourceAirtableId}'
 and encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex')=w.state#>>'{approval,sourceVersion}'
 and exists(select 1 from public.admins a where a.id::text=w.state#>>'{approval,adminId}' and a.role in ('admin','super_admin'))
 and not exists(select 1 from public.entreprise e where (w.state->>'airtableId' is null or e.id_airtable is distinct from w.state->>'airtableId') and (
 (lower(btrim(e.nom))=lower(btrim(w.state#>>'{approval,draft,nom}')) and lower(btrim(e.ville))=lower(btrim(w.state#>>'{approval,draft,ville}')))
 or right(regexp_replace(coalesce(e.telephone,''),'[^0-9]','','g'),8)=right(w.normalized_phone,8)
 or right(regexp_replace(coalesce(e.telephone2,''),'[^0-9]','','g'),8)=right(w.normalized_phone,8))));
$$;
revoke all on function public.dalil_essential_due(integer),public.dalil_essential_attention_counts(),public.dalil_essential_live_lease(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.dalil_essential_due(integer),public.dalil_essential_attention_counts(),public.dalil_essential_live_lease(uuid,uuid,bigint) to service_role;

-- SOURCE essential-receipt-outbox-candidate.sql
-- Candidat non deploye. Installer apres la fonction historique de stockage.
create table dalil_essential_private.receipt_outbox (
 request_id uuid primary key references public.suggestions_entreprises(id) on delete restrict,
 recipient text,
 status text not null check(status in ('pending','no_channel','sending','accepted','review')),
 consent_version text not null check(consent_version='registration-processing-v1'),
 token uuid,
 claimed_at timestamptz,
 provider_id text,
 created_at timestamptz not null default now(),
 check ((status='sending')=(token is not null)),
 check ((status='accepted')=(provider_id is not null)),
 check ((status='no_channel')=(recipient is null))
);
alter table dalil_essential_private.receipt_outbox enable row level security;
revoke all on dalil_essential_private.receipt_outbox from public,anon,authenticated;
grant select,insert,update on dalil_essential_private.receipt_outbox to service_role;
-- Existing store remains unchanged; its existing idempotency, rate limits and jobs remain authoritative.
create function public.dalil_essential_store_with_receipt(p_request_id uuid,p_fingerprint text,p_row jsonb,p_creation_dossier jsonb,p_requester_user_id uuid,p_notification jsonb,p_processing_consent boolean) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; s public.suggestions_entreprises%rowtype; recipient text;
begin
 if p_processing_consent is distinct from true or p_row->>'type_demande' is distinct from 'inscription_entreprise' or p_row->>'source_page' is distinct from 'inscription-entreprise' or coalesce(p_row->>'pack_type','')<>'' then raise exception 'essential receipt not eligible'; end if;
 result:=public.dalil_registration_store(p_request_id,p_fingerprint,p_row,p_creation_dossier,p_requester_user_id,p_notification);
 if result->'duplicate' is distinct from 'false'::jsonb or result->>'id' is null then return result; end if;
 select * into strict s from public.suggestions_entreprises where id=(result->>'id')::uuid;
 if s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise' or coalesce(s.pack_type,'')<>'' or s.statut is distinct from 'en_attente' then raise exception 'invalid stored essential receipt'; end if;
 recipient:=nullif(lower(btrim(s.email)),'');
 if recipient is not null and (length(recipient)>180 or recipient !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' or recipient ~ '[[:cntrl:]]') then recipient:=null; end if;
 insert into dalil_essential_private.receipt_outbox(request_id,recipient,status,consent_version) values(s.id,recipient,case when recipient is null then 'no_channel' else 'pending' end,'registration-processing-v1');
 return result;
end; $$;
-- A claim is one-shot. Expired claims become review, never pending again.
create function public.dalil_essential_claim_receipt() returns jsonb language plpgsql security invoker set search_path='' as $$
declare j dalil_essential_private.receipt_outbox%rowtype; s public.suggestions_entreprises%rowtype; t uuid;
begin
 update dalil_essential_private.receipt_outbox set status='review',token=null where dalil_essential_private.scope_allows(request_id) and status='sending' and claimed_at<now()-interval '2 minutes';
 select * into j from dalil_essential_private.receipt_outbox where dalil_essential_private.scope_allows(request_id) and status='pending' order by created_at,request_id limit 1 for update skip locked;
 if not found then return null; end if;
 select * into s from public.suggestions_entreprises where id=j.request_id for update;
 if not found or s.type_demande is distinct from 'inscription_entreprise' or s.source_page is distinct from 'inscription-entreprise' or coalesce(s.pack_type,'')<>'' or s.statut is distinct from 'en_attente' or lower(btrim(s.email)) is distinct from j.recipient then
  update dalil_essential_private.receipt_outbox set status='review' where request_id=j.request_id; return null;
 end if;
 t:=gen_random_uuid();
 update dalil_essential_private.receipt_outbox set status='sending',token=t,claimed_at=now() where request_id=j.request_id;
 return jsonb_build_object('id',j.request_id,'token',t,'recipient',j.recipient,'language',s.submission_lang);
end; $$;
create function public.dalil_essential_finish_receipt(p_id uuid,p_token uuid,p_provider_id text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_token is null or (p_provider_id is not null and (length(p_provider_id)>180 or btrim(p_provider_id)='' or p_provider_id~'[[:cntrl:]]')) then return false; end if;
 update dalil_essential_private.receipt_outbox set status=case when p_provider_id is null then 'review' else 'accepted' end,provider_id=p_provider_id,token=null where request_id=p_id and token=p_token and status='sending' and claimed_at>=now()-interval '2 minutes';
 return found;
end; $$;
revoke all on function public.dalil_essential_store_with_receipt(uuid,text,jsonb,jsonb,uuid,jsonb,boolean),public.dalil_essential_claim_receipt(),public.dalil_essential_finish_receipt(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.dalil_essential_store_with_receipt(uuid,text,jsonb,jsonb,uuid,jsonb,boolean),public.dalil_essential_claim_receipt(),public.dalil_essential_finish_receipt(uuid,uuid,text) to service_role;

-- SOURCE essential-authority-candidate.sql
-- Candidat non deploye. Source et autorisation transactionnelle, liees au bail.
-- Apres receipt_outbox et scheduler. Aucun changement de donnees.
create function public.dalil_essential_read_authority(p_request_id uuid,p_token uuid,p_version bigint) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('source',jsonb_build_object(
 'id',s.id,'type_demande',s.type_demande,'source_page',s.source_page,'pack_type',s.pack_type,
 'nom_entreprise',s.nom_entreprise,'ville',s.ville,'secteur',s.secteur,'telephone',s.telephone,
 'statut',s.statut,'submission_lang',coalesce(s.submission_lang,'fr'),
 'airtable_record_id',s.airtable_record_id,'synced_to_airtable',s.synced_to_airtable,
 'snapshotVersion',encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex')),
 'email',case when r.consent_version='registration-processing-v1' and r.recipient=lower(btrim(s.email)) then r.recipient else null end)
 from public.suggestions_entreprises s
 left join dalil_essential_private.receipt_outbox r on r.request_id=s.id
 where s.id=p_request_id and public.dalil_essential_live_lease(p_request_id,p_token,p_version);
$$;
revoke all on function public.dalil_essential_read_authority(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.dalil_essential_read_authority(uuid,uuid,bigint) to service_role;

-- SOURCE essential-legacy-guard-candidate.sql
-- Candidate only. Preserve every managed record until closure AND verified paid
-- onboarding of the same enterprise AND exact Airtable alignment. No writes.
create function public.dalil_essential_legacy_exclusions(p_records jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records)>100 then raise exception 'invalid batch'; end if;
 if exists(select 1 from jsonb_array_elements(p_records) r where jsonb_typeof(r) is distinct from 'object' or coalesce(r->>'id','') !~ '^rec[A-Za-z0-9]{14}$') then raise exception 'invalid record'; end if;
 select coalesce(jsonb_agg(r->>'id'),'[]'::jsonb) into result from jsonb_array_elements(p_records) r
 where exists(select 1 from dalil_essential_private.workflow w
 where (lower(r->>'marker')=w.request_id::text or r->>'id'=w.state->>'airtableId'
 or (w.state->>'airtableId' is null and (
  (lower(btrim(r->>'name'))=lower(btrim(w.state#>>'{approval,draft,nom}')) and lower(btrim(r->>'city'))=lower(btrim(w.state#>>'{approval,draft,ville}')))
  or right(regexp_replace(coalesce(r->>'phone',''),'[^0-9]','','g'),8)=right(w.normalized_phone,8)
  or right(regexp_replace(coalesce(r->>'phone2',''),'[^0-9]','','g'),8)=right(w.normalized_phone,8)
 )))
 and not exists (
  select 1 from dalil_essential_private.closure c
  join public.entreprise e on e.id=c.enterprise_id
  join public.dalil_miniapp_onboarding o on o.entreprise_id=e.id
  where c.request_id=w.request_id and w.phase='done' and w.lease_token is null
  and c.enterprise_id=w.state->>'enterpriseId' and e.id_airtable=w.state->>'airtableId'
  and r->>'id'=e.id_airtable and lower(r->>'marker')=w.request_id::text
  and o.company_created is false and o.payment_confirmed_at is not null and o.published_at is not null
  and o.confirmed_plan in ('artisan','premium')
  and e.statut_abonnement=case o.confirmed_plan when 'artisan' then 'Artisan' else 'Premium' end
  and e.formule_commerciale=case o.confirmed_plan when 'artisan' then 'Artisan — 30 TND' else 'Premium — 59 TND' end
  and e.cv_business_status='published' and e.is_premium is true and e.approved is true
  and e.statut_validation='publie' and e.statut_publication='Publié'
  and r->>'plan'=e.formule_commerciale and r->>'publication'=e.statut_publication
  and r->>'validation'=e.statut_validation and r->'approved'='true'::jsonb
  and nullif(btrim(e.nom),'') is not null and lower(btrim(r->>'name'))=lower(btrim(e.nom))
  and nullif(btrim(e.ville),'') is not null and lower(btrim(r->>'city'))=lower(btrim(e.ville))
  and nullif(regexp_replace(coalesce(e.telephone,''),'[^0-9]','','g'),'') is not null
  and regexp_replace(coalesce(r->>'phone',''),'[^0-9]','','g')=regexp_replace(coalesce(e.telephone,''),'[^0-9]','','g')
 ));
 return result;
end; $$;
revoke all on function public.dalil_essential_legacy_exclusions(jsonb) from public,anon,authenticated;
grant execute on function public.dalil_essential_legacy_exclusions(jsonb) to service_role;

commit;
