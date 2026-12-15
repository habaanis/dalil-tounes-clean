-- CANDIDAT DE REVUE UNIQUEMENT. Ne pas appliquer en production.
-- La table pilot_scopes est vide par defaut. Pas d'activation, de transport ou de migration des consentements existants.
begin;
create schema dalil_follow_internal;
revoke all on schema dalil_follow_internal from public, anon, authenticated;
grant usage on schema dalil_follow_internal to service_role;
create table dalil_follow_internal.pilot_scopes (
 scope_id text primary key, email_enabled boolean not null default false
);
create table dalil_follow_internal.challenges (
 id uuid primary key, scope_id text not null references dalil_follow_internal.pilot_scopes(scope_id),
 channel text not null check(channel in ('email','push','whatsapp','sms')),
 destination_key text not null check(destination_key ~ '^[0-9a-f]{64}$'),
 code_digest text not null check(code_digest ~ '^[0-9a-f]{64}$'),
 withdraw_digest text not null unique check(withdraw_digest ~ '^[0-9a-f]{64}$'),
 envelope jsonb not null check(jsonb_typeof(envelope)='object' and octet_length(envelope::text)<=8192),
 notice text not null check(notice='business-follow-v1'), locale text not null check(locale in ('fr','ar','en')),
 created_at timestamptz not null, expires_at timestamptz not null,
 attempts integer not null default 0 check(attempts between 0 and 5),
 state text not null default 'pending' check(state in ('pending','invalidated','used','exhausted','expired')),
 check(expires_at=created_at+interval '15 minutes')
);
create unique index follow_one_pending on dalil_follow_internal.challenges(scope_id,channel,destination_key) where state='pending';
create index follow_challenges_scope_rate on dalil_follow_internal.challenges(scope_id,created_at);
create index follow_challenges_destination_rate on dalil_follow_internal.challenges(scope_id,channel,destination_key,created_at);
create table dalil_follow_internal.followers (
 scope_id text not null references dalil_follow_internal.pilot_scopes(scope_id),
 channel text not null check(channel in ('email','push','whatsapp','sms')),
 destination_key text not null check(destination_key ~ '^[0-9a-f]{64}$'),
 envelope jsonb not null check(jsonb_typeof(envelope)='object' and octet_length(envelope::text)<=8192),
 state text not null check(state in ('allowed','revoked')),
 explicit boolean not null check(explicit), notice text not null check(notice='business-follow-v1'),
 proof_id uuid not null unique references dalil_follow_internal.challenges(id),
 confirmed_at timestamptz not null, expires_at timestamptz not null,
 updated_at timestamptz not null, check(expires_at>confirmed_at),
 primary key(scope_id,channel,destination_key)
);
create table dalil_follow_internal.withdrawals (
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 scope_id text not null, channel text not null, destination_key text not null,
 created_at timestamptz not null, used_at timestamptz,
 foreign key(scope_id,channel,destination_key) references dalil_follow_internal.followers(scope_id,channel,destination_key)
);
create table dalil_follow_internal.consent_events (
 id uuid primary key default gen_random_uuid(), scope_id text not null,
 channel text not null, destination_key text not null, event text not null check(event in ('allowed','revoked')),
 notice text not null check(notice='business-follow-v1'), occurred_at timestamptz not null,
 proof_id uuid not null references dalil_follow_internal.challenges(id),
 foreign key(scope_id,channel,destination_key) references dalil_follow_internal.followers(scope_id,channel,destination_key)
);
create index follow_events_destination on dalil_follow_internal.consent_events(scope_id,channel,destination_key,occurred_at);
-- Defence in depth, including on private tables. No policies for anon/authenticated.
alter table dalil_follow_internal.pilot_scopes enable row level security;
alter table dalil_follow_internal.challenges enable row level security;
alter table dalil_follow_internal.followers enable row level security;
alter table dalil_follow_internal.withdrawals enable row level security;
alter table dalil_follow_internal.consent_events enable row level security;
revoke all on all tables in schema dalil_follow_internal from public,anon,authenticated,service_role;
grant select on dalil_follow_internal.pilot_scopes to service_role;
grant select,insert,update on dalil_follow_internal.challenges,dalil_follow_internal.followers,dalil_follow_internal.withdrawals to service_role;
grant select,insert on dalil_follow_internal.consent_events to service_role;
-- Every write uses the same destination lock. Start locks the scope first for a truly atomic shared cap.
create function public.dalil_follow_start(p_scope text,p_channel text,p_key text,p_id uuid,p_digest text,p_envelope jsonb,p_notice text,p_locale text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare t timestamptz;
begin
 if p_scope is null or p_channel is distinct from 'email' or p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_withdraw is null or p_withdraw !~ '^[0-9a-f]{64}$' or p_envelope is null or jsonb_typeof(p_envelope) is distinct from 'object' or octet_length(p_envelope::text)>8192 or p_notice is distinct from 'business-follow-v1' or p_locale is null or p_locale not in ('fr','ar','en') then return jsonb_build_object('status','unavailable'); end if;
 if not exists(select 1 from dalil_follow_internal.pilot_scopes where scope_id=p_scope and email_enabled) then return jsonb_build_object('status','unavailable'); end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-follow-scope:'||p_scope::text,0));
 perform pg_advisory_xact_lock(hashtextextended('dalil-follow-dest:'||p_scope::text||':'||p_channel||':'||p_key,0));
 t:=clock_timestamp();
 if not exists(select 1 from dalil_follow_internal.pilot_scopes where scope_id=p_scope and email_enabled) then return jsonb_build_object('status','unavailable'); end if;
 if (select count(*) from dalil_follow_internal.challenges where scope_id=p_scope and created_at>t-interval '24 hours')>=100 or
 (select count(*) from dalil_follow_internal.challenges where scope_id=p_scope and channel=p_channel and destination_key=p_key and created_at>t-interval '24 hours')>=3 then return jsonb_build_object('status','unavailable'); end if;
 if exists(select 1 from dalil_follow_internal.challenges where id=p_id or withdraw_digest=p_withdraw) then return jsonb_build_object('status','unavailable'); end if;
 update dalil_follow_internal.challenges set state='invalidated' where scope_id=p_scope and channel=p_channel and destination_key=p_key and state='pending';
 insert into dalil_follow_internal.challenges(id,scope_id,channel,destination_key,code_digest,withdraw_digest,envelope,notice,locale,created_at,expires_at) values(p_id,p_scope,p_channel,p_key,p_digest,p_withdraw,p_envelope,p_notice,p_locale,t,t+interval '15 minutes');
 return jsonb_build_object('status','pending');
end $$;
create function public.dalil_follow_cancel(p_scope text,p_channel text,p_key text,p_id uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if p_scope is null or p_channel is distinct from 'email' or p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_id is null then return jsonb_build_object('status','unconfirmed'); end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-follow-dest:'||p_scope::text||':'||p_channel||':'||p_key,0));
 update dalil_follow_internal.challenges set state='invalidated' where id=p_id and scope_id=p_scope and channel=p_channel and destination_key=p_key and state='pending';
 return jsonb_build_object('status','cancelled');
end $$;
create function public.dalil_follow_confirm(p_scope text,p_channel text,p_key text,p_id uuid,p_digest text,p_withdraw text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare c dalil_follow_internal.challenges%rowtype; t timestamptz;
begin
 if p_scope is null or p_channel is distinct from 'email' or p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_withdraw is null or p_withdraw !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status','unconfirmed'); end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-follow-dest:'||p_scope::text||':'||p_channel||':'||p_key,0));
 t:=clock_timestamp();
 if not exists(select 1 from dalil_follow_internal.pilot_scopes where scope_id=p_scope and email_enabled) then return jsonb_build_object('status','unconfirmed'); end if;
 select * into c from dalil_follow_internal.challenges where id=p_id and scope_id=p_scope and channel=p_channel and destination_key=p_key for update;
 if not found or c.state<>'pending' or c.attempts>=5 or c.withdraw_digest<>p_withdraw then return jsonb_build_object('status','unconfirmed'); end if;
 if c.expires_at<=t then update dalil_follow_internal.challenges set state='expired' where id=p_id; return jsonb_build_object('status','unconfirmed'); end if;
 if c.code_digest<>p_digest then
  update dalil_follow_internal.challenges set attempts=attempts+1,state=case when attempts+1>=5 then 'exhausted' else 'pending' end where id=p_id;
  return jsonb_build_object('status','unconfirmed');
 end if;
 update dalil_follow_internal.challenges set attempts=attempts+1,state='used' where id=p_id;
 insert into dalil_follow_internal.followers(scope_id,channel,destination_key,envelope,state,explicit,notice,proof_id,confirmed_at,expires_at,updated_at)
 values(p_scope,p_channel,p_key,c.envelope,'allowed',true,c.notice,c.id,t,t+interval '180 days',t)
 on conflict(scope_id,channel,destination_key) do update set envelope=excluded.envelope,state='allowed',explicit=true,notice=excluded.notice,proof_id=excluded.proof_id,confirmed_at=excluded.confirmed_at,expires_at=excluded.expires_at,updated_at=excluded.updated_at;
 insert into dalil_follow_internal.withdrawals(digest,scope_id,channel,destination_key,created_at) values(p_withdraw,p_scope,p_channel,p_key,t);
 insert into dalil_follow_internal.consent_events(scope_id,channel,destination_key,event,notice,occurred_at,proof_id) values(p_scope,p_channel,p_key,'allowed',c.notice,t,c.id);
 return jsonb_build_object('status','allowed');
end $$;
create function public.dalil_follow_withdraw(p_digest text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare q dalil_follow_internal.challenges%rowtype; f dalil_follow_internal.followers%rowtype; t timestamptz;
begin
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status','unconfirmed'); end if;
 -- The emailed token works even before confirmation, and on retry after a lost response.
 select * into q from dalil_follow_internal.challenges where withdraw_digest=p_digest;
 if not found then return jsonb_build_object('status','unconfirmed'); end if;
 perform pg_advisory_xact_lock(hashtextextended('dalil-follow-dest:'||q.scope_id::text||':'||q.channel||':'||q.destination_key,0));
 t:=clock_timestamp();
 update dalil_follow_internal.withdrawals set used_at=coalesce(used_at,t) where digest=p_digest;
 -- A legitimate old token still withdraws the same destination/channel after a renewed consent.
 -- Never touch any other establishment, channel or historical contact.
 update dalil_follow_internal.challenges set state='invalidated' where scope_id=q.scope_id and channel=q.channel and destination_key=q.destination_key and state='pending';
 update dalil_follow_internal.followers set state='revoked',updated_at=t where scope_id=q.scope_id and channel=q.channel and destination_key=q.destination_key and state='allowed' returning * into f;
 if found then insert into dalil_follow_internal.consent_events(scope_id,channel,destination_key,event,notice,occurred_at,proof_id) values(f.scope_id,f.channel,f.destination_key,'revoked',f.notice,t,f.proof_id); end if;
 return jsonb_build_object('status','revoked');
end $$;
-- Read-only counts. The server must authenticate the real owner/entitlement before calling this RPC.
create function public.dalil_follow_summary(p_scope text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare t timestamptz:=clock_timestamp(); out_rows jsonb;
begin
 if p_scope is null or not exists(select 1 from dalil_follow_internal.pilot_scopes where scope_id=p_scope) then return jsonb_build_object('status','unavailable'); end if;
 select jsonb_agg(jsonb_build_object('channel',c.channel,'active',
 (select count(*) from dalil_follow_internal.followers f where f.scope_id=p_scope and f.channel=c.channel and f.state='allowed' and f.expires_at>t),'revoked',
 (select count(*) from dalil_follow_internal.followers f where f.scope_id=p_scope and f.channel=c.channel and f.state='revoked'),'expired',
 (select count(*) from dalil_follow_internal.followers f where f.scope_id=p_scope and f.channel=c.channel and f.state='allowed' and f.expires_at<=t),'pending',
 (select count(*) from dalil_follow_internal.challenges q where q.scope_id=p_scope and q.channel=c.channel and q.state='pending' and q.expires_at>t))) into out_rows
 from (values ('push'),('email'),('whatsapp'),('sms')) c(channel);
 return jsonb_build_object('status','available','channels',out_rows);
end $$;
revoke all on function public.dalil_follow_start(text,text,text,uuid,text,jsonb,text,text,text),public.dalil_follow_cancel(text,text,text,uuid),public.dalil_follow_confirm(text,text,text,uuid,text,text),public.dalil_follow_withdraw(text),public.dalil_follow_summary(text) from public,anon,authenticated,service_role;
grant execute on function public.dalil_follow_start(text,text,text,uuid,text,jsonb,text,text,text),public.dalil_follow_cancel(text,text,text,uuid),public.dalil_follow_confirm(text,text,text,uuid,text,text),public.dalil_follow_withdraw(text),public.dalil_follow_summary(text) to service_role;
commit;
