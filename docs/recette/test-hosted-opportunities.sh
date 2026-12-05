#!/usr/bin/env bash
# Execute generated hosted SQL against an empty, disposable local database named postgres.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${1:-}" == dalil-recipe-db ]] || exit 1
node docs/recette/prepare-hosted-opportunities.mjs recipe00000000000001 > /tmp/opportunities-hosted-recipe.sql
docker exec dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);"
# Reject any nonempty application database. Check rollback before creating fixtures.
docker exec dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE TABLE public.unrelated_guard_test(id integer);"
if docker exec -i dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 < /tmp/opportunities-hosted-recipe.sql >/tmp/opportunities-hosted-reject.log 2>&1; then echo 'ERROR: nonempty database accepted'; exit 1; fi
grep -q blank_hosted_recipe_required /tmp/opportunities-hosted-reject.log
docker exec dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -c "DROP TABLE public.unrelated_guard_test;"
docker exec -i dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 < /tmp/opportunities-hosted-recipe.sql
docker exec -i dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
do $test$
begin
 if (select enabled from dalil_opportunities_pilot.settings where singleton) or (select enabled from dalil_opportunities_pilot.push_settings where singleton) then raise exception 'hosted_enabled_by_default'; end if;
 if exists(select 1 from public.entreprise) or exists(select 1 from public.admins) or exists(select 1 from public.dalil_push_config) then raise exception 'hosted_seed_not_empty'; end if;
 if has_schema_privilege('authenticated','dalil_opportunities_pilot','USAGE') or has_table_privilege('authenticated','public.dalil_push_config','SELECT') or has_function_privilege('anon','public.dalil_opportunities_pilot_dispatch(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.dalil_opportunities_worker_dispatch(text,jsonb)','EXECUTE') then raise exception 'hosted_permissions_exposed'; end if;
end $test$;
set role service_role;
do $test$ begin
 if public.dalil_opportunities_recipe_identity()<>'recipe00000000000001' then raise exception 'wrong_recipe_identity'; end if;
end $test$;
SQL
if docker exec -i dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 < /tmp/opportunities-hosted-recipe.sql >/tmp/opportunities-hosted-reject.log 2>&1; then echo 'ERROR: reinstall accepted'; exit 1; fi
grep -q blank_hosted_recipe_required /tmp/opportunities-hosted-reject.log
echo 'PASS: hosted installation in blank PostgreSQL, empty disabled fixture, permission and nonempty/reinstall rejection'
