import socket
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from signaling_health import signaling_ready


class SignalingHealthTests(unittest.TestCase):
    def test_open_ipv4_listener(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen(1)
            self.assertTrue(signaling_ready(listener.getsockname()[1]))

    def test_closed_and_invalid_ports(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as reserved:
            reserved.bind(("127.0.0.1", 0))
            port = reserved.getsockname()[1]
            self.assertFalse(signaling_ready(port, timeout=0.2))
        for port in (None, 0, -1, 65536):
            self.assertFalse(signaling_ready(port))


if __name__ == "__main__":
    unittest.main()
