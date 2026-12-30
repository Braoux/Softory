import multiprocessing
import sqlite3
import tempfile
import unittest
from contextlib import contextmanager, closing
from pathlib import Path

from fixture import (run_provider, rpc, request, grant, Ledger, DIGEST,
                     SCOPE, KEY, BOUND, ACTUAL, REFUSED, UNKNOWN, receipt)


@contextmanager
def start(mode):
    # Socket and each ledger are local to a private disposable directory.
    with tempfile.TemporaryDirectory(prefix="softory-local-ack-") as root:
        path = Path(root)
        socket_path = str(path / "provider.sock")
        provider_db = str(path / "provider.sqlite")
        client_db = str(path / "mission.sqlite")
        ctx = multiprocessing.get_context("spawn")
        reader, writer = ctx.Pipe(duplex=False)
        process = ctx.Process(target=run_provider, args=(socket_path, provider_db, mode, writer))
        process.start()
        writer.close()
        try:
            if not reader.poll(5) or reader.recv() != "ready":
                raise RuntimeError("fixture provider did not start")
            yield socket_path, provider_db, client_db
        finally:
            reader.close()
            if process.is_alive():
                process.terminate()
            process.join(5)
            if process.is_alive():
                process.kill()
                process.join(5)
                raise RuntimeError("fixture provider did not exit")


def provider_rows(path):
    # Observe committed state from a different connection, never alter it.
    with closing(sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True)) as db:
        return (db.execute("SELECT generation,active FROM authority").fetchone(),
                db.execute("SELECT request_key,digest,units FROM effects").fetchall(),
                db.execute("SELECT request_key,digest,result,actual FROM terminal").fetchall())


class AckLossTests(unittest.TestCase):
    def assert_hold(self, ledger, phase="active", generation=1):
        self.assertEqual(ledger.state(), (generation, phase, BOUND, 0, "unknown"))

    def check_terminal_roundtrip(self, mode, outcome, actual):
        with start(mode) as (socket_path, provider_db, client_db):
            ledger = Ledger(client_db)
            self.assertEqual(ledger.send_once(), "unknown")
            self.assert_hold(ledger)
            effect = [(KEY,DIGEST,ACTUAL)] if outcome == "applied" else []
            expected = ((1,1), effect, [(KEY,DIGEST,outcome,actual)])
            self.assertEqual(provider_rows(provider_db), expected)
            # Restart the *client object*, retaining its actual persisted DB;
            # it refuses to send again while the result is unknown.
            reopened = Ledger(client_db)
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), expected)
            self.assertEqual(rpc(socket_path, request("inspect", 1)), REFUSED)
            self.assertEqual(reopened.stop(), "stopped")
            self.assert_hold(reopened, "suspended", 2)
            stopped = ((2,0), effect, [(KEY,DIGEST,outcome,actual)])
            self.assertEqual(provider_rows(provider_db), stopped)
            self.assertEqual(rpc(socket_path, request("submit", 1)), REFUSED)
            self.assertEqual(rpc(socket_path, request("submit", 2)), REFUSED)
            self.assertEqual(rpc(socket_path, request("inspect", 1)), REFUSED)
            self.assertEqual(rpc(socket_path, {**request("inspect", 2), "digest": "other"}), REFUSED)
            self.assertEqual(rpc(socket_path, {**request("inspect", 2), "scope": "fixture:other"}), REFUSED)
            observed = rpc(socket_path, request("inspect", 2))
            self.assertEqual(observed["status"], "terminal")
            self.assertEqual(observed["result"], outcome)
            self.assertEqual(reopened.settle(observed, grant("inspect", 1)), "refused")
            self.assertEqual(reopened.settle({**observed, "digest": "other"}, grant("inspect", 2)), "refused")
            self.assertEqual(reopened.settle({**observed, "receipt_id": "forged"}, grant("inspect", 2)), "refused")
            self.assert_hold(reopened, "suspended", 2)
            self.assertEqual(reopened.settle(observed, grant("inspect", 2)), "reconciled")
            self.assertEqual(reopened.state(), (2,"suspended",0,actual,"reconciled"))
            self.assertEqual(Ledger(client_db).settle(observed, grant("inspect", 2)), "reconciled")
            self.assertEqual(reopened.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), stopped)

    def test_before_effect_close_has_explicit_terminal_absence_and_no_effect(self):
        self.check_terminal_roundtrip("before-effect", "known-no-effect", 0)

    def test_postcommit_socket_close_keeps_one_durable_effect_and_settles_once(self):
        self.check_terminal_roundtrip("after-effect", "applied", ACTUAL)

    def test_empty_provider_lookup_is_unknown_and_cannot_release_or_reissue(self):
        with start("no-terminal-record") as (socket_path, provider_db, client_db):
            ledger = Ledger(client_db)
            self.assertEqual(ledger.send_once(), "unknown")
            self.assert_hold(ledger)
            self.assertEqual(provider_rows(provider_db), ((1,1),[],[]))
            self.assertEqual(ledger.send_once(), "refused")
            self.assertEqual(ledger.stop(), "stopped")
            observed = rpc(socket_path, request("inspect", 2))
            self.assertEqual(observed, UNKNOWN)
            self.assertEqual(ledger.settle(observed, grant("inspect", 2)), "refused")
            # Knowing the public correlation/digest cannot manufacture evidence.
            self.assertEqual(ledger.settle(receipt("applied", ACTUAL, 2), grant("inspect", 2)), "refused")
            self.assertEqual(ledger.settle(receipt("known-no-effect", 0, 2), grant("inspect", 2)), "refused")
            self.assert_hold(ledger, "suspended", 2)
            self.assertEqual(ledger.send_once(), "refused")
            self.assertEqual(provider_rows(provider_db), ((2,0),[],[]))


if __name__ == "__main__":
    unittest.main()
