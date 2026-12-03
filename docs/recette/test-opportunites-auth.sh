#!/usr/bin/env bash
# Real Auth server, completely disposable. Run only on the GitHub recipe runner
# AFTER the existing synthetic PostgreSQL fixtures have been installed.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${1:-}" == dalil-recipe-db ]] || { echo 'Isolated CI recipe required'; exit 1; }
cleanup() {
  docker rm -f dalil-recipe-auth >/dev/null 2>&1 || true
  docker network disconnect dalil-recipe-auth-net dalil-recipe-db >/dev/null 2>&1 || true
  docker network rm dalil-recipe-auth-net >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker exec dalil-recipe-db psql -X -U postgres -d dalil_opportunities_recipe -v ON_ERROR_STOP=1 -c "SELECT current_database();"
docker exec dalil-recipe-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE dalil_auth_recipe;"
docker exec dalil-recipe-db psql -X -U postgres -d dalil_auth_recipe -v ON_ERROR_STOP=1 -c "CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\" WITH SCHEMA extensions;"
# Standalone Auth uses unqualified relations (e.g. identities).
# Configure only this disposable database; keep the business fixture unchanged.
docker exec dalil-recipe-db psql -X -U postgres -d dalil_auth_recipe -v ON_ERROR_STOP=1 -c "ALTER ROLE postgres IN DATABASE dalil_auth_recipe SET search_path TO auth, public, extensions;"
docker network create dalil-recipe-auth-net >/dev/null
docker network connect dalil-recipe-auth-net dalil-recipe-db
# Version pinned from official Supabase self-hosted compose. Local JWT secret
# generated for this disposable test only. No Supabase project or real keys.
jwt_secret="$(openssl rand -hex 48)"
docker run -d --name dalil-recipe-auth --network dalil-recipe-auth-net -p 127.0.0.1:19999:9999 \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:19999 \
  -e GOTRUE_SITE_URL=http://127.0.0.1:19999 \
  -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
  -e 'GOTRUE_DB_DATABASE_URL=postgres://postgres:fixture_only@dalil-recipe-db:5432/dalil_auth_recipe?sslmode=disable' \
  -e GOTRUE_JWT_SECRET="$jwt_secret" -e GOTRUE_JWT_EXP=900 \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_RATE_LIMIT_EMAIL_SENT=100 \
  -e GOTRUE_RATE_LIMIT_ANONYMOUS_USERS=20 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=admin@example.invalid -e GOTRUE_LOG_LEVEL=warn \
  supabase/gotrue:v2.189.0 >/dev/null
unset jwt_secret
ready=false
for i in $(seq 1 50); do
  if curl --silent --fail --max-time 2 http://127.0.0.1:19999/health >/dev/null; then ready=true; break; fi
  if [[ "$(docker inspect -f '{{.State.Running}}' dalil-recipe-auth)" != true ]]; then break; fi
  sleep 2
done
if [[ "$ready" != true ]]; then
  echo 'Local Auth did not become ready'
  docker logs --tail 30 dalil-recipe-auth 2>&1 | sed -E 's#postgres://[^ ]+#postgres://[redacted]#g'
  exit 1
fi
# Check the actual Auth migration result and schema lookup before the API test.
docker exec dalil-recipe-db psql -X -U postgres -d dalil_auth_recipe -v ON_ERROR_STOP=1 -c "SHOW search_path; SELECT to_regclass('auth.identities') AS auth_identities, to_regclass('identities') AS visible_identities;"
if ! node --test docs/recette/test-opportunites-auth.mjs; then
  # Only fixed diagnostic fields from the disposable server; never print
  # credentials, tokens, full requests, response bodies, or SQL parameters.
  docker logs --tail 80 dalil-recipe-auth 2>&1 | node --input-type=module -e '
    let input="";
    for await(const part of process.stdin)input+=part;
    for(const line of input.split("\n")){
      try{
        const entry=JSON.parse(line);
        if(!["error","fatal","warn","panic"].includes(entry.level))continue;
        const clean=value=>String(value??"").replace(/postgres(?:ql)?:\/\/[^\s]+/g,"[db-url]").replace(/eyJ[A-Za-z0-9._-]+/g,"[jwt]").replace(/Bearer\s+\S+/gi,"[token]").replace(/password\s*[:=]\s*[^\s,]+/gi,"password=[redacted]").slice(0,800);
        console.log(JSON.stringify({level:entry.level,msg:clean(entry.msg),error:clean(entry.error),status:entry.status}));
      }catch{}
    }'
  exit 1
fi
