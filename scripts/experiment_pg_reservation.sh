#!/usr/bin/env bash
# Experiment only: synthetic reservation and durable intent, never a provider call.
set -euo pipefail

bin=/usr/lib/postgresql/16/bin
for tool in initdb pg_ctl psql; do
  [[ -x "$bin/$tool" ]] || { echo "PostgreSQL 16 executable absent: $tool" >&2; exit 1; }
done
[[ "$(id -u)" -ne 0 ]] || { echo 'Run as an ordinary user, not root.' >&2; exit 1; }
umask 077
run=$(mktemp -d /tmp/softory-pg.XXXXXXXX)
control_pid= worker_a= worker_b=
cleanup() {
  local pid
  for pid in "$control_pid" "$worker_a" "$worker_b"; do
    if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
  done
  if [[ -f "$run/data/postmaster.pid" ]]; then
    "$bin/pg_ctl" -D "$run/data" -m immediate -w -t 10 stop || {
      echo 'Failed to stop PostgreSQL; preserving private cluster for diagnosis.' >&2
      return 1
    }
  fi
  for pid in "$control_pid" "$worker_a" "$worker_b"; do
    if [[ -n "$pid" ]]; then wait "$pid" 2>/dev/null || true; fi
  done
  rm -rf -- "$run"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$run/socket"
account=$(id -un)
env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/initdb" \
  -D "$run/data" --no-sync --locale=C --encoding=UTF8 \
  --auth-local=peer --auth-host=reject --username="$account" >"$run/init.log"
env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/pg_ctl" \
  -D "$run/data" -l "$run/server.log" -w -t 15 \
  -o "-c listen_addresses='' -c unix_socket_directories='$run/socket' -c unix_socket_permissions=0700 -c statement_timeout=10000 -c idle_in_transaction_session_timeout=10000" start

sql() {
  local application=$1
  shift
  timeout --kill-after=2s 15s env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C \
    PGCONNECT_TIMEOUT=3 "PGAPPNAME=$application" "$bin/psql" \
    -X -w -v ON_ERROR_STOP=1 -At -h "$run/socket" -U "$account" -d postgres "$@"
}
check_until() {
  local predicate=$1 expected=$2 deadline=$((SECONDS + 7))
  while (( SECONDS < deadline )); do
    if [[ "$(sql softory_observer -c "$predicate")" == "$expected" ]]; then return 0; fi
    sleep 0.05
  done
  echo "Timed out waiting for fixture state: $expected" >&2
  return 1
}

sql softory_setup <<'SQL'
CREATE TABLE budget (
  id integer PRIMARY KEY,
  cap integer NOT NULL,
  reserved integer NOT NULL CHECK (reserved BETWEEN 0 AND cap)
);
CREATE TABLE durable_intent (
  request_id text PRIMARY KEY,
  budget_id integer NOT NULL REFERENCES budget(id),
  units integer NOT NULL CHECK (units > 0)
);
INSERT INTO budget VALUES (1, 100, 0);
SQL

mkfifo "$run/gate"
exec {gate}<>"$run/gate"
sql softory_controller <"$run/gate" >"$run/controller.log" 2>&1 &
control_pid=$!
printf '%s\n' 'SELECT pg_advisory_lock(840014);' >&"$gate"
check_until "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING(pid)
 WHERE a.application_name='softory_controller' AND l.locktype='advisory' AND l.granted" 1

sql softory_a >"$run/a.log" 2>&1 <<'SQL' &
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH confirmed AS (
  UPDATE budget SET reserved = reserved + 60 WHERE id = 1 AND reserved + 60 <= cap RETURNING id
)
INSERT INTO durable_intent SELECT 'request-a', id, 60 FROM confirmed;
SELECT pg_advisory_xact_lock(840014);
COMMIT;
SQL
worker_a=$!
check_until "SELECT count(*) FROM pg_stat_activity
 WHERE application_name='softory_a' AND wait_event_type='Lock' AND wait_event='advisory'" 1

sql softory_b >"$run/b.log" 2>&1 <<'SQL' &
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH confirmed AS (
  UPDATE budget SET reserved = reserved + 60 WHERE id = 1 AND reserved + 60 <= cap RETURNING id
)
INSERT INTO durable_intent SELECT 'request-b', id, 60 FROM confirmed;
COMMIT;
SQL
worker_b=$!
check_until "SELECT count(*) FROM pg_stat_activity a, pg_stat_activity b
 WHERE a.application_name='softory_a' AND b.application_name='softory_b'
 AND a.pid=ANY(pg_blocking_pids(b.pid))" 1
printf '%s\n' 'SELECT pg_advisory_unlock(840014);' '\q' >&"$gate"
wait "$control_pid"; control_pid=
wait "$worker_a"; worker_a=
wait "$worker_b"; worker_b=
exec {gate}>&-

expect_committed_state() {
  [[ "$(sql softory_verify -c "SELECT reserved || ':' ||
    (SELECT COALESCE(string_agg(request_id || '/' || units, ',' ORDER BY request_id), '')
      FROM durable_intent) FROM budget WHERE id=1")" == '60:request-a/60' ]]
}
expect_committed_state

# Reject a transaction after both writes: another session must see neither.
if sql softory_failpoint >"$run/failpoint.log" 2>&1 <<'SQL'
BEGIN;
WITH confirmed AS (
  UPDATE budget SET reserved = reserved + 30 WHERE id = 1 AND reserved + 30 <= cap RETURNING id
)
INSERT INTO durable_intent SELECT 'request-failpoint', id, 30 FROM confirmed;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM durable_intent WHERE request_id='request-failpoint')
     OR (SELECT reserved FROM budget WHERE id=1) <> 90 THEN
    RAISE EXCEPTION 'fixture failpoint not reached';
  END IF;
  RAISE EXCEPTION 'softory_fixture_intentional_failure';
END $$;
COMMIT;
SQL
then
  echo 'Failpoint unexpectedly committed.' >&2
  exit 1
fi
grep -q 'ERROR:  softory_fixture_intentional_failure' "$run/failpoint.log"
expect_committed_state
echo 'PostgreSQL 16 fixture: verified overlapping sessions, one reservation and intent, and failpoint rollback.'
