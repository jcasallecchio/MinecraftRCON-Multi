"""Run in a disposable Linux environment. No router access required."""
import unittest
from unittest.mock import patch
import server


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.local = "192.168.1.10"
        self.listing = "ExternalIPAddress = 8.8.8.8\n"
        self.calls = []

    def router(self, *args):
        if args == ("-l",):
            return self.listing
        self.calls.append(args)
        return "is redirected"

    def run_gateway(self, enable=True):
        with patch.object(server, "router", self.router), patch.object(server, "PORTS", [(3478,"UDP")]):
            return server.gateway(self.local, enable)

    def test_lease(self):
        for name, lease, count in [("MineChat", 700, 0), ("MineChat", 500, 1),
                                   ("MineChat", 0, 0), ("Manual", 10, 0)]:
            self.calls.clear()
            self.listing = f"ExternalIPAddress = 8.8.8.8\n 7 UDP  3478->{self.local}:3478  '{name}' '' {lease}"
            self.assertEqual(self.run_gateway(), "8.8.8.8")
            self.assertEqual(len(self.calls), count)

    def test_opt_in(self):
        self.run_gateway(False)
        self.assertFalse(self.calls)
        self.run_gateway()
        self.assertEqual(self.calls, [("-e","MineChat","-a",self.local,3478,3478,"UDP",1200)])

    def test_refuse_conflict_or_private_wan(self):
        for s in ["ExternalIPAddress = 10.0.0.1", self.listing+"UDP 3478->192.168.1.20:3478 'Other' '' 5",
                  self.listing+"UDP 3478->unrecognized"]:
            self.listing = s
            with self.assertRaises(ValueError):
                self.run_gateway()
            self.assertFalse(self.calls)


if __name__ == "__main__":
    unittest.main()
