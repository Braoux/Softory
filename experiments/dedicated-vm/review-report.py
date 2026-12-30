"""Offline shape/consistency check for the exact #76 VM report; never evidence."""
import json
import re
import sys

CAP = 4096
BASE = {
    "schema": 1,
    "release": "release-20261229.0",
    "archive_sha256": "f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a",
    "profile": "systrap-none-no-directfs",
    "operational": False,
}
PASS = {
    **BASE,
    "status": "fixture-passed",
    "evidence": "limited-synthetic-only",
    "scopes": 2,
    "boundaries": "observed-canaries-and-loopback",
    "termination": "two-exact-fixture-processes-observed",
    "limits": "configured-not-stress-tested",
}
REFUSAL_REASONS = frozenset({
    "archive-decompression-refused", "archive-digest-refused", "arguments-refused",
    "canary-altered", "cleanup-unconfirmed-dispose-vm",
    "command-cleanup-unconfirmed-dispose-vm", "command-refused",
    "container-gate-refused", "dedicated-vm-gate-refused", "execution-indeterminate",
    "final-state-refused", "fixture-arguments-refused", "guest-platform-refused",
    "host-canary-altered", "host-listener-control-refused", "input-mode-refused",
    "installed-runtime-difference", "oci-config-difference", "pipe-eof-unobserved",
    "pipe-output-refused", "preparation-marker-refused", "reviewed-kit-location-refused",
    "root-owned-input-refused", "runtime-flag-parse-refused", "runtime-flags-refused",
    "runtime-member-refused", "runtime-mode-refused", "runtime-release-refused",
    "runtime-state-refused", "scope-exit-indeterminate", "scope-exit-unexpected",
    "scope-independence-refused", "scope-process-identity-refused",
    "scope-process-still-observed", "scope-start-indeterminate",
    "simultaneous-scope-refused",
})
REFUSAL = {**BASE, "status": "refused", "evidence": "not-demonstrated"}
TRANSCRIPT = re.compile(rb"([^\r\n]+)\r?\nexit=(0|[1-9][0-9]{0,2})(?:\r?\n)?\Z")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def reject_constant(_):
    raise ValueError("nonfinite")


def exact(value, expected):
    return (type(value) is dict and value.keys() == expected.keys()
            and all(type(value[k]) is type(v) and value[k] == v
                    for k, v in expected.items()))


def review(raw):
    """Return one of three untrusted-report classes; never infer provenance."""
    if len(raw) > CAP:
        return "invalid-or-inconclusive", None, 2
    match = TRANSCRIPT.fullmatch(raw)
    if match is None:
        return "invalid-or-inconclusive", None, 2
    try:
        # Exact producer emits ASCII JSON. Forbid invisible BOM/control bytes.
        report = json.loads(match[1].decode("ascii"),
                            object_pairs_hook=unique_object,
                            parse_constant=reject_constant)
        rc = int(match[2])
    except (ValueError, UnicodeError, RecursionError):
        return "invalid-or-inconclusive", None, 2
    if rc == 0 and exact(report, PASS):
        return "reported-fixture-pass-unverified", None, 4
    if (rc == 3 and type(report) is dict and type(report.get("reason")) is str
            and report["reason"] in REFUSAL_REASONS
            and exact(report, {**REFUSAL, "reason": report["reason"]})):
        return "reported-refusal-unverified", report["reason"], 3
    return "invalid-or-inconclusive", None, 2


def main():
    if len(sys.argv) != 1:
        classification, reason, code = "invalid-or-inconclusive", None, 2
    else:
        try:
            classification, reason, code = review(sys.stdin.buffer.read(CAP + 1))
        except OSError:
            classification, reason, code = "invalid-or-inconclusive", None, 2
    result = {
        "schema": 1,
        "classification": classification,
        "source": "unverified-operator-transcript",
        "independent_evidence": False,
        "operational": False,
        "next": "stop-and-review-no-retry",
    }
    if reason is not None:
        result["reported_reason"] = reason
    print(json.dumps(result, sort_keys=True))
    return code


if __name__ == "__main__":
    sys.exit(main())
