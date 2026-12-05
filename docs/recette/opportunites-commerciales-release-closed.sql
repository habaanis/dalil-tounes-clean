-- Definitive closed installation on Dalil Tounes, not a recipe installer.
-- No data is inserted in existing public tables, no existing grants are changed.
-- Previous isolated recipe scripts remain protected and unchanged.
begin;
do $guard$
begin
 if current_database() not in ('postgres','dalil_opportunities_release_recipe')
 or to_regnamespace('dalil_opportunities_pilot') is not null
 or to_regnamespace('dalil_opportunity_transport_trial') is null
 or to_regclass('public.admins') is null or to_regclass('public.entreprise') is null
 or to_regclass('public.professional_profile_access') is null
 or to_regclass('public.dalil_business_connect_pilots') is null
 or to_regclass('public.dalil_business_connect_contacts') is null
 or to_regclass('public.dalil_push_config') is null
 then raise exception 'release_preconditions'; end if;
 if exists(select 1 from dalil_opportunity_transport_trial.settings where enabled)
 or exists(select 1 from dalil_opportunity_transport_trial.devices where endpoint is not null or p256dh is not null or auth is not null)
 or not exists(select 1 from dalil_opportunity_transport_trial.deliveries where state='sent')
 or not exists(select 1 from public.entreprise e join public.dalil_business_connect_pilots b on b.scope_id=e.id where e.id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and e.approved and b.enabled)
 or not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls)
 then raise exception 'release_preconditions';end if;
end $guard$;
create schema dalil_opportunities_pilot;
revoke all on schema dalil_opportunities_pilot from public, anon, authenticated;
grant usage on schema dalil_opportunities_pilot to service_role;
alter default privileges in schema dalil_opportunities_pilot revoke execute on functions from public;

create table dalil_opportunities_pilot.settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into dalil_opportunities_pilot.settings(singleton) values(true);

create table dalil_opportunities_pilot.wallets (
  scope_id text primary key references public.entreprise(id) on delete restrict,
  enabled boolean not null default false,
  opted_in boolean not null default false,
  verified_by uuid not null,
  verified_at timestamptz not null default now(),
  balance integer not null check(balance >= 0)
);

-- Le pilote confidentiel reste distinct de la publication historique business_needs :
-- aucun ancien trigger ou e-mail ne reçoit ses coordonnées.
create table dalil_opportunities_pilot.requests (
  id uuid primary key default gen_random_uuid(),
  source text not null check(source in ('phone','whatsapp','site','app')),
  requester_kind text not null check(requester_kind in ('individual','company')),
  title text not null check(char_length(title) between 1 and 150),
  description text not null check(char_length(description) between 1 and 2000),
  category text not null check(char_length(category) between 1 and 150),
  governorate text not null check(char_length(governorate) between 1 and 100),
  city text not null check(char_length(city) between 1 and 100),
  urgency text not null check(urgency in ('urgent','normal','low')),
  deadline date,
  budget_min numeric(12,3) check(budget_min >= 0),
  budget_max numeric(12,3) check(budget_max >= 0),
  check(budget_min is null or budget_max is null or budget_min <= budget_max),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  consent_version text not null check(consent_version = 'pilot-v1'),
  consent_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  status text not null default 'pending_review' check(status in ('pending_review','approved','closed','rejected')),
  approved_by uuid,
  approved_at timestamptz,
  expires_at timestamptz
);
create table dalil_opportunities_pilot.private_contacts (
  request_id uuid primary key references dalil_opportunities_pilot.requests(id) on delete restrict,
  name text not null check(char_length(name) between 1 and 150),
  company text not null default '' check(char_length(company)<=150),
  phone text not null check(phone ~ '^[+]216[0-9]{8}$'),
  whatsapp text not null default '' check(whatsapp='' or whatsapp ~ '^[+]216[0-9]{8}$'),
  email text not null default '' check(char_length(email)<=254 and (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
);
create index pilot_contact_phone on dalil_opportunities_pilot.private_contacts(phone);
create table dalil_opportunities_pilot.invitations (
  request_id uuid not null references dalil_opportunities_pilot.requests(id) on delete restrict,
  scope_id text not null references dalil_opportunities_pilot.wallets(scope_id) on delete restrict,
  invited_at timestamptz not null default now(),
  read_at timestamptz,
  primary key(request_id,scope_id)
);
create table dalil_opportunities_pilot.disclosures (
  request_id uuid not null,
  scope_id text not null,
  contact_id uuid not null unique, -- seule la ligne créée par ce déblocage peut être retirée
  unlocked_by uuid not null,
  unlocked_at timestamptz not null default now(),
  refunded_at timestamptz,
  primary key(request_id,scope_id),
  foreign key(request_id,scope_id) references dalil_opportunities_pilot.invitations(request_id,scope_id) on delete restrict
);
create table dalil_opportunities_pilot.reports (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  scope_id text not null,
  reason text not null check(reason in ('invalid_contact','suspected_fraud','platform_error','quote_refused','no_reply','other')),
  reported_by uuid not null,
  reported_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','rejected','refunded')),
  decision_reason text,
  verification_note text check(char_length(verification_note)<=500),
  decided_by uuid,
  decided_at timestamptz,
  foreign key(request_id,scope_id) references dalil_opportunities_pilot.disclosures(request_id,scope_id) on delete restrict
);
create unique index pilot_one_pending_report on dalil_opportunities_pilot.reports(request_id,scope_id) where status='pending';
create table dalil_opportunities_pilot.ledger (
  id uuid primary key default gen_random_uuid(),
  scope_id text not null references dalil_opportunities_pilot.wallets(scope_id) on delete restrict,
  request_id uuid references dalil_opportunities_pilot.requests(id) on delete restrict,
  kind text not null check(kind in ('grant','unlock','refund')),
  delta integer not null,
  actor uuid not null,
  created_at timestamptz not null default now(),
  check((kind='grant' and delta=5 and request_id is null) or (kind='unlock' and delta=-1 and request_id is not null) or (kind='refund' and delta=1 and request_id is not null))
);
create unique index pilot_grant_once on dalil_opportunities_pilot.ledger(scope_id) where kind='grant';
create unique index pilot_movement_once on dalil_opportunities_pilot.ledger(scope_id,request_id,kind) where request_id is not null;

alter table dalil_opportunities_pilot.settings enable row level security;
alter table dalil_opportunities_pilot.wallets enable row level security;
alter table dalil_opportunities_pilot.requests enable row level security;
alter table dalil_opportunities_pilot.private_contacts enable row level security;
alter table dalil_opportunities_pilot.invitations enable row level security;
alter table dalil_opportunities_pilot.disclosures enable row level security;
alter table dalil_opportunities_pilot.reports enable row level security;
alter table dalil_opportunities_pilot.ledger enable row level security;

create function dalil_opportunities_pilot.require_enabled() returns void
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform 1 from dalil_opportunities_pilot.settings where singleton and enabled for share;
  if not found then raise exception 'pilot_disabled'; end if;
end $f$;

create function dalil_opportunities_pilot.require_admin(actor uuid) returns void
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform 1 from public.admins a join public.professional_profile_access access on access.user_id=a.id join public.entreprise e on e.id=access.entreprise_id join public.dalil_business_connect_pilots p on p.scope_id=e.id where a.id=actor and e.id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and e.approved and coalesce(e.cv_business_status,'')<>'suspended' and p.enabled for share of a,access,e,p;
  if not found then raise exception 'forbidden'; end if;
end $f$;

create function dalil_opportunities_pilot.require_professional(actor uuid,scope text) returns void
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform 1 from public.professional_profile_access a
    join public.entreprise e on e.id=a.entreprise_id
    join public.dalil_business_connect_pilots p on p.scope_id=e.id
    where a.user_id=actor and a.entreprise_id=scope and scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
      and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended' and p.enabled
    for share of a,e,p;
  if not found then raise exception 'forbidden'; end if;
end $f$;

create function dalil_opportunities_pilot.enroll(actor uuid,scope text,professional_consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform dalil_opportunities_pilot.require_admin(actor);
  if professional_consent is distinct from true then raise exception 'consent_required'; end if;
  perform 1 from public.entreprise e join public.dalil_business_connect_pilots p on p.scope_id=e.id
    where e.id=scope and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended' and p.enabled
      and exists(select 1 from public.professional_profile_access a where a.entreprise_id=e.id)
    for share of e,p;
  if not found then raise exception 'ineligible'; end if;
  insert into dalil_opportunities_pilot.wallets(scope_id,enabled,opted_in,verified_by,balance)
    values(scope,true,true,actor,5) on conflict(scope_id) do nothing;
  if not found then return 'already_enrolled'; end if;
  insert into dalil_opportunities_pilot.ledger(scope_id,kind,delta,actor) values(scope,'grant',5,actor);
  return 'enrolled';
end $f$;

-- Premier pilote : dépôt assisté par un admin authentifié. Le dépôt autonome
-- nécessitera une passerelle anti-abus et un consentement prouvé distincts.
create function dalil_opportunities_pilot.submit(
  actor uuid,request_source text,request_kind text,request_title text,request_description text,
  request_category text,request_governorate text,request_city text,request_urgency text,request_deadline date,
  minimum_budget numeric,maximum_budget numeric,contact_name text,contact_company text,
  contact_phone text,contact_whatsapp text,contact_email text,explicit_consent boolean
) returns uuid language plpgsql security invoker set search_path=pg_catalog as $f$
declare rid uuid; normalized_phone text; normalized_whatsapp text;
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform dalil_opportunities_pilot.require_admin(actor);
  if explicit_consent is distinct from true then raise exception 'consent_required'; end if;
  normalized_phone:=regexp_replace(coalesce(contact_phone,''),'[[:space:]().-]','','g');
  if normalized_phone ~ '^[0-9]{8}$' then normalized_phone:='+216'||normalized_phone; end if;
  if normalized_phone ~ '^00216[0-9]{8}$' then normalized_phone:='+'||substr(normalized_phone,3); end if;
  normalized_whatsapp:=regexp_replace(coalesce(contact_whatsapp,''),'[[:space:]().-]','','g');
  if normalized_whatsapp ~ '^[0-9]{8}$' then normalized_whatsapp:='+216'||normalized_whatsapp; end if;
  if normalized_whatsapp ~ '^00216[0-9]{8}$' then normalized_whatsapp:='+'||substr(normalized_whatsapp,3); end if;
  if normalized_phone !~ '^[+]216[0-9]{8}$' then raise exception 'invalid_phone'; end if;
  if request_kind='company' and nullif(btrim(coalesce(contact_company,'')),'') is null then raise exception 'company_required'; end if;
  if concat_ws(' ',request_title,request_description,request_category,request_governorate,request_city) ~* '([[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|([0-9][[:space:]().+-]*){8,})' then
    raise exception 'private_text';
  end if;
  -- Évite deux dépôts identiques simultanés pour un même téléphone.
  perform pg_advisory_xact_lock(hashtextextended(normalized_phone,20261203));
  if exists(select 1 from dalil_opportunities_pilot.requests q join dalil_opportunities_pilot.private_contacts c on c.request_id=q.id
    where c.phone=normalized_phone and q.withdrawn_at is null and
      (q.status='pending_review' or (q.status='approved' and q.expires_at>now())) and
      lower(btrim(q.title))=lower(btrim(request_title)) and lower(btrim(q.category))=lower(btrim(request_category)) and
      lower(btrim(q.governorate))=lower(btrim(request_governorate))) then raise exception 'duplicate'; end if;
  insert into dalil_opportunities_pilot.requests(source,requester_kind,title,description,category,governorate,city,urgency,deadline,budget_min,budget_max,created_by,consent_version)
    values(request_source,request_kind,btrim(request_title),btrim(request_description),btrim(request_category),btrim(request_governorate),btrim(request_city),request_urgency,request_deadline,minimum_budget,maximum_budget,actor,'pilot-v1') returning id into rid;
  insert into dalil_opportunities_pilot.private_contacts(request_id,name,company,phone,whatsapp,email)
    values(rid,btrim(contact_name),btrim(coalesce(contact_company,'')),normalized_phone,normalized_whatsapp,btrim(coalesce(contact_email,'')));
  return rid;
end $f$;

-- La liste de candidats est contrôlée manuellement pour le premier pilote.
-- Pas de diffusion automatique tant que le catalogue de métiers n'est pas raccordé.
create function dalil_opportunities_pilot.approve(actor uuid,rid uuid,scopes text[]) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunities_pilot.requests%rowtype; s text; selected_scopes text[];
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform dalil_opportunities_pilot.require_admin(actor);
  select * into q from dalil_opportunities_pilot.requests where id=rid for update;
  if not found or q.status<>'pending_review' or q.withdrawn_at is not null then raise exception 'unavailable'; end if;
  select array(select distinct btrim(value) from unnest(coalesce(scopes,array[]::text[])) as candidate(value) where nullif(btrim(value),'') is not null order by btrim(value)) into selected_scopes;
  if cardinality(selected_scopes)>10 then raise exception 'too_many_invitations'; end if;
  foreach s in array selected_scopes loop
    perform 1 from dalil_opportunities_pilot.wallets w join public.entreprise e on e.id=w.scope_id join public.dalil_business_connect_pilots p on p.scope_id=w.scope_id
      where w.scope_id=s and w.enabled and w.opted_in and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended' and p.enabled
      for share of w,e,p;
    if not found then raise exception 'ineligible_invitation'; end if;
    insert into dalil_opportunities_pilot.invitations(request_id,scope_id) values(rid,s);
  end loop;
  update dalil_opportunities_pilot.requests set status='approved',approved_by=actor,approved_at=now(),
    expires_at=now()+case q.urgency when 'urgent' then interval '48 hours' when 'normal' then interval '168 hours' else interval '720 hours' end
    where id=rid;
  return 'approved';
end $f$;

-- Verrou demande -> droits -> portefeuille. Tout est dans une transaction :
-- déblocage, débit, écriture de journal et création du prospect sont indivisibles.
-- Aucun contact n'est retourné par la fonction : le carnet existant le présente.
create function dalil_opportunities_pilot.unlock(actor uuid,rid uuid,scope text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunities_pilot.requests%rowtype; w dalil_opportunities_pilot.wallets%rowtype;
        c dalil_opportunities_pilot.private_contacts%rowtype; generated_contact uuid;
        d dalil_opportunities_pilot.disclosures%rowtype;
begin
  perform dalil_opportunities_pilot.require_enabled();
  select * into q from dalil_opportunities_pilot.requests where id=rid for update;
  if not found or q.status<>'approved' or q.withdrawn_at is not null or q.expires_at is null or q.expires_at<=clock_timestamp() then raise exception 'unavailable'; end if;
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  select * into w from dalil_opportunities_pilot.wallets where scope_id=scope for update;
  if not found or not w.enabled or not w.opted_in then raise exception 'ineligible'; end if;
  if not exists(select 1 from dalil_opportunities_pilot.invitations i where i.request_id=rid and i.scope_id=scope) then raise exception 'ineligible'; end if;
  select * into d from dalil_opportunities_pilot.disclosures x where x.request_id=rid and x.scope_id=scope;
  if found then
    if d.refunded_at is not null then return 'refunded'; end if;
    return 'already_unlocked';
  end if;
  if (select count(*) from dalil_opportunities_pilot.disclosures x where x.request_id=rid)>=3 then raise exception 'full'; end if;
  if w.balance<1 then raise exception 'insufficient'; end if;
  select * into strict c from dalil_opportunities_pilot.private_contacts where request_id=rid;
  -- Création dédiée, pas de fusion destructrice avec les contacts saisis manuellement.
  insert into public.dalil_business_connect_contacts(scope_id,name,company,phone,email,kind,note)
    values(scope,c.name,c.company,c.phone,c.email,'prospect','') returning id into generated_contact;
  insert into dalil_opportunities_pilot.disclosures(request_id,scope_id,contact_id,unlocked_by) values(rid,scope,generated_contact,actor);
  update dalil_opportunities_pilot.wallets set balance=balance-1 where scope_id=scope;
  insert into dalil_opportunities_pilot.ledger(scope_id,request_id,kind,delta,actor) values(scope,rid,'unlock',-1,actor);
  return 'unlocked';
end $f$;

create function dalil_opportunities_pilot.report(actor uuid,rid uuid,scope text,reason_code text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform 1 from dalil_opportunities_pilot.requests where id=rid for update;
  if not found then raise exception 'unavailable'; end if;
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  if not exists(select 1 from dalil_opportunities_pilot.disclosures d where d.request_id=rid and d.scope_id=scope and d.refunded_at is null) then raise exception 'unavailable'; end if;
  insert into dalil_opportunities_pilot.reports(request_id,scope_id,reason,reported_by) values(rid,scope,reason_code,actor)
    on conflict(request_id,scope_id) where status='pending' do nothing;
  if not found then return 'already_reported'; end if;
  return 'reported';
end $f$;

create function dalil_opportunities_pilot.decide_report(actor uuid,report_id uuid,verified boolean,reason_code text,verification_note_input text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare r dalil_opportunities_pilot.reports%rowtype; d dalil_opportunities_pilot.disclosures%rowtype;
begin
  perform dalil_opportunities_pilot.require_admin(actor);
  select * into r from dalil_opportunities_pilot.reports where id=report_id;
  if not found then raise exception 'unavailable'; end if;
  -- Même ordre de verrouillage que unlock, puis relecture du signalement.
  perform 1 from dalil_opportunities_pilot.requests where id=r.request_id for update;
  select * into r from dalil_opportunities_pilot.reports where id=report_id for update;
  if r.status<>'pending' then return r.status; end if;
  if verified is distinct from true or reason_code is null or reason_code not in ('confirmed_fraud','invalid_contact','platform_error') then
    update dalil_opportunities_pilot.reports set status='rejected',decided_by=actor,decided_at=now(),decision_reason='not_verified' where id=report_id;
    return 'rejected';
  end if;
  if nullif(btrim(coalesce(verification_note_input,'')),'') is null or char_length(verification_note_input)>500 then raise exception 'verification_note_required'; end if;
  select * into strict d from dalil_opportunities_pilot.disclosures x where x.request_id=r.request_id and x.scope_id=r.scope_id for update;
  if d.refunded_at is not null then return 'refunded'; end if;
  perform 1 from dalil_opportunities_pilot.wallets where scope_id=r.scope_id for update;
  update dalil_opportunities_pilot.wallets set balance=balance+1 where scope_id=r.scope_id;
  update dalil_opportunities_pilot.disclosures set refunded_at=now() where request_id=r.request_id and scope_id=r.scope_id;
  insert into dalil_opportunities_pilot.ledger(scope_id,request_id,kind,delta,actor) values(r.scope_id,r.request_id,'refund',1,actor);
  -- Le slot reste consommé. Seul le contact généré par ce déblocage est retiré.
  delete from public.dalil_business_connect_contacts where id=d.contact_id and scope_id=d.scope_id;
  update dalil_opportunities_pilot.reports set status='refunded',decided_by=actor,decided_at=now(),decision_reason=reason_code,verification_note=btrim(verification_note_input) where id=report_id;
  return 'refunded';
end $f$;

create function dalil_opportunities_pilot.close_request(actor uuid,rid uuid,withdraw_consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_admin(actor);
  perform 1 from dalil_opportunities_pilot.requests where id=rid for update;
  if not found then raise exception 'unavailable'; end if;
  if withdraw_consent is true then
    update dalil_opportunities_pilot.requests set status='closed',withdrawn_at=coalesce(withdrawn_at,now()) where id=rid;
    delete from public.dalil_business_connect_contacts c using dalil_opportunities_pilot.disclosures d
      where d.request_id=rid and c.id=d.contact_id and c.scope_id=d.scope_id;
    -- Réduit les données conservées. Les copies déjà exportées ne peuvent être rappelées.
    delete from dalil_opportunities_pilot.private_contacts where request_id=rid;
    return 'withdrawn';
  end if;
  update dalil_opportunities_pilot.requests set status=case when status='pending_review' then 'rejected' else 'closed' end where id=rid and status in ('pending_review','approved');
  return 'closed';
end $f$;

-- Liste réservée au compte professionnel contrôlé. Pas de coordonnées,
-- de nom privé, d'identité du demandeur ni de données d'autres portefeuilles.
create function dalil_opportunities_pilot.list_opportunities(actor uuid,scope text)
returns table(request_id uuid,title text,description text,category text,governorate text,city text,urgency text,deadline date,budget_min numeric,budget_max numeric,expires_at timestamptz,slots_used bigint,unlock_status text)
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for share;
  if not found then raise exception 'ineligible'; end if;
  return query select q.id,q.title,q.description,q.category,q.governorate,q.city,q.urgency,q.deadline,q.budget_min,q.budget_max,q.expires_at,
    (select count(*) from dalil_opportunities_pilot.disclosures x where x.request_id=q.id),
    case when d.refunded_at is not null then 'refunded' when d.request_id is not null then 'unlocked' else 'locked' end
  from dalil_opportunities_pilot.invitations i
  join dalil_opportunities_pilot.requests q on q.id=i.request_id
  left join dalil_opportunities_pilot.disclosures d on d.request_id=q.id and d.scope_id=i.scope_id
  where i.scope_id=scope and q.status='approved' and q.withdrawn_at is null and q.expires_at>clock_timestamp()
  order by q.expires_at,q.id limit 100;
end $f$;

create function dalil_opportunities_pilot.credit_balance(actor uuid,scope text) returns integer
language plpgsql security invoker set search_path=pg_catalog as $f$
declare amount integer;
begin
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  select w.balance into amount from dalil_opportunities_pilot.wallets w where w.scope_id=scope;
  if not found then raise exception 'ineligible'; end if;
  return amount;
end $f$;

-- Suspension/retrait du consentement du professionnel : pas de recharge automatique.
-- Réactivation uniquement après nouvelle vérification et accord explicite.
create function dalil_opportunities_pilot.set_enrollment(actor uuid,scope text,enable_access boolean,professional_consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_admin(actor);
  if enable_access is true then
    perform dalil_opportunities_pilot.require_enabled();
    if professional_consent is distinct from true then raise exception 'consent_required'; end if;
    perform 1 from public.entreprise e join public.dalil_business_connect_pilots p on p.scope_id=e.id
      where e.id=scope and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended' and p.enabled
      and exists(select 1 from public.professional_profile_access a where a.entreprise_id=e.id) for share of e,p;
    if not found then raise exception 'ineligible'; end if;
  end if;
  update dalil_opportunities_pilot.wallets set enabled=enable_access is true,opted_in=professional_consent is true,
    verified_by=case when enable_access is true then actor else verified_by end,
    verified_at=case when enable_access is true then now() else verified_at end where scope_id=scope;
  if not found then raise exception 'ineligible'; end if;
  return 'updated';
end $f$;

-- In-app notifications are the existing invitation rows, not a second queue.
-- No telephone, e-mail, client name, private text or device subscription is exposed.
-- Reading an invitation never unlocks a prospect or changes the balance.
create function dalil_opportunities_pilot.list_notifications(actor uuid,scope text)
returns table(request_id uuid,category text,governorate text,city text,urgency text,invited_at timestamptz,read_at timestamptz,expires_at timestamptz)
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_enabled();
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for share;
  if not found then raise exception 'ineligible'; end if;
  return query select q.id,q.category,q.governorate,q.city,q.urgency,i.invited_at,i.read_at,q.expires_at
  from dalil_opportunities_pilot.invitations i
  join dalil_opportunities_pilot.requests q on q.id=i.request_id
  where i.scope_id=scope and q.status='approved' and q.withdrawn_at is null and q.expires_at>clock_timestamp()
  order by (i.read_at is not null),i.invited_at desc,q.id limit 100;
end $f$;

create function dalil_opportunities_pilot.mark_notification_read(actor uuid,rid uuid,scope text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform dalil_opportunities_pilot.require_enabled();
  -- Same ordering as unlock: lock the request before account/wallet and invitation.
  perform 1 from dalil_opportunities_pilot.requests q
    where q.id=rid and q.status='approved' and q.withdrawn_at is null and q.expires_at>clock_timestamp() for share;
  if not found then raise exception 'unavailable'; end if;
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for share;
  if not found then raise exception 'ineligible'; end if;
  update dalil_opportunities_pilot.invitations i set read_at=clock_timestamp()
    where i.request_id=rid and i.scope_id=scope and i.read_at is null;
  if found then return 'read'; end if;
  if exists(select 1 from dalil_opportunities_pilot.invitations i where i.request_id=rid and i.scope_id=scope) then return 'already_read'; end if;
  raise exception 'ineligible';
end $f$;

-- Aucune permission aux clients web. Le service_role de la recette a seul accès.
revoke all on all tables in schema dalil_opportunities_pilot from public,anon,authenticated;
revoke all on all functions in schema dalil_opportunities_pilot from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema dalil_opportunities_pilot to service_role;
grant execute on all functions in schema dalil_opportunities_pilot to service_role;

-- Record the actual time of an invitation, including after consent in the same transaction.
alter table dalil_opportunities_pilot.invitations alter column invited_at set default clock_timestamp();
-- Pilot scope is fixed; a later expansion requires a separate reviewed migration.
create table dalil_opportunities_pilot.release_scope (
 scope_id text primary key check(scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'),
 project_ref text not null check(project_ref='kmvjegbtroksjqaqliyv')
);
insert into dalil_opportunities_pilot.release_scope values('36f84b99-2c37-47d1-91ba-4c35cda8c1af','kmvjegbtroksjqaqliyv');
alter table dalil_opportunities_pilot.release_scope enable row level security;
alter table dalil_opportunities_pilot.wallets add constraint release_scope_only foreign key(scope_id) references dalil_opportunities_pilot.release_scope(scope_id);
revoke all on dalil_opportunities_pilot.release_scope from public,anon,authenticated,service_role;
grant select on dalil_opportunities_pilot.release_scope to service_role;
create function dalil_opportunities_pilot.is_self_request(rid uuid,scope text) returns boolean
language sql stable security invoker set search_path=pg_catalog as $f$
 select exists(
 select 1 from dalil_opportunities_pilot.private_contacts c join public.entreprise e on e.id=scope
 where c.request_id=rid and (
 (c.email<>'' and lower(btrim(c.email)) in (lower(btrim(coalesce(e.email,''))),lower(btrim(coalesce(e.email2,'')))))
 or exists(select 1 from unnest(array[e.telephone,e.telephone2,e.whatsapp]) v(phone) cross join lateral (select regexp_replace(coalesce(v.phone,''),'[^0-9]','','g') as n) p
 where (p.n ~ '^([0-9]{8}|216[0-9]{8}|00216[0-9]{8})$') and right(p.n,8) in(right(c.phone,8),right(c.whatsapp,8)))
 ))
$f$;

create table dalil_opportunities_pilot.push_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into dalil_opportunities_pilot.push_settings values(true,false);
create table dalil_opportunities_pilot.push_devices (
 id uuid primary key default gen_random_uuid(),
 scope_id text not null references dalil_opportunities_pilot.wallets(scope_id),
 user_id uuid not null,
 endpoint text unique,
 p256dh text,
 auth text,
 language text not null check(language in ('fr','ar','en','it','ru')),
 consent_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 check((revoked_at is null and endpoint is not null and p256dh is not null and auth is not null)
    or (revoked_at is not null and endpoint is null and p256dh is null and auth is null))
);
create table dalil_opportunities_pilot.push_queue (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 scope_id text not null,
 device_id uuid not null references dalil_opportunities_pilot.push_devices(id),
 state text not null default 'pending' check(state in ('pending','claimed','retry','sent','unknown','failed','skipped','gone')),
 attempts integer not null default 0 check(attempts between 0 and 3),
 next_at timestamptz not null default clock_timestamp(),
 claim_token uuid,
 claim_until timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,
 unique(request_id,device_id),
 foreign key(request_id,scope_id) references dalil_opportunities_pilot.invitations(request_id,scope_id),
 check((state='claimed')=(claim_token is not null and claim_until is not null))
);
create index opportunities_push_ready on dalil_opportunities_pilot.push_queue(next_at,id) where state in ('pending','retry');
alter table dalil_opportunities_pilot.push_settings enable row level security;
alter table dalil_opportunities_pilot.push_devices enable row level security;
alter table dalil_opportunities_pilot.push_queue enable row level security;

-- Only the public VAPID key is returned, never the existing private key.
create function dalil_opportunities_pilot.push_config(actor uuid,scope text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare k text;
begin
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 if not exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 or not exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled)
 or not exists(select 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in)
 then return jsonb_build_object('enabled',false); end if;
 select c.vapid_public_key into k from public.dalil_push_config c where c.id=1;
 if k is null or k !~ '^[A-Za-z0-9_-]{87}$' then return jsonb_build_object('enabled',false); end if;
 return jsonb_build_object('enabled',true,'publicKey',k);
end $f$;

-- Independent explicit consent for one real browser subscription.
-- The gateway must derive actor from Auth.getUser, not the client body.
create function dalil_opportunities_pilot.push_subscribe(actor uuid,scope text,endpoint_input text,key_input text,auth_input text,locale text,consent boolean) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare old dalil_opportunities_pilot.push_devices%rowtype;
begin
 perform dalil_opportunities_pilot.require_enabled();
 perform 1 from dalil_opportunities_pilot.push_settings where singleton and enabled for share;
 if not found then raise exception 'push_disabled'; end if;
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 perform 1 from dalil_opportunities_pilot.wallets w where w.scope_id=scope and w.enabled and w.opted_in for update;
 if not found then raise exception 'ineligible'; end if;
 if consent is distinct from true then raise exception 'consent_required'; end if;
 if endpoint_input is null or char_length(endpoint_input)>1599 or endpoint_input !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|webpush[.]push[.]apple[.]com|[a-zA-Z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]#]+$'
 or key_input is null or key_input !~ '^[A-Za-z0-9_-]{87}$' or auth_input is null or auth_input !~ '^[A-Za-z0-9_-]{22}$'
 or locale is null or locale not in ('fr','ar','en','it','ru') then raise exception 'invalid_device'; end if;
 -- Lock endpoint across scopes: never silently transfer a shared browser to another account.
 perform pg_advisory_xact_lock(hashtextextended(endpoint_input,20261204));
 select * into old from dalil_opportunities_pilot.push_devices where endpoint=endpoint_input for update;
 if found then
  if old.user_id<>actor or old.scope_id<>scope then raise exception 'device_conflict'; end if;
  if old.p256dh<>key_input or old.auth<>auth_input then
   -- Cancel pending deliveries tied to the previous consent/device keys.
   update dalil_opportunities_pilot.push_devices set endpoint=null,p256dh=null,auth=null,revoked_at=clock_timestamp() where id=old.id;
  else
   update dalil_opportunities_pilot.push_devices set language=locale where id=old.id;
   return 'already_subscribed';
  end if;
 end if;
 if (select count(*) from dalil_opportunities_pilot.push_devices where scope_id=scope and user_id=actor and revoked_at is null)>=5 then raise exception 'device_limit'; end if;
 insert into dalil_opportunities_pilot.push_devices(scope_id,user_id,endpoint,p256dh,auth,language)
 values(scope,actor,endpoint_input,key_input,auth_input,locale);
 return 'subscribed';
end $f$;

-- Revocation remains possible if the pilot is stopped or the account suspended.
-- Delete only opportunity consent/credentials, never a browser subscription or order/agenda registration.
create function dalil_opportunities_pilot.push_unsubscribe(actor uuid,scope text,endpoint_input text) returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 update dalil_opportunities_pilot.push_devices set revoked_at=clock_timestamp(),endpoint=null,p256dh=null,auth=null
 where user_id=actor and scope_id=scope and endpoint=endpoint_input and revoked_at is null;
 return 'unsubscribed';
end $f$;

create function dalil_opportunities_pilot.push_status(actor uuid,scope text,endpoint_input text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 perform dalil_opportunities_pilot.require_professional(actor,scope);
 return exists(select 1 from dalil_opportunities_pilot.push_devices d where d.scope_id=scope and d.user_id=actor and d.endpoint=endpoint_input and d.revoked_at is null);
end $f$;

-- Source of truth: the existing invitation, not another lead or notification feed.
-- No retroactive burst: only unread invitations created after explicit consent and within 24h.
create function dalil_opportunities_pilot.push_eligible(at_time timestamptz)
returns table(request_id uuid,scope_id text,device_id uuid)
language sql stable security invoker set search_path=pg_catalog as $f$
 select i.request_id,i.scope_id,d.id
 from dalil_opportunities_pilot.invitations i
 join dalil_opportunities_pilot.requests r on r.id=i.request_id
 join dalil_opportunities_pilot.wallets w on w.scope_id=i.scope_id
 join dalil_opportunities_pilot.push_devices d on d.scope_id=i.scope_id
 join public.professional_profile_access a on a.user_id=d.user_id and a.entreprise_id=d.scope_id
 join public.entreprise e on e.id=d.scope_id
 join public.dalil_business_connect_pilots b on b.scope_id=d.scope_id
 where exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 and exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled)
 and not dalil_opportunities_pilot.is_self_request(i.request_id,i.scope_id)
 and r.status='approved' and r.withdrawn_at is null and r.expires_at>at_time
 and i.read_at is null and i.invited_at>=d.consent_at and i.invited_at>at_time-interval '24 hours'
 and d.revoked_at is null and w.enabled and w.opted_in and b.enabled
 and e.approved is true and coalesce(e.cv_business_status,'')<>'suspended'
$f$;

create function dalil_opportunities_pilot.push_tick() returns integer
language plpgsql security invoker set search_path=pg_catalog as $f$
declare inserted integer; t timestamptz:=clock_timestamp();
begin
 -- Abandoned claims are ambiguous: don't send them twice.
 update dalil_opportunities_pilot.push_queue set state='unknown',claim_token=null,claim_until=null,resolved_at=t
 where state='claimed' and claim_until<=t;
 update dalil_opportunities_pilot.push_queue q set state='skipped',resolved_at=t
 where q.state in ('pending','retry') and not exists(select 1 from dalil_opportunities_pilot.push_eligible(t) e
 where (e.request_id,e.scope_id,e.device_id)=(q.request_id,q.scope_id,q.device_id));
 insert into dalil_opportunities_pilot.push_queue(request_id,scope_id,device_id)
 select e.request_id,e.scope_id,e.device_id from dalil_opportunities_pilot.push_eligible(t) e
 where not exists(select 1 from dalil_opportunities_pilot.push_queue q where q.request_id=e.request_id and q.device_id=e.device_id)
 order by e.request_id,e.device_id limit 50 on conflict(request_id,device_id) do nothing;
 get diagnostics inserted=row_count; return inserted;
end $f$;

create function dalil_opportunities_pilot.push_claim() returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare picked uuid; result jsonb; t timestamptz:=clock_timestamp();
begin
 select q.id into picked from dalil_opportunities_pilot.push_queue q
 join dalil_opportunities_pilot.push_eligible(t) e using(request_id,scope_id,device_id)
 where q.state in ('pending','retry') and q.attempts<3 and q.next_at<=t
 order by q.next_at,q.id limit 1 for update of q skip locked;
 if not found then return null; end if;
 update dalil_opportunities_pilot.push_queue q set state='claimed',attempts=q.attempts+1,claim_token=gen_random_uuid(),claim_until=t+interval '90 seconds'
 where q.id=picked returning jsonb_build_object('id',q.id,'claim',q.claim_token) into result;
 return result;
end $f$;

-- Immediately before transport, recheck consent, account, read state and expiry.
-- Only this server-only function returns device keys, never request contact information.
create function dalil_opportunities_pilot.push_prepare(delivery uuid,claim uuid) returns jsonb
language sql security invoker set search_path=pg_catalog as $f$
 select jsonb_build_object('id',q.id,'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth,'language',d.language)
 from dalil_opportunities_pilot.push_queue q join dalil_opportunities_pilot.push_eligible(clock_timestamp()) e using(request_id,scope_id,device_id)
 join dalil_opportunities_pilot.push_devices d on d.id=q.device_id
 where q.id=delivery and q.claim_token=claim and q.state='claimed' and q.claim_until>clock_timestamp()
$f$;

create function dalil_opportunities_pilot.push_ack(delivery uuid,claim uuid,outcome text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
declare q dalil_opportunities_pilot.push_queue%rowtype; next_state text; t timestamptz:=clock_timestamp();
begin
 if outcome is null or outcome not in ('sent','rate_limited','unknown','failed','gone','skipped') then raise exception 'invalid_outcome'; end if;
 select * into q from dalil_opportunities_pilot.push_queue x where x.id=delivery and x.claim_token=claim and x.state='claimed' and x.claim_until>t for update;
 if not found then return false; end if;
 next_state:=case when outcome='rate_limited' and q.attempts<3 then 'retry' when outcome='rate_limited' then 'failed' else outcome end;
 update dalil_opportunities_pilot.push_queue set state=next_state,claim_token=null,claim_until=null,
 next_at=t+make_interval(mins=>q.attempts),resolved_at=case when next_state='retry' then null else t end where id=delivery;
 if outcome='gone' then
  update dalil_opportunities_pilot.push_devices set revoked_at=t,endpoint=null,p256dh=null,auth=null where id=q.device_id and revoked_at is null;
 end if;
 return true;
end $f$;
revoke all on all tables in schema dalil_opportunities_pilot from public,anon,authenticated;
revoke all on all functions in schema dalil_opportunities_pilot from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema dalil_opportunities_pilot to service_role;
grant execute on all functions in schema dalil_opportunities_pilot to service_role;
create function public.dalil_opportunities_pilot_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $body$
declare answer jsonb;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 case p_action
 when 'balance' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.credit_balance((p_args->>0)::uuid,(p_args->>1)::text) as result) row_result;
 when 'list' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select request_id,title,description,category,governorate,city,urgency,deadline,budget_min,budget_max,expires_at,slots_used,unlock_status from dalil_opportunities_pilot.list_opportunities((p_args->>0)::uuid,(p_args->>1)::text)) row_result;
 when 'notifications' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select request_id,category,governorate,city,urgency,invited_at,read_at,expires_at from dalil_opportunities_pilot.list_notifications((p_args->>0)::uuid,(p_args->>1)::text)) row_result;
 when 'mark_notification_read' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.mark_notification_read((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 when 'push_config' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_config((p_args->>0)::uuid,(p_args->>1)::text) as result) row_result;
 when 'push_status' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_status((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text) as result) row_result;
 when 'push_subscribe' then
  if jsonb_array_length(p_args)<>7 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_subscribe((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text,(p_args->>3)::text,(p_args->>4)::text,(p_args->>5)::text,(p_args->>6)::boolean) as result) row_result;
 when 'push_unsubscribe' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_unsubscribe((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text) as result) row_result;
 when 'unlock' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.unlock((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 when 'report' then
  if jsonb_array_length(p_args)<>4 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.report((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text,(p_args->>3)::text) as result) row_result;
 when 'enroll' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.enroll((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::boolean) as result) row_result;
 when 'set_enrollment' then
  if jsonb_array_length(p_args)<>4 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.set_enrollment((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::boolean,(p_args->>3)::boolean) as result) row_result;
 when 'approve' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.approve((p_args->>0)::uuid,(p_args->>1)::uuid,array(select jsonb_array_elements_text(p_args->2))) as result) row_result;
 when 'submit' then
  if jsonb_array_length(p_args)<>18 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.submit((p_args->>0)::uuid,(p_args->>1)::text,(p_args->>2)::text,(p_args->>3)::text,(p_args->>4)::text,(p_args->>5)::text,(p_args->>6)::text,(p_args->>7)::text,(p_args->>8)::text,(p_args->>9)::date,(p_args->>10)::numeric,(p_args->>11)::numeric,(p_args->>12)::text,(p_args->>13)::text,(p_args->>14)::text,(p_args->>15)::text,(p_args->>16)::text,(p_args->>17)::boolean) as result) row_result;
 when 'decide_report' then
  if jsonb_array_length(p_args)<>5 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.decide_report((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::boolean,(p_args->>3)::text,(p_args->>4)::text) as result) row_result;
 when 'close_request' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.close_request((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::boolean) as result) row_result;
 else raise exception 'invalid_input';
 end case;
 return answer;
end $body$;
revoke all on function public.dalil_opportunities_pilot_dispatch(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_pilot_dispatch(text,jsonb) to service_role;

create function public.dalil_opportunities_worker_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $body$
declare answer jsonb;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' then raise exception 'invalid_input'; end if;
 case p_action
 when 'push_tick' then
  if jsonb_array_length(p_args)<>0 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_tick() as result) row_result;
 when 'push_claim' then
  if jsonb_array_length(p_args)<>0 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_claim() as result) row_result;
 when 'push_prepare' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_prepare((p_args->>0)::uuid,(p_args->>1)::uuid) as result) row_result;
 when 'push_ack' then
  if jsonb_array_length(p_args)<>3 then raise exception 'invalid_input'; end if;
  select coalesce(jsonb_agg(to_jsonb(row_result)),'[]'::jsonb) into answer from (select dalil_opportunities_pilot.push_ack((p_args->>0)::uuid,(p_args->>1)::uuid,(p_args->>2)::text) as result) row_result;
 else raise exception 'invalid_input';
 end case;
 return answer;
end $body$;
revoke all on function public.dalil_opportunities_worker_dispatch(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_worker_dispatch(text,jsonb) to service_role;

create function dalil_opportunities_pilot.reject_self_invitation() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if dalil_opportunities_pilot.is_self_request(new.request_id,new.scope_id) then raise exception 'self_contact'; end if;
 return new;
end $f$;
create trigger reject_self_invitation before insert on dalil_opportunities_pilot.invitations for each row execute function dalil_opportunities_pilot.reject_self_invitation();
create trigger reject_self_disclosure before insert on dalil_opportunities_pilot.disclosures for each row execute function dalil_opportunities_pilot.reject_self_invitation();
-- Both original release switches remain closed. Server-only read of their status.
create function public.dalil_opportunities_release_identity() returns text
language sql stable security invoker set search_path=pg_catalog as $f$
 select project_ref from dalil_opportunities_pilot.release_scope where scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af'
$f$;
create function public.dalil_opportunities_release_dispatch(p_action text,p_args jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $f$
declare actor uuid; scope text; s boolean; w boolean; result jsonb;
begin
 if p_args is null or jsonb_typeof(p_args)<>'array' or jsonb_array_length(p_args)<1 then raise exception 'invalid_input';end if;
 actor:=(p_args->>0)::uuid;
 if p_action='release_status' then
  if jsonb_array_length(p_args)<>2 then raise exception 'invalid_input';end if;
  scope:=p_args->>1;
  perform dalil_opportunities_pilot.require_professional(actor,scope);
  select enabled into s from dalil_opportunities_pilot.settings where singleton;
  select exists(select 1 from dalil_opportunities_pilot.wallets x where x.scope_id=scope and enabled and opted_in) into w;
  return jsonb_build_array(jsonb_build_object('result',jsonb_build_object('enabled',s,'enrolled',w)));
 elsif p_action='admin_snapshot' then
  if jsonb_array_length(p_args)<>1 then raise exception 'invalid_input';end if;
  perform dalil_opportunities_pilot.require_admin(actor);
  select enabled into s from dalil_opportunities_pilot.settings where singleton;
  return jsonb_build_array(jsonb_build_object('result',jsonb_build_object(
   'enabled',s,'scope_id','36f84b99-2c37-47d1-91ba-4c35cda8c1af',
   'enrolled',exists(select 1 from dalil_opportunities_pilot.wallets x where x.scope_id='36f84b99-2c37-47d1-91ba-4c35cda8c1af' and enabled and opted_in),
   'requests',coalesce((select jsonb_agg(to_jsonb(x)) from (select q.id,q.title,q.category,q.city,q.governorate,q.status,q.urgency,q.created_at,q.expires_at from dalil_opportunities_pilot.requests q order by q.created_at desc limit 100)x),'[]'::jsonb),
   'reports',coalesce((select jsonb_agg(to_jsonb(x)) from (select r.id,r.request_id,r.reason,r.status,r.reported_at from dalil_opportunities_pilot.reports r order by r.reported_at desc limit 100)x),'[]'::jsonb)
  )));
 end if;
 return public.dalil_opportunities_pilot_dispatch(p_action,p_args);
end $f$;
create table dalil_opportunities_pilot.release_worker_tokens(digest text primary key,expires_at timestamptz not null);
alter table dalil_opportunities_pilot.release_worker_tokens enable row level security;
create function public.dalil_opportunities_release_consume(p_token text) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then return false;end if;
 delete from dalil_opportunities_pilot.release_worker_tokens where digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') and expires_at>clock_timestamp();
 return found;
end $f$;
create function dalil_opportunities_pilot.release_issue_token() returns text
language plpgsql security invoker set search_path=pg_catalog as $f$
declare token text;
begin
 delete from dalil_opportunities_pilot.release_worker_tokens where expires_at<=clock_timestamp();
 if not exists(select 1 from dalil_opportunities_pilot.settings where singleton and enabled)
 or not exists(select 1 from dalil_opportunities_pilot.push_settings where singleton and enabled) then return null;end if;
 -- Existing invitation eligibility is the only source of new delivery rows.
 perform dalil_opportunities_pilot.push_tick();
 if not exists(select 1 from dalil_opportunities_pilot.push_queue q join dalil_opportunities_pilot.push_eligible(clock_timestamp()) e using(request_id,scope_id,device_id) where q.state in ('pending','retry') and q.next_at<=clock_timestamp() and q.attempts<3) then return null;end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into dalil_opportunities_pilot.release_worker_tokens values(encode(sha256(convert_to(token,'UTF8')),'hex'),clock_timestamp()+interval '60 seconds');
 return token;
end $f$;
revoke all on dalil_opportunities_pilot.release_worker_tokens from public,anon,authenticated,service_role;
grant select,insert,delete on dalil_opportunities_pilot.release_worker_tokens to service_role;
revoke all on function dalil_opportunities_pilot.is_self_request(uuid,text),dalil_opportunities_pilot.reject_self_invitation(),dalil_opportunities_pilot.release_issue_token() from public,anon,authenticated,service_role;
grant execute on function dalil_opportunities_pilot.is_self_request(uuid,text),dalil_opportunities_pilot.reject_self_invitation(),dalil_opportunities_pilot.release_issue_token() to service_role;
revoke all on function public.dalil_opportunities_release_identity(),public.dalil_opportunities_release_dispatch(text,jsonb),public.dalil_opportunities_release_consume(text) from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_release_identity(),public.dalil_opportunities_release_dispatch(text,jsonb),public.dalil_opportunities_release_consume(text) to service_role;
revoke insert,update,delete on dalil_opportunities_pilot.release_scope from service_role;
commit;
