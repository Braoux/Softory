import copy
import secrets
import tempfile
import unittest
from pathlib import Path

from pg_restore_fixture import (RestorePG, Custodian, PGLedger, WORKER, canonical, decode,
                                dump_digest, state_for, mission, closure_grant, closure_request,
                                closure_receipt, effect_receipt, BOUND, ACTUAL)
from test_stop_recovery import start, provider_rows, TARGET, OTHER


class RestoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = RestorePG("postgres")
        Custodian.initialize(cls.source)

    def setUp(self):
        # This is the newly created private fixture cluster, one fixed source
        # row per test (old owner custody records remain to detect reused epoch).
        self.source.sql("DELETE FROM pg_stop_fixture;")
        self.custodian = Custodian(self.source)

    def ledger(self, endpoint):
        key = secrets.token_hex(16)
        self.source.insert(key, state_for(TARGET))
        return PGLedger(self.source, key, endpoint, TARGET)

    def quarantine(self, ledger, anchor, path, provider_db):
        epoch = secrets.token_hex(16)
        before = ledger.snapshot()
        provider_before = provider_rows(provider_db)
        restored, receipt, stale, current = self.custodian.restore(anchor, path,
                        source_instance=anchor["source_instance"], epoch=epoch)
        self.assertEqual(stale[0], anchor["revision"])
        self.assertEqual(current, before)
        self.assertEqual(receipt["destination"]["epoch"], epoch)
        self.assertEqual(restored.sql("SELECT receipt FROM restore_receipt WHERE singleton=1;") and
                         decode(restored.sql("SELECT receipt FROM restore_receipt WHERE singleton=1;")), receipt)
        result = restored.read(ledger.key)
        quarantined = result[1]
        self.assertEqual(quarantined["mission"]["phase"], "quarantined")
        self.assertEqual(quarantined["mission"]["reserved"], BOUND)
        self.assertEqual(quarantined["mission"]["spent"], 0)
        self.assertEqual(quarantined["mission"]["state"], "unknown")
        self.assertEqual(quarantined["intent"], stale[1]["intent"])
        self.assertTrue(all(g["revoked"] is True for g in quarantined["grants"].values()))
        self.assertEqual(restored.sql("SELECT has_schema_privilege('"+WORKER+"','public','USAGE')::int;"), "0")
        self.assertEqual(restored.sql("SELECT has_table_privilege('"+WORKER+"','public.pg_stop_fixture','SELECT')::int;"), "0")
        self.assertEqual(restored.sql("SELECT has_table_privilege('"+WORKER+"','public.pg_stop_fixture','UPDATE')::int;"), "0")
        denied = restored.execute("psql", ["-X","-w","-qAt","-h",restored.socket,"-U",restored.user,
                "-d",restored.database,"-v","ON_ERROR_STOP=1"], text=True,
                input="SET ROLE "+WORKER+"; SELECT state FROM public.pg_stop_fixture;")
        self.assertEqual(denied.returncode, 3)
        self.assertIn("permission denied for schema public", denied.stderr)
        # Reopen using exactly the ordinary #83 client facade under trusted owner
        # test access; no grant, operation or provider request survives restore.
        client = PGLedger(restored, ledger.key, ledger.endpoint, TARGET)
        client._rpc = lambda _: self.fail("restored client emitted provider request")
        self.assertEqual(client.send_effect_once(), "refused")
        self.assertEqual(client.stop(), "refused")
        self.assertEqual(client._stop_handoff(OTHER), "refused")
        self.assertEqual(client.reconcile_close(closure_grant(TARGET, "observe-close")), "refused")
        self.assertEqual(client.settle(effect_receipt(TARGET, OTHER, "applied", ACTUAL),
                                       closure_grant(TARGET, "observe-effect")), "refused")
        self.assertEqual(restored.read(ledger.key), result)
        self.assertEqual(ledger.snapshot(), before)
        self.assertEqual(provider_rows(provider_db), provider_before)
        self.assertEqual(dump_digest(path), anchor["dump_sha256"])
        with self.assertRaises(ValueError):
            self.custodian.restore(anchor, path, source_instance=anchor["source_instance"],
                                   epoch=secrets.token_hex(16))
        return restored

    def effect_cut(self, sent):
        with start("ack") as (_, endpoint, provider_db, _), tempfile.TemporaryDirectory() as root:
            ledger = self.ledger(endpoint)
            path = Path(root) / "backup.dump"
            anchor = self.custodian.backup(ledger.key, path)
            if sent:
                self.assertEqual(ledger.send_effect_once(), "unknown")
            self.assertEqual(len(provider_rows(provider_db)[1]), int(sent))
            self.quarantine(ledger, anchor, path, provider_db)
            self.assertEqual(len(provider_rows(provider_db)[1]), int(sent))

    def test_before_effect_never_restores_emitter(self):
        self.effect_cut(False)

    def test_after_effect_lost_ack_never_replays_stale_prepared(self):
        self.effect_cut(True)

    def stop_cut(self, mode, closed):
        with start(mode) as (_, endpoint, provider_db, _), tempfile.TemporaryDirectory() as root:
            ledger = self.ledger(endpoint)
            self.assertEqual(ledger.send_effect_once(), "unknown")
            path = Path(root) / "backup.dump"
            anchor = self.custodian.backup(ledger.key, path)
            self.assertEqual(ledger.stop(), "unknown")
            before = ledger.snapshot()
            nonce = before[1]["intent"]["nonce"]
            self.assertEqual(provider_rows(provider_db)[0], (2,0) if closed else (1,1))
            restored = self.quarantine(ledger, anchor, path, provider_db)
            # Independent trusted observer queries current ORIGINAL closure
            # identity, never deriving a nonce, grant or proof from stale dump.
            observed = ledger._rpc(closure_request(TARGET, nonce, "observe-close"))
            if closed:
                self.assertEqual(observed, closure_receipt(TARGET, nonce))
                self.assertEqual(ledger._rpc(closure_request(TARGET, nonce,"observe-effect")),
                                 effect_receipt(TARGET, nonce, "applied", ACTUAL))
            else:
                self.assertEqual(observed, {"status": "unknown"})
            self.assertEqual(ledger.snapshot(), before)
            self.assertEqual(restored.read(ledger.key)[1]["mission"]["reserved"], BOUND)
            self.assertEqual(restored.read(ledger.key)[1]["mission"]["phase"], "quarantined")

    def test_stop_before_commit_old_active_dump_never_emits(self):
        self.stop_cut("drop-before-commit", False)

    def test_stop_after_commit_independent_observation_does_not_resume(self):
        self.stop_cut("drop-ack", True)

    def test_wrong_anchor_source_epoch_and_dump_bytes_refused(self):
        with start("ack") as (_, endpoint, provider_db, _), tempfile.TemporaryDirectory() as root:
            ledger = self.ledger(endpoint)
            path = Path(root) / "backup.dump"
            anchor = self.custodian.backup(ledger.key, path)
            epoch = secrets.token_hex(16)
            wrong = copy.deepcopy(anchor)
            wrong["revision"] += 1
            for candidate, source, requested in ((wrong, anchor["source_instance"], epoch),
                        (anchor, OTHER, epoch), (anchor, anchor["source_instance"], "bad")):
                with self.assertRaises(ValueError):
                    self.custodian.restore(candidate,path,source_instance=source,epoch=requested)
            data = path.read_bytes()
            path.write_bytes(data+b"x")
            with self.assertRaises(ValueError):
                self.custodian.restore(anchor,path,source_instance=anchor["source_instance"],epoch=epoch)
            path.write_bytes(data)
            self.assertEqual(self.source.sql("SELECT count(*) FROM pg_database WHERE datname=:'name';",
                                            name="restore_"+epoch), "0")
            self.quarantine(ledger, anchor, path, provider_db)

    def test_external_epoch_reuse_refused_before_second_database(self):
        with start("ack") as (_, endpoint, _, _), tempfile.TemporaryDirectory() as root:
            ledger = self.ledger(endpoint)
            a, b = Path(root)/"a.dump", Path(root)/"b.dump"
            first, second = self.custodian.backup(ledger.key,a), self.custodian.backup(ledger.key,b)
            epoch = secrets.token_hex(16)
            restored, _, _, _ = self.custodian.restore(first,a,source_instance=first["source_instance"],epoch=epoch)
            before = restored.read(ledger.key)
            with self.assertRaises(ValueError):
                self.custodian.restore(second,b,source_instance=second["source_instance"],epoch=epoch)
            self.assertEqual(restored.read(ledger.key), before)

    def test_current_source_target_drift_refused(self):
        with start("ack") as (_, endpoint, _, _), tempfile.TemporaryDirectory() as root:
            ledger = self.ledger(endpoint)
            path = Path(root)/"backup.dump"
            anchor = self.custodian.backup(ledger.key,path)
            before = ledger.snapshot()
            changed = copy.deepcopy(before[1]); changed["target"] = OTHER
            self.assertTrue(ledger._cas(before,changed))
            epoch = secrets.token_hex(16)
            with self.assertRaises(ValueError):
                self.custodian.restore(anchor,path,source_instance=anchor["source_instance"],epoch=epoch)
            self.assertEqual(self.source.sql("SELECT count(*) FROM pg_database WHERE datname=:'name';",
                                            name="restore_"+epoch), "0")
