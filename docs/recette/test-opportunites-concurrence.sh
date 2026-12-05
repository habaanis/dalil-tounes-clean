#!/usr/bin/env bash
# PostgreSQL concurrency acceptance test. Only disposable Docker fixture, no real client.
# Run after test-opportunites-commerciales-backend.sql in the SAME temporary DB.
set -euo pipefail
container="${1:-dalil-recipe-db}"
db="dalil_opportunities_recipe"
[[ "$container" == "dalil-recipe-db" ]] || { echo "Unexpected container"; exit 1; }
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
sql() { docker exec "$container" psql -X -qAt -U postgres -d "$db" -v ON_ERROR_STOP=1 -c "SET ROLE service_role; $1"; }
assert_sql() {
  local expected="$1" actual
  actual="$(sql "$2")"
  [[ "$actual" == "$expected" ]] || { printf 'Assertion failed: expected %s, got %s\n' "$expected" "$actual"; exit 1; }
}
actor() { printf '00000000-0000-0000-0000-%012d' "$1"; }
admin="$(actor 1)"
make_request() {
  local name="$1" phone="$2" invited="$3" rid
  rid="$(sql "SELECT dalil_opportunities_pilot.submit('$admin','phone','individual','$name','Fictitious concurrency fixture','Coiffure','Mahdia','Mahdia','normal',current_date+7,null,null,'DEMO','','$phone','','',true);")"
  [[ "$rid" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || { echo 'Invalid fixture ID' >&2; exit 1; }
  [[ "$(sql "SELECT dalil_opportunities_pilot.approve('$admin','$rid',$invited);")" == approved ]]
  printf '%s\n' "$rid"
}
run_action() {
  local label="$1" query="$2"
  if sql "$query" > "$scratch/$label.out" 2> "$scratch/$label.err"; then
    printf 'ok\n' > "$scratch/$label.code"
  else
    printf 'error\n' > "$scratch/$label.code"
  fi
}
expect_result() { [[ "$(cat "$scratch/$1.code")" == ok && "$(cat "$scratch/$1.out")" == "$2" ]]; }
expect_error() { [[ "$(cat "$scratch/$1.code")" == error ]] && grep -q "ERROR:  $2" "$scratch/$1.err"; }
unlock_query() { printf "SELECT dalil_opportunities_pilot.unlock('%s','%s','%s');" "$(actor "$1")" "$2" "$3"; }

assert_sql "$db" 'SELECT current_database();'
assert_sql '0' 'SELECT count(*) FROM dalil_opportunities_pilot.wallets;'
sql 'UPDATE dalil_opportunities_pilot.settings SET enabled=true WHERE singleton;' >/dev/null
for i in 1 2 3 4 5; do
  assert_sql enrolled "SELECT dalil_opportunities_pilot.enroll('$admin','demo-$i',true);"
done

# 1. Four independent connections compete for three disclosures.
rid="$(make_request 'Race four professionals' 20001001 "ARRAY['demo-1','demo-2','demo-3','demo-4']")"
sql "BEGIN; SELECT id FROM dalil_opportunities_pilot.requests WHERE id='$rid' FOR UPDATE; SELECT pg_sleep(2); COMMIT;" > /dev/null &
lock_pid=$!
sleep 0.3
pids=()
for i in 1 2 3 4; do
  run_action "four-$i" "$(unlock_query "$((i+1))" "$rid" "demo-$i")" &
  pids+=("$!")
done
wait "$lock_pid"
for pid in "${pids[@]}"; do wait "$pid"; done
won=0; denied=0
for i in 1 2 3 4; do
  if expect_result "four-$i" unlocked; then won=$((won+1)); elif expect_error "four-$i" full; then denied=$((denied+1)); else cat "$scratch/four-$i.err"; exit 1; fi
done
[[ "$won" == 3 && "$denied" == 1 ]]
assert_sql 3 "SELECT count(*) FROM dalil_opportunities_pilot.disclosures WHERE request_id='$rid';"
assert_sql 3 "SELECT count(*) FROM public.dalil_business_connect_contacts;"
assert_sql 22 "SELECT sum(balance) FROM dalil_opportunities_pilot.wallets;"
echo 'PASS: four simultaneous professionals, only three disclosed'

# 2. Two connections for the same professional, same request: one debit.
rid2="$(make_request 'Race double click' 20001002 "ARRAY['demo-1']")"
before="$(sql "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-1';")"
run_action duplicate-a "$(unlock_query 2 "$rid2" demo-1)" & a=$!
run_action duplicate-b "$(unlock_query 2 "$rid2" demo-1)" & b=$!
wait "$a" "$b"
if expect_result duplicate-a unlocked; then expect_result duplicate-b already_unlocked; else expect_result duplicate-a already_unlocked; expect_result duplicate-b unlocked; fi
assert_sql "$((before-1))" "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-1';"
assert_sql 1 "SELECT count(*) FROM dalil_opportunities_pilot.disclosures WHERE request_id='$rid2';"
echo 'PASS: simultaneous duplicate click debited exactly once'

# 3. Two independent requests compete for the last credit in one wallet.
for i in 1 2 3 4; do
  fill="$(make_request "Fill demo wallet $i" "2000101$i" "ARRAY['demo-5']")"
  assert_sql unlocked "$(unlock_query 6 "$fill" demo-5)"
done
assert_sql 1 "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-5';"
last_a="$(make_request 'Last credit A' 20001021 "ARRAY['demo-5']")"
last_b="$(make_request 'Last credit B' 20001022 "ARRAY['demo-5']")"
sql "BEGIN; SELECT scope_id FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-5' FOR UPDATE; SELECT pg_sleep(2); COMMIT;" >/dev/null &
lock_pid=$!
sleep 0.3
run_action last-a "$(unlock_query 6 "$last_a" demo-5)" & a=$!
run_action last-b "$(unlock_query 6 "$last_b" demo-5)" & b=$!
wait "$lock_pid" "$a" "$b"
if expect_result last-a unlocked; then expect_error last-b insufficient; else expect_error last-a insufficient; expect_result last-b unlocked; fi
assert_sql 0 "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-5';"
assert_sql 1 "SELECT count(*) FROM dalil_opportunities_pilot.disclosures WHERE request_id IN ('$last_a','$last_b');"
echo 'PASS: last credit shared across two concurrent requests'

# 4. Two administrator decisions on the same verified report: one restitution.
assert_sql reported "SELECT dalil_opportunities_pilot.report('$(actor 2)','$rid2','demo-1','invalid_contact');"
report_id="$(sql "SELECT id FROM dalil_opportunities_pilot.reports WHERE request_id='$rid2' AND scope_id='demo-1';")"
before="$(sql "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-1';")"
refund_query="SELECT dalil_opportunities_pilot.decide_report('$admin','$report_id',true,'invalid_contact','Fictitious verification');"
run_action refund-a "$refund_query" & a=$!
run_action refund-b "$refund_query" & b=$!
wait "$a" "$b"
expect_result refund-a refunded
expect_result refund-b refunded
assert_sql "$((before+1))" "SELECT balance FROM dalil_opportunities_pilot.wallets WHERE scope_id='demo-1';"
assert_sql 1 "SELECT count(*) FROM dalil_opportunities_pilot.ledger WHERE request_id='$rid2' AND kind='refund';"
echo 'PASS: repeated concurrent refund credited exactly once'

# 5. Withdrawal racing with a disclosure. Whatever wins, no contact remains.
withdraw_id="$(make_request 'Race withdrawal' 20001031 "ARRAY['demo-2']")"
run_action withdraw "SELECT dalil_opportunities_pilot.close_request('$admin','$withdraw_id',true);" & a=$!
run_action withdraw-unlock "$(unlock_query 3 "$withdraw_id" demo-2)" & b=$!
wait "$a" "$b"
expect_result withdraw withdrawn
if ! expect_result withdraw-unlock unlocked; then expect_error withdraw-unlock unavailable; fi
assert_sql 0 "SELECT count(*) FROM dalil_opportunities_pilot.private_contacts WHERE request_id='$withdraw_id';"
assert_sql 0 "SELECT count(*) FROM public.dalil_business_connect_contacts c JOIN dalil_opportunities_pilot.disclosures d ON d.contact_id=c.id AND d.scope_id=c.scope_id WHERE d.request_id='$withdraw_id';"
assert_sql 0 "SELECT count(*) FROM dalil_opportunities_pilot.list_opportunities('$(actor 3)','demo-2') WHERE request_id='$withdraw_id';"
echo 'PASS: concurrent withdrawal prevents or removes the auto-created disclosure'
assert_sql 0 "SELECT count(*) FROM dalil_opportunities_pilot.wallets w WHERE w.balance<>(SELECT COALESCE(sum(l.delta),0) FROM dalil_opportunities_pilot.ledger l WHERE l.scope_id=w.scope_id);"
echo 'PASS: every wallet reconciled with the credit ledger'
