#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
case "$#:${1:-}" in
  0:) MODE=all ;;
  1:--sql-only) MODE=sql ;;
  *) echo 'Usage: bash RECETTE_MAC.sh [--sql-only]' >&2; exit 2 ;;
esac
# Do not read .env, GitHub credentials, Supabase settings or a database URL.
command -v docker >/dev/null || { echo 'Docker requis pour PostgreSQL.' >&2; exit 1; }
[ "$(docker info --format '{{.ServerVersion}}' 2>/dev/null)" != '' ] || { echo 'Docker doit etre demarre.' >&2; exit 1; }
if [ "$MODE" = sql ]; then
  echo "RECETTE_MODE=SQL_ONLY (Node 105/105 acquis; code et tests Node inchanges)"
elif command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ]; then
  node --test tests/*.test.mjs
else
  NODE_IMAGE=$(docker image ls --format '{{.Repository}}:{{.Tag}}' | awk '/^node:22($|[.-])/{print;exit}')
  [ -n "$NODE_IMAGE" ] || { echo 'Node 22 local ou image Docker Node 22 requise. Aucun telechargement automatique.' >&2; exit 1; }
  docker run --rm --pull never --network none --mount "type=bind,src=$PWD,dst=/work,readonly" -w /work "$NODE_IMAGE" sh -ec 'test "$(node -p "process.versions.node.split(\".\")[0]")" = 22; node --test tests/*.test.mjs'
fi
IMAGE=postgres:17.12
# No automatic image pull, no network connectivity, no public port.
docker image inspect "$IMAGE" >/dev/null 2>&1 || { echo "Image locale $IMAGE absente. Aucun telechargement automatique." >&2; exit 1; }
TMP=$(mktemp -d "${TMPDIR:-/tmp}/follow-lot02-rev2.XXXXXXXX")
NAME="follow-lot02-rev2-$(basename "$TMP" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9-')"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker run -d --rm --pull never --network none --name "$NAME" -e POSTGRES_PASSWORD=fixture-only-ephemeral -e POSTGRES_DB=follow_fixture "$IMAGE" >/dev/null
for i in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres -d follow_fixture >/dev/null 2>&1 && break; sleep 1; done
docker exec "$NAME" pg_isready -U postgres -d follow_fixture >/dev/null
psql_file(){ docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d follow_fixture < "$1"; }
query(){ docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -qAt -U postgres -d follow_fixture -c "$1"; }
psql_file sql/fixture-roles.sql
for brand in dalil lienora; do
  printf '\n=== %s : SQL, droits et transactions (lot 02 rev2) ===\n' "$brand"
  psql_file "sql/$brand-candidat.sql"
  psql_file "sql/$brand-tests.sql"
  SCOPE=00000000-0000-4000-8000-000000000003
  KEY=$(printf '%064d' 7); GOOD=$(printf '%064d' 8); BAD=$(printf '%064d' 9)
  ID=00000000-0000-4000-8000-000000000017; WT=$(printf '%064d' 1017)
  status=$(query "set role service_role; select public.${brand}_follow_start('$SCOPE','email','$KEY','$ID','$GOOD','{\"v\":1}'::jsonb,'business-follow-v1','fr','$WT')->>'status';")
  [ "$status" = pending ]
  pids=()
  for i in $(seq 1 8); do
    query "set role service_role; select public.${brand}_follow_confirm('$SCOPE','email','$KEY','$ID','$BAD','$WT')->>'status';" > "$TMP/${brand}_attempt_$i" & pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  [ "$(query "select attempts||':'||state from ${brand}_follow_internal.challenges where id='$ID';")" = '5:exhausted' ]
  [ "$(query "set role service_role; select public.${brand}_follow_confirm('$SCOPE','email','$KEY','$ID','$GOOD','$WT')->>'status';")" = unconfirmed ]
  echo "PASS $brand: 8 simultaneous wrong codes, only 5 counted; correct sixth denied"
  KEY=$(printf '%064d' 6); ID=00000000-0000-4000-8000-000000000018; WT=$(printf '%064d' 1018)
  [ "$(query "set role service_role; select public.${brand}_follow_start('$SCOPE','email','$KEY','$ID','$GOOD','{\"v\":1}'::jsonb,'business-follow-v1','fr','$WT')->>'status';")" = pending ]
  pids=()
  for i in $(seq 1 4); do
    query "set role service_role; select public.${brand}_follow_confirm('$SCOPE','email','$KEY','$ID','$GOOD','$WT')->>'status';" > "$TMP/${brand}_confirm_$i" & pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  [ "$(grep -hxc allowed "$TMP/${brand}_confirm_"* | awk '{s+=$1}END{print s}')" = 1 ]
  [ "$(query "select count(*) from ${brand}_follow_internal.consent_events where proof_id='$ID' and event='allowed';")" = 1 ]
  echo "PASS $brand: 4 simultaneous valid confirmations, one proof"
  KEY=$(printf '%064d' 5); pids=()
  for i in $(seq 1 5); do
    ID=$(printf '00000000-0000-4000-8000-%012d' "$((40+i))"); WT=$(printf '%064d' "$((1040+i))")
    query "set role service_role; select public.${brand}_follow_start('$SCOPE','email','$KEY','$ID','$GOOD','{\"v\":1}'::jsonb,'business-follow-v1','fr','$WT')->>'status';" > "$TMP/${brand}_start_$i" & pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  [ "$(grep -hxc pending "$TMP/${brand}_start_"* | awk '{s+=$1}END{print s}')" = 3 ]
  [ "$(query "select count(*) from ${brand}_follow_internal.challenges where scope_id='$SCOPE' and destination_key='$KEY' and state='pending';")" = 1 ]
  echo "PASS $brand: concurrent request cap 3; only one pending challenge"
  # Two transactions compete on the same destination; withdrawal wins regardless of ordering.
  KEY=$(printf '%064d' 4); ID=00000000-0000-4000-8000-000000000019; WT=$(printf '%064d' 1019)
  [ "$(query "set role service_role; select public.${brand}_follow_start('$SCOPE','email','$KEY','$ID','$GOOD','{\"v\":1}'::jsonb,'business-follow-v1','fr','$WT')->>'status';")" = pending ]
  query "set role service_role; select public.${brand}_follow_confirm('$SCOPE','email','$KEY','$ID','$GOOD','$WT')->>'status';" > "$TMP/${brand}_race_confirm" & p1=$!
  query "set role service_role; select public.${brand}_follow_withdraw('$WT')->>'status';" > "$TMP/${brand}_race_withdraw" & p2=$!
  wait "$p1"; wait "$p2"
  [ "$(cat "$TMP/${brand}_race_withdraw")" = revoked ]
  [ "$(query "select count(*) from ${brand}_follow_internal.followers where scope_id='$SCOPE' and destination_key='$KEY' and state='allowed';")" = 0 ]
  [ "$(query "select count(*) from ${brand}_follow_internal.challenges where id='$ID' and state='pending';")" = 0 ]
  echo "PASS $brand: concurrent confirmation/withdrawal leaves no active consent"
  # At the establishment limit, 2 simultaneous different destinations must not both reserve a slot.
  query "insert into ${brand}_follow_internal.challenges(id,scope_id,channel,destination_key,code_digest,withdraw_digest,envelope,notice,locale,created_at,expires_at,state) select gen_random_uuid(),'$SCOPE','email',md5(i::text)||md5(i::text),repeat('a',64),md5('withdraw:'||i::text)||md5('withdraw:'||i::text),'{\"v\":1}'::jsonb,'business-follow-v1','fr',t,t+interval '15 minutes','invalidated' from generate_series(1,99-(select count(*)::integer from ${brand}_follow_internal.challenges where scope_id='$SCOPE')) i cross join (select clock_timestamp() t) s;" >/dev/null
  pids=()
  for i in 1 2; do
    ID=$(printf '00000000-0000-4000-8000-%012d' "$((70+i))"); KEY=$(printf '%064d' "$((700+i))"); WT=$(printf '%064d' "$((1070+i))")
    query "set role service_role; select public.${brand}_follow_start('$SCOPE','email','$KEY','$ID','$GOOD','{\"v\":1}'::jsonb,'business-follow-v1','fr','$WT')->>'status';" > "$TMP/${brand}_scope_$i" & pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  [ "$(grep -hxc pending "$TMP/${brand}_scope_"* | awk '{s+=$1}END{print s}')" = 1 ]
  [ "$(query "select count(*) from ${brand}_follow_internal.challenges where scope_id='$SCOPE';")" = 100 ]
  echo "PASS $brand: concurrent scope cap 100"
  printf 'RECETTE_%s=OK\n' "$(printf '%s' "$brand" | tr '[:lower:]' '[:upper:]')"
done
printf '\nRECETTE_POSTGRESQL_DEUX_MARQUES=OK\nPreuves de concurrence : %s\nAucun acces reseau depuis PostgreSQL; aucun port publie.\n' "$TMP"
