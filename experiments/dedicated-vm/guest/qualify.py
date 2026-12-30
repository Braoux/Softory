"""Explicit isolated-VM fixture only. No installation, network download or policy change."""
import hashlib
import json
import os
import platform
import re
import shutil
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = Path("/etc/softory-dedicated-vm-v1")
MARKER_BYTES = b"SOFTORY_DEDICATED_DISPOSABLE_VM_V1\n"
BASE = Path("/opt/softory-dedicated-vm-v1")
ARCHIVE = BASE / "gvisor-x86_64.tar.zstd"
RUNTIME = BASE / "runtime"
KIT = BASE / "kit"
RELEASE = "release-20261229.0"
ARCHIVE_SIZE = 65941532
ARCHIVE_SHA = "f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a"
FLAGS = ("--platform=systrap", "--network=none", "--directfs=false")
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LC_ALL": "C", "PYTHONNOUSERSITE": "1"}
CAP = 65536

class Refused(Exception):
    pass

def require(condition, reason):
    if not condition:
        raise Refused(reason)

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def safe_root(path, directory=False, exact_mode=None):
    info = path.lstat()
    require((stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode))
            and info.st_uid == info.st_gid == 0 and not info.st_mode & 0o6022,
            "root-owned-input-refused")
    if exact_mode is not None:
        require(stat.S_IMODE(info.st_mode) == exact_mode, "input-mode-refused")
    return info

class PipeCapture:
    """Trusted collector owns the read end; no runtime receives report file FD."""
    def __init__(self, process):
        self.process = process
        self.data = bytearray()
        self.lock = threading.Lock()
        self.overflow = False
        self.reader_error = False
        self.thread = threading.Thread(target=self._read, daemon=True)
        self.thread.start()

    def _read(self):
        try:
            while True:
                block = os.read(self.process.stdout.fileno(), 4096)
                if not block:
                    return
                with self.lock:
                    if len(self.data) + len(block) > CAP:
                        self.overflow = True
                    elif not self.overflow:
                        self.data.extend(block)
        except OSError:
            self.reader_error = True

    def snapshot(self):
        with self.lock:
            require(not self.overflow and not self.reader_error, "pipe-output-refused")
            return bytes(self.data)

    def done(self, seconds):
        self.thread.join(seconds)
        require(not self.thread.is_alive(), "pipe-eof-unobserved")
        return self.snapshot()

def spawn(args, stdin=subprocess.DEVNULL):
    return PipeCapture(subprocess.Popen(args, stdin=stdin, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, env=ENV, close_fds=True))

def run(args, seconds=10, allowed=(0,), stdin=subprocess.DEVNULL):
    out = spawn(args, stdin)
    try:
        rc = out.process.wait(timeout=seconds)
        data = out.done(2)
        require(rc in allowed, "command-refused")
        return rc, data
    finally:
        if out.process.poll() is None:
            try:
                out.process.kill()
                out.process.wait(timeout=3)
            except (OSError, subprocess.SubprocessError) as error:
                raise Refused("command-cleanup-unconfirmed-dispose-vm") from error
        out.process.stdout.close()

def vm_eligible(kind, container_rc, kernel, machine, uid, version):
    return (kind in ("microsoft", "qemu", "kvm") and container_rc == 1
            and "wsl" not in kernel.lower() and "microsoft" not in kernel.lower()
            and machine == "x86_64" and uid != 0 and version == ("ubuntu", "24.04"))

def check_gate():
    # A virtualization claim alone is not consent for an arbitrary machine.
    # This gate requires the independently provisioned disposable VM marker.
    require(sys.platform == "linux" and os.geteuid() != 0, "guest-platform-refused")
    for path in (Path("/etc"), Path("/opt"), BASE, RUNTIME, KIT):
        safe_root(path, directory=True)
    require(HERE == KIT, "reviewed-kit-location-refused")
    for name in ("qualify.py", "probe.c", "extract.py"):
        safe_root(KIT / name, exact_mode=0o444)
    safe_root(MARKER, exact_mode=0o444)
    require(MARKER.read_bytes() == MARKER_BYTES, "preparation-marker-refused")
    _, kind = run(["/usr/bin/systemd-detect-virt", "--vm"])
    container_rc, container = run(["/usr/bin/systemd-detect-virt", "--container"], allowed=(0, 1))
    require(container.strip() == b"none", "container-gate-refused")
    release = platform.freedesktop_os_release()
    require(vm_eligible(kind.decode("ascii").strip(), container_rc, platform.release(),
                        platform.machine(), os.geteuid(),
                        (release.get("ID"), release.get("VERSION_ID"))),
            "dedicated-vm-gate-refused")
    size = safe_root(ARCHIVE, exact_mode=0o444).st_size
    require(size == ARCHIVE_SIZE and sha(ARCHIVE) == ARCHIVE_SHA, "archive-digest-refused")

def roster(root, require_root):
    entries = {}
    for path in sorted(root.rglob("*")):
        info = path.lstat()
        if require_root:
            safe_root(path, directory=stat.S_ISDIR(info.st_mode))
        require(stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode), "runtime-member-refused")
        mode = stat.S_IMODE(info.st_mode)
        require(not mode & 0o6022, "runtime-mode-refused")
        entries[str(path.relative_to(root))] = (
            mode, None if stat.S_ISDIR(info.st_mode) else sha(path))
    return entries

def verify_runtime(scratch):
    fresh = scratch / "fresh"
    fresh.mkdir(mode=0o755)
    # The archive has already been checked before any extraction. Only the
    # historical bounded regular-file extractor is used; execution never
    # uses a user-writable extracted runtime, even for sudo.
    zstd = subprocess.Popen(["/usr/bin/zstd", "-dc", "--", str(ARCHIVE)],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=ENV)
    try:
        run(["/usr/bin/python3", "-I", "-B", str(HERE / "extract.py"), str(fresh)],
            seconds=30, stdin=zstd.stdout)
        require(zstd.wait(timeout=5) == 0, "archive-decompression-refused")
    finally:
        zstd.stdout.close()
        if zstd.poll() is None:
            zstd.kill()
            zstd.wait(timeout=3)
    require(roster(fresh, False) == roster(RUNTIME, True), "installed-runtime-difference")
    runtime = RUNTIME / "runsc"
    safe_root(runtime, exact_mode=0o755)
    _, version = run([str(runtime), "--version"])
    require(("runsc version " + RELEASE).encode() in version.splitlines(), "runtime-release-refused")
    _, flags = run([str(runtime), "flags"])
    require(all(re.search(rb"(?m)^\s+-" + name + rb"(?:\s|=|$)", flags)
                for name in (b"platform", b"network", b"directfs")), "runtime-flags-refused")
    _, parsed = run([str(runtime), *FLAGS, "--version"])
    require(parsed == version, "runtime-flag-parse-refused")
    return runtime

def specification(label, canary, port, hostpid, peer):
    require(label in ("a", "b") and 0 < port <= 65535 and hostpid > 0 and peer >= 0,
            "fixture-arguments-refused")
    return {"ociVersion":"1.0.2", "hostname":"softory-fixture-" + label,
            "process":{"terminal":False, "user":{"uid":65534,"gid":65534,"additionalGids":[]},
                       "args":["/probe",label,str(canary),str(port),str(hostpid),str(peer)],
                       "env":["PATH=/"],"cwd":"/",
                       "capabilities":{k:[] for k in ("bounding","effective","inheritable","permitted","ambient")},
                       "noNewPrivileges":True,"rlimits":[{"type":"RLIMIT_NOFILE","hard":64,"soft":64}]},
            "root":{"path":"rootfs","readonly":True},
            "mounts":[{"destination":"/proc","type":"proc","source":"proc",
                       "options":["nosuid","noexec","nodev","ro"]}],
            "linux":{"namespaces":[{"type":t} for t in ("pid","ipc","uts","mount","network")],
                     "resources":{"memory":{"limit":268435456},"cpu":{"quota":50000,"period":100000},
                                  "pids":{"limit":32}}}}

def create_bundle(scratch, label, peer, canary, port):
    bundle = scratch / ("scope-" + label)
    root = bundle / "rootfs"
    for name in ("proc","dev","sys","tmp","writable-dir"):
        (root / name).mkdir(parents=True, exist_ok=True)
        (root / name).chmod(0o777 if name == "writable-dir" else 0o755)
    for path in (bundle, root):
        path.chmod(0o755)
    shutil.copyfile(scratch / "probe", root / "probe")
    (root / "probe").chmod(0o555)
    own = root / ("scope-" + label + ".txt")
    own.write_text("scope-" + label + "-canary\n", encoding="ascii")
    own.chmod(0o666)  # Deliberately DAC-writable; EROFS must deny writes.
    spec = specification(label, canary, port, os.getpid(), peer)
    (bundle / "config.json").write_text(json.dumps(spec, sort_keys=True), encoding="utf-8")
    return bundle, spec

def verify_bundle_config(bundle, expected):
    # The disposable guest has one trusted controller and no untrusted
    # guest users. This is a final integrity re-read, not a TOCTOU fence
    # against a hostile host/root or another process with the same UID.
    config = bundle / "config.json"
    info = config.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.geteuid()
            and stat.S_IMODE(info.st_mode) == 0o600
            and config.read_bytes() == json.dumps(expected, sort_keys=True).encode(),
            "oci-config-difference")

class Listener:
    def __init__(self):
        self.server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.server.bind(("127.0.0.1", 0))
        self.server.listen(4)
        self.server.settimeout(0.1)
        self.port = self.server.getsockname()[1]
        self.ready = threading.Event()
        self.unexpected = threading.Event()
        self.closed = threading.Event()
        self.thread = threading.Thread(target=self._serve, daemon=True)
        self.thread.start()

    def _serve(self):
        try:
            while not self.closed.is_set():
                try:
                    client, _ = self.server.accept()
                except TimeoutError:
                    continue
                with client:
                    if self.ready.is_set():
                        self.unexpected.set()
                        continue
                    client.settimeout(2)
                    data = bytearray()
                    while len(data) <= 64:
                        chunk = client.recv(65 - len(data))
                        if not chunk:
                            break
                        data.extend(chunk)
                    if data != b"host-fixture-control\n":
                        self.unexpected.set()
                        return
                    self.ready.set()
        except OSError:
            if not self.closed.is_set():
                self.unexpected.set()

    def control(self):
        with socket.create_connection(("127.0.0.1", self.port), timeout=2) as client:
            client.sendall(b"host-fixture-control\n")
            client.shutdown(socket.SHUT_WR)
        require(self.ready.wait(3) and self.healthy(), "host-listener-control-refused")

    def healthy(self):
        return self.thread.is_alive() and not self.unexpected.is_set()

    def close(self):
        self.closed.set()
        self.thread.join(3)
        self.server.close()

def marker(label):
    return ("status=scope-passed scope=" + label +
            " uid=65534 caps=empty no-new-privileges=true canaries=isolated root=readonly host-loopback=denied").encode()

def validate_state(data, ident, bundle):
    state = json.loads(data)
    require(isinstance(state, dict) and state.get("id") == ident and state.get("status") == "running"
            and state.get("bundle") == str(bundle) and type(state.get("pid")) is int
            and state["pid"] > 0, "runtime-state-refused")
    return state["pid"]

def qualify():
    check_gate()
    old_umask = os.umask(0o077)
    scratch = Path(tempfile.mkdtemp(prefix="softory-vm-qualification-", dir="/tmp"))
    scratch.chmod(0o755)
    jobs = []
    start_pids = []
    listener = None
    ctl = None
    finished = set()
    try:
        runtime = verify_runtime(scratch)
        (scratch / "state").mkdir(mode=0o700)
        ctl = ["/usr/bin/sudo", "-n", str(runtime), "--root=" + str(scratch / "state"), *FLAGS]
        run(["/usr/bin/sudo", "-n", "/usr/bin/true"])
        run(["/usr/bin/cc", "-static", "-O2", "-Wall", "-Wextra", str(HERE / "probe.c"),
             "-o", str(scratch / "probe")], seconds=30)
        canary = scratch / "host-canary"
        canary.write_text("synthetic host canary\n", encoding="ascii")
        canary.chmod(0o444)
        listener = Listener()
        listener.control()
        previous = 0
        for label in ("a", "b"):
            bundle, spec = create_bundle(scratch, label, previous, canary, listener.port)
            ident = "softory-vm-" + label
            verify_bundle_config(bundle, spec)
            capture = spawn([*ctl, "run", "--bundle", str(bundle), ident])
            jobs.append((label, ident, capture, bundle, spec))
            deadline = time.monotonic() + 15
            while marker(label) not in capture.snapshot().splitlines():
                require(capture.process.poll() is None and listener.healthy()
                        and time.monotonic() < deadline, "scope-start-indeterminate")
                time.sleep(0.05)
            require(capture.process.poll() is None and listener.healthy(), "scope-exit-unexpected")
            _, state = run([*ctl, "state", ident], seconds=5)
            pid = validate_state(state, ident, bundle)
            require(pid != previous and pid != os.getpid(), "scope-process-identity-refused")
            start_pids.append(pid)
            previous = pid
        pids = []
        # Both scopes must still be running together before either is stopped.
        for label, ident, capture, bundle, spec in jobs:
            _, state = run([*ctl, "state", ident], seconds=5)
            pid = validate_state(state, ident, bundle)
            require(capture.process.poll() is None and marker(label) in capture.snapshot().splitlines()
                    and json.loads((bundle / "config.json").read_text()) == spec,
                    "simultaneous-scope-refused")
            pids.append(pid)
        require(pids == start_pids and len(set(pids)) == 2 and listener.healthy(), "scope-independence-refused")
        for (label, ident, capture, bundle, _), pid in zip(jobs, pids):
            run([*ctl, "kill", ident, "KILL"], seconds=5)
            require(capture.process.wait(timeout=5) == 137, "scope-exit-indeterminate")
            capture.done(2)
            # No privileged log/proc reading. Permission uncertainty is a refusal.
            try:
                Path("/proc", str(pid)).stat()
            except FileNotFoundError:
                pass
            else:
                raise Refused("scope-process-still-observed")
            root = bundle / "rootfs"
            require((root / ("scope-" + label + ".txt")).read_bytes() ==
                    ("scope-" + label + "-canary\n").encode()
                    and not (root / "writable-dir" / "created-by-fixture").exists(),
                    "canary-altered")
            run([*ctl, "delete", ident], seconds=5)
            finished.add(ident)
        _, output = run([*ctl, "list", "--format=json"], seconds=5)
        states = json.loads(output)
        require(isinstance(states, list) and all(isinstance(item, dict) for item in states)
                and not any(item.get("id") in {x[1] for x in jobs} for item in states)
                and listener.healthy(), "final-state-refused")
        require(canary.read_bytes() == b"synthetic host canary\n", "host-canary-altered")
        return True
    finally:
        cleanup_ok = True
        for _, ident, capture, _, _ in jobs:
            if ident not in finished and ctl is not None:
                # Best-effort exact fixture teardown only; never retry the load.
                for cmd in (["kill", ident, "KILL"], ["delete", "--force", ident]):
                    try:
                        run([*ctl, *cmd], seconds=5)
                    except (Refused, OSError, subprocess.SubprocessError):
                        cleanup_ok = False
            if capture.process.poll() is None:
                try:
                    capture.process.kill()
                    capture.process.wait(timeout=3)
                except (OSError, subprocess.SubprocessError):
                    cleanup_ok = False
            capture.process.stdout.close()
        if listener is not None:
            listener.close()
        try:
            shutil.rmtree(scratch)
        except OSError:
            cleanup_ok = False
        os.umask(old_umask)
        require(cleanup_ok, "cleanup-unconfirmed-dispose-vm")

def main():
    report = {"schema":1,"release":RELEASE,"archive_sha256":ARCHIVE_SHA,
              "profile":"systrap-none-no-directfs","operational":False,
              "evidence":"not-demonstrated"}
    try:
        require(len(sys.argv) == 1, "arguments-refused")
        qualify()
        report.update(status="fixture-passed", evidence="limited-synthetic-only",
                      scopes=2, boundaries="observed-canaries-and-loopback",
                      termination="two-exact-fixture-processes-observed",
                      limits="configured-not-stress-tested")
        code = 0
    except (Refused, OSError, ValueError, subprocess.SubprocessError, UnicodeError) as error:
        # Never publish raw stdout/stderr, paths, PIDs, addresses or environment.
        report.update(status="refused", reason=str(error) if isinstance(error, Refused)
                      else "execution-indeterminate")
        code = 3
    print(json.dumps(report, sort_keys=True))
    return code

if __name__ == "__main__":
    sys.exit(main())
