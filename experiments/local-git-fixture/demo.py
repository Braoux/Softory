"""Fixed local Git fixture, with no network or access to existing repositories."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path


def run_fixture(*, intervening_commit=False):
    with tempfile.TemporaryDirectory(prefix="softory-local-git-") as directory:
        root = Path(directory)
        repo = root / "fixture"
        repo.mkdir()
        home = root / "home"
        home.mkdir()
        env = {
            "PATH": "/usr/bin:/bin",
            "HOME": str(home),
            "XDG_CONFIG_HOME": str(home),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": "/dev/null",
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_AUTHOR_NAME": "Softory fixture",
            "GIT_AUTHOR_EMAIL": "fixture@example.invalid",
            "GIT_COMMITTER_NAME": "Softory fixture",
            "GIT_COMMITTER_EMAIL": "fixture@example.invalid",
            "GIT_AUTHOR_DATE": "2000-01-01T00:00:00+00:00",
            "GIT_COMMITTER_DATE": "2000-01-01T00:00:00+00:00",
            "LC_ALL": "C",
        }

        def git(*args, check=True):
            return subprocess.run(
                ["git", "-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never", *args],
                cwd=repo,
                env=env,
                check=check,
                capture_output=True,
                text=True,
                timeout=5,
            )

        git("init", "--template=", "--initial-branch=main", "--object-format=sha1")
        (repo / "README.md").write_text("# Synthetic repository\n", encoding="utf-8")
        (repo / "status.txt").write_text("pending\n", encoding="utf-8")
        git("add", "--", "README.md", "status.txt")
        git("commit", "-m", "Fixed base")
        base = git("rev-parse", "refs/heads/main").stdout.strip()
        git("switch", "-c", "fixture-candidate")
        (repo / "status.txt").write_text("ready\n", encoding="utf-8")
        git("add", "--", "status.txt")
        git("commit", "-m", "Fixed candidate")
        expected = git("rev-parse", "refs/heads/fixture-candidate").stdout.strip()
        if intervening_commit:
            (repo / "status.txt").write_text("changed-locally\n", encoding="utf-8")
            git("add", "--", "status.txt")
            git("commit", "-m", "Fixed intervening commit")

        # A local ref transaction verifies the frozen candidate and creates a local
        # marker atomically. No remote, external check, or PR participates.
        transaction = (
            "start\n"
            f"verify refs/heads/fixture-candidate {expected}\n"
            f"create refs/softory-fixture/verified {expected}\n"
            "prepare\ncommit\n"
        )
        result = subprocess.run(
            ["git", "-c", "core.hooksPath=/dev/null", "-c", "protocol.allow=never",
             "update-ref", "--stdin"],
            cwd=repo, env=env, input=transaction, capture_output=True,
            text=True, timeout=5, check=False,
        )
        actual = git("rev-parse", "refs/heads/fixture-candidate").stdout.strip()
        marker = git("rev-parse", "--verify", "refs/softory-fixture/verified", check=False)
        if result.returncode == 0:
            if marker.returncode != 0 or marker.stdout.strip() != expected or actual != expected:
                raise RuntimeError("local marker does not match expected head")
            outcome = "fixture:matched"
        elif actual != expected and marker.returncode != 0:
            outcome = "fixture:stale-head-refused"
        else:
            raise RuntimeError("unexpected local Git transaction result")
        return {
            "scope": "temporary-synthetic-repository",
            "base": base,
            "expectedHead": expected,
            "observedHead": actual,
            "markerCreated": marker.returncode == 0,
            "outcome": outcome,
            "githubPrCreated": False,
        }


def main():
    if len(sys.argv) != 1:
        print("Fixed local fixture only; no arguments accepted.", file=sys.stderr)
        return 2
    for intervening in (False, True):
        print(json.dumps(run_fixture(intervening_commit=intervening), sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
