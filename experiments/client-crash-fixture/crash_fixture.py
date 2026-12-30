"""Trusted local fixture: client process death at explicit ACK boundaries."""
import json
import os
import socket
import sys
from pathlib import Path

# Reuse the exact existing trusted local provider/ledger implementation without
# altering its earlier experiment or accepting any caller-selected module.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "local-ack-fixture"))
from fixture import (Ledger, open_db, initialize_provider, provider_action, read_bounded,
                     request, SCOPE, KEY, DIGEST, BOUND, ACTUAL, REFUSED)

POINTS = ("before-handoff", "after-ack")


def expected_ack():
    return {"status": "acknowledged-local-effect", "scope": SCOPE, "key": KEY,
            "digest": DIGEST, "historical_generation": 1, "actual": ACTUAL}


def exact_ack(ack):
    return (isinstance(ack, dict) and ack == expected_ack()
            and type(ack.get("actual")) is int and type(ack.get("historical_generation")) is int)


def run_ack_provider(socket_path, db_path, ready):
    # Trusted local double only. The reused submit path commits its effect and
    # terminal record together. In this experiment we then reply on the Unix
    # socket to establish that the client really received an ACK.
    with open_db(db_path) as db, socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
        initialize_provider(db)
        server.bind(socket_path)
        os.chmod(socket_path, 0o600)
        server.listen(1)
        ready.send("ready")
        ready.close()
        while True:
            connection, _ = server.accept()
            with connection:
                connection.settimeout(3)
                try:
                    message = json.loads(read_bounded(connection))
                except (ValueError, UnicodeError, OSError):
                    continue
                reply = provider_action(db, message, "after-effect")
                if reply is None:
                    # This branch can only be the accepted fixed submit.
                    # Observe the actual committed state before issuing ACK.
                    effect = db.execute("SELECT digest,units FROM effects WHERE request_key=?", (KEY,)).fetchone()
                    terminal = db.execute("SELECT digest,result,actual FROM terminal WHERE request_key=?", (KEY,)).fetchone()
                    if effect != (DIGEST, ACTUAL) or terminal != (DIGEST, "applied", ACTUAL):
                        raise RuntimeError("fixture committed ACK baseline missing")
                    reply = expected_ack()
                connection.sendall(json.dumps(reply, separators=(",", ":")).encode())


class CrashLedger(Ledger):
    """Same mission ledger, plus an inert ACK log for the crash boundary."""

    def __init__(self, path):
        super().__init__(path)
        with open_db(path) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS client_ack (
              request_key TEXT PRIMARY KEY, digest TEXT NOT NULL, acknowledgement TEXT NOT NULL
            )""")

    def reserve_before_handoff(self):
        # Standalone experiment separates the exact original admission cut
        # from send_once; no provider call has occurred when this returns.
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            changed = db.execute("""UPDATE mission SET reserved=?,state='unknown'
                WHERE singleton=1 AND generation=1 AND phase='active' AND state='new'""", (BOUND,)).rowcount
            if changed != 1:
                return False
            db.commit()
            return True

    def remember_ack(self, ack):
        # A local ACK record never releases the hold or grants settlement.
        if not exact_ack(ack):
            return False
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT generation,phase,reserved,spent,state FROM mission").fetchone()
            if row != (1, "active", BOUND, 0, "unknown") or db.execute(
                    "SELECT 1 FROM client_ack WHERE request_key=?", (KEY,)).fetchone():
                return False
            canonical = json.dumps(ack, sort_keys=True, separators=(",", ":"))
            db.execute("INSERT INTO client_ack VALUES (?,?,?)", (KEY, DIGEST, canonical))
            db.commit()
            return True


def run_client(path, point, signals, release):
    if point not in POINTS:
        raise ValueError("unknown fixture cut")
    ledger = CrashLedger(path)
    try:
        if not ledger.reserve_before_handoff():
            raise RuntimeError("fixture admission refused")
        if point == "before-handoff":
            # Parent controls the next possible send. A marker is sent only
            # after reservation commit; the pipe release is never sent on crash cases.
            signals.send({"point": "reserved-before-handoff", "pid": os.getpid()})
            if release.recv() != "continue":
                raise RuntimeError("fixture barrier refused")
        ack = ledger._provider(request("submit", 1))
        if not exact_ack(ack):
            raise RuntimeError("fixture ACK was not received")
        if point == "after-ack":
            # This marker is emitted only after actual socket receipt/validation.
            # No client ACK write may happen until the separate release pipe.
            signals.send({"point": "ack-received-before-persist", "pid": os.getpid(), "ack": ack})
            if release.recv() != "continue":
                raise RuntimeError("fixture barrier refused")
        if not ledger.remember_ack(ack):
            raise RuntimeError("fixture ACK record refused")
        signals.send({"point": "ack-persisted", "pid": os.getpid()})
    finally:
        signals.close()
        release.close()
