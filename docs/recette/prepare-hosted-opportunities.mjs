// Build only, never connect to a database. Hosted recipe must be a NEW disposable project.
// The caller must independently verify its ref and empty schema before executing the output.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const forbidden=new Set(['kmvjegbtroksjqaqliyv','pfrihjrfiynbdtdhqzey','galrmxlvixiyiiijraml','mrphegsznbfpcdvnficl']);
const files=['opportunites-commerciales-backend.sql','opportunites-commerciales-push.sql','opportunites-commerciales-hosted-rpc.sql'];
function isolatedBody(source){
 const start=source.indexOf('\nbegin;');
 const end=source.lastIndexOf('\ncommit;');
 if(start<0||end<=start||source.slice(end+8).trim())throw Error('unexpected_transaction_wrapper');
 let body=source.slice(start+7,end);
 const guard=/^\s*do \$guard\$[\s\S]*?end \$guard\$;\s*/i;
 const match=body.match(guard);
 if(!match||!match[0].includes('dalil_opportunities_recipe')||!match[0].includes('isolated_recipe_database_required'))throw Error('missing_original_recipe_guard');
 return body.replace(guard,'');
}
export function buildHostedRecipeSql(ref,read=name=>readFileSync(new URL(name,import.meta.url),'utf8')){
 if(typeof ref!=='string'||!/^[a-z0-9]{20}$/.test(ref)||forbidden.has(ref))throw Error('protected_or_invalid_project');
 const body=files.map(name=>isolatedBody(read(name))).join('\n');
 return `-- GENERATED disposable hosted recipe. Intended project ref: ${ref}
-- Never execute on an existing application database. No real data, users or push keys seeded.
begin;
do $guard$
begin
 if current_database()<>'postgres'
 or to_regclass('auth.users') is null
 or to_regnamespace('dalil_opportunities_pilot') is not null
 or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','f','S'))
 or not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls)
 then raise exception 'blank_hosted_recipe_required'; end if;
 if exists(select 1 from auth.users) then raise exception 'blank_hosted_recipe_required'; end if;
end $guard$;
create table public.admins(id uuid primary key references auth.users(id) on delete restrict);
create table public.entreprise(id text primary key check(id ~ '^recipe-[a-z0-9-]{1,60}$'),approved boolean not null default false,cv_business_status text);
create table public.professional_profile_access(user_id uuid not null references auth.users(id) on delete restrict,entreprise_id text not null references public.entreprise(id) on delete restrict,primary key(user_id,entreprise_id));
create table public.dalil_business_connect_pilots(scope_id text primary key references public.entreprise(id) on delete restrict,enabled boolean not null default false,qr_enabled boolean not null default false);
create table public.dalil_business_connect_contacts(
 id uuid primary key default gen_random_uuid(),scope_id text not null references public.dalil_business_connect_pilots(scope_id),
 name text not null default '' check(char_length(name)<=150),company text not null default '',
 phone text not null default '',email text not null default '',kind text not null default 'client',
 note text not null default '',follow_up date,created_at timestamptz not null default now(),
 check(kind in ('client','prospect','partner','supplier')),check(btrim(name)<>'' or btrim(company)<>''),check(btrim(phone)<>'' or btrim(email)<>'')
);
create table public.dalil_push_config(id smallint primary key check(id=1),vapid_public_key text not null check(vapid_public_key ~ '^[A-Za-z0-9_-]{87}$'),vapid_private_key text not null check(vapid_private_key ~ '^[A-Za-z0-9_-]{43}$'));
alter table public.admins enable row level security;
alter table public.entreprise enable row level security;
alter table public.professional_profile_access enable row level security;
alter table public.dalil_business_connect_pilots enable row level security;
alter table public.dalil_business_connect_contacts enable row level security;
alter table public.dalil_push_config enable row level security;
revoke all on public.admins,public.entreprise,public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_business_connect_contacts,public.dalil_push_config from public,anon,authenticated,service_role;
grant usage on schema public to service_role;
grant select,insert,update,delete on public.admins,public.entreprise,public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_business_connect_contacts,public.dalil_push_config to service_role;
-- No direct browser access to the fixture tables. The server verifies identities.
${body}
create table dalil_opportunities_pilot.hosted_identity(singleton boolean primary key default true check(singleton),project_ref text not null check(project_ref='${ref}'),created_at timestamptz not null default clock_timestamp());
insert into dalil_opportunities_pilot.hosted_identity(singleton,project_ref) values(true,'${ref}');
alter table dalil_opportunities_pilot.hosted_identity enable row level security;
revoke all on dalil_opportunities_pilot.hosted_identity from public,anon,authenticated,service_role;
grant select on dalil_opportunities_pilot.hosted_identity to service_role;
create function public.dalil_opportunities_recipe_identity() returns text
language sql stable security invoker set search_path=pg_catalog as $f$
 select project_ref from dalil_opportunities_pilot.hosted_identity where singleton
$f$;
revoke all on function public.dalil_opportunities_recipe_identity() from public,anon,authenticated,service_role;
grant execute on function public.dalil_opportunities_recipe_identity() to service_role;
commit;
`;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==3)throw Error('usage: node prepare-hosted-opportunities.mjs <new-project-ref>');
 process.stdout.write(buildHostedRecipeSql(process.argv[2]));
}
