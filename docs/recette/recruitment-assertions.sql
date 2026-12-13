-- Run after fixture and exact recruitment-scope-proposal.sql. All data synthetic.
\set ON_ERROR_STOP on
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL %',label; end if; raise notice 'PASS %',label; end $$;
create function public.test_denied(statement text,label text) returns void language plpgsql security invoker as $$
begin
 begin execute statement; exception when insufficient_privilege then raise notice 'PASS %',label; return; end;
 raise exception 'FAIL %: allowed',label;
end $$;
create function public.test_unique(statement text,label text) returns void language plpgsql security invoker as $$
begin
 begin execute statement; exception when unique_violation then raise notice 'PASS %',label; return; end;
 raise exception 'FAIL %: duplicate allowed',label;
end $$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_unique(text,text) to anon,authenticated,service_role;

select public.test_assert((select count(*)=0 from public.dalil_recruitment_access),'no seeded grants');
select public.test_assert((select recruitment_entreprise_id is null from public.suggestions_entreprises where id='00000000-0000-4000-8000-000000000021'),'legacy offer remains unscoped');
set role anon;
select public.test_denied('select public.dalil_recruitment_workspace(''business-a'')','anonymous RPC denied');
insert into public.suggestions_entreprises(id,source_page,secteur,titre_demande) values ('00000000-0000-4000-8000-000000000022','emploi','Demande publication offre emploi','Public');
select public.test_denied($q$insert into public.suggestions_entreprises(id,requester_user_id,source_page,secteur,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','business-a')$q$,'anonymous forged scope denied');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.email','owner@example.invalid',false);
select public.test_assert(public.dalil_recruitment_workspace('business-a')->>'eligible'='false','ownership alone is insufficient');
select public.test_denied($q$insert into public.dalil_recruitment_access(user_id,entreprise_id) values ('00000000-0000-4000-8000-000000000001','business-a')$q$,'self granting denied');
select public.test_denied($q$insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000011','Fake','owner@example.invalid','synthetic message','business-a')$q$,'ungranted scoped contact denied');
reset role;
set role service_role;
insert into public.dalil_recruitment_access(user_id,entreprise_id) values ('00000000-0000-4000-8000-000000000001','business-a'),('00000000-0000-4000-8000-000000000001','business-b'),('00000000-0000-4000-8000-000000000002','business-c');
insert into public.suggestions_entreprises(id,requester_user_id,source_page,secteur,titre_demande,statut,recruitment_entreprise_id,message) values
 ('00000000-0000-4000-8000-000000000024','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','Offre A','Nouveau','business-a','secret note'),
 ('00000000-0000-4000-8000-000000000025','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','Offre B','Nouveau','business-b','secret note');
select public.test_denied($q$insert into public.suggestions_entreprises(id,requester_user_id,source_page,secteur,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000026','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','business-c')$q$,'server foreign scope denied');
select public.test_denied($q$update public.suggestions_entreprises set recruitment_entreprise_id='business-b' where id='00000000-0000-4000-8000-000000000024'$q$,'offer scope immutable');
select public.test_denied($q$update public.suggestions_entreprises set recruitment_entreprise_id='business-a' where id='00000000-0000-4000-8000-000000000021'$q$,'legacy backfill forbidden');
reset role;
set role authenticated;
select public.test_assert(public.dalil_recruitment_workspace('business-a')->>'eligible'='true','explicit grant accepted');
select public.test_assert(public.dalil_recruitment_workspace('business-c')->>'eligible'='false','other owner scope denied');
select public.test_assert(jsonb_array_length(public.dalil_recruitment_workspace('business-a')->'offers')=1,'history excludes other business and legacy');
select public.test_assert(public.dalil_recruitment_workspace('business-a')->'offers'->0->>'title'='Offre A','correct offer returned');
select public.test_assert(not (public.dalil_recruitment_workspace('business-a')->'offers'->0 ? 'message'),'private note excluded');
select public.test_denied($q$insert into public.suggestions_entreprises(id,requester_user_id,source_page,secteur,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000027','00000000-0000-4000-8000-000000000001','emploi','Demande publication offre emploi','business-a')$q$,'browser scoped offer denied even with grant');
insert into public.emploi_talent_contacts(id,candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000011','Fake name','owner@example.invalid','synthetic message','business-a');
select public.test_assert((select company='Atelier A' from public.emploi_talent_contacts where id='00000000-0000-4000-8000-000000000031'),'server derives company name');
select public.test_unique($q$insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000011','Atelier B','owner@example.invalid','synthetic message','business-b')$q$,'existing duplicate rule preserved across scopes');
select public.test_denied($q$insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000013','Atelier A','owner@example.invalid','synthetic message','business-a')$q$,'self contact denied');
select public.test_denied($q$insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000014','Atelier A','owner@example.invalid','synthetic message','business-a')$q$,'unpublished talent denied');
select public.test_denied($q$insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000012','Atelier C','owner@example.invalid','synthetic message','business-c')$q$,'foreign contact scope denied');
insert into public.emploi_talent_contacts(candidate_id,company,email,message,recruitment_entreprise_id) values ('00000000-0000-4000-8000-000000000012','Atelier B','owner@example.invalid','synthetic message','business-b');
select public.test_assert(jsonb_array_length(public.dalil_recruitment_workspace('business-a')->'contacts')=1,'A contacts isolated');
select public.test_assert(jsonb_array_length(public.dalil_recruitment_workspace('business-b')->'contacts')=1,'B contacts isolated');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
select set_config('request.jwt.claim.email','talent@example.invalid',false);
select public.test_denied($q$update public.emploi_talent_contacts set status='accepted',recruitment_entreprise_id='business-b' where id='00000000-0000-4000-8000-000000000031'$q$,'candidate cannot change scope');
update public.emploi_talent_contacts set status='accepted' where id='00000000-0000-4000-8000-000000000031';
select public.test_assert((select status='accepted' from public.emploi_talent_contacts where id='00000000-0000-4000-8000-000000000031'),'candidate response preserved');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select public.test_assert(public.dalil_recruitment_workspace('business-a')->>'eligible'='false','second owner denied A');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.test_assert(public.dalil_recruitment_workspace('business-a')->'contacts'->0->>'status'='accepted','recruiter sees accepted status');
reset role;
delete from public.professional_profile_access where user_id='00000000-0000-4000-8000-000000000001' and entreprise_id='business-a';
select public.test_assert(not exists(select 1 from public.dalil_recruitment_access where user_id='00000000-0000-4000-8000-000000000001' and entreprise_id='business-a'),'owner revocation cascades');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.test_assert(public.dalil_recruitment_workspace('business-a')->>'eligible'='false','revoked workspace hidden');
select public.test_assert(public.dalil_recruitment_workspace('business-b')->>'eligible'='true','other own scope preserved');
reset role;
select 'RECRUITMENT SQL FIXTURE PASS' as result;
