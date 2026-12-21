import json
import tempfile
import unittest
from pathlib import Path

from install_voice_pack import install, PACK_ID
from voice_auth import requested_voice_names


class VoicePackTests(unittest.TestCase):
    def test_preserves_existing_packs_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            world = root / 'worlds' / 'Test'
            world.mkdir(parents=True)
            config = world / 'world_behavior_packs.json'
            original = [{'pack_id': 'other', 'version': [1, 0, 0]}]
            config.write_text(json.dumps(original))
            source = root / 'source'
            source.mkdir()
            (source / 'manifest.json').write_text('{}')
            install(root, 'Test', source)
            install(root, 'Test', source)
            packs = json.loads(config.read_text())
            self.assertEqual(packs[0], original[0])
            self.assertEqual(sum(p['pack_id'] == PACK_ID for p in packs), 1)
            self.assertEqual(json.loads((root / '.minedev-voice-original-packs' / 'Test.json').read_text()), original)

    def test_rejects_path_traversal_and_invalid_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(ValueError):
                install(root, '../escape', root)
            world = root / 'worlds' / 'Test'
            world.mkdir(parents=True)
            (world / 'world_behavior_packs.json').write_text('{}')
            with self.assertRaises(ValueError):
                install(root, 'Test', root)

    def test_only_online_names_from_json(self):
        lines = ['[2026-12-21 16:21:51:959 INFO] Found Player One, Offline, Player One',
                 '[2026-12-21 16:21:51:959 ERROR] No targets matched selector']
        self.assertEqual(requested_voice_names(lines, ['Player One']), ['Player One'])
