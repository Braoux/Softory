"""Extract only regular files from digest-verified upstream release tar."""
import os
import shutil
import sys
import tarfile
from pathlib import Path, PurePosixPath

target = Path(sys.argv[1])
seen = set()
total = 0
with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
    for member in archive:
        raw = member.name
        path = PurePosixPath(raw)
        parts = path.parts
        if not parts or parts == (".",):
            if member.isdir():
                continue
            raise ValueError("unexpected archive root")
        if path.is_absolute() or ".." in parts or parts[0] not in ("runsc", "containerd-shim-runsc-v1", "gvisor-bin"):
            raise ValueError("unexpected archive path")
        if parts[0] != "gvisor-bin" and len(parts) != 1:
            raise ValueError("unexpected binary path")
        if str(path) in seen or member.mode & 0o6000 or not (member.isfile() or member.isdir()):
            raise ValueError("unexpected archive member")
        seen.add(str(path))
        destination = target.joinpath(*parts)
        if member.isdir():
            destination.mkdir(parents=True, exist_ok=True)
            destination.chmod(0o755)
            continue
        total += member.size
        if member.size < 1 or total > 250 * 1024 * 1024:
            raise ValueError("unexpected archive size")
        destination.parent.mkdir(parents=True, exist_ok=True)
        with archive.extractfile(member) as source, destination.open("xb") as output:
            shutil.copyfileobj(source, output, length=64 * 1024)
        destination.chmod(0o755 if member.mode & 0o111 else 0o644)
if not (target / "runsc").is_file() or not os.access(target / "runsc", os.X_OK) or not any((target / "gvisor-bin").glob("*")):
    raise ValueError("incomplete upstream release")
