import unittest

from voice_auth import VoiceCodes, voice_chat_name


class VoiceAuthTests(unittest.TestCase):
    def test_chat_only(self):
        self.assertEqual(voice_chat_name("[2026-12-21 12:00:00:000 INFO] Player One: !voz"), "Player One")
        self.assertIsNone(voice_chat_name("[2026-12-21 12:00:00:000 INFO] Player: hello !voz"))
        self.assertIsNone(voice_chat_name("[2026-12-21 12:00:00:000 INFO] @a: !voz"))

    def test_single_use_and_expiry(self):
        now = [1000]
        codes = VoiceCodes("test-secret", lambda: now[0])
        code = codes.issue("Player")
        self.assertEqual(len(code), 10)
        self.assertIsNone(codes.issue("player"))
        self.assertEqual(codes.redeem(code), "Player")
        self.assertIsNone(codes.redeem(code))
        now[0] += 61
        code = codes.issue("Player")
        now[0] += 301
        self.assertIsNone(codes.redeem(code))


if __name__ == "__main__":
    unittest.main()
