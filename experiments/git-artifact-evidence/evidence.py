"""Bounded local Git evidence fixture, never a client repository or transport."""
from __future__ import annotations

import copy
import hashlib
import json
import os
import platform
import re
import subprocess
import sys
import tempfile
from pathlib import Path

DIR = "experiments/git-artifact-evidence"
MAX_BYTES = 16_384
SHA = re.compile(r"[0-9a-f]{40}\Z")
IDENTITY = "Softory fixture <fixture@example.invalid> 946684800 +0000"
README = b"# Synthetic repository\n"
PENDING = b"pending\n"
READY = b"ready\n"
GIT_FLAGS = ["git", "-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never",
             "-c", "core.fsmonitor=false", "-c", "core.untrackedCache=false",
             "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false"]
DIFF_RAW = ["diff", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "--no-textconv", "--no-color"]
DIFF_PATCH = ["diff", "--patch", "--full-index", "--no-renames", "--no-ext-diff", "--no-textconv",
              "--no-color", "--src-prefix=a/", "--dst-prefix=b/", "--unified=3"]
PRODUCER_COMMAND = ["python3", "-B", f"{DIR}/evidence.py", "produce"]
VERIFIER_COMMAND = ["python3", "-B", f"{DIR}/evidence.py", "verify"]


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True,
                      allow_nan=False).encode("ascii")


def digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def wrap(payload):
    return {"payload": payload, "sha256": digest(payload)}


def oid(kind, body):
    # Git SHA-1 object identity, not a signature or proof of authenticity.
    return hashlib.sha1(kind.encode("ascii") + b" " + str(len(body)).encode("ascii") + b"\0" + body).hexdigest()


def expected_snapshot(content, message, parent=None):
    blobs = [{"path": name, "oid": oid("blob", body), "body": body.decode("ascii")}
             for name, body in [("README.md", README), ("status.txt", content)]]
    tree = b"".join(b"100644 " + b["path"].encode("ascii") + b"\0" + bytes.fromhex(b["oid"])
                    for b in blobs)
    tree_oid = oid("tree", tree)
    commit = (f"tree {tree_oid}\n" + (f"parent {parent}\n" if parent else "")
              + f"author {IDENTITY}\ncommitter {IDENTITY}\n\n{message}\n").encode("ascii")
    return {"commit": oid("commit", commit), "tree": tree_oid, "parent": parent,
            "commitPayload": commit.decode("ascii"), "treePayloadHex": tree.hex(), "blobs": blobs}


def expected_commands(base, candidate):
    plan = [
        ["init", "--template=", "--initial-branch=main", "--object-format=sha1"],
        ["add", "--", "README.md", "status.txt"],
        ["commit", "-m", "Fixed base"], ["rev-parse", "--verify", "refs/heads/main"],
        ["switch", "-c", "fixture-candidate"], ["add", "--", "status.txt"],
        ["commit", "-m", "Fixed candidate"], ["rev-parse", "--verify", "refs/heads/fixture-candidate"],
    ]
    for snapshot in (base, candidate):
        ref = snapshot["commit"]
        plan.extend([["rev-parse", "--verify", f"{ref}^{{tree}}"],
                     ["cat-file", "commit", ref], ["cat-file", "tree", snapshot["tree"]]])
        for blob in snapshot["blobs"]:
            plan.extend([["rev-parse", "--verify", f"{ref}:{blob['path']}"],
                         ["cat-file", "blob", blob["oid"]]])
    plan.extend([DIFF_RAW + [base["commit"], candidate["commit"], "--"],
                 DIFF_PATCH + [base["commit"], candidate["commit"], "--"],
                 ["update-ref", "--stdin"], ["rev-parse", "--verify", "refs/softory-fixture/verified"],
                 ["rev-parse", "--verify", "refs/heads/fixture-candidate"],
                 ["status", "--porcelain", "--untracked-files=all"], ["remote", "-v"]])
    return [GIT_FLAGS + args for args in plan]


def expected_payload(context):
    base = expected_snapshot(PENDING, "Fixed base")
    candidate = expected_snapshot(READY, "Fixed candidate", base["commit"])
    old = base["blobs"][1]["oid"]
    new = candidate["blobs"][1]["oid"]
    return {
        "schema": "softory.fixture.git-evidence/v1",
        "scope": "temporary-synthetic-repository",
        "context": context,
        "operational": False, "githubPrCreated": False, "externalEffects": 0,
        "base": base, "candidate": candidate,
        "rawDiff": f":100644 100644 {old} {new} M\tstatus.txt\n",
        "patch": f"diff --git a/status.txt b/status.txt\nindex {old}..{new} 100644\n--- a/status.txt\n+++ b/status.txt\n@@ -1 +1 @@\n-pending\n+ready\n",
        "marker": candidate["commit"], "observedHead": candidate["commit"],
        "transaction": f"start\nverify refs/heads/fixture-candidate {candidate['commit']}\ncreate refs/softory-fixture/verified {candidate['commit']}\nprepare\ncommit\n",
        "clean": True, "remotes": [],
        "gitCommands": expected_commands(base, candidate),
    }


def git_env(home):
    # Deliberately do not inherit PATH, credentials or Git configuration.
    return {
        "PATH": "/usr/bin:/bin", "HOME": str(home), "XDG_CONFIG_HOME": str(home),
        "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_SYSTEM": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0", "GIT_OPTIONAL_LOCKS": "0",
        "GIT_AUTHOR_NAME": "Softory fixture", "GIT_AUTHOR_EMAIL": "fixture@example.invalid",
        "GIT_COMMITTER_NAME": "Softory fixture", "GIT_COMMITTER_EMAIL": "fixture@example.invalid",
        "GIT_AUTHOR_DATE": "2000-01-01T00:00:00+00:00", "GIT_COMMITTER_DATE": "2000-01-01T00:00:00+00:00",
        "LC_ALL": "C",
    }


def git(cwd, env, *args, data=None, commands=None):
    command = GIT_FLAGS + list(args)
    if commands is not None:
        commands.append(command)
    return subprocess.run(command, cwd=cwd, env=env, input=data, capture_output=True,
                          check=True, timeout=5).stdout


def ascii_text(data):
    return data.decode("ascii", errors="strict")


def measured_context():
    # The working tree is the trusted PR checkout, not the fixture's repository.
    if os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted" or os.environ.get("RUNNER_OS") != "Linux":
        raise ValueError("runner")
    if os.environ.get("GITHUB_EVENT_NAME") != "pull_request" or os.geteuid() == 0:
        raise ValueError("runner")
    head = os.environ.get("FIXTURE_PR_HEAD", "")
    base = os.environ.get("FIXTURE_PR_BASE", "")
    checkout = os.environ.get("GITHUB_SHA", "")
    if not all(SHA.fullmatch(x) for x in (head, base, checkout)):
        raise ValueError("context")
    cwd = Path.cwd().resolve()
    if Path(sys.argv[0]).resolve() != cwd / DIR / "evidence.py" or not sys.dont_write_bytecode:
        raise ValueError("command")
    with tempfile.TemporaryDirectory(prefix="softory-checkout-home-") as directory:
        env = git_env(Path(directory))
        if Path(ascii_text(git(cwd, env, "rev-parse", "--show-toplevel")).strip()).resolve() != cwd:
            raise ValueError("checkout")
        if ascii_text(git(cwd, env, "rev-parse", "--verify", "HEAD")).strip() != checkout:
            raise ValueError("checkout")
        # Inspect actual merge commit headers, not only caller-provided hashes.
        commit = git(cwd, env, "cat-file", "commit", checkout).split(b"\n\n", 1)[0]
        parents = [ascii_text(line[7:]) for line in commit.splitlines() if line.startswith(b"parent ")]
        if parents != [base, head] or git(cwd, env, "status", "--porcelain", "--untracked-files=all", "--", DIR):
            raise ValueError("checkout")
        version = ascii_text(git(cwd, env, "--version")).strip()
    return {"checkout": checkout, "prBase": base, "prHead": head, "git": version,
            "python": platform.python_version(), "arch": platform.machine(), "platform": sys.platform,
            "producerCommand": PRODUCER_COMMAND, "verifierCommand": VERIFIER_COMMAND}


def actual_fixture(context):
    # Only this newly created trusted two-file repository is touched.
    with tempfile.TemporaryDirectory(prefix="softory-git-evidence-") as directory:
        root = Path(directory)
        repo = root / "repo"
        home = root / "home"
        repo.mkdir()
        home.mkdir()
        env = git_env(home)
        commands = []

        def run(*args, data=None):
            return git(repo, env, *args, data=data, commands=commands)

        run("init", "--template=", "--initial-branch=main", "--object-format=sha1")
        (repo / "README.md").write_bytes(README)
        (repo / "status.txt").write_bytes(PENDING)
        run("add", "--", "README.md", "status.txt")
        run("commit", "-m", "Fixed base")
        base_sha = ascii_text(run("rev-parse", "--verify", "refs/heads/main")).strip()
        run("switch", "-c", "fixture-candidate")
        (repo / "status.txt").write_bytes(READY)
        run("add", "--", "status.txt")
        run("commit", "-m", "Fixed candidate")
        candidate_sha = ascii_text(run("rev-parse", "--verify", "refs/heads/fixture-candidate")).strip()

        def snapshot(sha):
            if not SHA.fullmatch(sha):
                raise ValueError("object")
            tree = ascii_text(run("rev-parse", "--verify", f"{sha}^{{tree}}")).strip()
            raw_commit = ascii_text(run("cat-file", "commit", sha))
            raw_tree = run("cat-file", "tree", tree).hex()
            parents = [line[7:] for line in raw_commit.split("\n\n", 1)[0].splitlines()
                       if line.startswith("parent ")]
            if len(parents) > 1:
                raise ValueError("parent")
            blobs = []
            for name in ("README.md", "status.txt"):
                blob = ascii_text(run("rev-parse", "--verify", f"{sha}:{name}")).strip()
                body = ascii_text(run("cat-file", "blob", blob))
                blobs.append({"path": name, "oid": blob, "body": body})
            return {"commit": sha, "tree": tree, "parent": parents[0] if parents else None,
                    "commitPayload": raw_commit, "treePayloadHex": raw_tree, "blobs": blobs}

        base = snapshot(base_sha)
        candidate = snapshot(candidate_sha)
        raw_diff = ascii_text(run(*DIFF_RAW, base_sha, candidate_sha, "--"))
        patch = ascii_text(run(*DIFF_PATCH, base_sha, candidate_sha, "--"))
        transaction = (f"start\nverify refs/heads/fixture-candidate {candidate_sha}\n"
                       f"create refs/softory-fixture/verified {candidate_sha}\nprepare\ncommit\n")
        run("update-ref", "--stdin", data=transaction.encode("ascii"))
        marker = ascii_text(run("rev-parse", "--verify", "refs/softory-fixture/verified")).strip()
        observed = ascii_text(run("rev-parse", "--verify", "refs/heads/fixture-candidate")).strip()
        clean = not run("status", "--porcelain", "--untracked-files=all")
        remotes = ascii_text(run("remote", "-v")).splitlines()
        return {
            "schema": "softory.fixture.git-evidence/v1", "scope": "temporary-synthetic-repository",
            "context": context, "operational": False, "githubPrCreated": False, "externalEffects": 0,
            "base": base, "candidate": candidate, "rawDiff": raw_diff, "patch": patch,
            "marker": marker, "observedHead": observed, "transaction": transaction,
            "clean": clean, "remotes": remotes, "gitCommands": commands,
        }


def reject_duplicate(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def verify(raw, context):
    if not isinstance(raw, bytes) or len(raw) > MAX_BYTES:
        return "size"
    try:
        def reject_constant(_):
            raise ValueError("nonfinite")
        doc = json.loads(raw.decode("utf-8", errors="strict"), object_pairs_hook=reject_duplicate,
                         parse_constant=reject_constant)
        if type(doc) is not dict or set(doc) != {"payload", "sha256"}:
            return "schema"
        if doc["sha256"] != digest(doc["payload"]):
            return "digest"
        # Independent mathematical reconstruction of both Git objects and the
        # exact two-file baseline/change; no Git object from artifact is executed.
        if canonical(doc["payload"]) != canonical(expected_payload(context)):
            return "fixture"
    except (UnicodeError, ValueError, TypeError, RecursionError):
        return "json"
    return None


def negative_controls(raw, context):
    if verify(raw, context) is not None:
        raise ValueError("original")
    payload = json.loads(raw)["payload"]
    mutations = []
    for field, altered in [
        ("rawDiff", payload["rawDiff"] + "extra\n"),
        ("patch", payload["patch"] + "+unexpected\n"),
        ("marker", "a" * 40),
        ("externalEffects", False),  # JSON false is not exact integer zero
    ]:
        changed = copy.deepcopy(payload)
        changed[field] = altered
        mutations.append(canonical(wrap(changed)))
    changed = copy.deepcopy(payload)
    changed["candidate"]["parent"] = "b" * 40
    mutations.append(canonical(wrap(changed)))
    changed = copy.deepcopy(payload)
    changed["candidate"]["blobs"].append({"path": "extra.txt", "oid": "c" * 40, "body": "extra\n"})
    mutations.append(canonical(wrap(changed)))
    changed = copy.deepcopy(payload)
    changed["context"]["prHead"] = "d" * 40
    mutations.append(canonical(wrap(changed)))
    mutations.extend([b'{"payload":{},"payload":{},"sha256":"x"}', b'{', b"x" * (MAX_BYTES + 1)])
    if any(verify(value, context) is None for value in mutations):
        raise ValueError("negative control accepted")
    return len(mutations)


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("produce", "verify", "negatives"):
        print("Fixed local fixture only; command refused.", file=sys.stderr)
        return 2
    try:
        context = measured_context()
        if sys.argv[1] == "produce":
            payload = actual_fixture(context)
            raw = canonical(wrap(payload))
            if verify(raw, context) is not None:
                raise ValueError("producer mismatch")
            sys.stdout.buffer.write(raw + b"\n")
        else:
            raw = sys.stdin.buffer.read(MAX_BYTES + 1)
            reason = verify(raw, context)
            if reason is not None:
                raise ValueError("verification refused")
            if sys.argv[1] == "negatives":
                print(f"Negative controls rejected: {negative_controls(raw, context)}; no artifact executed.")
            else:
                print("Verified exact two-file local Git objects, parent, diff, marker and checkout context; operational=false.")
        return 0
    except (ValueError, OSError, subprocess.SubprocessError):
        print("Local Git evidence fixture refused.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
