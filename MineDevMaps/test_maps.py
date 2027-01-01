import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
import maps


class MapTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.world = self.root / "world"
        db = self.world / "db"
        db.mkdir(parents=True)
        (db / "CURRENT").write_text("MANIFEST-000001\n")
        (db / "MANIFEST-000001").write_text("manifest")
        (db / "000002.log").write_text("data")
        (self.world / "level.dat").write_text("level")
        (self.world / "levelname.txt").write_text("Abydos")
        self.dest = self.root / "copy"

    def test_stable(self):
        maps.snapshot(self.world, self.dest)
        self.assertEqual(maps.inventory(self.world), maps.inventory(self.dest))

    @patch("maps.time.sleep")
    def test_live_changes(self, sleep):
        original = maps.inventory
        def changing(path):
            result = original(path)
            if path == self.world:
                with (path / "db/000002.log").open("a") as f:
                    f.write("change")
            return result
        with patch("maps.inventory", side_effect=changing):
            with self.assertRaises(RuntimeError):
                maps.snapshot(self.world, self.dest)
        self.assertFalse(self.dest.exists())
        self.assertEqual(sleep.call_count, 10)

    def test_partial_render(self):
        with patch("maps.subprocess.run") as proc:
            proc.return_value.returncode = 0
            proc.return_value.stdout = "4 Chunks failed"
            with self.assertRaises(RuntimeError):
                maps.render(self.world, self.dest, "overworld")

    def test_display_title_can_differ(self):
        instance = self.root / "skyblock"
        world = instance / "worlds" / "SkyBlock"
        world.mkdir(parents=True)
        (world / "levelname.txt").write_text("Skyblock_")
        (instance / "server.properties").write_text("level-name=SkyBlock\n")
        with patch("maps.INSTANCES", self.root):
            self.assertEqual(maps.world_path("skyblock", "SkyBlock"), world)
            with self.assertRaises(ValueError):
                maps.world_path("skyblock", "Other")

    def test_missing_manifest(self):
        (self.world / "db/MANIFEST-000001").unlink()
        with self.assertRaises(ValueError):
            maps.snapshot(self.world, self.dest)


if __name__ == "__main__":
    unittest.main()
