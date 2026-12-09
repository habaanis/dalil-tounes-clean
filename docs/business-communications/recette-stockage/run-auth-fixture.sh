#!/usr/bin/env bash
# Real Auth fixture; must be called only by the disposable GitHub runner.
set -euo pipefail
test "$PGHOST" = 127.0.0.1
test "$PGDATABASE" = communications_auth_test
test "$PGUSER" = postgres
export COMMUNICATIONS_FIXTURE_JWT_SECRET="$(openssl rand -hex 32)"
trap 'docker rm -f communications-auth-fixture communications-auth-rest-fixture >/dev/null 2>&1 || true' EXIT
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-stockage/40-auth-fixture.sql
docker run --rm -d --name communications-auth-fixture --network host \
  -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:3210 \
  -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
  -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:auth-fixture-only@127.0.0.1:$PGPORT/communications_auth_test?sslmode=disable" \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=600 \
  -e GOTRUE_JWT_SECRET="$COMMUNICATIONS_FIXTURE_JWT_SECRET" -e GOTRUE_JWT_ISSUER=http://127.0.0.1:9999 \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
  -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_DISABLE_SIGNUP=false \
  -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1 \
  supabase/gotrue:v2.189.0
for i in $(seq 1 60); do
  if curl -fsS --max-time 2 http://127.0.0.1:9999/health >/dev/null; then break; fi
  sleep 1
done
if ! curl -fsS http://127.0.0.1:9999/health >/dev/null; then docker logs --tail 35 communications-auth-fixture || true; exit 1; fi
# Reuse fixture business tables and policies. Auth tables and users come exclusively from GoTrue.
sed -E '/^create role (anon|authenticated|service_role) /d; /^create schema auth;/d; /^create table auth.users\(/d; /^insert into auth.users /d; s/^create function auth\.(uid|jwt)\(/create or replace function auth.\1(/' \
  docs/business-communications/recette-stockage/00-fixture.sql > "$RUNNER_TEMP/communications-auth-business-fixture.sql"
psql -X -v ON_ERROR_STOP=1 -f "$RUNNER_TEMP/communications-auth-business-fixture.sql"
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-stockage/10-schema-candidat.sql
# The fixture-only API bootstrap has the original database guard, replaced only on this new disposable DB.
sed "s/current_database()<>'communications_test'/current_database()<>'communications_auth_test'/" docs/business-communications/recette-stockage/30-fixture-api.sql > "$RUNNER_TEMP/communications-auth-api-fixture.sql"
psql -X -v ON_ERROR_STOP=1 -f "$RUNNER_TEMP/communications-auth-api-fixture.sql"
# Disposable Auth/REST fixture only: PostgREST must be able to SET ROLE from a verified server JWT.
# Do not inherit service privileges or grant them to anon/authenticated. Never run on a hosted DB.
psql -X -v ON_ERROR_STOP=1 -c "grant service_role to communications_fixture_authenticator with inherit false, set true"
test "$(psql -X -qAt -v ON_ERROR_STOP=1 -c "select pg_has_role('communications_fixture_authenticator','service_role','SET') and not pg_has_role('communications_fixture_authenticator','service_role','USAGE') and not pg_has_role('anon','service_role','MEMBER') and not pg_has_role('authenticated','service_role','MEMBER')")" = t

docker run --rm -d --name communications-auth-rest-fixture --network host \
  -e PGRST_DB_URI="postgres://communications_fixture_authenticator:rest-fixture-only@127.0.0.1:$PGPORT/communications_auth_test" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=3100 \
  -e PGRST_JWT_SECRET="$COMMUNICATIONS_FIXTURE_JWT_SECRET" postgrest/postgrest:v16.6
for i in $(seq 1 40); do
  status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:3100/ || true)"
  if [ "$status" = 200 ] || [ "$status" = 401 ] || [ "$status" = 403 ] || [ "$status" = 404 ]; then break; fi
  sleep 1
done
test "$status" = 200 || test "$status" = 401 || test "$status" = 403 || test "$status" = 404
psql -X -v ON_ERROR_STOP=1 -c "grant select on public.professional_profile_access,public.dalil_business_connect_pilots,public.dalil_communications_pilots to service_role"
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-liens/10-campaign-links.sql
# The disposable contact fixture has a minimal schema; mirror the existing Business Connect follow_up column.
psql -X -v ON_ERROR_STOP=1 -c "alter table public.dalil_business_connect_contacts add column follow_up date"
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-rappels/10-daily-reminders.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-rappels/20-device-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-rappels/30-device-optin.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-resultats/00-boutique-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-resultats/10-boutique-results.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-liens/20-publication-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-liens/30-publication-reader.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-autorisations/50-request-limits.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-autorisations/60-pilot-runtime.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-rappels/40-hosted-worker-rpc.sql
# Mirror only the observed columns needed for manual preparation, using fictitious records.
psql -X -v ON_ERROR_STOP=1 -c "alter table public.dalil_business_connect_contacts add column email text,add column phone text; alter table public.entreprise add column nom text"
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-autorisations/10-cycle-consentement.sql
psql -X -v ON_ERROR_STOP=1 -f docs/business-communications/recette-autorisations/70-manual-runtime.sql
node scripts/test-business-communications-auth.mjs
