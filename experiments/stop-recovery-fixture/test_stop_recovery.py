import concurrent.futures
import json
import multiprocessing
import signal
import socket
import sqlite3
import tempfile
import threading
import unittest
from contextlib import contextmanager, closing
from pathlib import Path

from stop_recovery import (ClosingLedger, run_provider, run_stop_client, closure_grant,
                           closure_request, closure_receipt, close_ack, HOLD)
from fixture import (rpc, request, grant, receipt, SCOPE, KEY, DIGEST,
                     BOUND, ACTUAL, REFUSED, UNKNOWN)


TARGET = "1" * 32
OTHER = "2" * 32
STOPPED_HOLD = (2, "suspended", BOUND, 0, "unknown")
EFFECT = [(KEY, DIGEST, ACTUAL)]
TERMINAL = [(KEY, DIGEST, "applied", ACTUAL)]


def cleanup(process):
    if process.is_alive():
        process.terminate()
    process.join(5)
    if process.is_alive():
        process.kill()
        process.join(5)
        raise RuntimeError("fixture child failed bounded termination")


@contextmanager
def start(mode):
    with tempfile.TemporaryDirectory(prefix="softory-stop-ack-") as root:
        path = Path(root)
        endpoint = str(path / "provider.sock")
        provider_db = str(path / "provider.sqlite")
        client_db = str(path / "mission.sqlite")
        ctx = multiprocessing.get_context("spawn")
        reader, writer = ctx.Pipe(duplex=False)
        process = ctx.Process(target=run_provider, args=(endpoint, provider_db, TARGET, mode, writer))
        process.start()
        writer.close()
        try:
            if not reader.poll(5) or reader.recv() != "ready":
                raise RuntimeError("fixture provider did not start")
            yield ctx, endpoint, provider_db, client_db
        finally:
            reader.close()
            cleanup(process)


@contextmanager
def start_client(ctx, path, point):
    reader, writer = ctx.Pipe(duplex=False)
    release_reader, release_writer = ctx.Pipe(duplex=False)
    p = ctx.Process(target=run_stop_client, args=(path, TARGET, point, writer, release_reader))
    p.start()
    writer.close()
    release_reader.close()
    try:
        yield p, reader, release_writer
    finally:
        cleanup(p)
        reader.close()
        release_writer.close()


def provider_rows(path):
    with closing(sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True)) as db:
        return (db.execute("SELECT generation,active FROM authority").fetchone(),
                db.execute("SELECT request_key,digest,units FROM effects").fetchall(),
                db.execute("SELECT request_key,digest,result,actual FROM terminal").fetchall(),
                db.execute("SELECT scope,target,nonce,historical_generation,observed_generation FROM closure_record").fetchall())


def intent(path):
    with closing(sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True)) as db:
        return db.execute("""SELECT target,nonce,historical_generation,observed_generation,state,attempted,observation
                             FROM close_intent""").fetchone()


class StopRecoveryTests(unittest.TestCase):
    def begin(self, path):
        ledger = ClosingLedger(path, TARGET)
        self.assertEqual(ledger.send_once(), "unknown")
        self.assertEqual(ledger.state(), (1, "active", BOUND, 0, "unknown"))
        self.assertIsNone(intent(path))
        return ledger

    def stop_record(self, path, attempted=1):
        row = intent(path)
        self.assertIsNotNone(row)
        target, nonce, old, new, state, sent, obs = row
        self.assertEqual((target, old, new, state, sent, obs), (TARGET, 1, 2, "pending", attempted, None))
        self.assertRegex(nonce, r"^[0-9a-f]{32}$")
        return nonce

    def stopped_rows(self, path, nonce):
        self.assertEqual(provider_rows(path), ((2, 0), EFFECT, TERMINAL, [(SCOPE, TARGET, nonce, 1, 2)]))

    def active_rows(self, path):
        self.assertEqual(provider_rows(path), ((1, 1), EFFECT, TERMINAL, []))

    def complete(self, ledger, endpoint, provider_db, client_db, nonce):
        self.assertEqual(ledger.state(), HOLD)
        self.stopped_rows(provider_db, nonce)
        self.assertEqual(ledger.stop(), "refused")
        self.assertEqual(ledger._send_new_close(nonce), "refused")
        self.assertEqual(ledger.send_once(), "refused")
        # No settlement even though the provider effect is already real.
        self.assertEqual(ledger.settle(receipt("applied", ACTUAL, 2), grant("inspect", 2)), "refused")
        self.assertEqual(rpc(endpoint, request("submit", 1)), REFUSED)
        self.assertEqual(rpc(endpoint, request("submit", 2)), REFUSED)
        self.assertEqual(rpc(endpoint, request("stop", 1)), REFUSED)
        self.assertEqual(rpc(endpoint, closure_request(TARGET, nonce, "close")), REFUSED)
        self.assertEqual(rpc(endpoint, closure_request(TARGET, nonce, "observe-close")),
                         closure_receipt(TARGET, nonce))
        self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "closed-observed")
        self.assertEqual(ledger.state(), STOPPED_HOLD)
        self.assertEqual(intent(client_db), (TARGET, nonce, 1, 2, "observed", 1,
                                             json.dumps(closure_receipt(TARGET, nonce),
                                                        sort_keys=True, separators=(",", ":"))))
        self.stopped_rows(provider_db, nonce)
        self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "refused")
        terminal = rpc(endpoint, request("inspect", 2))
        self.assertEqual(terminal, receipt("applied", ACTUAL, 2))
        self.assertEqual(ledger.settle(terminal, grant("inspect", 2)), "reconciled")
        self.assertEqual(ledger.state(), (2, "suspended", 0, ACTUAL, "reconciled"))
        reopened = ClosingLedger(client_db, TARGET)
        self.assertEqual(reopened.settle(terminal, grant("inspect", 2)), "reconciled")
        self.assertEqual(reopened.stop(), "refused")
        self.assertEqual(reopened.send_once(), "refused")
        self.stopped_rows(provider_db, nonce)

    def test_stop_commits_then_socket_closes_without_ack(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            # New object from real persisted state, no resend.
            self.complete(ClosingLedger(client_db, TARGET), endpoint, provider_db, client_db, nonce)

    def test_close_received_before_commit_then_socket_closes(self):
        with start("drop-before-commit") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            self.active_rows(provider_db)
            reopened = ClosingLedger(client_db, TARGET)
            self.assertEqual(reopened.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.assertEqual(reopened.state(), HOLD)
            self.assertEqual(reopened.stop(), "refused")
            self.assertEqual(reopened._send_new_close(nonce), "refused")
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(reopened.settle(receipt("applied", ACTUAL, 2), grant("inspect", 2)), "refused")
            self.active_rows(provider_db)

    def terminate_at(self, ctx, client_db, point):
        with start_client(ctx, client_db, point) as (p, reader, release):
            self.assertTrue(reader.poll(5), "fixture client did not reach stop barrier")
            marker = reader.recv()
            self.assertEqual(marker, {"point": point, "pid": p.pid})
            self.assertTrue(p.is_alive())
            # No release sent. Independently terminate the exact owned PID.
            p.terminate()
            p.join(5)
            self.assertFalse(p.is_alive())
            self.assertEqual(p.exitcode, -signal.SIGTERM)

    def test_client_dies_before_stop_handoff(self):
        with start("ack") as (ctx, endpoint, provider_db, client_db):
            self.begin(client_db)
            self.terminate_at(ctx, client_db, "before-stop-handoff")
            nonce = self.stop_record(client_db, attempted=0)
            self.active_rows(provider_db)
            reopened = ClosingLedger(client_db, TARGET)
            self.assertEqual(reopened.state(), HOLD)
            self.assertEqual(reopened.stop(), "refused")
            self.assertEqual(reopened._send_new_close(nonce), "refused")
            self.assertEqual(reopened.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.assertEqual(rpc(endpoint, closure_request(TARGET, nonce, "observe-close")), UNKNOWN)
            self.assertEqual(reopened.send_once(), "refused")
            self.active_rows(provider_db)

    def test_client_dies_after_stop_ack_before_reconciliation(self):
        with start("ack") as (ctx, endpoint, provider_db, client_db):
            self.begin(client_db)
            self.terminate_at(ctx, client_db, "after-stop-ack")
            nonce = self.stop_record(client_db)
            self.complete(ClosingLedger(client_db, TARGET), endpoint, provider_db, client_db, nonce)

    def test_nominal_ack_is_not_reconciliation_authority(self):
        with start("ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "ack-received")
            nonce = self.stop_record(client_db)
            self.complete(ledger, endpoint, provider_db, client_db, nonce)

    def test_wrong_observer_scope_nonce_and_ack_refused(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            correct = closure_grant(TARGET, "observe-close")
            wrong_grants = (closure_grant(TARGET, "close"), closure_grant(OTHER, "observe-close"),
                            {**correct, "generation": 1}, {**correct, "generation": 2.0},
                            {**correct, "revoked": True}, {**correct, "scope": "other"},
                            {**correct, "principal": "fixture:other"},
                            close_ack(TARGET, nonce), closure_receipt(TARGET, nonce))
            for invalid in wrong_grants:
                self.assertEqual(ledger.reconcile_close(invalid), "refused")
                self.assertEqual(ledger.state(), HOLD)
            wrong_nonce = "0" * 32 if nonce != "0" * 32 else "f" * 32
            self.assertEqual(rpc(endpoint, closure_request(TARGET, wrong_nonce, "observe-close")), UNKNOWN)
            self.assertEqual(rpc(endpoint, closure_request(OTHER, nonce, "observe-close")), REFUSED)
            good_request = closure_request(TARGET, nonce, "observe-close")
            for bad in ({**good_request, "historical_generation": True},
                        {**good_request, "observed_generation": 1},
                        {**good_request, "scope": "other"},
                        {**good_request, "grant": {**correct, "revoked": True}}):
                self.assertEqual(rpc(endpoint, bad), REFUSED)
            with self.assertRaises(ValueError):
                ClosingLedger(client_db, OTHER)
            self.stopped_rows(provider_db, nonce)
            self.complete(ledger, endpoint, provider_db, client_db, nonce)

    def test_current_generation_without_bound_record_remains_unknown(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            self.stopped_rows(provider_db, nonce)
            # Deliberate corruption of a disposable test DB only.
            with closing(sqlite3.connect(provider_db)) as db:
                db.execute("DELETE FROM closure_record")
                db.commit()
            self.assertEqual(rpc(endpoint, closure_request(TARGET, nonce, "observe-close")), UNKNOWN)
            self.assertEqual(ledger.reconcile_close(closure_grant(TARGET, "observe-close")), "unknown")
            self.assertEqual(ledger.state(), HOLD)
            self.assertEqual(provider_rows(provider_db), ((2, 0), EFFECT, TERMINAL, []))

    def test_duplicate_wire_keys_refused(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            raw = json.dumps(closure_request(TARGET, nonce, "observe-close")).encode()
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as conn:
                conn.settimeout(3)
                conn.connect(endpoint)
                conn.sendall(raw[:-1] + b',"nonce":"' + nonce.encode() + b'"}')
                conn.shutdown(socket.SHUT_WR)
                self.assertEqual(conn.recv(4096), b"")
            self.assertEqual(ledger.state(), HOLD)
            self.stopped_rows(provider_db, nonce)

    def test_two_reconciliation_connections_one_cas(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            a, b = ClosingLedger(client_db, TARGET), ClosingLedger(client_db, TARGET)
            barrier = threading.Barrier(2, timeout=5)
            def attempt(client):
                barrier.wait()
                return client.reconcile_close(closure_grant(TARGET, "observe-close"))
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                results = [pool.submit(attempt, a), pool.submit(attempt, b)]
                self.assertCountEqual([future.result(timeout=10) for future in results],
                                      ["closed-observed", "refused"])
            self.assertEqual(ledger.state(), STOPPED_HOLD)
            self.stopped_rows(provider_db, nonce)

    def test_intent_changed_during_independent_observation_cas_refuses(self):
        with start("drop-ack") as (_, endpoint, provider_db, client_db):
            ledger = self.begin(client_db)
            self.assertEqual(ledger.stop(), "unknown")
            nonce = self.stop_record(client_db)
            changed_nonce = "0" * 32 if nonce != "0" * 32 else "f" * 32
            class Stale(ClosingLedger):
                def _provider(self, message):
                    reply = super()._provider(message)
                    if message["action"] == "observe-close":
                        # Only the disposable test DB: simulate an intervening
                        # change AFTER an actual observation, BEFORE local CAS.
                        with closing(sqlite3.connect(self.path)) as db:
                            db.execute("UPDATE close_intent SET nonce=?", (changed_nonce,))
                            db.commit()
                    return reply
            stale = Stale(client_db, TARGET)
            self.assertEqual(stale.reconcile_close(closure_grant(TARGET, "observe-close")), "refused")
            self.assertEqual(stale.state(), HOLD)
            self.assertEqual(intent(client_db)[1], changed_nonce)
            self.stopped_rows(provider_db, nonce)


if __name__ == "__main__":
    unittest.main()
