#!/usr/bin/env bash
# Private disposable PostgreSQL16 cluster, local peer socket only.
set -euo pipefail

bin=/usr/lib/postgresql/16/bin

pg_control() {
  env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/pg_ctl" -D "$run/data" "$@"
}

cluster_identity() {
  # Verify the exact private data directory, postmaster.pid and Linux
  # process identity before allowing pg_ctl to signal anything.
  /usr/bin/python3 -I -B - "$run" "$bin/postgres" <<'PY'
import os, stat, sys
from pathlib import Path
root, executable = map(Path, sys.argv[1:])
def ordinary(p, kind):
    s = p.lstat()
    if not kind(s.st_mode) or s.st_uid != os.getuid():
        raise ValueError("identity")
    return s
try:
    if root.resolve(strict=True) != root or root.parent != Path("/tmp") or not root.name.startswith("softory-pgstop."):
        raise ValueError("root")
    ordinary(root, stat.S_ISDIR)
    data = root / "data"
    ds = ordinary(data, stat.S_ISDIR)
    pf = data / "postmaster.pid"
    ps = ordinary(pf, stat.S_ISREG)
    if ps.st_size > 4096 or ps.st_nlink != 1:
        raise ValueError("pid metadata")
    lines = pf.read_text("ascii").splitlines()
    if len(lines) < 3 or not lines[0].isdigit() or str(data) != lines[1]:
        raise ValueError("pid scope")
    pid = int(lines[0])
    if not 1 < pid < 2**31:
        raise ValueError("pid")
    proc = Path("/proc") / str(pid)
    ordinary(proc, stat.S_ISDIR)
    if (proc / "exe").resolve(strict=True) != executable.resolve(strict=True):
        raise ValueError("executable")
    args = (proc / "cmdline").read_bytes().split(b"\0")
    if len(args) < 4 or args[1:3] != [b"-D", os.fsencode(data)]:
        raise ValueError("process scope")
    started = (proc / "stat").read_text("ascii").rsplit(")", 1)[1].split()[19]
    def file_identity(s):
        return (s.st_dev, s.st_ino, s.st_mode, s.st_uid, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
    if not started.isdigit() or file_identity(ps) != file_identity(pf.lstat()) or (ds.st_dev, ds.st_ino) != (data.lstat().st_dev, data.lstat().st_ino):
        raise ValueError("unstable identity")
    print(f"{pid}:{started}:{ds.st_dev}:{ds.st_ino}:{ps.st_dev}:{ps.st_ino}")
except (OSError, ValueError, UnicodeError, IndexError):
    sys.exit(2)
PY
}

remove_scratch() {
  # Only the run's freshly allocated private ordinary root; never on refusal
  # after an ambiguous start or stop. Trusted fixture, not hostile PID races.
  [[ "$run" == /tmp/softory-pgstop.* && -d "$run" && ! -L "$run" ]] || return 2
  rm -rf -- "$run"
}

finalize() {
  local current rc
  if [[ "$start_attempted" == 1 ]]; then
    # Absence of the PID file or a failed identity inspection after attempting
    # startup is UNKNOWN, even when pg_ctl status might report not-running.
    [[ -n "$owned_identity" ]] || return 2
    current=$(cluster_identity) || return 2
    [[ "$current" == "$owned_identity" ]] || return 2
    pg_control status >/dev/null 2>&1 || return 2
    # Revalidate identity after status, before issuing the only stop command.
    current=$(cluster_identity) || return 2
    [[ "$current" == "$owned_identity" ]] || return 2
    pg_control -m fast -w -t 10 stop || return 2
    rc=0
    pg_control status >/dev/null 2>&1 || rc=$?
    [[ "$rc" == 3 && ! -e "$run/data/postmaster.pid" && ! -L "$run/data/postmaster.pid" ]] || return 2
  fi
  remove_scratch || return 2
}

cleanup() {
  local status=$?
  trap - EXIT
  if ! finalize; then
    echo 'Private cluster lifecycle uncertain; retain scratch'
    exit 2
  fi
  if [[ "$status" == 0 && "$suite_pass" == 1 ]]; then
    echo 'PostgreSQL local client / AF_UNIX stop boundary fixture PASS; external effects and VM untested.'
  fi
  exit "$status"
}

main() {
umask 077
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
for tool in initdb pg_ctl psql postgres; do
  [[ -x "$bin/$tool" ]] || { echo 'PG16 fixture prerequisite absent'; exit 2; }
done
[[ "$(id -u)" -ne 0 ]] || { echo 'Ordinary user required'; exit 2; }
run=$(mktemp -d /tmp/softory-pgstop.XXXXXXXX)
start_attempted=0 owned_identity= suite_pass=0
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir "$run/socket"
account=$(id -un)
env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C "$bin/initdb" -D "$run/data" --locale=C --encoding=UTF8 --auth-local=peer --auth-host=reject --username="$account" >"$run/init.log"
start_attempted=1
pg_control -l "$run/server.log" -w -t 15 \
  -o "-c listen_addresses='' -c unix_socket_directories='$run/socket' -c unix_socket_permissions=0700 -c statement_timeout=6000 -c idle_in_transaction_session_timeout=6000" start
owned_identity=$(cluster_identity)
# Confirm actual endpoint and durability settings rather than infer from command.
settings=$(env -i "PATH=$bin:/usr/bin:/bin" LC_ALL=C PGCONNECT_TIMEOUT=3 "$bin/psql" -X -w -qAt -h "$run/socket" -U "$account" -d postgres -v ON_ERROR_STOP=1 -c "SELECT current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AND current_setting('listen_addresses')='' AND current_setting('fsync')='on' AND current_setting('synchronous_commit')='on' AND current_setting('full_page_writes')='on' AND inet_server_addr() IS NULL")
[[ "$settings" == t ]]
env -i PATH=/usr/bin:/bin LC_ALL=C "HOME=$run" "SOFTORY_PG_FIXTURE_SOCKET=$run/socket" "SOFTORY_PG_FIXTURE_USER=$account" python3 -B -m unittest discover -s "$here" -v
suite_pass=1
}
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main "$@"; fi
