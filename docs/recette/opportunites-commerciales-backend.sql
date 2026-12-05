-- CANDIDAT DE RECETTE UNIQUEMENT — pas une migration, ne jamais appliquer en production.
-- Exécuter uniquement dans une base locale dédiée nommée dalil_opportunities_recipe.
-- Les fonctions sont privées, SECURITY INVOKER, accessibles au serveur seul.
-- L'identité actor provient du jeton vérifié côté serveur, jamais du corps de requête.
-- Le service_role actuel ne peut pas lire auth.users. La passerelle doit utiliser Auth
-- getUser(token), rejeter is_anonymous !== false et dériver actor exclusivement du user.id.
-- Aucun nouvel accès SQL à auth.users n'est demandé.
begin;
do $guard$
begin
  if current_database() <> 'dalil_opportunities_recipe' then
    raise exception 'isolated_recipe_database_required';
  end if;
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
  perform 1 from public.admins a where a.id=actor for share of a;
  if not found then raise exception 'forbidden'; end if;
end $f$;

create function dalil_opportunities_pilot.require_professional(actor uuid,scope text) returns void
language plpgsql security invoker set search_path=pg_catalog as $f$
begin
  perform 1 from public.professional_profile_access a
    join public.entreprise e on e.id=a.entreprise_id
    join public.dalil_business_connect_pilots p on p.scope_id=e.id
    where a.user_id=actor and a.entreprise_id=scope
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
commit;
