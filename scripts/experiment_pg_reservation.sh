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

# Separate, transaction-only authority experiment. "in_flight" is an inert
# database marker; there is no transport, provider, or dispatch outside SQL.
sql softory_order_setup <<'SQL'
CREATE TABLE fixture_authority (
  scope integer PRIMARY KEY,
  generation integer NOT NULL,
  lease integer NOT NULL,
  active boolean NOT NULL
);
CREATE TABLE fixture_handoff_intent (
  scope integer PRIMARY KEY REFERENCES fixture_authority(scope),
  state text NOT NULL CHECK (state IN ('reserved', 'cancelled', 'in_flight', 'reconciled')),
  handoff_generation integer
);
INSERT INTO fixture_authority VALUES (1, 1, 101, true), (2, 1, 201, true), (3, 5, 302, true);
INSERT INTO fixture_handoff_intent(scope, state) VALUES (1, 'reserved'), (2, 'reserved'), (3, 'reserved');

CREATE FUNCTION fixture_stop(p_scope integer, p_generation integer, p_lease integer)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  UPDATE fixture_authority SET active = false, generation = generation + 1, lease = lease + 1
   WHERE scope = p_scope AND active AND generation = p_generation AND lease = p_lease;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE fixture_handoff_intent SET state = 'cancelled'
   WHERE scope = p_scope AND state = 'reserved';
  RETURN true;
END $$;

CREATE FUNCTION fixture_handoff(p_scope integer, p_generation integer, p_lease integer)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  authority fixture_authority%ROWTYPE;
BEGIN
  SELECT * INTO authority FROM fixture_authority WHERE scope = p_scope FOR UPDATE;
  IF NOT FOUND OR NOT authority.active OR authority.generation <> p_generation
     OR authority.lease <> p_lease THEN RETURN false; END IF;
  UPDATE fixture_handoff_intent SET state = 'in_flight', handoff_generation = p_generation
   WHERE scope = p_scope AND state = 'reserved';
  RETURN FOUND;
END $$;
SQL

ordered_fixture() {
  local winner_sql=$1 loser_sql=$2 gate_key=$3
  mkfifo "$run/gate-$gate_key"
  exec {gate}<>"$run/gate-$gate_key"
  sql softory_order_controller <"$run/gate-$gate_key" >"$run/controller-$gate_key.log" 2>&1 &
  control_pid=$!
  printf 'SELECT pg_advisory_lock(%d);\n' "$gate_key" >&"$gate"
  check_until "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING(pid)
    WHERE a.application_name='softory_order_controller' AND l.locktype='advisory' AND l.granted" 1
  sql softory_order_first >"$run/first-$gate_key.log" 2>&1 <<SQL &
BEGIN ISOLATION LEVEL READ COMMITTED;
$winner_sql
SELECT pg_advisory_xact_lock($gate_key);
COMMIT;
SQL
  worker_a=$!
  check_until "SELECT count(*) FROM pg_stat_activity WHERE application_name='softory_order_first'
    AND wait_event_type='Lock' AND wait_event='advisory'" 1
  sql softory_order_second >"$run/second-$gate_key.log" 2>&1 <<SQL &
BEGIN ISOLATION LEVEL READ COMMITTED;
$loser_sql
COMMIT;
SQL
  worker_b=$!
  check_until "SELECT count(*) FROM pg_stat_activity a, pg_stat_activity b
    WHERE a.application_name='softory_order_first' AND b.application_name='softory_order_second'
      AND a.pid=ANY(pg_blocking_pids(b.pid))" 1
  printf 'SELECT pg_advisory_unlock(%d);\n\\q\n' "$gate_key" >&"$gate"
  wait "$control_pid"; control_pid=
  wait "$worker_a"; worker_a=
  wait "$worker_b"; worker_b=
  exec {gate}>&-
}

# The gate forces both PostgreSQL sessions to overlap for each order.
ordered_fixture 'SELECT fixture_stop(1,1,101);' 'SELECT fixture_handoff(1,1,101);' 840015
grep -qx 't' "$run/first-840015.log"
grep -qx 'f' "$run/second-840015.log"
ordered_fixture 'SELECT fixture_handoff(2,1,201);' 'SELECT fixture_stop(2,1,201);' 840016
grep -qx 't' "$run/first-840016.log"
grep -qx 't' "$run/second-840016.log"

# Fresh sessions see no old-generation handoff in scope 1; scope 2 keeps its
# original in-flight generation after stop. Wrong version/lease do not mutate.
[[ "$(sql softory_order_verify -c "SELECT s.scope, a.active, a.generation, s.state,
    COALESCE(s.handoff_generation, 0) FROM fixture_authority a
    JOIN fixture_handoff_intent s USING(scope) WHERE s.scope < 3 ORDER BY s.scope")" \
  == $'1|f|2|cancelled|0\n2|f|2|in_flight|1' ]]
[[ "$(sql softory_order_verify -c 'SELECT fixture_handoff(3,4,302), fixture_handoff(3,5,301)')" == 'f|f' ]]
[[ "$(sql softory_order_verify -c 'SELECT state FROM fixture_handoff_intent WHERE scope=3')" == 'reserved' ]]

# Explicit synthetic reconciliation is separate from stop. Do not infer a
# real outcome from this state change, and do not replay a handoff.
[[ "$(sql softory_reconcile -c "WITH changed AS (
  UPDATE fixture_handoff_intent SET state='reconciled'
   WHERE scope=2 AND state='in_flight' AND handoff_generation=1 RETURNING scope
) SELECT count(*) FROM changed")" == 1 ]]
[[ "$(sql softory_order_verify -c 'SELECT fixture_handoff(2,1,201)')" == 'f' ]]
echo 'PostgreSQL 16 authority fixture: verified both overlapping stop/handoff orders, stale authority denial, and explicit local reconciliation.'

# Real local logical backup/restore of synthetic rows. The quarantined database
# shares only the private Unix-socket cluster: nothing is exposed to a worker.
[[ -x "$bin/pg_dump" ]] || { echo 'PostgreSQL 16 executable absent: pg_dump' >&2; exit 1; }
sql softory_backup_source <<'SQL'
CREATE SCHEMA fixture_archive;
CREATE TABLE fixture_archive.records (id text PRIMARY KEY, statement text NOT NULL);
INSERT INTO fixture_archive.records VALUES
  ('deleted', 'synthetic deletion fixture'), ('kept', 'synthetic visible fixture'),
  ('revoked', 'synthetic revocation fixture');
CREATE TABLE fixture_live_authority (
  id text PRIMARY KEY, epoch integer NOT NULL, read_allowed boolean NOT NULL, tombstone boolean NOT NULL
);
INSERT INTO fixture_live_authority VALUES
  ('deleted', 1, true, false), ('kept', 1, true, false), ('revoked', 1, true, false);
CREATE ROLE fixture_backup_reader NOLOGIN;
CREATE DATABASE softory_quarantine TEMPLATE template0;
SQL
timeout --kill-after=2s 15s env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C \
  PGCONNECT_TIMEOUT=3 "$bin/pg_dump" -w -h "$run/socket" -U "$account" -d postgres \
  --schema=fixture_archive --no-owner --no-acl >"$run/fixture-backup.sql"
authority_csv() {
  sql softory_backup_source -c 'COPY (SELECT id, epoch, read_allowed, tombstone FROM fixture_live_authority ORDER BY id) TO STDOUT WITH (FORMAT csv)'
}
authority_csv >"$run/fixture-authority-stale.csv"
sql softory_backup_source -c "UPDATE fixture_live_authority SET epoch=2,
  read_allowed=(id <> 'revoked'), tombstone=(id = 'deleted')"
authority_csv >"$run/fixture-authority-current.csv"

quarantine() {
  sql softory_quarantine -d softory_quarantine "$@"
}
quarantine --single-transaction -f "$run/fixture-backup.sql"
quarantine <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA fixture_archive FROM PUBLIC, fixture_backup_reader;
CREATE SCHEMA fixture_projection;
CREATE TABLE fixture_projection.authority (
  id text PRIMARY KEY, epoch integer NOT NULL, read_allowed boolean NOT NULL, tombstone boolean NOT NULL
);
CREATE TABLE fixture_projection.release_gate (
  singleton boolean PRIMARY KEY CHECK (singleton), expected_epoch integer NOT NULL, reviewed_epoch integer
);
-- Epoch 2 is the authoritative generation required by this synthetic test.
INSERT INTO fixture_projection.release_gate VALUES (true, 2, NULL);
CREATE VIEW fixture_projection.visible AS
 SELECT r.id, r.statement
 FROM fixture_archive.records r
 JOIN fixture_projection.authority a USING(id)
 JOIN fixture_projection.release_gate g ON a.epoch = g.expected_epoch
 WHERE g.reviewed_epoch = g.expected_epoch AND a.read_allowed AND NOT a.tombstone;
GRANT USAGE ON SCHEMA fixture_projection TO fixture_backup_reader;
GRANT SELECT ON fixture_projection.visible TO fixture_backup_reader;
SQL

reader_records() {
  quarantine -q -c "SET ROLE fixture_backup_reader;
    SELECT id || ':' || statement FROM fixture_projection.visible ORDER BY id"
}
expect_quarantined() {
  local rows
  rows=$(reader_records) || return 1
  [[ -z "$rows" ]]
}
expect_quarantined
# The fixture reader cannot bypass the empty projection through the restored table.
if quarantine -q -c 'SET ROLE fixture_backup_reader; SELECT id FROM fixture_archive.records' \
  >"$run/quarantine-read.log" 2>&1; then
  echo 'Quarantine reader unexpectedly read archived data.' >&2
  exit 1
fi
grep -q 'permission denied for schema fixture_archive' "$run/quarantine-read.log"

load_authority() {
  local source=$1
  {
    printf '%s\n' 'BEGIN;' 'UPDATE fixture_projection.release_gate SET reviewed_epoch=NULL;' \
      'TRUNCATE fixture_projection.authority;' \
      'COPY fixture_projection.authority (id, epoch, read_allowed, tombstone) FROM STDIN WITH (FORMAT csv);'
    cat "$source"
    printf '%s\n' '\.' 'COMMIT;'
  } | quarantine -q
}
admit_fixture() {
  quarantine -q -c 'WITH admitted AS (
    UPDATE fixture_projection.release_gate g SET reviewed_epoch=expected_epoch
    WHERE EXISTS (SELECT 1 FROM fixture_archive.records)
      AND NOT EXISTS (
        SELECT 1 FROM fixture_archive.records r
        LEFT JOIN fixture_projection.authority a USING(id)
        WHERE a.epoch IS DISTINCT FROM g.expected_epoch
      )
    RETURNING singleton
  ) SELECT count(*) FROM admitted'
}
# Both missing and outdated authority fail closed. Only after loading current
# controls can the reader see the authorized survivor, and no suppressed row.
[[ "$(admit_fixture)" == 0 ]]
load_authority "$run/fixture-authority-stale.csv"
[[ "$(admit_fixture)" == 0 ]]
expect_quarantined
load_authority "$run/fixture-authority-current.csv"
expect_quarantined
[[ "$(admit_fixture)" == 1 ]]
[[ "$(reader_records)" == 'kept:synthetic visible fixture' ]]
echo 'PostgreSQL 16 recovery fixture: local backup restored into quarantine; stale authority rejected and only the authorized survivor projected.'

# Test the local-only scoped preparation contract, not external dispatch.
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
sql softory_prepare_contract --single-transaction \
  -f "$script_dir/../experiments/storage-atomicity/postgres-contract-fixture.sql"
# Observe the committed preparation from a fresh session.
[[ "$(sql softory_prepare_verify -c "SELECT s.reserved, i.state, i.prepared_generation
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope='project-a' AND i.request_key='req'")" == '60|unknown|4' ]]
echo 'PostgreSQL 16 scoped contract fixture: authoritative typed grants, one scoped intent, and an unknown outcome retaining its hold.'

# Test both orderings against the actual scoped admission contract above rather
# than a parallel table. The two connections demonstrably overlap at the row lock.
ordered_fixture "SELECT storage_contract_fixture.stop_scope('project-c','owner-fixture','stop-c',1);" \
  "SELECT storage_contract_fixture.declare_departure('project-c','actor-fixture','depart-c',1,'req-one',repeat('c',64));" 840017
grep -qx 'stopped' "$run/first-840017.log"
grep -qx 'denied-authority' "$run/second-840017.log"
ordered_fixture "SELECT storage_contract_fixture.declare_departure('project-d','actor-fixture','depart-d',1,'req-one',repeat('d',64));" \
  "SELECT storage_contract_fixture.stop_scope('project-d','owner-fixture','stop-d',1);" 840018
grep -qx 'unknown' "$run/first-840018.log"
grep -qx 'stopped' "$run/second-840018.log"

# Confirm from a fresh connection after both overlapping sessions committed:
# C releases both undeclared holds; D retains the one declared hold only.
[[ "$(sql softory_convergence_verify -c "SELECT s.scope,s.generation,s.active,s.reserved,i.request_key,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-c','project-d') ORDER BY s.scope,i.request_key")" \
  == $'project-c|2|f|0|req-one|refused-before-departure\nproject-c|2|f|0|req-two|refused-before-departure\nproject-d|2|f|40|req-one|unknown\nproject-d|2|f|40|req-two|refused-before-departure' ]]

# Neither the previous generation nor a forged current generation is enough
# after stop. The fixture has deliberately no restoration/resume entry point.
[[ "$(sql softory_convergence_verify -c "SELECT storage_contract_fixture.prepare('project-d','actor-fixture','reserve-d',1,'req-one',repeat('d',64),40)")" == 'denied-authority' ]]
[[ "$(sql softory_convergence_verify -c "SELECT storage_contract_fixture.declare_departure('project-d','actor-fixture','depart-d',2,'req-one',repeat('d',64))")" == 'denied-authority' ]]
[[ "$(sql softory_convergence_verify -c "SELECT storage_contract_fixture.stop_scope('project-d','owner-fixture','stop-d',1)")" == 'denied-authority' ]]
[[ "$(sql softory_convergence_verify -c "SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-d'")" == '40' ]]
echo 'PostgreSQL 16 convergence fixture: shared admission/stop/declaration lock; cancelled reservations released, unknown retained.'

# Verify explicit overlapping prepare/stop orders on fresh scopes E and F.
ordered_fixture "SELECT storage_contract_fixture.stop_scope('project-e','owner-fixture','stop-e',1);" \
  "SELECT storage_contract_fixture.prepare('project-e','actor-fixture','reserve-e',1,'req-one',repeat('e',64),40);" 840019
grep -qx 'stopped' "$run/first-840019.log"
grep -qx 'denied-authority' "$run/second-840019.log"
ordered_fixture "SELECT storage_contract_fixture.prepare('project-f','actor-fixture','reserve-f',1,'req-one',repeat('f',64),40);" \
  "SELECT storage_contract_fixture.stop_scope('project-f','owner-fixture','stop-f',1);" 840020
grep -qx 'prepared' "$run/first-840020.log"
grep -qx 'stopped' "$run/second-840020.log"
[[ "$(sql softory_convergence_verify -c "SELECT s.scope,s.generation,s.active,s.reserved,COALESCE(i.state,'none')
  FROM storage_contract_fixture.scope_state s LEFT JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-e','project-f') ORDER BY s.scope")" \
  == $'project-e|2|f|0|none\nproject-f|2|f|0|refused-before-departure' ]]

# Controlled synthetic negative-effect scenario G. Grants for reconciliation
# are inserted by fixture setup only after stop (no workers running during setup).
[[ "$(sql softory_settle_setup -c "SELECT storage_contract_fixture.prepare('project-g','actor-fixture','reserve-g',1,'req-one',repeat('g',64),40)")" == 'denied-input' ]]
[[ "$(sql softory_settle_setup -c "SELECT storage_contract_fixture.prepare('project-g','actor-fixture','reserve-g',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
[[ "$(sql softory_settle_setup -c "SELECT storage_contract_fixture.declare_departure('project-g','actor-fixture','depart-g',1,'req-one',repeat('a',64))")" == 'unknown' ]]
[[ "$(sql softory_settle_setup -c "SELECT storage_contract_fixture.stop_scope('project-g','owner-fixture','stop-g',1)")" == 'stopped' ]]
sql softory_settle_setup <<'SQL'
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('close-d', 'project-d', 'closure-observer', 'fixture.close-proof', 2, true),
  ('settle-d', 'project-d', 'terminal-observer', 'fixture.settle', 2, true),
  ('close-g', 'project-g', 'closure-observer', 'fixture.close-proof', 2, true),
  ('settle-g', 'project-g', 'terminal-observer', 'fixture.settle', 2, true);
SQL
settle_d="SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),1,'close-proof-d','observation-one','applied',15);"
settle_g="SELECT storage_contract_fixture.settle('project-g','terminal-observer','settle-g',2,'actor-fixture','req-one',repeat('a',64),1,'close-proof-g','observation-one','known-no-effect',0);"
[[ "$(sql softory_settle_verify -c "$settle_d")" == 'denied-closure' ]]
[[ "$(sql softory_settle_verify -c "$settle_g")" == 'denied-closure' ]]
[[ "$(sql softory_settle_verify -c "SELECT scope,reserved,spent FROM storage_contract_fixture.scope_state WHERE scope IN ('project-d','project-g') ORDER BY scope")" == $'project-d|40|0\nproject-g|40|0' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-d','terminal-observer','settle-d',2,'fixture-emitter','close-proof-d')")" == 'denied-authority' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-d','closure-observer','close-d',1,'fixture-emitter','close-proof-d')")" == 'denied-authority' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-d','closure-observer','close-d',2,'other-emitter','close-proof-d')")" == 'denied-authority' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-d','closure-observer','close-d',2,'fixture-emitter','close-proof-d')")" == 'closed' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-d','closure-observer','close-d',2,'fixture-emitter','wrong-proof')")" == 'denied-proof' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.record_closure('project-g','closure-observer','close-g',2,'fixture-emitter','close-proof-g')")" == 'closed' ]]

# A different correlation, proof, amount or role cannot settle a held amount.
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('c',64),1,'close-proof-d','observation-one','applied',15)")" == 'denied-intent' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),2,'close-proof-d','observation-one','applied',15)")" == 'denied-intent' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),1,'wrong-proof','observation-one','applied',15)")" == 'denied-closure' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),1,'close-proof-d','observation-one','applied',41)")" == 'denied-intent' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','closure-observer','close-d',2,'actor-fixture','req-one',repeat('d',64),1,'close-proof-d','observation-one','applied',15)")" == 'denied-authority' ]]
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),1,'close-proof-d','observation-one','residual',15)")" == 'denied-input' ]]
[[ "$(sql softory_settle_verify -c "SELECT reserved || ':' || spent FROM storage_contract_fixture.scope_state WHERE scope='project-d'")" == '40:0' ]]

# Two simultaneous calls holding/contending on the same row settle at most once.
ordered_fixture "$settle_d" "$settle_d" 840021
grep -qx 'reconciled' "$run/first-840021.log"
grep -qx 'reconciled' "$run/second-840021.log"
[[ "$(sql softory_settle_verify -c "SELECT storage_contract_fixture.settle('project-d','terminal-observer','settle-d',2,'actor-fixture','req-one',repeat('d',64),1,'close-proof-d','observation-one','applied',16)")" == 'denied-observation' ]]
[[ "$(sql softory_settle_verify -c "$settle_g")" == 'reconciled' ]]
[[ "$(sql softory_settle_verify -c "SELECT s.scope,s.active,s.generation,s.reserved,s.spent,i.state,i.outcome,i.actual
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-d','project-g') AND i.request_key='req-one' ORDER BY s.scope")" \
  == $'project-d|f|2|0|15|reconciled|applied|15\nproject-g|f|2|0|0|reconciled|known-no-effect|0' ]]
echo 'PostgreSQL 16 terminal settlement fixture: prepare/stop overlap, closure before observation, idempotent settlement under overlap; scopes stay stopped.'

# Verify persisted attribution and rejection of the same terminal observation
# identifier for another unresolved intent of the same scope.
[[ "$(sql softory_attribution_setup -c "SELECT storage_contract_fixture.prepare('project-h','actor-fixture','reserve-h',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
[[ "$(sql softory_attribution_setup -c "SELECT storage_contract_fixture.prepare('project-h','actor-fixture','reserve-h',1,'req-two',repeat('b',64),20)")" == 'prepared' ]]
[[ "$(sql softory_attribution_setup -c "SELECT storage_contract_fixture.declare_departure('project-h','actor-fixture','depart-h',1,'req-one',repeat('a',64))")" == 'unknown' ]]
[[ "$(sql softory_attribution_setup -c "SELECT storage_contract_fixture.declare_departure('project-h','actor-fixture','depart-h',1,'req-two',repeat('b',64))")" == 'unknown' ]]
[[ "$(sql softory_attribution_setup -c "SELECT storage_contract_fixture.stop_scope('project-h','owner-fixture','stop-h',1)")" == 'stopped' ]]
sql softory_attribution_setup <<'SQL'
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('close-h', 'project-h', 'closure-observer', 'fixture.close-proof', 2, true),
  ('close-h-other', 'project-h', 'other-closure-observer', 'fixture.close-proof', 2, true),
  ('settle-h', 'project-h', 'terminal-observer', 'fixture.settle', 2, true),
  ('settle-h-other', 'project-h', 'other-terminal-observer', 'fixture.settle', 2, true);
SQL
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.record_closure('project-h','closure-observer','close-h',2,'fixture-emitter','close-proof-h')")" == 'closed' ]]
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.record_closure('project-h','other-closure-observer','close-h-other',2,'fixture-emitter','close-proof-h')")" == 'denied-proof' ]]
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.settle('project-h','terminal-observer','settle-h',2,'actor-fixture','req-one',repeat('a',64),1,'close-proof-h','observation-one','applied',15)")" == 'reconciled' ]]
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.settle('project-h','other-terminal-observer','settle-h-other',2,'actor-fixture','req-one',repeat('a',64),1,'close-proof-h','observation-one','applied',15)")" == 'denied-observation' ]]
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.settle('project-h','terminal-observer','settle-h',2,'actor-fixture','req-two',repeat('b',64),1,'close-proof-h','observation-one','known-no-effect',0)")" == 'denied-observation' ]]
[[ "$(sql softory_attribution_verify -c "SELECT reserved || ':' || spent FROM storage_contract_fixture.scope_state WHERE scope='project-h'")" == '20:15' ]]
[[ "$(sql softory_attribution_verify -c "SELECT storage_contract_fixture.settle('project-h','terminal-observer','settle-h',2,'actor-fixture','req-two',repeat('b',64),1,'close-proof-h','observation-two','known-no-effect',0)")" == 'reconciled' ]]
[[ "$(sql softory_attribution_verify -c "SELECT s.active,s.reserved,s.spent,s.closure_observer,i.request_key,i.observation_actor,i.observation_id
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope='project-h' ORDER BY i.request_key")" \
  == $'f|0|15|closure-observer|req-one|terminal-observer|observation-one\nf|0|15|closure-observer|req-two|terminal-observer|observation-two' ]]
echo 'PostgreSQL 16 attribution fixture: persisted synthetic proof actors, rejected changed actor and cross-intent observation reuse.'

# Reprise is a separate synthetic gate; a stopped scope is quarantined. Build
# one additional unresolved scope and three exact fixture approvals.
[[ "$(sql softory_resume_setup -c "SELECT storage_contract_fixture.prepare('project-i','actor-fixture','reserve-i',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
[[ "$(sql softory_resume_setup -c "SELECT storage_contract_fixture.declare_departure('project-i','actor-fixture','depart-i',1,'req-one',repeat('a',64))")" == 'unknown' ]]
[[ "$(sql softory_resume_setup -c "SELECT storage_contract_fixture.stop_scope('project-i','owner-fixture','stop-i',1)")" == 'stopped' ]]
sql softory_resume_setup <<'SQL'
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('resume-d', 'project-d', 'owner-fixture', 'fixture.resume', 2, true),
  ('resume-e', 'project-e', 'owner-fixture', 'fixture.resume', 2, true),
  ('resume-i', 'project-i', 'owner-fixture', 'fixture.resume', 2, true),
  ('close-i', 'project-i', 'closure-observer', 'fixture.close-proof', 2, true),
  ('reserve-e-current', 'project-e', 'actor-fixture', 'fixture.reserve', 2, true),
  ('resume-d-future-reserve', 'project-d', 'actor-new', 'fixture.reserve', 3, true);
INSERT INTO storage_contract_fixture.resume_approval VALUES
  ('project-d','approval-d',2,'owner-fixture','resume-d','close-proof-d','fixture-emitter','emitter-next'),
  ('project-e','approval-e',2,'owner-fixture','resume-e','close-proof-e','fixture-emitter','emitter-next'),
  ('project-i','approval-i',2,'owner-fixture','resume-i','close-proof-i','fixture-emitter','emitter-next');
SQL
[[ "$(sql softory_resume_verify -c "SELECT scope,generation,active,quarantined,reserved,spent FROM storage_contract_fixture.scope_state
    WHERE scope IN ('project-d','project-e','project-i') ORDER BY scope")" \
  == $'project-d|2|f|t|0|15\nproject-e|2|f|t|0|0\nproject-i|2|f|t|40|0' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.prepare('project-e','actor-fixture','reserve-e-current',2,'req-new',repeat('a',64),40)")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-e','owner-fixture','resume-e',2,'close-proof-e','approval-e','emitter-next')")" == 'denied-closure' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.record_closure('project-i','closure-observer','close-i',2,'fixture-emitter','close-proof-i')")" == 'closed' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-i','owner-fixture','resume-i',2,'close-proof-i','approval-i','emitter-next')")" == 'denied-unresolved' ]]

resume_d="SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',2,'close-proof-d','approval-d','emitter-next');"
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',1,'close-proof-d','approval-d','emitter-next')")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','terminal-observer','settle-d',2,'close-proof-d','approval-d','emitter-next')")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',2,'wrong-proof','approval-d','emitter-next')")" == 'denied-closure' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',2,'close-proof-d','approval-d','fixture-emitter')")" == 'denied-identity' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',2,'close-proof-d','missing-approval','emitter-next')")" == 'denied-approval' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.resume_scope('project-d','owner-fixture','resume-d',2,'close-proof-d','approval-d','substituted-emitter')")" == 'denied-approval' ]]
[[ "$(sql softory_resume_verify -c "$resume_d")" == 'denied-future-grant' ]]
# In this fixture, explicit removal of a premature grant is part of trusted
# test setup with no workers running. It still uses the shared scope lock.
sql softory_resume_setup <<'SQL'
BEGIN;
SELECT scope FROM storage_contract_fixture.scope_state WHERE scope='project-d' FOR UPDATE;
UPDATE storage_contract_fixture.grant_state SET active=false WHERE grant_id='resume-d-future-reserve';
COMMIT;
SQL

# Fail a transaction after the transition and history write, then observe the
# exact stopped state from a different connection. This is a rollback test,
# not a process or host failure.
if sql softory_resume_failpoint >"$run/resume-failpoint.log" 2>&1 <<SQL
BEGIN;
$resume_d
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage_contract_fixture.resume_history WHERE scope='project-d')
     OR NOT EXISTS (SELECT 1 FROM storage_contract_fixture.scope_state WHERE scope='project-d' AND active)
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.grant_state WHERE scope='project-d' AND active) THEN
    RAISE EXCEPTION 'fixture resume failpoint not reached';
  END IF;
  RAISE EXCEPTION 'softory_fixture_resume_intentional_failure';
END \$\$;
COMMIT;
SQL
then
  echo 'Resume failpoint unexpectedly committed.' >&2
  exit 1
fi
grep -q 'ERROR:  softory_fixture_resume_intentional_failure' "$run/resume-failpoint.log"
[[ "$(sql softory_resume_verify -c "SELECT generation,active,quarantined,
    (SELECT count(*) FROM storage_contract_fixture.resume_history WHERE scope='project-d'),
    (SELECT active FROM storage_contract_fixture.grant_state WHERE grant_id='resume-d')
    FROM storage_contract_fixture.scope_state WHERE scope='project-d'")" == '2|f|t|0|t' ]]

# Two simultaneous calls contend on the scope row. A single restart/history
# row commits; the second no longer has current authority and discloses nothing.
ordered_fixture "$resume_d" "$resume_d" 840022
grep -qx 'resumed' "$run/first-840022.log"
grep -qx 'denied-authority' "$run/second-840022.log"
[[ "$(sql softory_resume_verify -c "SELECT s.generation,s.active,s.quarantined,s.emitter,s.reserved,s.spent,
    h.stopped_generation,h.resumed_generation,h.old_emitter,h.new_emitter,h.closure_proof,h.closure_observer,h.approver,h.approval_grant,h.approval_id
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.resume_history h USING(scope)
  WHERE s.scope='project-d'")" \
  == '3|t|f|emitter-next|0|15|2|3|fixture-emitter|emitter-next|close-proof-d|closure-observer|owner-fixture|resume-d|approval-d' ]]
[[ "$(sql softory_resume_verify -c "SELECT count(*) FROM storage_contract_fixture.grant_state WHERE scope='project-d' AND active")" == '0' ]]
[[ "$(sql softory_resume_verify -c "$resume_d")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.prepare('project-d','actor-fixture','reserve-d',1,'req-new',repeat('d',64),20)")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.prepare('project-d','actor-fixture','reserve-d',3,'req-new',repeat('d',64),20)")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.prepare('project-d','actor-new','resume-d-future-reserve',3,'req-new',repeat('d',64),20)")" == 'denied-authority' ]]
[[ "$(sql softory_resume_verify -c "$settle_d")" == 'denied-authority' ]]

# A fresh explicit grant must be inserted after resumption. No grant is
# inferred from the resumed flag or restored from previous state.
sql softory_resume_setup <<'SQL'
BEGIN;
SELECT scope FROM storage_contract_fixture.scope_state WHERE scope='project-d' FOR UPDATE;
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('fresh-reserve-d','project-d','actor-new','fixture.reserve',3,true);
COMMIT;
SQL
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.prepare('project-d','actor-new','fresh-reserve-d',3,'req-new',repeat('d',64),20)")" == 'prepared' ]]
[[ "$(sql softory_resume_verify -c "SELECT reserved || ':' || spent FROM storage_contract_fixture.scope_state WHERE scope='project-d'")" == '20:15' ]]
[[ "$(sql softory_resume_verify -c "SELECT storage_contract_fixture.declare_departure('project-d','actor-new','fresh-reserve-d',3,'req-new',repeat('d',64))")" == 'denied-authority' ]]
echo 'PostgreSQL 16 guarded resume fixture: quarantine retained until correlated approval and settlement; rollback, overlapping restart, old grants denied; fresh grant required.'

# Backend interruption and a stale, genuine logical backup. Both scopes start
# with prepared local intentions and no external effect. The backup captures
# those still-active generations before either declaration.
[[ "$(sql softory_crash_setup -c "SELECT storage_contract_fixture.prepare('project-j','actor-fixture','reserve-j',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
[[ "$(sql softory_crash_setup -c "SELECT storage_contract_fixture.prepare('project-k','actor-fixture','reserve-k',1,'req-one',repeat('b',64),40)")" == 'prepared' ]]
timeout --kill-after=2s 15s env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C \
  PGCONNECT_TIMEOUT=3 "$bin/pg_dump" -w -h "$run/socket" -U "$account" -d postgres \
  --schema=storage_contract_fixture --no-owner --no-acl >"$run/contract-stale.sql"
[[ -s "$run/contract-stale.sql" ]]

scope_csv() {
  sql softory_crash_source -c "COPY (SELECT scope,generation,active,quarantined,reserved,spent,emitter
    FROM storage_contract_fixture.scope_state WHERE scope IN ('project-j','project-k') ORDER BY scope) TO STDOUT WITH (FORMAT csv)"
}
intent_csv() {
  sql softory_crash_source -c "COPY (SELECT scope,actor,request_key,digest,units,prepared_generation,state
    FROM storage_contract_fixture.intent WHERE scope IN ('project-j','project-k') ORDER BY scope) TO STDOUT WITH (FORMAT csv)"
}
outbox_csv() {
  sql softory_crash_source -c "COPY (SELECT scope,actor,request_key,digest,declared_generation,emitter,units,state
    FROM storage_contract_fixture.local_outbox WHERE scope IN ('project-j','project-k') ORDER BY scope) TO STDOUT WITH (FORMAT csv)"
}
scope_csv >"$run/contract-scope-stale.csv"
intent_csv >"$run/contract-intent-stale.csv"
outbox_csv >"$run/contract-outbox-stale.csv"

crash_boundary() {
  local worker_sql=$1 gate_key=$2 scope=$3 expected=$4 expected_outbox=$5 label="softory_crash_worker_$2"
  # Force the exact worker to pause on a private advisory lock. No sleep-based
  # guess about whether the declaration/commit happened.
  mkfifo "$run/crash-gate-$gate_key"
  exec {gate}<>"$run/crash-gate-$gate_key"
  sql softory_crash_controller <"$run/crash-gate-$gate_key" >"$run/crash-controller-$gate_key.log" 2>&1 &
  control_pid=$!
  printf 'SELECT pg_advisory_lock(%d);\n' "$gate_key" >&"$gate"
  check_until "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING(pid)
    WHERE a.application_name='softory_crash_controller' AND l.locktype='advisory' AND l.granted" 1
  sql "$label" >"$run/crash-worker-$gate_key.log" 2>&1 <<SQL &
$worker_sql
SQL
  worker_a=$!
  check_until "SELECT count(*) FROM pg_stat_activity WHERE application_name='$label'
    AND wait_event_type='Lock' AND wait_event='advisory'" 1
  [[ "$(sql softory_crash_observer -c "SELECT s.reserved,i.state FROM storage_contract_fixture.scope_state s
    JOIN storage_contract_fixture.intent i USING(scope) WHERE s.scope='$scope'")" == "$expected" ]]
  [[ "$(sql softory_crash_observer -c "SELECT COALESCE(string_agg(state || ':' || units, ','), 'none')
    FROM storage_contract_fixture.local_outbox WHERE scope='$scope'")" == "$expected_outbox" ]]
  # Terminate only the single, observed backend of this synthetic worker.
  [[ "$(sql softory_crash_observer -c "SELECT pg_terminate_backend(pid,5000) FROM pg_stat_activity
    WHERE application_name='$label' AND wait_event_type='Lock' AND wait_event='advisory'")" == 't' ]]
  if wait "$worker_a"; then
    echo 'Fixture worker unexpectedly succeeded after backend termination.' >&2
    exit 1
  fi
  worker_a=
  grep -q 'terminating connection due to administrator command' "$run/crash-worker-$gate_key.log"
  grep -qx 'unknown' "$run/crash-worker-$gate_key.log"
  printf 'SELECT pg_advisory_unlock(%d);\n\\q\n' "$gate_key" >&"$gate"
  wait "$control_pid"; control_pid=
  exec {gate}>&-
  check_until "SELECT count(*) FROM pg_stat_activity WHERE application_name='$label'" 0
  [[ "$(sql softory_crash_observer -c "SELECT s.reserved,i.state FROM storage_contract_fixture.scope_state s
    JOIN storage_contract_fixture.intent i USING(scope) WHERE s.scope='$scope'")" == "$expected" ]]
  [[ "$(sql softory_crash_observer -c "SELECT COALESCE(string_agg(state || ':' || units, ','), 'none')
    FROM storage_contract_fixture.local_outbox WHERE scope='$scope'")" == "$expected_outbox" ]]
}

# In J, the declaration remains inside an uncommitted transaction: backend
# termination rolls it back. K has already committed the declaration before
# the backend is terminated. K may have received its SQL COMMIT acknowledgement;
# this is NOT a lost provider acknowledgement or a host crash.
crash_boundary "BEGIN;
SELECT storage_contract_fixture.declare_departure('project-j','actor-fixture','depart-j',1,'req-one',repeat('a',64));
SELECT pg_advisory_xact_lock(840023);
COMMIT;" 840023 project-j '40|prepared' none
crash_boundary "BEGIN;
SELECT storage_contract_fixture.declare_departure('project-k','actor-fixture','depart-k',1,'req-one',repeat('b',64));
COMMIT;
SELECT pg_advisory_lock(840024);" 840024 project-k '40|unknown' 'declared:40'

[[ "$(sql softory_crash_observer -c "SELECT storage_contract_fixture.stop_scope('project-j','owner-fixture','stop-j',1)")" == 'stopped' ]]
[[ "$(sql softory_crash_observer -c "SELECT storage_contract_fixture.stop_scope('project-k','owner-fixture','stop-k',1)")" == 'stopped' ]]
[[ "$(sql softory_crash_observer -c "SELECT s.scope,s.generation,s.active,s.quarantined,s.reserved,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-j','project-k') ORDER BY s.scope")" \
  == $'project-j|2|f|t|0|refused-before-departure\nproject-k|2|f|t|40|unknown' ]]
scope_csv >"$run/contract-scope-current.csv"
intent_csv >"$run/contract-intent-current.csv"
outbox_csv >"$run/contract-outbox-current.csv"
echo 'PostgreSQL 16 backend interruption fixture: terminated process before commit rolled back, after commit unknown hold persisted; no transport.'

# Restore the genuinely stale backup into a second database. No worker login
# or schema access is allowed even before the owner installs the SQL quarantine
# latch. Existing public EXECUTE defaults are also explicitly revoked.
sql softory_contract_restore_setup <<'SQL'
CREATE ROLE fixture_contract_worker NOLOGIN;
CREATE DATABASE softory_contract_restore TEMPLATE template0;
REVOKE ALL ON DATABASE softory_contract_restore FROM PUBLIC;
SQL
contract_restore() {
  sql softory_contract_restore -d softory_contract_restore "$@"
}
contract_restore --single-transaction -f "$run/contract-stale.sql"
contract_restore <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA storage_contract_fixture FROM PUBLIC, fixture_contract_worker;
REVOKE ALL ON ALL TABLES IN SCHEMA storage_contract_fixture FROM PUBLIC, fixture_contract_worker;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA storage_contract_fixture FROM PUBLIC, fixture_contract_worker;
SQL
# Owner observation only: the backup really predates both interrupted
# declarations and contains old active grants. The worker cannot invoke them.
[[ "$(contract_restore -c "SELECT s.scope,s.generation,s.active,s.quarantined,s.reserved,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-j','project-k') ORDER BY s.scope")" \
  == $'project-j|1|t|f|40|prepared\nproject-k|1|t|f|40|prepared' ]]
[[ "$(contract_restore -c "SELECT count(*) FROM storage_contract_fixture.grant_state WHERE scope IN ('project-j','project-k') AND active")" == '6' ]]
[[ "$(contract_restore -c "SELECT count(*) FROM storage_contract_fixture.local_outbox WHERE scope IN ('project-j','project-k')")" == '0' ]]
if contract_restore -q -c "SET ROLE fixture_contract_worker;
  SELECT storage_contract_fixture.prepare('project-k','actor-fixture','reserve-k',1,'req-two',repeat('b',64),20)" \
  >"$run/contract-restore-worker.log" 2>&1; then
  echo 'Quarantine worker unexpectedly invoked restored contract.' >&2
  exit 1
fi
grep -q 'permission denied for schema storage_contract_fixture' "$run/contract-restore-worker.log"

# Owner-controlled restore quarantine is committed BEFORE any authority input
# is considered. It never trusts a restored active flag or grant.
contract_restore <<'SQL'
BEGIN;
UPDATE storage_contract_fixture.scope_state SET active=false, quarantined=true,
  closure_generation=NULL, closure_proof=NULL, closure_observer=NULL;
UPDATE storage_contract_fixture.grant_state SET active=false;
CREATE SCHEMA contract_restore_input;
REVOKE ALL ON SCHEMA contract_restore_input FROM PUBLIC, fixture_contract_worker;
CREATE TABLE contract_restore_input.scopes (
  scope text PRIMARY KEY, generation integer NOT NULL, active boolean NOT NULL,
  quarantined boolean NOT NULL, reserved integer NOT NULL, spent integer NOT NULL, emitter text NOT NULL
);
CREATE TABLE contract_restore_input.intents (
  scope text PRIMARY KEY, actor text NOT NULL, request_key text NOT NULL, digest text NOT NULL,
  units integer NOT NULL, prepared_generation integer NOT NULL, state text NOT NULL
);
CREATE TABLE contract_restore_input.outbox (
  scope text PRIMARY KEY, actor text NOT NULL, request_key text NOT NULL, digest text NOT NULL,
  declared_generation integer NOT NULL, emitter text NOT NULL, units integer NOT NULL, state text NOT NULL
);
COMMIT;
SQL
load_contract_authority() {
  local scopes=$1 intents=$2 outbox=$3
  {
    printf '%s\n' 'BEGIN;' 'TRUNCATE contract_restore_input.scopes, contract_restore_input.intents, contract_restore_input.outbox;' \
      'COPY contract_restore_input.scopes FROM STDIN WITH (FORMAT csv);'
    cat "$scopes"
    printf '%s\n' '\.' 'COPY contract_restore_input.intents FROM STDIN WITH (FORMAT csv);'
    cat "$intents"
    printf '%s\n' '\.' 'COPY contract_restore_input.outbox FROM STDIN WITH (FORMAT csv);'
    cat "$outbox"
    printf '%s\n' '\.' 'COMMIT;'
  } | contract_restore -q
}
# The authoritative source for THIS TEST is the original local cluster after
# interruption/stop, not the restored backup. Validate exact two-scope fixture
# completeness and compare the intent identity and generation before applying
# a current synthetic snapshot. Unknown remains held, not replayed.
cat >"$run/contract-reconcile.sql" <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM contract_restore_input.scopes) <> 2
     OR (SELECT count(*) FROM contract_restore_input.intents) <> 2
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.scope_state WHERE active OR NOT quarantined)
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.grant_state WHERE active)
     OR EXISTS (SELECT 1 FROM storage_contract_fixture.local_outbox WHERE scope IN ('project-j','project-k'))
     OR (SELECT count(*) FROM contract_restore_input.outbox) <> (SELECT count(*) FROM contract_restore_input.intents WHERE state='unknown')
     OR EXISTS (
       SELECT 1 FROM contract_restore_input.outbox o
       LEFT JOIN contract_restore_input.intents i USING(scope)
       LEFT JOIN contract_restore_input.scopes c USING(scope)
       WHERE i.scope IS NULL OR c.scope IS NULL OR i.state <> 'unknown' OR o.state <> 'declared'
         OR o.actor <> i.actor OR o.request_key <> i.request_key OR o.digest <> i.digest
         OR o.declared_generation <> i.prepared_generation OR o.emitter <> c.emitter OR o.units <> i.units
     )
     OR EXISTS (
       SELECT 1 FROM contract_restore_input.scopes c
       LEFT JOIN storage_contract_fixture.scope_state s USING(scope)
       LEFT JOIN contract_restore_input.intents i USING(scope)
       WHERE c.scope NOT IN ('project-j','project-k') OR s.scope IS NULL OR i.scope IS NULL
          OR s.generation+1 <> c.generation OR c.active OR NOT c.quarantined
          OR c.spent <> 0 OR c.emitter <> s.emitter OR i.prepared_generation <> s.generation
          OR i.state NOT IN ('unknown','refused-before-departure')
          OR c.reserved <> CASE WHEN i.state='unknown' THEN i.units ELSE 0 END
     )
     OR EXISTS (
       SELECT 1 FROM contract_restore_input.intents c
       LEFT JOIN storage_contract_fixture.intent i ON i.scope=c.scope AND i.actor=c.actor AND i.request_key=c.request_key
       WHERE c.scope NOT IN ('project-j','project-k') OR i.scope IS NULL OR i.digest <> c.digest OR i.units <> c.units
          OR i.prepared_generation <> c.prepared_generation OR i.state <> 'prepared'
     ) THEN RAISE EXCEPTION 'fixture_restore_authority_stale_or_incomplete'; END IF;
  UPDATE storage_contract_fixture.scope_state s SET generation=c.generation,reserved=c.reserved,
    spent=c.spent, emitter=c.emitter FROM contract_restore_input.scopes c WHERE s.scope=c.scope;
  UPDATE storage_contract_fixture.intent i SET state=c.state FROM contract_restore_input.intents c
    WHERE i.scope=c.scope AND i.actor=c.actor AND i.request_key=c.request_key;
  INSERT INTO storage_contract_fixture.local_outbox
    SELECT scope,actor,request_key,digest,declared_generation,emitter,units,state FROM contract_restore_input.outbox;
END $$;
SQL

# The old snapshot cannot release a hold or restore an active flag. The
# rejection rolls back only this input attempt, not the prior quarantine.
load_contract_authority "$run/contract-scope-stale.csv" "$run/contract-intent-stale.csv" "$run/contract-outbox-stale.csv"
if contract_restore --single-transaction -f "$run/contract-reconcile.sql" >"$run/contract-stale-reconcile.log" 2>&1; then
  echo 'Restored stale authority unexpectedly accepted.' >&2
  exit 1
fi
grep -q 'ERROR:  fixture_restore_authority_stale_or_incomplete' "$run/contract-stale-reconcile.log" || { cat "$run/contract-stale-reconcile.log" >&2; exit 1; }
[[ "$(contract_restore -c "SELECT s.scope,s.generation,s.active,s.quarantined,s.reserved,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-j','project-k') ORDER BY s.scope")" \
  == $'project-j|1|f|t|40|prepared\nproject-k|1|f|t|40|prepared' ]]
load_contract_authority "$run/contract-scope-current.csv" "$run/contract-intent-current.csv" "$run/contract-outbox-stale.csv"
if contract_restore --single-transaction -f "$run/contract-reconcile.sql" >"$run/contract-missing-outbox.log" 2>&1; then
  echo 'Missing current outbox unexpectedly accepted.' >&2
  exit 1
fi
grep -q 'ERROR:  fixture_restore_authority_stale_or_incomplete' "$run/contract-missing-outbox.log" || { cat "$run/contract-missing-outbox.log" >&2; exit 1; }
[[ "$(contract_restore -c "SELECT count(*) FROM storage_contract_fixture.local_outbox WHERE scope IN ('project-j','project-k')")" == '0' ]]
load_contract_authority "$run/contract-scope-current.csv" "$run/contract-intent-current.csv" "$run/contract-outbox-current.csv"
contract_restore --single-transaction -f "$run/contract-reconcile.sql"
[[ "$(contract_restore -c "SELECT s.scope,s.generation,s.active,s.quarantined,s.reserved,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
  WHERE s.scope IN ('project-j','project-k') ORDER BY s.scope")" \
  == $'project-j|2|f|t|0|refused-before-departure\nproject-k|2|f|t|40|unknown' ]]
[[ "$(contract_restore -c "SELECT scope,state,units FROM storage_contract_fixture.local_outbox WHERE scope IN ('project-j','project-k')")" == 'project-k|declared|40' ]]
[[ "$(contract_restore -c "SELECT count(*) FROM storage_contract_fixture.scope_state WHERE active OR NOT quarantined")" == '0' ]]
[[ "$(contract_restore -c "SELECT count(*) FROM storage_contract_fixture.grant_state WHERE active")" == '0' ]]
[[ "$(contract_restore -c "SELECT storage_contract_fixture.prepare('project-k','actor-fixture','reserve-k',1,'req-one',repeat('b',64),40)")" == 'denied-authority' ]]
[[ "$(contract_restore -c "SELECT storage_contract_fixture.declare_departure('project-k','actor-fixture','depart-k',2,'req-one',repeat('b',64))")" == 'denied-authority' ]]
[[ "$(contract_restore -c "SELECT storage_contract_fixture.resume_scope('project-k','owner-fixture','stop-k',2,'missing-proof','missing-approval','emitter-next')")" == 'denied-authority' ]]
# Recheck data-plane permissions with the quarantined worker identity. No
# worker role is granted any access or resumed; only the owner observed state.
if contract_restore -q -c "SET ROLE fixture_contract_worker;
  SELECT scope,state FROM storage_contract_fixture.intent" >"$run/contract-restore-worker-final.log" 2>&1; then
  echo 'Quarantine worker unexpectedly accessed restored intentions.' >&2
  exit 1
fi
grep -q 'permission denied for schema storage_contract_fixture' "$run/contract-restore-worker-final.log"
echo 'PostgreSQL 16 contract restore fixture: genuine stale backup quarantined before current input, stale input denied, current unknown hold and outbox retained, all grants inactive; no activation.'

# Verify the new local marker remained consistent through the earlier
# settlement and recovery tests. The legacy direct SQL unknown in project-a
# predates this new declaration path and must not be used as an outbox proof.
[[ "$(sql softory_outbox_verify -c "SELECT o.scope,o.request_key,o.state,o.units FROM storage_contract_fixture.local_outbox o
  WHERE o.scope IN ('project-d','project-g','project-h') ORDER BY o.scope,o.request_key")" \
  == $'project-d|req-one|reconciled|40\nproject-g|req-one|reconciled|40\nproject-h|req-one|reconciled|40\nproject-h|req-two|reconciled|20' ]]

# Trusted fixture-only sender process, no provider connection, untrusted code,
# command adapter or live transport. The only allowed operation is the fixed
# local SQL declaration below. The worker waits on a private FIFO using a
# shell builtin when idle. Each SQL subprocess completes before its marker.
[[ "$(sql softory_local_sender_setup -c "SELECT storage_contract_fixture.prepare('project-l','actor-fixture','reserve-l',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
mkfifo "$run/sender-fixture-gate"
exec {sender_gate}<>"$run/sender-fixture-gate"
(
  printf '%s\n' "$BASHPID" >"$run/sender-fixture.pid"
  for slot in 1 2; do
    IFS= read -r command <&"$sender_gate" || exit 2
    [[ "$command" == 'declare' ]] || exit 2
    response=$(sql softory_local_sender -c "SELECT storage_contract_fixture.declare_departure('project-l','actor-fixture','depart-l',1,'req-one',repeat('a',64))")
    printf '%s\n' "$response" >"$run/sender-fixture-result-$slot"
  done
  # The worker is deliberately still present after the second refusal.
  # No descendants or external operations remain: await another input.
  IFS= read -r unused <&"$sender_gate"
  exit 2
) &
worker_a=$!

wait_marker() {
  local file=$1 expected=$2 deadline=$((SECONDS + 7))
  while (( SECONDS < deadline )); do
    if [[ -f "$file" && "$(cat "$file")" == "$expected" ]]; then return 0; fi
    if ! kill -0 "$worker_a" 2>/dev/null; then
      echo 'Synthetic sender exited before its marker.' >&2
      return 1
    fi
    sleep 0.05
  done
  echo 'Synthetic sender marker timed out.' >&2
  return 1
}
wait_marker "$run/sender-fixture.pid" "$worker_a"
sender_pid=$worker_a
emitter="fixture-sender-$sender_pid"
closure="closure-l-$sender_pid"
# Trusted fixture binds the emitter to its observed child PID BEFORE the
# first declaration. This is not a real caller-authentication or fencing API.
sql softory_local_sender_setup <<SQL
BEGIN;
SELECT scope FROM storage_contract_fixture.scope_state WHERE scope='project-l' FOR UPDATE;
UPDATE storage_contract_fixture.scope_state SET emitter='$emitter' WHERE scope='project-l' AND active;
COMMIT;
SQL
printf '%s\n' declare >&"$sender_gate"
wait_marker "$run/sender-fixture-result-1" unknown
[[ "$(sql softory_outbox_verify -c "SELECT o.state,o.emitter,o.declared_generation,o.units,i.state
  FROM storage_contract_fixture.local_outbox o JOIN storage_contract_fixture.intent i USING(scope,actor,request_key)
  WHERE o.scope='project-l'")" == "declared|$emitter|1|40|unknown" ]]
[[ "$(sql softory_local_sender_setup -c "SELECT storage_contract_fixture.stop_scope('project-l','owner-fixture','stop-l',1)")" == 'stopped' ]]
# The exact old worker remains alive but its old authority cannot emit another
# local declaration. It receives and finishes one controlled duplicate attempt.
kill -0 "$sender_pid"
printf '%s\n' declare >&"$sender_gate"
wait_marker "$run/sender-fixture-result-2" denied-authority
[[ "$(sql softory_outbox_verify -c "SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-l'")" == '40' ]]
[[ "$(sql softory_outbox_verify -c "SELECT count(*) FROM storage_contract_fixture.local_outbox WHERE scope='project-l'")" == '1' ]]
kill -0 "$sender_pid"
# Terminate this trusted, idle child and wait for its observed exit. No generic
# host process is selected. The fixture cannot claim closure of other emitters.
kill -TERM "$sender_pid"
sender_status=0
wait "$sender_pid" || sender_status=$?
[[ "$sender_status" == 143 ]]
if kill -0 "$sender_pid" 2>/dev/null; then
  echo 'Synthetic sender PID still exists after reaping.' >&2
  exit 1
fi
worker_a=
exec {sender_gate}>&-

# Only now record the separately attributed, PID-correlated synthetic closure.
# No grant/evidence is derived by the worker or from the process's exit status
# alone; setup explicitly supplies fixture authorities and no real transport.
sql softory_local_sender_setup <<'SQL'
BEGIN;
SELECT scope FROM storage_contract_fixture.scope_state WHERE scope='project-l' FOR UPDATE;
INSERT INTO storage_contract_fixture.grant_state VALUES
  ('close-l','project-l','closure-observer','fixture.close-proof',2,true),
  ('settle-l','project-l','terminal-observer','fixture.settle',2,true);
COMMIT;
SQL
settle_l="SELECT storage_contract_fixture.settle('project-l','terminal-observer','settle-l',2,'actor-fixture','req-one',repeat('a',64),1,'$closure','observation-one','known-no-effect',0);"
[[ "$(sql softory_outbox_verify -c "$settle_l")" == 'denied-closure' ]]
[[ "$(sql softory_outbox_verify -c "SELECT storage_contract_fixture.record_closure('project-l','closure-observer','close-l',2,'$emitter','$closure')")" == 'closed' ]]

# A durable marker corrupted inside a test transaction must not release a
# reservation even after closure. Roll back the synthetic fault deliberately.
sql softory_outbox_tamper <<SQL
BEGIN;
UPDATE storage_contract_fixture.local_outbox SET digest=repeat('b',64) WHERE scope='project-l';
DO \$\$ BEGIN
  IF storage_contract_fixture.settle('project-l','terminal-observer','settle-l',2,'actor-fixture','req-one',repeat('a',64),1,'$closure','observation-one','known-no-effect',0) <> 'denied-outbox'
     OR (SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-l') <> 40 THEN
    RAISE EXCEPTION 'fixture outbox tamper not refused';
  END IF;
END \$\$;
ROLLBACK;
SQL
[[ "$(sql softory_outbox_verify -c "$settle_l")" == 'reconciled' ]]
[[ "$(sql softory_outbox_verify -c "$settle_l")" == 'reconciled' ]]
[[ "$(sql softory_outbox_verify -c "SELECT s.active,s.quarantined,s.reserved,s.spent,s.closure_proof,o.state,i.state
  FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.local_outbox o USING(scope)
  JOIN storage_contract_fixture.intent i ON i.scope=o.scope AND i.actor=o.actor AND i.request_key=o.request_key
  WHERE s.scope='project-l'")" == "f|t|0|0|$closure|reconciled|reconciled" ]]
echo 'PostgreSQL 16 local outbox and sender fixture: atomic declaration retained through interruption/restore, old sender refused, exact trusted child terminated/reaped before synthetic closure, tampered marker refused; no transport.'

# Test a deliberately contradictory marker created by privileged fixture setup:
# a prepared row has an outbox declaration. Stop still closes the scope but
# must not release that hold. The synthetic corruption is rolled back.
[[ "$(sql softory_outbox_anomaly -c "SELECT storage_contract_fixture.prepare('project-m','actor-fixture','reserve-m',1,'req-one',repeat('a',64),40)")" == 'prepared' ]]
sql softory_outbox_anomaly <<'SQL'
BEGIN;
SELECT scope FROM storage_contract_fixture.scope_state WHERE scope='project-m' FOR UPDATE;
INSERT INTO storage_contract_fixture.local_outbox VALUES ('project-m','actor-fixture','req-one',repeat('a',64),1,'fixture-emitter',40,'declared');
DO $$ BEGIN
  IF storage_contract_fixture.stop_scope('project-m','owner-fixture','stop-m',1) <> 'stopped-anomaly' THEN
    RAISE EXCEPTION 'fixture anomaly not reported';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope)
    JOIN storage_contract_fixture.local_outbox o USING(scope,actor,request_key)
    WHERE s.scope='project-m' AND NOT s.active AND s.quarantined AND s.generation=2
      AND s.reserved=40 AND i.state='prepared' AND o.state='declared') THEN
    RAISE EXCEPTION 'fixture anomaly released a hold or left scope active';
  END IF;
END $$;
ROLLBACK;
SQL
[[ "$(sql softory_outbox_anomaly -c "SELECT s.active,s.quarantined,s.reserved,i.state FROM storage_contract_fixture.scope_state s JOIN storage_contract_fixture.intent i USING(scope) WHERE s.scope='project-m'")" == 't|f|40|prepared' ]]
[[ "$(sql softory_outbox_anomaly -c "SELECT count(*) FROM storage_contract_fixture.local_outbox WHERE scope='project-m'")" == '0' ]]
[[ "$(sql softory_outbox_anomaly -c "SELECT storage_contract_fixture.stop_scope('project-m','owner-fixture','stop-m',1)")" == 'stopped' ]]
[[ "$(sql softory_outbox_anomaly -c "SELECT reserved FROM storage_contract_fixture.scope_state WHERE scope='project-m'")" == '0' ]]
echo 'PostgreSQL 16 contradictory-outbox fixture: stop closed scope, retained contradictory hold; synthetic corruption rolled back.'
