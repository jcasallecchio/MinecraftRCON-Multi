import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from public_address import resolve_hostname, update_properties


class PublicAddressTests(unittest.TestCase):
    def test_public_resolution(self):
        with patch('public_address.socket.gethostbyname', return_value='8.8.8.8'):
            self.assertEqual(resolve_hostname('example.org'), '8.8.8.8')

    def test_private_and_failed_resolution(self):
        with patch('public_address.socket.gethostbyname', return_value='192.168.1.1'):
            with self.assertRaises(ValueError):
                resolve_hostname('example.org')
        with patch('public_address.socket.gethostbyname', side_effect=OSError):
            with self.assertRaises(OSError):
                resolve_hostname('example.org')

    def test_update_preserves_other_properties_and_newlines(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'server.properties'
            path.write_bytes(b'level-name=World\r\nserver-udp-ports=1.1.1.1:19132:19132\r\n')
            update_properties(path, '8.8.8.8', 19132)
            self.assertEqual(path.read_bytes(), b'level-name=World\r\nserver-udp-ports=8.8.8.8:19132:19132\r\n')
            update_properties(path, '8.8.8.8', 19132)
            with self.assertRaises(ValueError):
                update_properties(path, '127.0.0.1', 19132)


if __name__ == '__main__':
    unittest.main()
