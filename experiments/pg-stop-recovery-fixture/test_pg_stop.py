import concurrent.futures
import copy
import secrets
import sqlite3
import subprocess
from pathlib import Path
import threading
import unittest

from pg_stop import (PSQL, LocalPG, PGLedger, state_for, mission, closure_grant, closure_receipt,
                     effect_receipt, canonical, BOUND, ACTUAL, SCOPE, KEY, DIGEST)
from test_stop_recovery import start, provider_rows, TARGET, OTHER


class PGStopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pg = LocalPG()
        cls.pg.initialize()

    def begin(self, endpoint):
        key = secrets.token_hex(16)
        self.pg.insert(key, state_for(TARGET))
        ledger = PGLedger(self.pg, key, endpoint, TARGET)
        self.assertEqual(ledger.send_effect_once(), "unknown")
        self.assertEqual(ledger.snapshot()[1]["mission"], mission(1, "active", "unknown"))
        return ledger

    def reopen(self, old, target=TARGET, endpoint=None):
        return PGLedger(LocalPG(), old.key, endpoint or old.endpoint, target)

    def verify_hold(self, ledger, generation=1):
        self.assertEqual(ledger.snapshot()[1]["mission"], mission(generation, "suspended", "unknown"))

    def close(self, ledger, mode_result="unknown"):
        actions = []
        rpc = ledger._rpc
        def observed(message):
            actions.append(message["action"])
            return rpc(message)
        ledger._rpc = observed
        self.assertEqual(ledger.stop(), mode_result)
        self.assertEqual(actions, ["close"])
        self.verify_hold(ledger)
        self.assertEqual(ledger.stop(), "refused")
        self.assertEqual(actions, ["close"])
        return ledger.snapshot()[1]["intent"]["nonce"]

    def effect_proof(self, nonce):
        return effect_receipt(TARGET, nonce, "applied", ACTUAL)

    def actual_observer(self, ledger, action, callback):
        original = ledger._rpc
        def observed(message):
            reply = original(message)
            if message["action"] == action:
                self.assertIsNotNone(reply)
                self.assertIn(reply["status"], ("closed", "terminal"))
                callback()
            return reply
        ledger._rpc = observed

    def test_postcommit_lost_stop_ack_and_fresh_connection_settlement(self):
        with start("drop-ack") as (_, endpoint, provider_db, _):
            initial = self.begin(endpoint)
            nonce = self.close(initial)
            self.assertEqual(provider_rows(provider_db),
                             ((2, 0), [(KEY, DIGEST, ACTUAL)], [(KEY, DIGEST, "applied", ACTUAL)],
                              [(SCOPE, TARGET, nonce, 1, 2)]))
            fresh = self.reopen(initial)
            acts = []
            rpc = fresh._rpc
            def record(message):
                acts.append(message["action"])
                return rpc(message)
            fresh._rpc = record
            self.assertEqual(fresh.stop(), "refused")
            self.assertEqual(fresh._stop_handoff(nonce), "refused")
            self.assertEqual(fresh.reconcile_close(closure_grant(TARGET, "observe-close")), "closed-observed")
            self.verify_hold(fresh, 2)
            fresh_again = self.reopen(fresh)
            self.assertEqual(fresh.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "reconciled")
            self.assertEqual(acts, ["observe-close", "observe-effect"])
            self.assertEqual(fresh_again.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "reconciled")
            self.assertEqual(initial.snapshot()[1]["mission"],
                             mission(2, "suspended", "reconciled", 0, ACTUAL, self.effect_proof(nonce)))

    def test_precommit_lost_stop_ack_holds_no_retry(self):
        with start("drop-before-commit") as (_, endpoint, provider_db, _):
            ledger = self.begin(endpoint)
            nonce = self.close(ledger)
            self.assertEqual(provider_rows(provider_db)[0], (1, 1))
            self.assertEqual(provider_rows(provider_db)[3], [])
            fresh = self.reopen(ledger)
            actions = []
            rpc = fresh._rpc
            def record(message):
                actions.append(message["action"])
                return rpc(message)
            fresh._rpc = record
            self.assertEqual(fresh.stop(), "refused")
            self.assertEqual(fresh._stop_handoff(nonce), "refused")
            self.assertEqual(fresh.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.assertEqual(fresh.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "refused")
            self.assertEqual(actions, ["observe-close"])
            self.verify_hold(fresh)

    def test_pre_handoff_fresh_object_has_no_ticket(self):
        with start("ack") as (_, endpoint, provider_db, _):
            ledger = self.begin(endpoint)
            nonce = ledger.prepare_close()
            fresh = self.reopen(ledger)
            self.assertEqual(fresh._stop_handoff(nonce), "refused")
            self.assertEqual(fresh.stop(), "refused")
            self.assertEqual(fresh.reconcile_close(closure_grant(TARGET, "observe-close")), "refused")
            self.verify_hold(fresh)
            self.assertEqual(provider_rows(provider_db)[0], (1, 1))

    def test_two_real_observations_before_two_concurrent_cas(self):
        with start("drop-ack") as (_, endpoint, _, _):
            ledger = self.begin(endpoint)
            nonce = self.close(ledger)
            a, b = self.reopen(ledger), self.reopen(ledger)
            barrier = threading.Barrier(2, timeout=6)
            for x in (a, b):
                self.actual_observer(x, "observe-close", barrier.wait)
            with concurrent.futures.ThreadPoolExecutor(2) as pool:
                results = list(pool.map(lambda x: x.reconcile_close(closure_grant(TARGET, "observe-close")), (a, b)))
            self.assertCountEqual(results, ["closed-observed", "refused"])
            self.verify_hold(ledger, 2)
            a, b = self.reopen(ledger), self.reopen(ledger)
            barrier = threading.Barrier(2, timeout=6)
            for x in (a, b):
                self.actual_observer(x, "observe-effect", barrier.wait)
            with concurrent.futures.ThreadPoolExecutor(2) as pool:
                results = list(pool.map(lambda x: x.settle(self.effect_proof(nonce),
                                        closure_grant(TARGET, "observe-effect")), (a, b)))
            self.assertCountEqual(results, ["reconciled", "refused"])
            self.assertEqual(ledger.snapshot()[1]["mission"]["spent"], ACTUAL)
            self.assertEqual(ledger.snapshot()[1]["mission"]["reserved"], 0)

    def test_mutation_after_real_closure_and_effect_observation(self):
        for action in ("observe-close", "observe-effect"):
            for field in ("target", "nonce", "terminal", "grant", "aba"):
                with self.subTest(action=action, field=field), start("drop-ack") as (_, endpoint, _, _):
                    ledger = self.begin(endpoint)
                    nonce = self.close(ledger)
                    if action == "observe-effect":
                        self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "closed-observed")
                    fresh = self.reopen(ledger)
                    def mutate():
                        independent = self.reopen(ledger)
                        before = independent.snapshot()
                        changed = copy.deepcopy(before[1])
                        if field == "target":
                            changed["target"] = OTHER
                        elif field in ("nonce", "aba"):
                            changed["intent"]["nonce"] = OTHER
                        elif field == "terminal":
                            changed["mission"]["terminal"] = {"status": "wrong"}
                        else:
                            changed["grants"][action]["revoked"] = True
                        self.assertTrue(independent._cas(before, changed))
                        if field == "aba":
                            self.assertTrue(independent._cas(independent.snapshot(), before[1]))
                    self.actual_observer(fresh, action, mutate)
                    if action == "observe-close":
                        result = fresh.reconcile_close(closure_grant(TARGET, action))
                    else:
                        result = fresh.settle(self.effect_proof(nonce), closure_grant(TARGET, action))
                    self.assertEqual(result, "refused")
                    self.assertEqual(fresh.snapshot()[1]["mission"]["reserved"], BOUND)
                    self.assertEqual(fresh.snapshot()[1]["mission"]["spent"], 0)

    def test_other_provider_and_missing_closure(self):
        with start("drop-ack") as (_, endpoint, _, _), start("ack", OTHER) as (_, other, _, _):
            ledger = self.begin(endpoint)
            nonce = self.close(ledger)
            alternate = self.reopen(ledger, endpoint=other)
            self.assertEqual(alternate.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.verify_hold(ledger)
            self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "closed-observed")
            self.assertEqual(alternate.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "refused")
            self.verify_hold(ledger, 2)

    def test_ack_is_not_authority_and_wrong_grant_rejected(self):
        with start("ack") as (_, endpoint, _, _):
            ledger = self.begin(endpoint)
            nonce = self.close(ledger, "ack-received")
            self.verify_hold(ledger)
            self.assertEqual(ledger.reconcile_close(closure_grant(OTHER, "observe-close")), "refused")
            self.assertEqual(ledger.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "refused")
            self.verify_hold(ledger)

    def test_missing_provider_closure_cannot_settle(self):
        with start("drop-ack") as (_, endpoint, provider_db, _):
            ledger = self.begin(endpoint)
            nonce = self.close(ledger)
            self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "closed-observed")
            # Deliberate trusted fixture corruption, never production repair.
            with sqlite3.connect(provider_db) as db:
                db.execute("DELETE FROM closure_record")
            self.assertEqual(provider_rows(provider_db)[0], (2, 0))
            self.assertEqual(ledger.settle(self.effect_proof(nonce), closure_grant(TARGET, "observe-effect")), "refused")
            self.verify_hold(ledger, 2)

    def test_pg_commit_then_local_ack_lost_before_stop_handoff(self):
        with start("ack") as (_, endpoint, provider_db, _):
            ledger = self.begin(endpoint)
            nonce = ledger.prepare_close()
            original = ledger._cas
            def lose_after_commit(before, after):
                self.assertTrue(original(before, after))
                raise RuntimeError("fixture client lost SQL response after real COMMIT")
            ledger._cas = lose_after_commit
            ledger._rpc = lambda _: self.fail("STOP emitted after uncertain PostgreSQL commit")
            with self.assertRaises(RuntimeError):
                ledger._stop_handoff(nonce)
            fresh = self.reopen(ledger)
            self.assertEqual(fresh.snapshot()[1]["intent"]["attempted"], 1)
            self.assertEqual(fresh.stop(), "refused")
            self.assertEqual(fresh._stop_handoff(nonce), "refused")
            self.assertEqual(fresh.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.verify_hold(fresh)
            self.assertEqual(provider_rows(provider_db)[0], (1, 1))
            self.assertEqual(provider_rows(provider_db)[3], [])

    def test_pg_real_rollback_before_stop_handoff(self):
        with start("ack") as (_, endpoint, provider_db, _):
            ledger = self.begin(endpoint)
            nonce = ledger.prepare_close()
            def rollback_before_commit(before, after):
                # Force a real transaction failure only AFTER the attempted
                # update has returned the expected new revision to psql.
                # psql ON_ERROR_STOP exits and server rolls back the transaction.
                command = [PSQL, "-X", "-w", "-qAt", "-h", self.pg.socket, "-U", self.pg.user,
                           "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
                for key, value in (("id", ledger.key), ("rev", str(before[0])),
                                   ("before", canonical(before[1])), ("after", canonical(after))):
                    command.extend(("-v", key + "=" + value))
                result = subprocess.run(command, input="""BEGIN;
                  UPDATE pg_stop_fixture SET rev=rev+1,state=:'after'::jsonb
                    WHERE id=:'id' AND rev=:'rev'::bigint AND state=:'before'::jsonb
                    RETURNING rev;
                  SELECT 1/0;
                  COMMIT;""", capture_output=True, text=True, timeout=8,
                  env={"PATH": "/usr/bin:/bin", "LC_ALL": "C", "PGCONNECT_TIMEOUT": "3"})
                self.assertEqual(result.returncode, 3)
                self.assertEqual(result.stdout.strip(), str(before[0]+1))
                self.assertIn("division by zero", result.stderr)
                raise RuntimeError("actual PostgreSQL rollback observed")
            ledger._cas = rollback_before_commit
            ledger._rpc = lambda _: self.fail("STOP emitted after SQL refusal")
            before = ledger.snapshot()
            with self.assertRaises(RuntimeError):
                ledger._stop_handoff(nonce)
            fresh = self.reopen(ledger)
            self.assertEqual(fresh.snapshot(), before)
            self.assertEqual(fresh.snapshot()[1]["intent"]["attempted"], 0)
            self.assertEqual(fresh.stop(), "refused")
            self.assertEqual(fresh._stop_handoff(nonce), "refused")
            self.assertEqual(fresh.reconcile_close(closure_grant(TARGET, "observe-close")), "refused")
            self.verify_hold(fresh)
            self.assertEqual(provider_rows(provider_db)[0], (1, 1))
            self.assertEqual(provider_rows(provider_db)[3], [])


class LifecycleTests(unittest.TestCase):
    def shell(self, body):
        # Source-only mocked control, no actual cluster or filesystem cleanup.
        runner = str(Path(__file__).with_name("run.sh"))
        return subprocess.run(["bash", "-c", 'source "$1"; shift; ' + body, "fixture", runner],
                              capture_output=True, text=True, timeout=5)

    def test_ambiguous_start_never_stops_or_removes(self):
        for identity in ("", "expected"):
            with self.subTest(identity=identity):
                result = self.shell("start_attempted=1; owned_identity='" + identity + "'; "
                    "cluster_identity(){ return 2; }; pg_control(){ echo forbidden-stop; }; "
                    "remove_scratch(){ echo forbidden-remove; }; finalize")
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stdout, "")

    def test_wrong_identity_or_unknown_status_never_stops(self):
        for body in ("cluster_identity(){ echo other; }; pg_control(){ echo forbidden; };",
                     "cluster_identity(){ echo expected; }; pg_control(){ [[ $1 == status ]] && return 2; echo forbidden; };"):
            result = self.shell("start_attempted=1; owned_identity=expected; " + body +
                                "remove_scratch(){ echo forbidden-remove; }; finalize")
            self.assertEqual(result.returncode, 2)
            self.assertEqual(result.stdout, "")

    def test_stop_failure_or_unproven_poststop_status_no_removal(self):
        for status_after in (0, 2, 4):
            result = self.shell("start_attempted=1; owned_identity=expected; run=/nonexistent; "
                "cluster_identity(){ echo expected; }; stopped=0; "
                "pg_control(){ if [[ $1 == status ]]; then if ((stopped)); then return " + str(status_after) +
                "; else return 0; fi; else stopped=1; echo stop; fi; }; "
                "remove_scratch(){ echo forbidden-remove; }; finalize")
            self.assertEqual(result.returncode, 2)
            self.assertEqual(result.stdout, "stop\n")
        result = self.shell("start_attempted=1; owned_identity=expected; cluster_identity(){ echo expected; }; "
                            "pg_control(){ [[ $1 == status ]] && return 0; return 2; }; "
                            "remove_scratch(){ echo forbidden-remove; }; finalize")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stdout, "")

    def test_pass_requires_confirmed_cleanup(self):
        result = self.shell("suite_pass=1; finalize(){ return 2; }; cleanup")
        self.assertEqual(result.returncode, 2)
        self.assertNotIn("PASS", result.stdout)
        result = self.shell("suite_pass=1; finalize(){ echo cleanup; }; cleanup")
        self.assertEqual(result.returncode, 0)
        self.assertLess(result.stdout.index("cleanup"), result.stdout.index("PASS"))

    def test_confirmed_own_stop_and_status_allow_cleanup(self):
        result = self.shell("start_attempted=1; owned_identity=expected; run=/nonexistent; "
            "cluster_identity(){ echo expected; }; stopped=0; "
            "pg_control(){ if [[ $1 == status ]]; then if ((stopped)); then return 3; else return 0; fi; "
            "else stopped=1; echo stop; fi; }; "
            "remove_scratch(){ echo removed; }; finalize")
        self.assertEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "stop\nremoved\n")
