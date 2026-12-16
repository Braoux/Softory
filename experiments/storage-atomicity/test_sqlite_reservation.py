"""Fixture-only proof of transaction atomicity, not a storage adapter."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Event
import unittest


def connect(path):
    return sqlite3.connect(path, timeout=0, isolation_level=None)


class InjectedFailure(Exception):
    pass


def admit(db, key, amount, fail_at=None, before_commit=lambda: None):
    if type(amount) is not int or not 1 <= amount <= 100:
        raise ValueError("fixture amounts must be integers between 1 and 100")
    db.execute("BEGIN IMMEDIATE")
    try:
        updated = db.execute(
            "UPDATE budget SET reserved = reserved + ? "
            "WHERE scope = 'fixture' AND ? <= capacity - reserved",
            (amount, amount),
        )
        if updated.rowcount != 1:
            db.rollback()
            return False
        if fail_at == "after_reservation":
            raise InjectedFailure
        db.execute(
            "INSERT INTO intent VALUES ('fixture', ?, ?)", (key, amount)
        )
        if fail_at == "after_intent":
            raise InjectedFailure
        before_commit()
        db.commit()
        return True
    except BaseException:
        db.rollback()
        raise


def await_signal(event):
    if not event.wait(timeout=5):
        raise AssertionError("timed out waiting for fixture synchronization")


class ReservationTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "fixture.sqlite"
        with closing(connect(self.path)) as db:
            db.executescript("""
                CREATE TABLE budget (
                    scope TEXT PRIMARY KEY, capacity INTEGER NOT NULL,
                    reserved INTEGER NOT NULL CHECK (reserved BETWEEN 0 AND capacity)
                );
                CREATE TABLE intent (
                    scope TEXT, request_key TEXT, amount INTEGER NOT NULL CHECK (amount > 0),
                    PRIMARY KEY (scope, request_key)
                );
                INSERT INTO budget VALUES ('fixture', 100, 0);
            """)

    def state(self):
        with closing(connect(self.path)) as db:
            db.execute("BEGIN")
            return (
                db.execute("SELECT reserved FROM budget").fetchone()[0],
                db.execute("SELECT request_key, amount FROM intent ORDER BY request_key").fetchall(),
            )

    def test_competing_connections_cannot_over_reserve(self):
        held, contended, committed = Event(), Event(), Event()

        def first():
            def gate():
                held.set()
                await_signal(contended)

            with closing(connect(self.path)) as db:
                accepted = admit(db, "first", 70, before_commit=gate)
                committed.set()
                return accepted

        def second():
            await_signal(held)
            with closing(connect(self.path)) as db:
                try:
                    with self.assertRaises(sqlite3.OperationalError) as outcome:
                        admit(db, "second", 70)
                    self.assertEqual(outcome.exception.sqlite_errorcode, sqlite3.SQLITE_BUSY)
                finally:
                    contended.set()
                await_signal(committed)
                return admit(db, "second", 70)

        with ThreadPoolExecutor(max_workers=2) as pool:
            winner, loser = pool.submit(first), pool.submit(second)
            self.assertTrue(winner.result(timeout=10))
            self.assertFalse(loser.result(timeout=10))
        self.assertEqual(self.state(), (70, [("first", 70)]))

    def test_failpoints_rollback_both_changes(self):
        with closing(connect(self.path)) as db:
            self.assertTrue(admit(db, "baseline", 40))
            for stage in ("after_reservation", "after_intent"):
                with self.subTest(stage=stage):
                    with self.assertRaises(InjectedFailure):
                        admit(db, "fail", 60, fail_at=stage)
                    self.assertEqual(self.state(), (40, [("baseline", 40)]))
            self.assertTrue(admit(db, "replacement", 60))
        self.assertEqual(self.state(), (100, [("baseline", 40), ("replacement", 60)]))


if __name__ == "__main__":
    unittest.main()
