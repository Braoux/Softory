"""Trusted AF_UNIX/SQLite fixture: lost stop ACK and read-only closure recovery."""
import hashlib
import json
import os
import re
import secrets
import socket
import stat
import sys
from pathlib import Path

# Preserve the historical effect-ACK experiment byte for byte.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "local-ack-fixture"))
from fixture import (Ledger, open_db, initialize_provider, provider_action, read_bounded,
                     request, SCOPE, KEY, DIGEST, BOUND, ACTUAL, REFUSED, UNKNOWN)

ID = re.compile(r"[0-9a-f]{32}", re.ASCII)
MODES = ("ack", "drop-ack", "drop-before-commit")
POINTS = ("before-stop-handoff", "after-stop-ack")
HOLD = (1, "suspended", BOUND, 0, "unknown")


def exact_id(value):
    return type(value) is str and ID.fullmatch(value) is not None


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def exact(value, expected):
    # JSON equality alone equates true and 1; canonical bytes distinguish them.
    try:
        return type(value) is dict and canonical(value) == canonical(expected)
    except (TypeError, ValueError, RecursionError):
        return False


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def decode(raw):
    return json.loads(raw, object_pairs_hook=unique_object,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("nonfinite")))


def closure_grant(target, action):
    # Distinct fixed fixture principals, not a proof of authentication.
    principals = {"close": "fixture:closure-owner", "observe-close": "fixture:closure-observer",
                  "observe-effect": "fixture:effect-observer"}
    if not exact_id(target) or action not in principals:
        raise ValueError("invalid fixture scope")
    return {"scope": SCOPE, "target": target, "principal": principals[action],
            "action": action, "generation": 1 if action == "close" else 2, "revoked": False}


def closure_request(target, nonce, action, *, asserted_grant=None):
    if not exact_id(target) or not exact_id(nonce):
        raise ValueError("invalid fixture identity")
    result = {"action": action, "scope": SCOPE, "target": target, "nonce": nonce,
              "historical_generation": 1, "observed_generation": 2,
              "grant": closure_grant(target, action) if asserted_grant is None else asserted_grant}
    if action == "observe-effect":
        result.update(key=KEY, digest=DIGEST)
    return result


def closure_receipt(target, nonce):
    return {"status": "closed", "scope": SCOPE, "target": target, "nonce": nonce,
            "historical_generation": 1, "observed_generation": 2, "active": False,
            "observer": "fixture:closure-observer"}


def effect_receipt(target, nonce, result, actual):
    value = {"status": "terminal", "scope": SCOPE, "target": target, "nonce": nonce,
             "historical_generation": 1, "observed_generation": 2, "key": KEY, "digest": DIGEST,
             "result": result, "actual": actual, "observer": "fixture:effect-observer"}
    return {**value, "receipt_id": hashlib.sha256(canonical(value).encode()).hexdigest()}


def close_ack(target, nonce):
    # ACK is not the independent observation used for reconciliation.
    return {"status": "stop-ack", "scope": SCOPE, "target": target, "nonce": nonce,
            "historical_generation": 1, "observed_generation": 2}


def initialize_closure(db, target):
    initialize_provider(db)
    db.executescript("""
      CREATE TABLE closure_target (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1), target TEXT NOT NULL
      );
      CREATE TABLE closure_record (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1),
        scope TEXT NOT NULL, target TEXT NOT NULL, nonce TEXT NOT NULL UNIQUE,
        historical_generation INTEGER NOT NULL CHECK(historical_generation=1),
        observed_generation INTEGER NOT NULL CHECK(observed_generation=2)
      );
    """)
    db.execute("INSERT INTO closure_target VALUES (1,?)", (target,))


def handle(db, message, target, mode):
    if type(message) is not dict:
        return REFUSED
    action = message.get("action")
    if action == "submit":
        # Same fixed pre-close effect semantics. Legacy stop AND inspect are
        # deliberately unavailable: all post-close observations bind the closure.
        return provider_action(db, message, "after-effect")
    if action not in ("close", "observe-close", "observe-effect") or not exact_id(message.get("nonce")):
        return REFUSED
    nonce = message["nonce"]
    if not exact(message, closure_request(target, nonce, action)):
        return REFUSED
    db.execute("BEGIN IMMEDIATE" if action == "close" else "BEGIN")
    try:
        if db.execute("SELECT target FROM closure_target WHERE singleton=1").fetchone() != (target,):
            return UNKNOWN
        authority = db.execute("SELECT generation,active FROM authority WHERE singleton=1").fetchone()
        record = db.execute("""SELECT scope,target,nonce,historical_generation,observed_generation
                               FROM closure_record WHERE singleton=1""").fetchone()
        if action == "close":
            if authority != (1, 1) or record is not None:
                return REFUSED
            if mode == "drop-before-commit":
                return None
            changed = db.execute("""UPDATE authority SET generation=2,active=0
                                    WHERE singleton=1 AND generation=1 AND active=1""").rowcount
            if changed != 1:
                return UNKNOWN
            db.execute("INSERT INTO closure_record VALUES (1,?,?,?,?,?)",
                       (SCOPE, target, nonce, 1, 2))
            db.commit()
            return None if mode == "drop-ack" else close_ack(target, nonce)
        # Read-only observation of the exact committed stop AND current inactive authority.
        # Neither an empty lookup nor generation alone proves closure.
        if authority != (2, 0) or record != (SCOPE, target, nonce, 1, 2):
            return UNKNOWN
        if action == "observe-close":
            return closure_receipt(target, nonce)
        # Exact effect observation under the SAME read transaction and closure.
        # A terminal effect without this exact, current closure is not enough.
        row = db.execute("SELECT digest,result,actual FROM terminal WHERE request_key=?", (KEY,)).fetchone()
        effect = db.execute("SELECT digest,units FROM effects WHERE request_key=?", (KEY,)).fetchone()
        if row == (DIGEST, "applied", ACTUAL) and effect == (DIGEST, ACTUAL):
            return effect_receipt(target, nonce, "applied", ACTUAL)
        if row == (DIGEST, "known-no-effect", 0) and effect is None:
            return effect_receipt(target, nonce, "known-no-effect", 0)
        return UNKNOWN
    finally:
        if db.in_transaction:
            db.rollback()


def run_provider(socket_path, db_path, target, mode, ready):
    if not exact_id(target) or mode not in MODES:
        raise ValueError("fixture configuration refused")
    with open_db(db_path) as db, socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
        initialize_closure(db, target)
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
                    message = decode(read_bounded(connection))
                    reply = handle(db, message, target, mode)
                    if reply is not None:
                        connection.sendall(canonical(reply).encode())
                except (ValueError, UnicodeError, OSError, RecursionError):
                    continue


class ClosingLedger(Ledger):
    """Extend the original mission fixture with a durable one-shot stop intent."""
    def __init__(self, path, target):
        if not exact_id(target):
            raise ValueError("invalid fixture identity")
        super().__init__(path)
        self._target = target
        self._new_close_nonce = None
        with open_db(path) as db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS closure_binding (
                singleton INTEGER PRIMARY KEY CHECK(singleton=1), target TEXT NOT NULL
              );
              CREATE TABLE IF NOT EXISTS close_intent (
                singleton INTEGER PRIMARY KEY CHECK(singleton=1),
                target TEXT NOT NULL, nonce TEXT NOT NULL UNIQUE,
                historical_generation INTEGER NOT NULL CHECK(historical_generation=1),
                observed_generation INTEGER NOT NULL CHECK(observed_generation=2),
                state TEXT NOT NULL CHECK(state IN ('pending','observed')),
                attempted INTEGER NOT NULL CHECK(attempted IN (0,1)),
                observation TEXT,
                CHECK((state='pending' AND observation IS NULL) OR
                      (state='observed' AND attempted=1 AND observation IS NOT NULL))
              );
            """)
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT target FROM closure_binding WHERE singleton=1").fetchone()
            if row is None:
                db.execute("INSERT INTO closure_binding VALUES (1,?)", (target,))
            elif row != (target,):
                raise ValueError("fixture target changed")
            db.commit()

    @property
    def target(self):
        return self._target

    def _provider(self, message):
        # Same fixed endpoint, no alternate address or transport; strict
        # bounded decoder on both sides. Trust is confined to this fixture.
        if not stat.S_ISSOCK(os.lstat(self.socket_path).st_mode):
            raise OSError("fixture endpoint is not a Unix socket")
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(3)
            client.connect(self.socket_path)
            client.sendall(canonical(message).encode())
            client.shutdown(socket.SHUT_WR)
            raw = read_bounded(client)
        return decode(raw) if raw else None

    @staticmethod
    def _intent(db):
        return db.execute("""SELECT target,nonce,historical_generation,observed_generation,state,attempted,observation
                             FROM close_intent WHERE singleton=1""").fetchone()

    @staticmethod
    def _settlement_state(db):
        return db.execute("SELECT generation,phase,reserved,spent,state,terminal FROM mission WHERE singleton=1").fetchone()

    def _bound(self, db):
        return db.execute("SELECT target FROM closure_binding WHERE singleton=1").fetchone() == (self.target,)

    def _prepare_close(self):
        # The nonce is generated once and durably bound before any possible handoff.
        nonce = secrets.token_hex(16)
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            if (not self._bound(db) or self._intent(db) is not None or
                    self._settlement_state(db) != (1, "active", BOUND, 0, "unknown", None)):
                return None
            changed = db.execute("""UPDATE mission SET phase='suspended'
                                     WHERE singleton=1 AND generation=1 AND phase='active'
                                     AND reserved=? AND spent=0 AND state='unknown'""", (BOUND,)).rowcount
            if changed != 1:
                return None
            db.execute("INSERT INTO close_intent VALUES (1,?,?,1,2,'pending',0,NULL)", (self.target, nonce))
            db.commit()
        # Only this live object receives the new, non-restored handoff ticket.
        self._new_close_nonce = nonce
        return nonce

    def stop(self):
        # Only the caller that has just committed this new intent may attempt
        # handoff. No public retry-by-nonce API exists.
        nonce = self._prepare_close()
        if nonce is None:
            return "refused"
        return self._send_new_close(nonce)

    def _send_new_close(self, nonce):
        # Private fixture seam exercised by the crash barriers. Persist the
        # single attempted handoff before the socket call, even on failure.
        if not exact_id(nonce) or self._new_close_nonce != nonce:
            return "refused"
        self._new_close_nonce = None
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            if (not self._bound(db) or self._settlement_state(db) != (*HOLD, None) or self._intent(db) != (
                    self.target, nonce, 1, 2, "pending", 0, None)):
                return "refused"
            changed = db.execute("""UPDATE close_intent SET attempted=1
                                     WHERE singleton=1 AND target=? AND nonce=? AND attempted=0
                                     AND state='pending'""", (self.target, nonce)).rowcount
            if changed != 1:
                return "refused"
            db.commit()
        try:
            reply = self._provider(closure_request(self.target, nonce, "close"))
        except (OSError, ValueError, UnicodeError, RecursionError):
            return "unknown"
        return "ack-received" if exact(reply, close_ack(self.target, nonce)) else "unknown"

    def reconcile_close(self, current_grant):
        # This path can only OBSERVE. It never sends submit, close or stop.
        expected_grant = closure_grant(self.target, "observe-close")
        if not exact(current_grant, expected_grant):
            return "refused"
        with open_db(self.path) as db:
            db.execute("BEGIN")
            if not self._bound(db) or self._settlement_state(db) != (*HOLD, None):
                return "refused"
            before = self._intent(db)
        if before is None:
            return "refused"
        target, nonce, old, new, state, attempted, observation = before
        if (target != self.target or not exact_id(nonce) or (old, new, state, observation) != (1, 2, "pending", None)
                or attempted not in (0, 1)):
            return "refused"
        try:
            reply = self._provider(closure_request(target, nonce, "observe-close",
                                                   asserted_grant=expected_grant))
        except (OSError, ValueError, UnicodeError, RecursionError):
            return "unknown"
        if attempted != 1 or not exact(reply, closure_receipt(target, nonce)):
            return "unknown"
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            # CAS the entire intent, mission hold and binding, not merely generation.
            if (not exact(current_grant, expected_grant) or not self._bound(db) or
                    self._settlement_state(db) != (*HOLD, None) or self._intent(db) != before):
                return "refused"
            changed = db.execute("""UPDATE mission SET generation=2
                                     WHERE singleton=1 AND generation=1 AND phase='suspended'
                                     AND reserved=? AND spent=0 AND state='unknown'""", (BOUND,)).rowcount
            updated = db.execute("""UPDATE close_intent SET state='observed',observation=?
                                      WHERE singleton=1 AND target=? AND nonce=? AND state='pending' AND attempted=1""",
                                 (canonical(reply), target, nonce)).rowcount
            if (changed, updated) != (1, 1):
                return "refused"
            db.commit()
        return "closed-observed"

    def settle(self, evidence, current_grant):
        # The older Ledger.settle() does not bind closure identity and cannot
        # be reused here. No reservation is released without a fresh, bound
        # independent effect observation and CAS of the full stopped context.
        expected_grant = closure_grant(self.target, "observe-effect")
        if not exact(current_grant, expected_grant):
            return "refused"
        with open_db(self.path) as db:
            db.execute("BEGIN")
            if not self._bound(db):
                return "refused"
            before = self._intent(db)
            mission = self._settlement_state(db)
        if (before is None or before[0] != self.target or not exact_id(before[1]) or
                before[2:6] != (1, 2, "observed", 1) or
                before[6] != canonical(closure_receipt(self.target, before[1]))):
            return "refused"
        nonce = before[1]
        possibilities = (effect_receipt(self.target, nonce, "applied", ACTUAL),
                         effect_receipt(self.target, nonce, "known-no-effect", 0))
        candidate = next((p for p in possibilities if exact(evidence, p)), None)
        if candidate is None:
            return "refused"
        terminal = canonical(candidate)
        pending = (2, "suspended", BOUND, 0, "unknown", None)
        settled = (2, "suspended", 0, candidate["actual"], "reconciled", terminal)
        if mission not in (pending, settled):
            return "refused"
        try:
            observed = self._provider(closure_request(self.target, nonce, "observe-effect",
                                                      asserted_grant=expected_grant))
        except (OSError, ValueError, UnicodeError, RecursionError):
            return "refused"
        if not exact(observed, candidate):
            return "refused"
        with open_db(self.path) as db:
            db.execute("BEGIN IMMEDIATE")
            if (not exact(current_grant, expected_grant) or not self._bound(db) or
                    self._intent(db) != before or self._settlement_state(db) != mission):
                return "refused"
            if mission == settled:
                return "reconciled"
            changed = db.execute("""UPDATE mission SET reserved=0,spent=?,state='reconciled',terminal=?
                                     WHERE singleton=1 AND generation=2 AND phase='suspended'
                                     AND reserved=? AND spent=0 AND state='unknown' AND terminal IS NULL""",
                                 (candidate["actual"], canonical(observed), BOUND)).rowcount
            if changed != 1:
                return "refused"
            db.commit()
        return "reconciled"

def run_stop_client(path, target, point, signals, release):
    if point not in POINTS:
        raise ValueError("unknown fixture cut")
    ledger = ClosingLedger(path, target)
    try:
        nonce = ledger._prepare_close()
        if nonce is None:
            raise RuntimeError("fixture close refused")
        if point == "before-stop-handoff":
            signals.send({"point": point, "pid": os.getpid()})
            if release.recv() != "continue":
                raise RuntimeError("fixture barrier refused")
        reply = ledger._send_new_close(nonce)
        if reply != "ack-received":
            raise RuntimeError("fixture stop ACK not received")
        if point == "after-stop-ack":
            signals.send({"point": point, "pid": os.getpid()})
            if release.recv() != "continue":
                raise RuntimeError("fixture barrier refused")
        # No implicit recovery authority or local generation write.
        signals.send({"point": "ack-not-authority", "pid": os.getpid()})
    finally:
        signals.close()
        release.close()
