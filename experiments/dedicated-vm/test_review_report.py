"""Synthetic subprocess tests of the exact offline review entry point."""
import hashlib
import json
import subprocess
import sys
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("review-report.py")
BASE = dict(schema=1, release="release-20261229.0",
            archive_sha256="f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a",
            profile="systrap-none-no-directfs", operational=False)
PASS = dict(BASE, status="fixture-passed", evidence="limited-synthetic-only",
            scopes=2, boundaries="observed-canaries-and-loopback",
            termination="two-exact-fixture-processes-observed",
            limits="configured-not-stress-tested")
REFUSAL = dict(BASE, status="refused", evidence="not-demonstrated",
               reason="archive-digest-refused")


def transcript(report, rc, newline="\n"):
    return (json.dumps(report, sort_keys=True) + newline +
            "exit=" + str(rc) + newline).encode("ascii")


class ReviewReport(unittest.TestCase):
    def assert_class(self, raw, code, classification, reason=None, args=()):
        result = subprocess.run([sys.executable, "-I", "-B", str(SCRIPT), *args],
                                input=raw, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, timeout=5)
        self.assertEqual(result.returncode, code)
        self.assertEqual(result.stderr, b"")
        expected = dict(schema=1, classification=classification,
                        source="unverified-operator-transcript",
                        independent_evidence=False, operational=False,
                        next="stop-and-review-no-retry")
        if reason is not None:
            expected["reported_reason"] = reason
        self.assertEqual(json.loads(result.stdout), expected)

    def test_exact_guest_source_pin(self):
        data = (Path(__file__).parent / "guest" / "qualify.py").read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(),
                         "bfae02a2fb17e4b241ea67e74598ec5788a4eb5d20a8185d19e8ec13844193f6")

    def test_exact_claim_is_not_success(self):
        for nl in ("\n", "\r\n"):
            self.assert_class(transcript(PASS, 0, nl), 4,
                              "reported-fixture-pass-unverified")

    def test_refusal_is_distinct(self):
        for reason in ("archive-digest-refused", "execution-indeterminate",
                       "cleanup-unconfirmed-dispose-vm"):
            self.assert_class(transcript(dict(REFUSAL, reason=reason), 3), 3,
                              "reported-refusal-unverified", reason)

    def test_no_false_success_from_exit_or_schema(self):
        for change in (dict(schema=True), dict(schema=1.0), dict(scopes=2.0),
                       dict(operational=0), dict(operational=True),
                       dict(scopes=1), dict(evidence="independent"),
                       dict(limits="stress-tested"), dict(termination="all-processes"),
                       dict(boundaries="all-boundaries"), dict(release="latest"),
                       dict(archive_sha256="0"*64), dict(profile="other"),
                       dict(extra="secret"), dict(reason="execution-indeterminate")):
            with self.subTest(change=change):
                self.assert_class(transcript(dict(PASS, **change), 0), 2,
                                  "invalid-or-inconclusive")
        for key in PASS:
            self.assert_class(transcript({k:v for k,v in PASS.items() if k != key}, 0),
                              2, "invalid-or-inconclusive")
        for report, rc in ((PASS, 3), (PASS, 1), (REFUSAL, 0), (REFUSAL, 1),
                           (dict(REFUSAL, reason="/private/raw/path"), 3),
                           (dict(REFUSAL, scopes=2), 3)):
            self.assert_class(transcript(report, rc), 2, "invalid-or-inconclusive")

    def test_malformed_and_duplicate_refused_without_echo(self):
        good = transcript(PASS, 0)
        duplicate = good.replace(b'"schema": 1', b'"schema": 1, "schema": 1')
        escaped = good.replace(b'"schema": 1', b'"schema": 1, "\\u0073chema": 1')
        for raw in (b"", b"exit=0\n", good.splitlines()[0], good + b"\n",
                    b"raw private output\n"+good, good+good, good+b"private",
                    good.replace(b"exit=0", b"exit=00"),
                    good.replace(b"exit=0", b"exit=256"),
                    good.replace(b'"schema": 1', b'"schema": NaN'),
                    duplicate, escaped, b"\xef\xbb\xbf"+good, b"x"*4097,
                    b"["*1900+b"]"*1900+b"\nexit=0\n"):
            with self.subTest(length=len(raw)):
                self.assert_class(raw, 2, "invalid-or-inconclusive")

    def test_arguments_refused(self):
        self.assert_class(transcript(PASS, 0), 2, "invalid-or-inconclusive",
                          args=("unexpected",))


if __name__ == "__main__":
    unittest.main()
