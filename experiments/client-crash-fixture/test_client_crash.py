import json
import multiprocessing
import signal
import sqlite3
import tempfile
import unittest
from contextlib import contextmanager, closing
from pathlib import Path

from crash_fixture import CrashLedger, run_ack_provider, run_client, expected_ack
from fixture import (Ledger, rpc, request, grant, receipt, SCOPE, KEY, DIGEST,
                     BOUND, ACTUAL, REFUSED, UNKNOWN)


def cleanup(process):
    if process.is_alive():
        process.terminate()
        process.join(5)
    if process.is_alive():
        process.kill()
        process.join(5)
        raise RuntimeError("fixture child failed bounded termination")


@contextmanager
def start_provider():
    with tempfile.TemporaryDirectory(prefix="softory-client-crash-") as root:
        path = Path(root)
        socket_path = str(path / "provider.sock")
        provider_db = str(path / "provider.sqlite")
        client_db = str(path / "mission.sqlite")
        ctx = multiprocessing.get_context("spawn")
        reader, writer = ctx.Pipe(duplex=False)
        process = ctx.Process(target=run_ack_provider, args=(socket_path, provider_db, writer))
        process.start()
        writer.close()
        try:
            if not reader.poll(5) or reader.recv() != "ready":
                raise RuntimeError("fixture provider did not start")
            yield ctx, socket_path, provider_db, client_db
        finally:
            reader.close()
            cleanup(process)
            process.join(5)


@contextmanager
def start_client(ctx, path, point):
    signal_reader, signal_writer = ctx.Pipe(duplex=False)
    release_reader, release_writer = ctx.Pipe(duplex=False)
    process = ctx.Process(target=run_client, args=(path, point, signal_writer, release_reader))
    process.start()
    signal_writer.close()
    release_reader.close()
    try:
        yield process, signal_reader, release_writer
    finally:
        cleanup(process)
        process.join(5)
        signal_reader.close()
        release_writer.close()


def provider_rows(path):
    with closing(sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True)) as db:
        return (db.execute("SELECT generation,active FROM authority").fetchone(),
                db.execute("SELECT request_key,digest,units FROM effects").fetchall(),
                db.execute("SELECT request_key,digest,result,actual FROM terminal").fetchall())


def observed_ack_rows(path):
    with closing(sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True)) as db:
        return db.execute("SELECT request_key,digest,acknowledgement FROM client_ack").fetchall()


class ClientCrashTests(unittest.TestCase):
    def marker(self, process, receiver, expected):
        self.assertTrue(receiver.poll(5), "fixture client failed to reach barrier")
        actual = receiver.recv()
        self.assertEqual(actual, {"pid": process.pid, **expected})
        self.assertTrue(process.is_alive())
        return actual

    def terminate_exact(self, process, observed):
        self.assertEqual(observed["pid"], process.pid)
        self.assertTrue(process.is_alive())
        process.terminate()
        process.join(5)
        self.assertFalse(process.is_alive(), "fixture client did not terminate")
        self.assertEqual(process.exitcode, -signal.SIGTERM)

    def hold(self, ledger, phase="active", generation=1):
        self.assertEqual(ledger.state(), (generation, phase, BOUND, 0, "unknown"))

    def test_client_terminated_after_commit_before_possible_handoff(self):
        with start_provider() as (ctx, socket_path, provider_db, client_db):
            with start_client(ctx, client_db, "before-handoff") as (process, receiver, release):
                observed = self.marker(process, receiver, {"point": "reserved-before-handoff"})
                self.hold(Ledger(client_db))
                self.assertEqual(observed_ack_rows(client_db), [])
                self.assertEqual(provider_rows(provider_db), ((1,1),[],[]))
                # Do not release the explicit before-handoff barrier.
                self.terminate_exact(process, observed)
            reopened = Ledger(client_db)
            self.hold(reopened)
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), ((1,1),[],[]))
            self.assertEqual(reopened.stop(), "stopped")
            self.hold(reopened, "suspended", 2)
            self.assertEqual(rpc(socket_path, request("submit", 1)), REFUSED)
            self.assertEqual(rpc(socket_path, request("submit", 2)), REFUSED)
            self.assertEqual(rpc(socket_path, request("inspect", 1)), REFUSED)
            self.assertEqual(rpc(socket_path, request("inspect", 2)), UNKNOWN)
            # Even actual observed absence of effect in this test does not
            # synthesize a terminal provider record or release the hold.
            self.assertEqual(reopened.settle(receipt("known-no-effect", 0, 2), grant("inspect", 2)), "refused")
            self.assertEqual(reopened.settle(receipt("applied", ACTUAL, 2), grant("inspect", 2)), "refused")
            self.hold(reopened, "suspended", 2)
            self.assertEqual(provider_rows(provider_db), ((2,0),[],[]))
            self.assertEqual(observed_ack_rows(client_db), [])

    def test_client_terminated_after_real_ack_before_ack_write(self):
        with start_provider() as (ctx, socket_path, provider_db, client_db):
            with start_client(ctx, client_db, "after-ack") as (process, receiver, release):
                observed = self.marker(process, receiver, {"point": "ack-received-before-persist", "ack": expected_ack()})
                self.hold(Ledger(client_db))
                self.assertEqual(observed_ack_rows(client_db), [])
                committed = ((1,1),[(KEY,DIGEST,ACTUAL)],[(KEY,DIGEST,"applied",ACTUAL)])
                self.assertEqual(provider_rows(provider_db), committed)
                # Child has parsed the actual reply but the client ACK log is empty.
                # Never release the second barrier in this crash case.
                self.terminate_exact(process, observed)
            reopened = Ledger(client_db)
            self.hold(reopened)
            self.assertEqual(observed_ack_rows(client_db), [])
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), committed)
            self.assertEqual(reopened.stop(), "stopped")
            self.hold(reopened, "suspended", 2)
            self.assertEqual(rpc(socket_path, request("submit", 1)), REFUSED)
            self.assertEqual(rpc(socket_path, request("submit", 2)), REFUSED)
            self.assertEqual(rpc(socket_path, request("inspect", 1)), REFUSED)
            terminal = rpc(socket_path, request("inspect", 2))
            self.assertEqual(terminal, receipt("applied", ACTUAL, 2))
            self.assertEqual(reopened.settle(terminal, grant("inspect", 1)), "refused")
            self.assertEqual(reopened.settle({**terminal, "digest": "other"}, grant("inspect", 2)), "refused")
            self.hold(reopened, "suspended", 2)
            self.assertEqual(reopened.settle(terminal, grant("inspect", 2)), "reconciled")
            self.assertEqual(reopened.state(), (2,"suspended",0,ACTUAL,"reconciled"))
            self.assertEqual(Ledger(client_db).settle(terminal, grant("inspect", 2)), "reconciled")
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), ((2,0),[(KEY,DIGEST,ACTUAL)],[(KEY,DIGEST,"applied",ACTUAL)]))
            self.assertEqual(observed_ack_rows(client_db), [])

    def test_positive_control_releasing_barrier_records_ack_but_not_settlement(self):
        with start_provider() as (ctx, socket_path, provider_db, client_db):
            with start_client(ctx, client_db, "after-ack") as (process, receiver, release):
                self.marker(process, receiver, {"point": "ack-received-before-persist", "ack": expected_ack()})
                self.assertEqual(observed_ack_rows(client_db), [])
                release.send("continue")
                self.assertTrue(receiver.poll(5))
                self.assertEqual(receiver.recv(), {"point": "ack-persisted", "pid": process.pid})
                process.join(5)
                self.assertFalse(process.is_alive())
                self.assertEqual(process.exitcode, 0)
            rows = observed_ack_rows(client_db)
            self.assertEqual(rows, [(KEY,DIGEST,json.dumps(expected_ack(),sort_keys=True,separators=(",",":")))])
            ledger = Ledger(client_db)
            self.hold(ledger)
            self.assertEqual(ledger.send_once(), "refused")
            # A stored ACK does not settle the mission.
            self.assertEqual(provider_rows(provider_db), ((1,1),[(KEY,DIGEST,ACTUAL)],[(KEY,DIGEST,"applied",ACTUAL)]))


if __name__ == "__main__":
    unittest.main()
