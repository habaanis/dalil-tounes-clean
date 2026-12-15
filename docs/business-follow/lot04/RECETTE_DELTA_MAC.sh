#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# Test only the new readers and hosted guards in a disposable database, not the previously validated concurrency suite.
command -v docker >/dev/null || { echo 'Docker requis.' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Demarrer Docker.' >&2; exit 1; }
IMAGE=postgres:17.12
docker image inspect "$IMAGE" >/dev/null 2>&1 || { echo 'Image locale postgres:17.12 absente. Aucun telechargement.' >&2; exit 1; }
TMP=$(mktemp -d "${TMPDIR:-/tmp}/follow-lot04-readers.XXXXXXXX")
NAME="follow-lot04-readers-$(basename "$TMP" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker run -d --rm --pull never --network none --name "$NAME" -e POSTGRES_PASSWORD=fixture-only-ephemeral -e POSTGRES_DB=follow_fixture "$IMAGE" >/dev/null
ready(){ docker exec -e PGPASSWORD=fixture-only-ephemeral "$NAME" psql -X -h 127.0.0.1 -U postgres -d follow_fixture -c 'select 1' >/dev/null 2>&1; }
for i in $(seq 1 60); do ready && break; sleep 1; done
ready
psql_file(){ docker exec -i -e PGPASSWORD=fixture-only-ephemeral "$NAME" psql -X -h 127.0.0.1 -v ON_ERROR_STOP=1 -U postgres -d follow_fixture < "$1"; }
psql_file sql/fixture-roles.sql
for brand in dalil lienora; do
  psql_file "sql/$brand-candidat.sql"
  psql_file "sql-delta/$brand-readers-fixture.sql"
  psql_file "sql-delta/$brand-readers-candidat.sql"
  psql_file "sql-delta/$brand-readers-tests.sql"
  psql_file "sql-delta/$brand-hosted-fixture.sql"
  psql_file "sql-delta/$brand-hosted-gates-candidat.sql"
  psql_file "sql-delta/$brand-hosted-gates-tests.sql"
  psql_file "sql-delta/$brand-hosted-gates-rollback.sql"
  psql_file "sql-delta/$brand-readers-rollback.sql"
  echo "RECETTE_LECTEURS_${brand}=OK"
done
echo 'RECETTE_DELTA_HEBERGEMENT_DEUX_MARQUES=OK'
echo 'Aucune connexion de production, aucun port public, aucune image telechargee.'
