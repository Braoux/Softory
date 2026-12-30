"""Trusted PG stop-fixture restore experiment, never a production restore API."""
import hashlib
import os
import secrets
import stat
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pg-stop-recovery-fixture"))
from pg_stop import (LocalPG, PGLedger, PSQL, canonical, decode, exact, exact_id,
                     state_for, mission, intent, closure_grant, closure_request, closure_receipt,
                     effect_receipt, BOUND, ACTUAL)

BIN = Path(PSQL).parent
WORKER = "fixture_stop_restore_worker"


def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def dump_digest(path):
    s = path.lstat()
    if not stat.S_ISREG(s.st_mode) or s.st_nlink != 1 or s.st_size > 1024*1024 or s.st_size < 1:
        raise ValueError("dump refused")
    return hashlib.sha256(path.read_bytes()).hexdigest()


class RestorePG(LocalPG):
    """Same private socket, exact synthetic fresh database names only."""
    def __init__(self, database):
        super().__init__()
        if database != "postgres" and (not database.startswith("restore_") or not exact_id(database[8:])):
            raise ValueError("database refused")
        self.database = database

    def execute(self, executable, arguments, **options):
        result = subprocess.run([str(BIN / executable), *arguments], capture_output=True,
                                timeout=12, env={"PATH": "/usr/bin:/bin", "LC_ALL": "C", "PGCONNECT_TIMEOUT": "3"},
                                **options)
        return result

    def sql(self, sql, **variables):
        command = ["-X", "-w", "-qAt", "-h", self.socket, "-U", self.user, "-d", self.database,
                   "-v", "ON_ERROR_STOP=1"]
        for key, value in variables.items():
            command.extend(("-v", key + "=" + str(value)))
        result = self.execute("psql", command, input=sql, text=True)
        if result.returncode or len(result.stdout) > 16384:
            raise RuntimeError("private SQL operation refused")
        return result.stdout.strip()


class Custodian:
    """Owner-only control state lives in original database, excluded from dump."""
    def __init__(self, source):
        if source.database != "postgres":
            raise ValueError("source custody refused")
        self.source = source

    @staticmethod
    def initialize(source):
        source.initialize()
        source.sql("""CREATE TABLE restore_source_identity (singleton integer PRIMARY KEY CHECK(singleton=1), instance text NOT NULL);
        INSERT INTO restore_source_identity VALUES (1,:'instance');
        CREATE TABLE restore_custody (
           backup_id text PRIMARY KEY, anchor jsonb NOT NULL,
           destination jsonb
        );
        CREATE UNIQUE INDEX restore_unique_epoch ON restore_custody ((destination->>'epoch')) WHERE destination IS NOT NULL;
        CREATE ROLE fixture_stop_restore_worker NOLOGIN NOINHERIT;""", instance=secrets.token_hex(16))

    def backup(self, key, path):
        before = self.source.read(key)
        target = before[1].get("target")
        if not exact_id(target) or not any(exact(before[1], state_for(target, mission=m)) for m in
            (mission(1,"active","prepared"), mission(1,"active","unknown"))):
            raise ValueError("backup state outside fixture")
        instance = self.source.sql("SELECT instance FROM restore_source_identity WHERE singleton=1;")
        if not exact_id(instance):
            raise ValueError("source custody missing")
        if self.source.sql("SELECT count(*) FROM pg_stop_fixture;") != "1":
            raise ValueError("single synthetic scope required")
        if path.exists() or path.is_symlink() or path.parent.stat().st_uid != os.getuid() or stat.S_IMODE(path.parent.stat().st_mode) != 0o700:
            raise ValueError("private new dump required")
        identity = secrets.token_hex(16)
        result = self.source.execute("pg_dump", ["-w", "-h", self.source.socket, "-U", self.source.user,
            "-d", "postgres", "--format=custom", "--table=public.pg_stop_fixture",
            "--no-owner", "--no-acl", "--file", str(path)])
        if result.returncode or self.source.read(key) != before:
            raise RuntimeError("backup not stable")
        anchor = {"backup_id": identity, "source_instance": instance,
                  "key": key, "revision": before[0], "state_sha256": digest(before[1]),
                  "dump_sha256": dump_digest(path), "target": before[1]["target"]}
        self.source.sql("INSERT INTO restore_custody VALUES (:'id',:'anchor'::jsonb,NULL);",
                        id=identity, anchor=canonical(anchor))
        return anchor

    def restore(self, anchor, path, *, source_instance, epoch):
        if not exact_id(epoch) or not exact_id(source_instance) or type(anchor) is not dict:
            raise ValueError("outside epoch required")
        backup_id = anchor.get("backup_id")
        if not exact_id(backup_id):
            raise ValueError("backup identity refused")
        stored = self.source.sql("SELECT anchor FROM restore_custody WHERE backup_id=:'id' AND destination IS NULL;",
                                 id=backup_id)
        if not stored or not exact(anchor, decode(stored)) or source_instance != anchor["source_instance"] or source_instance != self.source.sql("SELECT instance FROM restore_source_identity WHERE singleton=1;") or dump_digest(path) != anchor["dump_sha256"]:
            raise ValueError("external custody disagreement")
        key, target = anchor["key"], anchor["target"]
        current = self.source.read(key)
        # Exact source scope/current context. Uncertainty, never a settled or
        # active restored authority. This bounded fixture has one fixed hold.
        if current[0] < anchor["revision"] or current[1].get("target") != target or current[1]["mission"]["reserved"] != BOUND or current[1]["mission"]["spent"] != 0:
            raise ValueError("source drift")
        if not exact_id(target):
            raise ValueError("source target refused")
        acceptable = [state_for(target, mission=mission(1,"active","prepared")),
                      state_for(target, mission=mission(1,"active","unknown"))]
        item = current[1].get("intent")
        nonce = item.get("nonce") if type(item) is dict else None
        if exact_id(nonce):
            acceptable.append(state_for(target, mission=mission(1,"suspended","unknown"),
                                        intent=intent(target,nonce,1)))
        if not any(exact(current[1], candidate) for candidate in acceptable):
            raise ValueError("current source state outside fixture")
        dbname = "restore_" + epoch
        destination = {"epoch": epoch, "database": dbname, "source_instance": source_instance,
                       "current_revision": current[0], "current_sha256": digest(current[1])}
        allocated = self.source.sql("""UPDATE restore_custody SET destination=:'dest'::jsonb
            WHERE backup_id=:'id' AND anchor=:'anchor'::jsonb AND destination IS NULL
              AND NOT EXISTS (SELECT 1 FROM restore_custody WHERE destination->>'epoch'=:'epoch')
            RETURNING backup_id;""", id=backup_id, anchor=canonical(anchor),
            dest=canonical(destination), epoch=epoch)
        if allocated != backup_id:
            raise ValueError("epoch reused or backup already consumed")
        # Fresh database, not an existing target. No worker login or connection
        # available. All restore SQL is trusted, generated by our own pg_dump.
        self.source.sql("CREATE DATABASE " + dbname + " TEMPLATE template0;")
        self.source.sql("REVOKE ALL ON DATABASE " + dbname + " FROM PUBLIC, " + WORKER + ";")
        restored = RestorePG(dbname)
        restored.sql("REVOKE ALL ON SCHEMA public FROM PUBLIC, " + WORKER + ";")
        if self.source.sql("SELECT has_database_privilege('"+WORKER+"',:'db','CONNECT')::int;", db=dbname) != "0":
            raise RuntimeError("worker access not closed")
        if self.source.sql("SELECT rolcanlogin::int FROM pg_roles WHERE rolname='"+WORKER+"';") != "0":
            raise RuntimeError("worker login not closed")
        if dump_digest(path) != anchor["dump_sha256"]:
            raise ValueError("dump changed")
        result = self.source.execute("pg_restore", ["-w", "-h", self.source.socket, "-U", self.source.user,
            "-d", dbname, "--exit-on-error", "--single-transaction", "--no-owner", "--no-privileges", str(path)])
        if result.returncode:
            raise RuntimeError("restore failed; database stays owner-only and unexposed")
        restored.sql("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, " + WORKER + ";")
        # Owner-only readback to compare actual restored bytes before quarantine.
        stale = restored.read(key)
        if restored.sql("SELECT count(*) FROM pg_stop_fixture;") != "1" or stale[0] != anchor["revision"] or digest(stale[1]) != anchor["state_sha256"] or stale[1]["target"] != target:
            raise ValueError("restored snapshot disagrees with custody")
        if self.source.read(key) != current or dump_digest(path) != anchor["dump_sha256"]:
            raise ValueError("source or archive changed")
        quarantined = decode(canonical(stale[1]))
        quarantined["mission"]["phase"] = "quarantined"
        quarantined["mission"]["reserved"] = BOUND
        quarantined["mission"]["spent"] = 0
        quarantined["mission"]["state"] = "unknown"
        quarantined["mission"]["terminal"] = None
        for grant in quarantined["grants"].values():
            grant["revoked"] = True
        # Preserve historical nonce/attempt fields, but never mint a fresh
        # handoff ticket or reinterpret the stale record as an observation.
        receipt = {"backup": anchor, "destination": destination, "state": "quarantined"}
        result = restored.sql("""BEGIN;
          CREATE TABLE restore_receipt (singleton integer PRIMARY KEY CHECK(singleton=1), receipt jsonb NOT NULL);
          WITH changed AS (
            UPDATE pg_stop_fixture SET rev=rev+1,state=:'after'::jsonb
            WHERE id=:'id' AND rev=:'rev'::bigint AND state=:'before'::jsonb RETURNING id
          ) INSERT INTO restore_receipt SELECT 1,:'receipt'::jsonb FROM changed;
          REVOKE ALL ON restore_receipt FROM PUBLIC, fixture_stop_restore_worker;
          COMMIT;
          SELECT receipt FROM restore_receipt WHERE singleton=1;""",
            id=key, rev=stale[0], before=canonical(stale[1]), after=canonical(quarantined), receipt=canonical(receipt))
        if not result or not exact(decode(result), receipt) or restored.read(key) != (stale[0]+1, quarantined):
            raise RuntimeError("quarantine not established")
        if self.source.read(key) != current or dump_digest(path) != anchor["dump_sha256"]:
            raise ValueError("source changed after quarantine")
        return restored, receipt, stale, current
