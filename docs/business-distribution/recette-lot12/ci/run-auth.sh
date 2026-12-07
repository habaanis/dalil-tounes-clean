#!/usr/bin/env bash
# Disposable PostgreSQL + real GoTrue + PostgREST fixture. Never hosted Supabase.
set -euo pipefail
market=${1:?market FR or TN}
case "$market" in UUID|TN) ;; *) exit 2;; esac
lower=${market,,}
root=$(cd "$(dirname "$0")/.." && pwd)
[[ "${PGHOST:-}" == 127.0.0.1 && "${PGUSER:-}" == postgres && "${PGDATABASE:-}" == "distribution_auth_test_$lower" ]]
[[ "${PGPORT:-}" =~ ^[0-9]+$ ]]
[[ "${DISTRIBUTION_DISPOSABLE:-}" == yes ]]
psql -X -v ON_ERROR_STOP=1 -Atc "select current_database()" | grep -Fx "distribution_auth_test_$lower"
# Check the fresh DB before any DDL. Each market runs in a separate disposable instance.
[[ $(psql -X -Atc "select count(*) from pg_namespace where nspname in ('auth','distribution_private')") == 0 ]]
secret=$(openssl rand -hex 32)
adminpw=$(openssl rand -hex 16)
restpw=$(openssl rand -hex 16)
name="distribution-auth-$lower-$$"
rest="distribution-rest-$lower-$$"
trap 'docker rm -f "$name" "$rest" >/dev/null 2>&1 || true' EXIT
psql -X -v ON_ERROR_STOP=1 -v authpw="$adminpw" -v restpw="$restpw" <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE supabase_auth_admin LOGIN NOINHERIT PASSWORD :'authpw';
CREATE ROLE distribution_authenticator LOGIN NOINHERIT PASSWORD :'restpw';
GRANT anon,authenticated TO distribution_authenticator;
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA public,extensions TO supabase_auth_admin;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
ALTER ROLE supabase_auth_admin SET search_path=auth,extensions,public;
SQL
docker run --rm -d --name "$name" --network host \
 -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:3210 \
 -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
 -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:$adminpw@127.0.0.1:$PGPORT/$PGDATABASE?sslmode=disable" \
 -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated \
 -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=600 \
 -e GOTRUE_JWT_SECRET="$secret" -e GOTRUE_JWT_ISSUER=http://127.0.0.1:9999 \
 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
 -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_DISABLE_SIGNUP=false \
 -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1 \
 supabase/gotrue:v2.189.0 >/dev/null
for i in $(seq 1 60); do curl -fsS --max-time 2 http://127.0.0.1:9999/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS --max-time 2 http://127.0.0.1:9999/health >/dev/null
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/fixture_$lower.sql"
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/schema_$lower.sql"
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/trade_$lower.sql"
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/deposit_$lower.sql"
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/agency_$lower.sql"
psql -X -v ON_ERROR_STOP=1 -f "$root/sql/outlets_$lower.sql"
docker run --rm -d --name "$rest" --network host \
 -e PGRST_DB_URI="postgres://distribution_authenticator:$restpw@127.0.0.1:$PGPORT/$PGDATABASE" \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_SERVER_HOST=127.0.0.1 -e PGRST_SERVER_PORT=3100 \
 -e PGRST_JWT_SECRET="$secret" postgrest/postgrest:v16.6 >/dev/null
for i in $(seq 1 40); do status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:3100/ || true); [[ "$status" =~ ^(200|401|403|404)$ ]] && break; sleep 1; done
[[ "$status" =~ ^(200|401|403|404)$ ]]
DISTRIBUTION_FIXTURE_JWT_SECRET="$secret" node "$root/tests/test-real-auth.mjs" "$market"
