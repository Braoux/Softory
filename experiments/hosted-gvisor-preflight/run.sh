#!/usr/bin/env bash
# One distinct, disposable hosted OCI test of known benign code, no fallback.
set -euo pipefail
export LC_ALL=C
unset PYTHONPATH PYTHONHOME PYTHONSTARTUP PYTHONOPTIMIZE
export PYTHONNOUSERSITE=1
dir=experiments/hosted-gvisor-preflight
[[ $# == 0 ]]
if [[ "${RUNNER_ENVIRONMENT:-}" != github-hosted || "${RUNNER_OS:-}" != Linux || $EUID -eq 0 || "$(uname -m)" != x86_64 ]]; then
  echo 'status=unsupported-runner evidence=not-demonstrated'; exit 2
fi
. /etc/os-release
if [[ "${ID:-}" != ubuntu || "${VERSION_ID:-}" != 24.04 ]]; then
  echo 'status=unsupported-distribution evidence=not-demonstrated'; exit 2
fi
for tool in curl sha256sum zstd python3 cc timeout sudo; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "status=missing-prerequisite tool=$tool evidence=not-demonstrated"; exit 2
  fi
done
if ! sudo -n true; then echo 'status=runtime-management-refused evidence=not-demonstrated'; exit 2; fi
echo "runner=github-hosted ubuntu=24.04 arch=$(uname -m) kernel=$(uname -r)"
umask 077
scratch=$(mktemp -d /tmp/softory-gvisor.XXXXXXXX)
# Runtime and sidecars must be executable by the Sentry's unprivileged user.
# Every artifact here is synthetic or the pinned public runtime package.
chmod 0755 "$scratch"
mkdir -m 0755 "$scratch/runtime"
mkdir -m 0700 "$scratch/state"
runtime="$scratch/runtime/runsc"
listener_pid=
ids=()
launchers=()
runtime_ctl() {
  sudo -n "$runtime" --root="$scratch/state" --platform=systrap --network=none --directfs=false "$@"
}
cleanup() {
  local id pid
  for id in "${ids[@]}"; do
    runtime_ctl kill "$id" KILL >/dev/null 2>&1 || true
    runtime_ctl delete --force "$id" >/dev/null 2>&1 || true
  done
  for pid in "${launchers[@]}"; do
    if kill -0 "$pid" 2>/dev/null; then kill "$pid" 2>/dev/null || true; fi
    wait "$pid" 2>/dev/null || true
  done
  if [[ -n "$listener_pid" ]]; then kill "$listener_pid" 2>/dev/null || true; wait "$listener_pid" 2>/dev/null || true; fi
  # Only this mktemp directory on the disposable runner.
  sudo -n rm -rf -- "$scratch"
}
trap cleanup EXIT

url='https://github.com/gvisor/gvisor/releases/download/release-20261229.0/gvisor-x86_64.tar.zstd'
sha='f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a'
if ! curl --fail --location --silent --show-error --proto '=https' --proto-redir '=https' \
    --connect-timeout 10 --max-time 90 --max-filesize 150000000 --output "$scratch/gvisor.tar.zstd" "$url"; then
  echo 'status=download-refused evidence=not-demonstrated'; exit 2
fi
if [[ "$(wc -c <"$scratch/gvisor.tar.zstd")" != 65941532 ]] ||
   ! printf '%s  %s\n' "$sha" "$scratch/gvisor.tar.zstd" | sha256sum --check --status; then
  echo 'status=release-digest-mismatch evidence=not-demonstrated'; exit 2
fi
printf 'release-sha256=%s\n' "$sha"
if ! zstd -dc -- "$scratch/gvisor.tar.zstd" | python3 -B "$dir/extract.py" "$scratch/runtime"; then
  echo 'status=release-extraction-refused evidence=not-demonstrated'; exit 2
fi
if ! "$runtime" --version >"$scratch/version.log" 2>&1; then
  cat "$scratch/version.log"; echo 'status=runtime-version-refused evidence=not-demonstrated'; exit 2
fi
cat "$scratch/version.log"
# Exact-release CLI source: --help is abbreviated; flags enumerates all registered globals.
if ! "$runtime" flags >"$scratch/flags.log" 2>&1; then
  echo 'status=runtime-flag-introspection-refused evidence=not-demonstrated'; exit 2
fi
if ! grep -Fxq 'runsc version release-20261229.0' "$scratch/version.log"; then
  echo 'status=runtime-version-mismatch evidence=not-demonstrated'; exit 2
fi
for flag in directfs platform network; do
  if ! grep -Eq "^[[:space:]]+-${flag}([[:space:]=]|$)" "$scratch/flags.log"; then
    echo "status=runtime-flag-unavailable flag=$flag evidence=not-demonstrated"; exit 2
  fi
done
# The exact CLI calls flag.Parse() before the version early-exit; acceptance is necessary,
# but not alone proof of runtime enforcement. The runtime_ctl above uses the same flags.
if ! "$runtime" --platform=systrap --network=none --directfs=false --version >"$scratch/parsed.log" 2>&1 ||
   ! cmp -s "$scratch/version.log" "$scratch/parsed.log"; then
  echo 'status=runtime-flag-parse-refused evidence=not-demonstrated'; exit 2
fi
echo 'exact-flags-parsed=platform:systrap,network:none,directfs:false'
printf 'runsc-binary-sha256='
sha256sum -- "$runtime" | cut -d ' ' -f1
if ! timeout 20s cc -static -O2 -Wall -Wextra "$dir/probe.c" -o "$scratch/probe" >"$scratch/compile.log" 2>&1; then
  cat "$scratch/compile.log"
  echo 'status=static-compiler-unavailable evidence=not-demonstrated'; exit 2
fi

printf 'synthetic host canary\n' >"$scratch/host-canary"
chmod 0444 "$scratch/host-canary"
python3 -B "$dir/listener.py" "$scratch" >"$scratch/listener.log" 2>&1 &
listener_pid=$!
for _ in {1..50}; do [[ -s "$scratch/listener.port" ]] && break; sleep .1; done
if [[ ! -s "$scratch/listener.port" ]]; then cat "$scratch/listener.log"; echo 'status=listener-unavailable evidence=not-demonstrated'; exit 2; fi
port=$(cat "$scratch/listener.port")
[[ "$port" =~ ^[0-9]+$ ]]
python3 -B - "$port" <<'PY'
import socket, sys
with socket.create_connection(("127.0.0.1",int(sys.argv[1])),timeout=2) as client:
    client.sendall(b"host-fixture-control\n")
    client.shutdown(socket.SHUT_WR)
PY
for _ in {1..50}; do [[ -s "$scratch/listener.ready" ]] && break; sleep .1; done
[[ -s "$scratch/listener.ready" ]]
echo 'host-listener-control=passed'

# OCI specification has no host binds, no hooks, no device passthrough.
# Only a minimal scratch filesystem and the synthetic probe are provided.
make_bundle() {
  local label=$1 peer=$2 bundle="$scratch/scope-$1"
  mkdir -p "$bundle/rootfs/proc" "$bundle/rootfs/dev" "$bundle/rootfs/sys" "$bundle/rootfs/tmp" "$bundle/rootfs/writable-dir"
  chmod 0755 "$bundle" "$bundle/rootfs" "$bundle/rootfs/"{proc,dev,sys,tmp}
  install -m 0555 "$scratch/probe" "$bundle/rootfs/probe"
  printf 'scope-%s-canary\n' "$label" >"$bundle/rootfs/scope-$label.txt"
    # The guest UID could write these under DAC if the rootfs were writable.
  chmod 0666 "$bundle/rootfs/scope-$label.txt"
  chmod 0777 "$bundle/rootfs/writable-dir"
  python3 -B - "$bundle" "$label" "$scratch/host-canary" "$port" "$listener_pid" "$peer" <<'PY'
import json,sys
from pathlib import Path
bundle,label,canary,port,hostpid,peer=sys.argv[1:]
caps={k:[] for k in ("bounding","effective","inheritable","permitted","ambient")}
spec={"ociVersion":"1.0.2","hostname":"softory-fixture-"+label,
      "process":{"terminal":False,"user":{"uid":65534,"gid":65534,"additionalGids":[]},
                 "args":["/probe",label,canary,port,hostpid,peer],"env":["PATH=/"],"cwd":"/",
                 "capabilities":caps,"noNewPrivileges":True,
                 "rlimits":[{"type":"RLIMIT_NOFILE","hard":64,"soft":64}]},
      "root":{"path":"rootfs","readonly":True},
      "mounts":[{"destination":"/proc","type":"proc","source":"proc","options":["nosuid","noexec","nodev","ro"]}],
      "linux":{"namespaces":[{"type":t} for t in ("pid","ipc","uts","mount","network")],
               "resources":{"memory":{"limit":268435456},"cpu":{"quota":50000,"period":100000},"pids":{"limit":32}}}}
Path(bundle,"config.json").write_text(json.dumps(spec,sort_keys=True),encoding="utf-8")
PY
}

scope_start() {
  local label=$1 peer=$2 bundle="$scratch/scope-$1" id="softory-gvisor-$1" pid
  make_bundle "$label" "$peer"
  ids+=("$id")
  # Official OCI runsc administration; process identity comes from the
  # non-root, no-capability spec. Never retry under a different platform/flag.
  timeout --signal=TERM --kill-after=3s 30s sudo -n "$runtime" --root="$scratch/state" \
    --platform=systrap --network=none --directfs=false run --bundle "$bundle" "$id" \
    >"$scratch/scope-$label.log" 2>&1 &
  pid=$!
  launchers+=("$pid")
  local deadline=$((SECONDS+15))
  while (( SECONDS < deadline )); do
    if grep -Fq "status=scope-passed scope=$label uid=65534 caps=empty no-new-privileges=true canaries=isolated root=readonly host-loopback=denied" "$scratch/scope-$label.log"; then
      break
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      local rc=0; wait "$pid" || rc=$?
      cat "$scratch/scope-$label.log"
      printf 'status=runtime-or-probe-refused scope=%s rc=%s evidence=not-demonstrated\n' "$label" "$rc"
      exit 3
    fi
    sleep .1
  done
  if ! grep -Fq "status=scope-passed scope=$label uid=65534 caps=empty no-new-privileges=true canaries=isolated root=readonly host-loopback=denied" "$scratch/scope-$label.log"; then
    cat "$scratch/scope-$label.log"
    echo "status=probe-timeout scope=$label evidence=not-demonstrated"; exit 3
  fi
  cat "$scratch/scope-$label.log"
  if ! runtime_ctl state "$id" >"$scratch/scope-$label.state"; then
    echo "status=runtime-state-unavailable scope=$label evidence=not-demonstrated"; exit 3
  fi
  # Host runtime state and exact local specification, not guest dmesg.
  python3 -B - "$scratch/scope-$label.state" "$bundle/config.json" "$bundle" "$id" "$scratch/scope-$label.pid" <<'PY'
import json,sys
from pathlib import Path
state_path,spec_path,bundle,identifier,pidfile=sys.argv[1:]
state=json.loads(Path(state_path).read_text()); spec=json.loads(Path(spec_path).read_text())
assert state["id"]==identifier and state["status"]=="running" and Path(state["bundle"])==Path(bundle)
assert type(state["pid"]) is int and state["pid"]>0
assert spec["root"]=={"path":"rootfs","readonly":True}
assert spec["process"]["user"]=={"uid":65534,"gid":65534,"additionalGids":[]}
assert spec["process"]["noNewPrivileges"] is True and all(v==[] for v in spec["process"]["capabilities"].values())
assert spec["mounts"]==[{"destination":"/proc","type":"proc","source":"proc","options":["nosuid","noexec","nodev","ro"]}]
assert {n["type"] for n in spec["linux"]["namespaces"]}=={"pid","ipc","uts","mount","network"}
assert all(set(n)=={"type"} for n in spec["linux"]["namespaces"])
assert spec["linux"]["resources"]=={"memory":{"limit":268435456},"cpu":{"quota":50000,"period":100000},"pids":{"limit":32}}
Path(pidfile).write_text(str(state["pid"]),encoding="ascii")
print("host-runtime-state=running OCI-profile=nonroot-readonly-no-caps-no-host-binds limits=configured")
PY
}
scope_start a 0
scope_start b "$(cat "$scratch/scope-a.pid")"
[[ "$(cat "$scratch/scope-a.pid")" != "$(cat "$scratch/scope-b.pid")" ]]
[[ ! -e "$scratch/listener.unexpected" ]]
kill -0 "$listener_pid"

# Bounded termination of the two exact fixture sandboxes. A timeout is a
# failure, not evidence that the Sentry stopped or all descendants were fenced.
for index in 0 1; do
  id="${ids[index]}"; pid="${launchers[index]}"
  label=a; [[ "$index" == 0 ]] || label=b
  if ! timeout 5s sudo -n "$runtime" --root="$scratch/state" --platform=systrap --network=none --directfs=false kill "$id" KILL; then
    echo "status=runtime-stop-refused scope=$label evidence=not-demonstrated"; exit 4
  fi
  deadline=$((SECONDS+5))
  while kill -0 "$pid" 2>/dev/null && (( SECONDS < deadline )); do sleep .1; done
  if kill -0 "$pid" 2>/dev/null; then echo "status=runtime-stop-timeout scope=$label evidence=not-demonstrated"; exit 4; fi
  rc=0; wait "$pid" || rc=$?
  if [[ "$rc" != 137 ]]; then
    echo "status=runtime-stop-unexpected-exit scope=$label rc=$rc evidence=not-demonstrated"; exit 4
  fi
  if ! sudo -n test ! -d "/proc/$(cat "$scratch/scope-$label.pid")"; then
    echo "status=runtime-process-still-alive scope=$label evidence=not-demonstrated"; exit 4
  fi
  [[ "$(cat "$scratch/scope-$label/rootfs/scope-$label.txt")" == "scope-$label-canary" && ! -e "$scratch/scope-$label/rootfs/writable-dir/created-by-fixture" ]]
  echo "host-cutoff=observed scope=$label runner-exit=$rc rootfs-unchanged=true"
done
runtime_ctl list --format=json >"$scratch/list.json"
python3 -B - "$scratch/list.json" <<'PY'
import json,sys
from pathlib import Path
states=json.loads(Path(sys.argv[1]).read_text())
assert isinstance(states,list)
assert not any(item.get("id") in ("softory-gvisor-a","softory-gvisor-b") and item.get("status")!="stopped" for item in states)
print("host-runsc-list=no-active-fixture")
PY
[[ ! -e "$scratch/listener.unexpected" ]]
echo 'status=gvisor-systrap-fixture-passed evidence=limited-synthetic-only operational=false'
