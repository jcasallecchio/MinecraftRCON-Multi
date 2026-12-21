"""Resolve the configured public endpoint and update Bedrock's advertised address."""
import ipaddress
import json
import os
from pathlib import Path
import socket
import stat
import sys
import tempfile


def resolve_hostname(host):
    if not isinstance(host, str) or not host:
        raise ValueError("hostname ausente")
    address = ipaddress.IPv4Address(socket.gethostbyname(host))
    if not address.is_global or address.is_multicast:
        raise ValueError("endereço não público")
    return str(address)


def update_properties(path, address, port):
    address = str(ipaddress.IPv4Address(address))
    if not ipaddress.IPv4Address(address).is_global or not 1024 <= port <= 65533:
        raise ValueError("endereço ou porta inválidos")
    path = Path(path)
    original = path.read_bytes()
    newline = b"\r\n" if b"\r\n" in original else b"\n"
    replacement = f"server-udp-ports={address}:{port}:{port}".encode()
    lines = []
    found = False
    for line in original.splitlines():
        if line.split(b"=", 1)[0].strip().lower() == b"server-udp-ports":
            if not found:
                lines.append(replacement)
                found = True
        else:
            lines.append(line)
    if not found:
        lines.append(replacement)
    content = newline.join(lines) + newline
    if content == original:
        return
    fd, temp = tempfile.mkstemp(prefix=".server-properties-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temp, stat.S_IMODE(path.stat().st_mode))
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def main():
    try:
        if sys.argv[1] == "resolve":
            with open(sys.argv[2], encoding="utf-8") as stream:
                host = json.load(stream).get("public_hostname") or ""
            print(resolve_hostname(host))
        elif sys.argv[1] == "update":
            update_properties(sys.argv[2], sys.argv[3], int(sys.argv[4]))
        else:
            return 2
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Falha na atualização do endereço público: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
