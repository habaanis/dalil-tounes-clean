#!/usr/bin/env bash
# Disposable GitHub runner only; no hosted keys or project references.
set -euo pipefail
[[ "$PGHOST" == 127.0.0.1 && "$PGUSER" == postgres && "$PGDATABASE" == postgres && "$PGPORT" =~ ^[0-9]+$ ]]
mode=${1:?tn or eur}; fixture=${2:?fixture path}
[[ "$mode" == tn || "$mode" == eur ]]
export BILLING_FIXTURE_MODE="$mode"
export BILLING_FIXTURE_JWT_SECRET="$(openssl rand -hex 32)"
export PGDATABASE=billing_auth_test
trap 'docker rm -f billing-auth-fixture billing-rest-fixture >/dev/null 2>&1 || true' EXIT
psql -X -v ON_ERROR_STOP=1 -d postgres -c 'CREATE DATABASE billing_auth_test'
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$BEGIN IF current_database()<>'billing_auth_test' THEN RAISE EXCEPTION 'not an isolated recipe database'; END IF; END$$;
CREATE ROLE supabase_auth_admin LOGIN NOINHERIT PASSWORD 'auth-fixture-only';
CREATE ROLE billing_fixture_authenticator LOGIN NOINHERIT PASSWORD 'rest-fixture-only';
GRANT anon, authenticated, service_role TO billing_fixture_authenticator;
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA public, extensions TO supabase_auth_admin;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
ALTER ROLE supabase_auth_admin SET search_path=auth,extensions,public;
SQL
docker run --rm -d --name billing-auth-fixture --network host \
 -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:3210 \
 -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
 -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:auth-fixture-only@127.0.0.1:$PGPORT/billing_auth_test?sslmode=disable" \
 -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated \
 -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=600 \
 -e GOTRUE_JWT_SECRET="$BILLING_FIXTURE_JWT_SECRET" -e GOTRUE_JWT_ISSUER=http://127.0.0.1:9999 \
 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
 -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_DISABLE_SIGNUP=false \
 -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1 \
 supabase/gotrue:v2.189.0
for i in $(seq 1 60); do
 if curl -fsS --max-time 2 http://127.0.0.1:9999/health >/dev/null 2>&1; then break; fi; sleep 1
done
curl -fsS --max-time 2 http://127.0.0.1:9999/health >/dev/null
# Reuse business fixtures. Real Auth exclusively owns its users and sessions.
sed -E '/^CREATE ROLE /d; /^CREATE SCHEMA auth;/d; /^CREATE TABLE auth\./d; /^INSERT INTO auth\./d; /^INSERT INTO public\.(professional_profile_access|sample_profile_access) /d' "$fixture/00_fixture.sql" > "$RUNNER_TEMP/billing-auth-business-fixture.sql"
psql -X -v ON_ERROR_STOP=1 -f "$RUNNER_TEMP/billing-auth-business-fixture.sql" -f "$fixture/10_candidate.sql" -f "$fixture/30_share_candidate.sql" -f "$fixture/50_order_candidate.sql" -f "$fixture/70_invoice_plan_candidate.sql"
docker run --rm -d --name billing-rest-fixture --network host \
 -e PGRST_DB_URI="postgres://billing_fixture_authenticator:rest-fixture-only@127.0.0.1:$PGPORT/billing_auth_test" \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=3100 \
 -e PGRST_JWT_SECRET="$BILLING_FIXTURE_JWT_SECRET" postgrest/postgrest:v16.6
for i in $(seq 1 40); do
 status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:3100/ || true)"
 if [[ "$status" == 200 || "$status" == 401 || "$status" == 403 || "$status" == 404 ]]; then break; fi; sleep 1
done
[[ "$status" == 200 || "$status" == 401 || "$status" == 403 || "$status" == 404 ]]
node real-auth.test.mjs
node --test browser/supabase-draft-recipe-client.test.mjs browser/share-recipe-client.test.mjs
node browser/browser-auth.test.mjs
