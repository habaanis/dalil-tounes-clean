#!/usr/bin/env bash
# One local group; seven isolated databases. No hosted endpoint, CI or production mutation.
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
command -v docker >/dev/null
command -v node >/dev/null
command -v openssl >/dev/null
command -v curl >/dev/null
docker info >/dev/null
# A remote daemon is not an isolated local recipe.
endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}' "$(docker context show)")}
[[ "$endpoint" == unix://* ]] || { echo 'Docker distant refuse pour cette recette.' >&2; exit 2; }
[[ $(node -p 'Number(process.versions.node.split(".")[0])>=20') == true ]]
for image in postgres:17.6 supabase/gotrue:v2.189.0 postgrest/postgrest:v16.6; do
  docker image inspect "$image" >/dev/null 2>&1 || { echo "Image locale manquante: $image; aucun telechargement automatique." >&2; exit 2; }
done
unset PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD PGOPTIONS PGSERVICE PGSERVICEFILE PGSSLMODE
tmp=$(mktemp -d)
logs=$(mktemp -d "${HOME}/Downloads/Recette_Distribution_TN_Lot31.XXXXXXXX")
tag="tn31-$(openssl rand -hex 5)"
net="$tag-net"
pg="$tag-db"
auth="$tag-auth"
rest="$tag-rest"
cleanup_suite(){ docker rm -fv "$rest" "$auth" "$pg" >/dev/null 2>&1 || true; }
cleanup(){ cleanup_suite; docker network rm "$net" >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker network create "$net" >/dev/null
export DISTRIBUTION_PG_CONTAINER="$pg"
cat > "$tmp/psql" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
[[ "$PGDATABASE" == distribution_auth_test_tn && "$DISTRIBUTION_PG_CONTAINER" == tn31-*-db ]]
exec docker exec -i "$DISTRIBUTION_PG_CONTAINER" psql -U postgres -d distribution_auth_test_tn "$@"
SH
chmod 700 "$tmp/psql"
export PATH="$tmp:$PATH" PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=distribution_auth_test_tn DISTRIBUTION_DISPOSABLE=yes
wait_http(){
  local url="$1" code
  for ((i=0;i<90;i++)); do
    code=$(curl --noproxy '*' -s -o /dev/null -w '%{http_code}' --max-time 2 "$url" || true)
    if [[ "$url" == */health ]]; then [[ "$code" == 200 ]] && return 0; else [[ "$code" =~ ^(200|401|403)$ ]] && return 0; fi
    sleep 1
  done
  return 1
}
start_suite(){
  local pgpw authpw restpw
  # Bind both local ports before creating containers; no contact with other running recipes.
  node --input-type=module <<'JS'
import {createServer} from 'node:net';
for(const port of [9999,3100]){const s=createServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen({host:'127.0.0.1',port,exclusive:true},resolve);});await new Promise((resolve,reject)=>s.close(e=>e?reject(e):resolve()));}
JS
  pgpw=$(openssl rand -hex 24); authpw=$(openssl rand -hex 24); restpw=$(openssl rand -hex 24)
  export DISTRIBUTION_FIXTURE_JWT_SECRET
  DISTRIBUTION_FIXTURE_JWT_SECRET=$(openssl rand -hex 32)
  docker run --pull=never --rm -d --name "$pg" --network "$net" --network-alias db -e POSTGRES_PASSWORD="$pgpw" -e POSTGRES_DB="$PGDATABASE" postgres:17.6 >/dev/null
  for ((i=0;i<90;i++)); do docker exec "$pg" pg_isready -U postgres -d "$PGDATABASE" >/dev/null 2>&1 && break; sleep 1; done
  [[ $(psql -X -Atc "select current_database()") == distribution_auth_test_tn ]]
  [[ $(psql -X -Atc "select count(*) from pg_namespace where nspname in ('auth','distribution_private')") == 0 ]]
  psql -X -v ON_ERROR_STOP=1 -v authpw="$authpw" -v restpw="$restpw" <<'SQL'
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
  docker run --pull=never --rm -d --name "$auth" --network "$net" -p 127.0.0.1:9999:9999 \
    -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:3210 \
    -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:$authpw@db:5432/$PGDATABASE?sslmode=disable" \
    -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=600 \
    -e GOTRUE_JWT_SECRET="$DISTRIBUTION_FIXTURE_JWT_SECRET" -e GOTRUE_JWT_ISSUER=http://127.0.0.1:9999 \
    -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_DISABLE_SIGNUP=false \
    -e GOTRUE_EXTERNAL_PHONE_ENABLED=false -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1 supabase/gotrue:v2.189.0 >/dev/null
  wait_http http://127.0.0.1:9999/health
  psql -X -v ON_ERROR_STOP=1 < "$root/../recette-lot12/sql/fixture_tn.sql"
  psql -X -v ON_ERROR_STOP=1 -c "ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role; ALTER DEFAULT PRIVILEGES GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO anon,authenticated,service_role;"
  docker run --pull=never --rm -d --name "$rest" --network "$net" -p 127.0.0.1:3100:3100 \
    -e PGRST_DB_URI="postgres://distribution_authenticator:$restpw@db:5432/$PGDATABASE" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_SERVER_HOST=0.0.0.0 -e PGRST_SERVER_PORT=3100 \
    -e PGRST_JWT_SECRET="$DISTRIBUTION_FIXTURE_JWT_SECRET" postgrest/postgrest:v16.6 >/dev/null
  wait_http http://127.0.0.1:3100/
}
total=0
reused=0
specs=('test-bilateral-http.mjs:28' 'test-fulfillment-http.mjs:46' 'test-closed-reconciliation-http.mjs:30' 'test-emergency-close-http.mjs:12' 'test-agency-pilot-http.mjs:22' 'test-private-outlet-http.mjs:20' 'test-referral-pilot-http.mjs:21')
if [[ $# != 0 ]]; then
  [[ $# == 2 && -d "$2" ]] || { echo 'Usage: run-advanced-local.sh [--resume-agency|--resume-outlet previous-logs]' >&2; exit 2; }
  case "$1" in
    --resume-agency) skip=4; expected_reused=116 ;;
    --resume-outlet) skip=5; expected_reused=138 ;;
    *) echo 'Mode de reprise inconnu.' >&2; exit 2 ;;
  esac
  previous=$2
  markers=('BILATERAL HTTP TOTAL TN 28' 'FULFILLMENT HTTP TOTAL TN 46' 'CLOSED RECONCILIATION TOTAL TN 30' 'EMERGENCY CLOSE TOTAL TN 12' 'AGENCY PILOT TOTAL TN 22')
  for ((i=0;i<skip;i++)); do
    spec=${specs[$i]}; suite=${spec%:*}; expected=${spec##*:}
    logfile="$previous/$suite.log"
    if [[ ! -f "$logfile" && ! -L "$logfile" ]]; then logfile="$previous/$suite.reused.log"; fi
    [[ -f "$logfile" && ! -L "$logfile" ]] || { echo "Journal precedent manquant: $suite" >&2; exit 2; }
    observed=$(grep -c '^PASS ' "$logfile" || true)
    [[ "$observed" == "$expected" && $(tail -n 1 "$logfile") == "${markers[$i]}" ]] || { echo "Validation precedente incomplete: $suite" >&2; exit 2; }
    cp "$logfile" "$logs/$suite.reused.log"
    reused=$((reused+observed))
    echo "ACQUIS $suite : $observed/$expected (journal precedent verifie)"
  done
  [[ "$reused" == "$expected_reused" ]]
  specs=("${specs[@]:$skip}")
  total=$reused
fi
for spec in "${specs[@]}"; do
  suite=${spec%:*}; expected=${spec##*:}
  echo "RECETTE $suite"
  # A function in an OR-list disables Bash errexit inside it. Invoke directly.
  echo "Journal preparation: $logs/$suite.setup.log"
  start_suite > "$logs/$suite.setup.log" 2>&1
  if ! node "$root/$suite" 2>&1 | tee "$logs/$suite.log"; then echo "ECHEC $suite; bilan partiel: $logs"; exit 1; fi
  observed=$(grep -c '^PASS ' "$logs/$suite.log" || true)
  [[ "$observed" == "$expected" ]] || { echo "Nombre d'assertions inattendu: $observed / $expected"; exit 1; }
  total=$((total+observed))
  cleanup_suite
done
[[ "$total" == 179 ]]
printf 'RECETTE TN LOT31: %s/%s PASS (%s acquis, %s nouveaux)\nAucun deploiement ni modification hebergee.\n' "$total" "179" "$reused" "$((total-reused))" | tee "$logs/BILAN.txt"
echo "BILAN: $logs/BILAN.txt"
