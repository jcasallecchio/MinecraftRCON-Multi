"""Install the bundled voice pack without replacing existing world packs."""
import json
import shutil
import sys
from pathlib import Path

PACK_ID = "aa6f0e21-87c0-47db-a0cd-802cf57cfa32"
VERSION = [1, 0, 0]


def install(root, world_name, source):
    root, source = Path(root).resolve(), Path(source).resolve()
    world = (root / "worlds" / world_name).resolve()
    if world.parent != (root / "worlds").resolve():
        raise ValueError("Nome de mundo inválido")
    world.mkdir(parents=True, exist_ok=True)
    config = world / "world_behavior_packs.json"
    original = config.read_bytes() if config.exists() else None
    packs = json.loads(original) if original else []
    if not isinstance(packs, list) or any(not isinstance(p, dict) for p in packs):
        raise ValueError("Lista de behavior packs inválida")
    if original is not None:
        backup = root / ".minedev-voice-original-packs" / (world_name + ".json")
        backup.parent.mkdir(parents=True, exist_ok=True)
        if not backup.exists():
            backup.write_bytes(original)
    destination = root / "behavior_packs" / "minedev_voice"
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, destination, dirs_exist_ok=True)
    packs = [p for p in packs if str(p.get("pack_id", "")).lower() != PACK_ID]
    packs.append({"pack_id": PACK_ID, "version": VERSION})
    temporary = config.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(packs, indent=2) + "\n", encoding="utf-8")
    temporary.replace(config)


if __name__ == "__main__":
    install(sys.argv[1], sys.argv[2], sys.argv[3])
