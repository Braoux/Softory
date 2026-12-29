"""Read-only infrastructure inventory on a disposable standard GitHub runner.

No VM/sandbox creation, packages, sudo, policy changes, client inputs or network.
KVM_GET_API_VERSION is a system query, not KVM_CREATE_VM.
"""
import errno
import fcntl
import json
import os
import platform
import re
import stat
from pathlib import Path

KVM_GET_API_VERSION = 0xAE00

def kvm_status():
    path = "/dev/kvm"
    try:
        info = os.lstat(path)
    except FileNotFoundError:
        return {"device": "absent", "api": "not-queried"}
    except OSError:
        return {"device": "unavailable", "api": "not-queried"}
    if not stat.S_ISCHR(info.st_mode):
        return {"device": "not-character-device", "api": "not-queried"}
    try:
        fd = os.open(path, os.O_RDWR | os.O_CLOEXEC | os.O_NOFOLLOW)
    except OSError as exc:
        return {"device": "permission-denied" if exc.errno in (errno.EPERM, errno.EACCES) else "unavailable",
                "api": "not-queried"}
    try:
        version = fcntl.ioctl(fd, KVM_GET_API_VERSION, 0)
        return {"device": "accessible", "api": version}
    except OSError:
        return {"device": "accessible", "api": "query-refused"}
    finally:
        os.close(fd)

def kernel_at_least_5_9():
    match = re.match(r"^(\d+)\.(\d+)", platform.release())
    return bool(match and tuple(map(int, match.groups())) >= (5, 9))

def cpu_virtualization():
    try:
        with Path("/proc/cpuinfo").open("r", encoding="utf-8", errors="replace") as stream:
            for line in stream:
                if line.partition(":")[0].strip() in {"flags", "Features"}:
                    if {"vmx", "svm"} & set(line.partition(":")[2].split()):
                        return "flag-present"
        return "flag-not-observed"
    except OSError:
        return "unavailable"

def main():
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("SOFTORY_RUNNER_CONTEXT") != "github-hosted":
        print("Fixture inventory requires a standard hosted GitHub job.")
        return 2
    if platform.system() != "Linux" or os.geteuid() == 0:
        print("Fixture inventory requires an ordinary Linux user.")
        return 2
    kvm = kvm_status()
    report = {
        "kind": "fixture:platform-prerequisites/v1",
        "kernel": platform.release(),
        "arch": platform.machine(),
        "cpuVirtualization": cpu_virtualization(),
        "kvm": kvm,
        "microVmPrerequisite": "api-observed-not-qualified" if kvm["api"] == 12 else "not-demonstrated",
        "gvisorKernelArchPrerequisite": "observed-not-qualified"
        if kernel_at_least_5_9() and platform.machine() in {"x86_64", "aarch64"} else "not-demonstrated",
        "sandboxCreated": False,
        "isolationQualified": False,
        "operational": False,
    }
    print(json.dumps(report, sort_keys=True))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
