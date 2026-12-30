import concurrent.futures
import copy
import secrets
import sqlite3
import threading
import unittest

from pg_stop import (LocalPG, PGLedger, state_for, mission, closure_grant, closure_receipt,
                     effect_receipt, BOUND, ACTUAL, SCOPE, KEY, DIGEST)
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
