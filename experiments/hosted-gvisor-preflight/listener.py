"""Local synthetic listener only; no external endpoint."""
import socket
import sys
from pathlib import Path

root = Path(sys.argv[1])
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
    server.bind(("127.0.0.1", 0))
    server.listen(4)
    server.settimeout(8)
    (root / "listener.port").write_text(str(server.getsockname()[1]), encoding="ascii")
    first, _ = server.accept()
    with first:
        first.settimeout(2)
        data = b""
        while len(data) <= 64:
            part = first.recv(64 - len(data) + 1)
            if not part:
                break
            data += part
        if data != b"host-fixture-control\n":
            raise RuntimeError("unexpected first listener input")
    (root / "listener.ready").write_text("ready", encoding="ascii")
    server.settimeout(60)
    second, _ = server.accept()
    with second:
        (root / "listener.unexpected").write_text("unexpected sandbox connection", encoding="ascii")
        raise RuntimeError("listener unexpectedly reached")
