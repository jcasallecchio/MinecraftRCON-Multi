"""Probe the local NetherNet TCP signaling listener without changing the world."""
import socket
import sys


def signaling_ready(port, timeout=1.0):
    if not isinstance(port, int) or not 1 <= port <= 65535:
        return False
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=timeout):
            return True
    except OSError:
        return False


if __name__ == "__main__":
    try:
        ready = signaling_ready(int(sys.argv[1]))
    except (IndexError, ValueError):
        ready = False
    sys.exit(0 if ready else 1)
