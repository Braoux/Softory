"""Fixed local ACK-loss fixture: no Internet, client repository or external provider."""
import hashlib
import json
import os
import socket
import sqlite3
import stat
from pathlib import Path
from contextlib import contextmanager

SCOPE = "fixture:ack-scope"
KEY = "fixture:one"
DIGEST = hashlib.sha256(b"fixed synthetic effect").hexdigest()
BOUND = 40
ACTUAL = 15
MAX_WIRE = 4096
MODES = ("before-effect", "after-effect", "no-terminal-record")
REFUSED = {"status": "refused"}
UNKNOWN = {"status": "unknown"}


def grant(action, generation):
    # These are fabricated fixture assertions, never real authentication.
    principal = {"submit": "fixture:sender", "stop": "fixture:owner", "inspect": "fixture:observer"}[action]
    return {"scope": SCOPE, "principal": principal, "action": action,
            "generation": generation, "revoked": False}


def request(action, generation, *, asserted_grant=None):
    value = {"action": action, "scope": SCOPE,
             "grant": grant(action, generation) if asserted_grant is None else asserted_grant}
    if action in ("submit", "inspect"):
        value.update(key=KEY, digest=DIGEST, historical_generation=1)
    return value


def authorized(message, generation):
    action = message.get("action")
    if action not in ("submit", "stop", "inspect"):
        return False
    expected = request(action, generation)
    # Exact data, including scope, key, digest and capability, is required.
    return message == expected and type(message["grant"]["generation"]) is int and message["grant"]["revoked"] is False and (
        action == "stop" or type(message["historical_generation"]) is int)


def receipt(result, actual, observed_generation):
    basis = [SCOPE, KEY, DIGEST, 1, result, actual]
    return {"status": "terminal", "scope": SCOPE, "key": KEY, "digest": DIGEST,
            "historical_generation": 1, "observed_generation": observed_generation,
            "result": result, "actual": actual, "observer": "fixture:observer",
            "receipt_id": hashlib.sha256(json.dumps(basis, separators=(",", ":")).encode()).hexdigest()}


@contextmanager
def open_db(path):
    db = sqlite3.connect(path, timeout=3, isolation_level=None)
    try:
        db.execute("PRAGMA journal_mode=DELETE")
        db.execute("PRAGMA synchronous=FULL")
        yield db
    finally:
        if db.in_transaction:
            db.rollback()
        db.close()


def initialize_provider(db):
    db.executescript("""
      CREATE TABLE authority (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1), generation INTEGER NOT NULL,
        active INTEGER NOT NULL CHECK(active IN (0,1))
      );
      INSERT INTO authority VALUES (1,1,1);
      CREATE TABLE effects (
        request_key TEXT PRIMARY KEY, digest TEXT NOT NULL, units INTEGER NOT NULL CHECK(units>0)
      );
      CREATE TABLE terminal (
        request_key TEXT PRIMARY KEY, digest TEXT NOT NULL,
        result TEXT NOT NULL CHECK(result IN ('applied','known-no-effect')),
        actual INTEGER NOT NULL CHECK(actual>=0)
      );
    """)


def provider_action(db, message, mode):
    if not isinstance(message, dict):
        return REFUSED
    db.execute("BEGIN IMMEDIATE")
    try:
        generation, active = db.execute("SELECT generation,active FROM authority").fetchone()
        action = message.get("action")
        if not authorized(message, generation):
            return REFUSED
        if action == "stop":
            if not active:
                return REFUSED
            db.execute("UPDATE authority SET generation=generation+1,active=0 WHERE singleton=1")
            db.commit()
            return {"status": "stopped", "generation": generation + 1}
        if action == "submit":
            if not active or generation != 1 or db.execute(
                "SELECT 1 FROM terminal WHERE request_key=?", (KEY,)
            ).fetchone():
                return REFUSED
            if mode == "no-terminal-record":
                # Close without any effect *or* terminal absence proof.
                return None
            if mode == "before-effect":
                # The fixed provider deliberately ends this request without
                # applying any effect and records that terminal absence.
                db.execute("INSERT INTO terminal VALUES (?,?,?,?)", (KEY, DIGEST, "known-no-effect", 0))
            else:
                # The effect and its terminal receipt are committed atomically.
                db.execute("INSERT INTO effects VALUES (?,?,?)", (KEY, DIGEST, ACTUAL))
                db.execute("INSERT INTO terminal VALUES (?,?,?,?)", (KEY, DIGEST, "applied", ACTUAL))
            db.commit()
            # Deliberately close the Unix socket before replying. This is a
            # real lost local acknowledgement, not a lost GitHub/provider ACK.
            return None
        if action == "inspect":
            if active or generation != 2:
                return REFUSED
            row = db.execute("SELECT digest,result,actual FROM terminal WHERE request_key=?", (KEY,)).fetchone()
            if row is None:
                # An empty lookup is never a terminal absence proof.
                return UNKNOWN
            digest, result, actual = row
            effect = db.execute("SELECT digest,units FROM effects WHERE request_key=?", (KEY,)).fetchone()
            if digest != DIGEST or not (
                (result == "applied" and actual == ACTUAL and effect == (DIGEST, ACTUAL))
                or (result == "known-no-effect" and actual == 0 and effect is None)
            ):
                return UNKNOWN
            return receipt(result, actual, generation)
        return REFUSED
    finally:
        if db.in_transaction:
            db.rollback()


def read_bounded(connection):
    chunks = []
    total = 0
    while True:
        chunk = connection.recv(min(1024, MAX_WIRE + 1 - total))
        if not chunk:
            return b"".join(chunks)
        total += len(chunk)
        if total > MAX_WIRE:
            raise ValueError("fixture message too large")
        chunks.append(chunk)


def run_provider(socket_path, db_path, mode, ready):
    # Trusted fixed process, not a sandbox or executable selected by a caller.
    if mode not in MODES:
        raise ValueError("unknown fixture mode")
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
                reply = provider_action(db, message, mode)
                if reply is not None:
                    connection.sendall(json.dumps(reply, separators=(",", ":")).encode())


def rpc(socket_path, message):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(3)
        client.connect(socket_path)
        client.sendall(json.dumps(message, separators=(",", ":")).encode())
        client.shutdown(socket.SHUT_WR)
        response = read_bounded(client)
    return json.loads(response) if response else None


class Ledger:
    """Independent SQLite mission ledger. The local provider owns its own DB."""

    def __init__(self, path):
        self.path = path
        # Fixed endpoint in the trusted disposable fixture directory, not supplied by a caller.
        self.socket_path = str(Path(path).parent / "provider.sock")
        with open_db(path) as db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS mission (
                singleton INTEGER PRIMARY KEY CHECK(singleton=1),
                generation INTEGER NOT NULL, phase TEXT NOT NULL,
                reserved INTEGER NOT NULL CHECK(reserved>=0),
                spent INTEGER NOT NULL CHECK(spent>=0),
                state TEXT NOT NULL, terminal TEXT,
                CHECK(reserved+spent<=100)
              );
              INSERT OR IGNORE INTO mission VALUES (1,1,'active',0,0,'new',NULL);
            """)

    def state(self):
        with open_db(self.path) as db:
            return db.execute("SELECT generation,phase,reserved,spent,state FROM mission").fetchone()

    def _provider(self, message):
        # No caller-selected endpoint or fallback. Refuse non-ordinary Unix sockets.
        if not stat.S_ISSOCK(os.lstat(self.socket_path).st_mode):
            raise OSError("fixture endpoint is not a Unix socket")
        return rpc(self.socket_path, message)

    def send_once(self):
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            changed = db.execute("""UPDATE mission SET reserved=?,state='unknown'
                WHERE singleton=1 AND generation=1 AND phase='active' AND state='new'""", (BOUND,)).rowcount
            if not changed:
                db.rollback()
                return "refused"
            # Persist the uncertainty and full bound BEFORE any possible send.
            db.commit()
        # Even if this call raises/times out, the ledger remains unknown.
        reply = self._provider(request("submit", 1))
        if reply is not None:
            raise RuntimeError("expected lost local acknowledgement")
        return "unknown"

    def stop(self):
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            changed = db.execute("""UPDATE mission SET phase='suspended'
                WHERE generation=1 AND phase='active' AND state='unknown'""").rowcount
            if not changed:
                db.rollback()
                return "refused"
            db.commit()
        reply = self._provider(request("stop", 1))
        if reply != {"status": "stopped", "generation": 2}:
            return "unknown"
        with open_db(self.path) as db:
            db.execute("UPDATE mission SET generation=2 WHERE generation=1 AND phase='suspended'")
        return "stopped"

    def settle(self, evidence, current_grant):
        # The evidence only has meaning in this fixed test and stopped current
        # context. It is not authenticated terminal proof for a real provider.
        if current_grant != grant("inspect", 2) or current_grant.get("revoked") is not False or type(current_grant.get("generation")) is not int or not isinstance(evidence, dict):
            return "refused"
        if any(type(evidence.get(field)) is not int for field in ("actual", "historical_generation", "observed_generation")) or evidence not in (receipt("applied", ACTUAL, 2), receipt("known-no-effect", 0, 2)):
            return "refused"
        # An exact-looking receipt and public digest are NOT authority. Read the
        # current fixed provider independently, before the local settlement transaction.
        # There is no network fallback or caller-provided endpoint.
        if self.state()[:2] != (2, "suspended"):
            return "refused"
        try:
            observed = self._provider(request("inspect", 2))
        except (OSError, ValueError, UnicodeError):
            return "refused"
        if observed != evidence or any(type(observed.get(field)) is not int for field in ("actual", "historical_generation", "observed_generation")):
            return "refused"
        canonical = json.dumps(observed, sort_keys=True, separators=(",", ":"))
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            generation, phase, reserved, spent, state, old = db.execute(
                "SELECT generation,phase,reserved,spent,state,terminal FROM mission"
            ).fetchone()
            if generation != 2 or phase != "suspended":
                db.rollback()
                return "refused"
            if state == "reconciled":
                db.rollback()
                return "reconciled" if old == canonical else "refused"
            if state != "unknown" or reserved != BOUND or spent != 0:
                db.rollback()
                return "refused"
            db.execute("UPDATE mission SET reserved=0,spent=?,state='reconciled',terminal=?",
                       (evidence["actual"], canonical))
            db.commit()
            return "reconciled"
