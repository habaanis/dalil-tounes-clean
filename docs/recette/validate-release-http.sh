#!/usr/bin/env bash
# Strictly disposable CI. No production environment, credentials, database or push provider.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF_NAME:-}" == recette/opportunites-validation-finale-20261205 ]] || exit 1
cleanup(){
  docker rm -f dalil-release-auth dalil-release-rest dalil-release-db >/dev/null 2>&1 || true
  docker network rm dalil-release-net >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create dalil-release-net >/dev/null
docker run -d --name dalil-release-db --network dalil-release-net -e POSTGRES_PASSWORD=fixture_only -e POSTGRES_DB=dalil_opportunities_release_recipe postgres:17 >/dev/null
for i in $(seq 1 45); do
  if docker exec dalil-release-db pg_isready -U postgres -d dalil_opportunities_release_recipe >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec dalil-release-db pg_isready -U postgres -d dalil_opportunities_release_recipe
docker exec dalil-release-db psql -X -U postgres -d dalil_opportunities_release_recipe -v ON_ERROR_STOP=1 -c "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE ROLE authenticator LOGIN PASSWORD 'fixture_only' NOINHERIT; GRANT anon, authenticated, service_role TO authenticator;"
docker exec dalil-release-db mkdir -p /recipe
docker cp docs/recette/. dalil-release-db:/recipe/
docker exec dalil-release-db psql -X -U postgres -d dalil_opportunities_release_recipe -v ON_ERROR_STOP=1 -f /recipe/test-opportunity-release.sql
docker exec dalil-release-db createdb -U postgres dalil_auth_recipe
docker exec dalil-release-db psql -X -U postgres -d dalil_auth_recipe -v ON_ERROR_STOP=1 -c 'CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions; ALTER ROLE postgres IN DATABASE dalil_auth_recipe SET search_path TO auth, public, extensions;'
export RECIPE_JWT_SECRET="$(openssl rand -hex 48)"
docker run -d --name dalil-release-auth --network dalil-release-net -p 127.0.0.1:19999:9999 \
 -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:19999 -e GOTRUE_SITE_URL=http://127.0.0.1:19999 \
 -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
 -e 'GOTRUE_DB_DATABASE_URL=postgres://postgres:fixture_only@dalil-release-db:5432/dalil_auth_recipe?sslmode=disable' \
 -e GOTRUE_JWT_SECRET="$RECIPE_JWT_SECRET" -e GOTRUE_JWT_EXP=900 -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
 -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
 -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_RATE_LIMIT_EMAIL_SENT=100 -e GOTRUE_SMTP_ADMIN_EMAIL=admin@example.invalid -e GOTRUE_LOG_LEVEL=warn supabase/gotrue:v2.189.0 >/dev/null
docker run -d --name dalil-release-rest --network dalil-release-net -p 127.0.0.1:13000:3000 \
 -e PGRST_DB_URI=postgres://authenticator:fixture_only@dalil-release-db:5432/dalil_opportunities_release_recipe \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$RECIPE_JWT_SECRET" \
 postgrest/postgrest:v14.12 >/dev/null
for endpoint in http://127.0.0.1:19999/health http://127.0.0.1:13000/; do
 ready=false
 for i in $(seq 1 45); do
   if curl -fsS --max-time 2 "$endpoint" >/dev/null 2>&1; then ready=true; break; fi
   sleep 1
 done
 [[ "$ready" == true ]] || { echo "Disposable service did not start: $endpoint"; exit 1; }
done
node --test docs/recette/validate-release-http.mjs
unset RECIPE_JWT_SECRET
