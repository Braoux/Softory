"""Trusted local fixture: PostgreSQL client ledger, unchanged #79 AF_UNIX provider."""
import os
import secrets
import socket
import stat
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "stop-recovery-fixture"))
from stop_recovery import (exact, exact_id, canonical, decode, closure_grant, closure_request,
                           closure_receipt, close_ack, effect_receipt, read_bounded,
                           request, SCOPE, KEY, DIGEST, BOUND, ACTUAL)

PSQL = "/usr/lib/postgresql/16/bin/psql"
TABLE = "pg_stop_fixture"


class LocalPG:
    def __init__(self):
        root = Path(os.environ["SOFTORY_PG_FIXTURE_SOCKET"])
        if not root.is_absolute() or root.resolve(strict=True) != root or root.stat().st_uid != os.getuid() or stat.S_IMODE(root.stat().st_mode) != 0o700:
            raise ValueError("private socket directory required")
        self.socket = str(root)
        self.user = os.environ["SOFTORY_PG_FIXTURE_USER"]

    def sql(self, sql, **variables):
        # Each operation REALLY opens a fresh PostgreSQL connection. No remote URLs,
        # ambient PGHOST, .psqlrc, retries or autocommit spanning provider I/O.
        command = [PSQL, "-X", "-w", "-qAt", "-h", self.socket, "-U", self.user, "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
        for key, value in variables.items():
            command.extend(("-v", key + "=" + str(value)))
        result = subprocess.run(command, input=sql, text=True, capture_output=True, timeout=8,
                                env={"PATH": "/usr/bin:/bin", "LC_ALL": "C", "PGCONNECT_TIMEOUT": "3"})
        if result.returncode or len(result.stdout) > 16384:
            raise RuntimeError("local SQL operation failed or result uncertain")
        return result.stdout.strip()

    def initialize(self):
        self.sql("""CREATE TABLE pg_stop_fixture (
          id text PRIMARY KEY, rev bigint NOT NULL CHECK(rev>=0),
          state jsonb NOT NULL CHECK(jsonb_typeof(state)='object')
        );""")

    def insert(self, key, state):
        self.sql("INSERT INTO pg_stop_fixture VALUES (:'id',0,:'value'::jsonb);",
                 id=key, value=canonical(state))

    def read(self, key):
        raw = self.sql("SELECT json_build_array(rev,state) FROM pg_stop_fixture WHERE id=:'id';", id=key)
        if not raw:
            raise RuntimeError("fixture ledger absent")
        result = decode(raw)
        if type(result) is not list or len(result) != 2 or type(result[0]) is not int or type(result[1]) is not dict:
            raise RuntimeError("fixture ledger malformed")
        return tuple(result)

    def cas(self, key, before, state):
        # One statement/transaction: row lock and READ COMMITTED recheck of all
        # context, including revision. No separate partial update of accounting.
        result = self.sql("""UPDATE pg_stop_fixture SET rev=rev+1,state=:'after'::jsonb
            WHERE id=:'id' AND rev=:'rev'::bigint AND state=:'before'::jsonb
            RETURNING rev;""", id=key, rev=before[0], before=canonical(before[1]), after=canonical(state))
        if result not in ("", str(before[0] + 1)):
            raise RuntimeError("unexpected CAS result")
        return bool(result)


def state_for(target, *, mission=None, intent=None):
    return {"scope": SCOPE, "key": KEY, "digest": DIGEST, "target": target,
            "mission": mission if mission is not None else {
                "generation": 1, "phase": "active", "reserved": BOUND, "spent": 0,
                "state": "prepared", "terminal": None},
            "intent": intent,
            "grants": {action: closure_grant(target, action) for action in
                       ("close", "observe-close", "observe-effect")}}


def mission(generation, phase, state, reserved=BOUND, spent=0, terminal=None):
    return {"generation": generation, "phase": phase, "reserved": reserved, "spent": spent,
            "state": state, "terminal": terminal}


def intent(target, nonce, attempted, observation=None):
    return {"target": target, "nonce": nonce, "old": 1, "new": 2, "attempted": attempted,
            "state": "pending" if observation is None else "observed", "observation": observation}


class PGLedger:
    def __init__(self, pg, key, endpoint, target):
        if not exact_id(key) or not exact_id(target):
            raise ValueError("fixture identity refused")
        self.pg, self.key, self.endpoint, self.target = pg, key, endpoint, target
        self._one_shot = None

    def snapshot(self):
        return self.pg.read(self.key)

    def _rpc(self, message):
        if not stat.S_ISSOCK(os.lstat(self.endpoint).st_mode):
            raise OSError("endpoint is not a socket")
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(3)
            client.connect(self.endpoint)
            client.sendall(canonical(message).encode())
            client.shutdown(socket.SHUT_WR)
            raw = read_bounded(client)
        return decode(raw) if raw else None

    def _read_provider(self, message):
        try:
            return self._rpc(message)
        except (OSError, ValueError, UnicodeError, RecursionError):
            return None

    def _cas(self, before, after):
        # On SQL error/ambiguous acknowledgement, propagate, never resend or
        # claim success. A fresh reader must resolve durable state separately.
        return self.pg.cas(self.key, before, after)

    def send_effect_once(self):
        before = self.snapshot()
        if not exact(before[1], state_for(self.target)):
            return "refused"
        after = state_for(self.target, mission=mission(1, "active", "unknown"))
        if not self._cas(before, after):
            return "refused"
        # Fixed historical effect protocol. The exact provider deliberately
        # commits then drops ACK. No replay if the client loses this response.
        self._read_provider(request("submit", 1))
        return "unknown"

    def prepare_close(self):
        before = self.snapshot()
        if not exact(before[1], state_for(self.target, mission=mission(1, "active", "unknown"))):
            return None
        nonce = secrets.token_hex(16)
        after = state_for(self.target, mission=mission(1, "suspended", "unknown"),
                          intent=intent(self.target, nonce, 0))
        if not self._cas(before, after):
            return None
        self._one_shot = nonce
        return nonce

    def _stop_handoff(self, nonce):
        if not exact_id(nonce) or self._one_shot != nonce:
            return "refused"
        self._one_shot = None
        before = self.snapshot()
        hold = mission(1, "suspended", "unknown")
        if not exact(before[1], state_for(self.target, mission=hold, intent=intent(self.target, nonce, 0))):
            return "refused"
        after = state_for(self.target, mission=hold, intent=intent(self.target, nonce, 1))
        if not self._cas(before, after):
            return "refused"
        reply = self._read_provider(closure_request(self.target, nonce, "close"))
        return "ack-received" if exact(reply, close_ack(self.target, nonce)) else "unknown"

    def stop(self):
        nonce = self.prepare_close()
        return "refused" if nonce is None else self._stop_handoff(nonce)

    def reconcile_close(self, grant):
        expected = closure_grant(self.target, "observe-close")
        if not exact(grant, expected):
            return "refused"
        before = self.snapshot()
        item = before[1].get("intent")
        nonce = item.get("nonce") if type(item) is dict else None
        if not exact_id(nonce) or not exact(before[1], state_for(
                self.target, mission=mission(1, "suspended", "unknown"), intent=intent(self.target, nonce, 1))):
            return "refused"
        reply = self._read_provider(closure_request(self.target, nonce, "observe-close", asserted_grant=expected))
        if not exact(reply, closure_receipt(self.target, nonce)):
            return "unknown"
        if not exact(grant, expected):
            return "refused"
        after = state_for(self.target, mission=mission(2, "suspended", "unknown"),
                          intent=intent(self.target, nonce, 1, reply))
        return "closed-observed" if self._cas(before, after) else "refused"

    def settle(self, evidence, grant):
        expected = closure_grant(self.target, "observe-effect")
        if not exact(grant, expected):
            return "refused"
        before = self.snapshot()
        item = before[1].get("intent")
        nonce = item.get("nonce") if type(item) is dict else None
        if not exact_id(nonce):
            return "refused"
        choices = (effect_receipt(self.target, nonce, "applied", ACTUAL),
                   effect_receipt(self.target, nonce, "known-no-effect", 0))
        proof = next((p for p in choices if exact(evidence, p)), None)
        if proof is None:
            return "refused"
        observed_intent = intent(self.target, nonce, 1, closure_receipt(self.target, nonce))
        pending = state_for(self.target, mission=mission(2, "suspended", "unknown"), intent=observed_intent)
        settled = state_for(self.target, mission=mission(2, "suspended", "reconciled", 0, proof["actual"], proof),
                            intent=observed_intent)
        if not exact(before[1], pending) and not exact(before[1], settled):
            return "refused"
        reply = self._read_provider(closure_request(self.target, nonce, "observe-effect", asserted_grant=expected))
        if not exact(reply, proof) or not exact(grant, expected):
            return "refused"
        # Same full CAS also binds duplicate receipt validation; revision
        # advances but accounting values never change again.
        return "reconciled" if self._cas(before, settled) else "refused"
