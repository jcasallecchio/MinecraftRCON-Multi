"""Snapshot scheduling and conservative change detection for the HA worker."""
import hashlib
import json
import os
from pathlib import Path
import time

INTERVALS = (15, 30, 60, 120, 360, 1440)
DEFAULTS = {"enabled": True, "interval_minutes": 60, "skip_unchanged": True}


def settings(path):
    if not path.exists():
        return DEFAULTS.copy()
    data = json.loads(path.read_text(encoding="utf-8"))
    if (not isinstance(data, dict) or type(data.get("enabled")) is not bool
            or type(data.get("skip_unchanged")) is not bool
            or type(data.get("interval_minutes")) is not int
            or data["interval_minutes"] not in INTERVALS):
        raise ValueError("Configuração de agenda inválida")
    return data


def signature(world):
    # Metadata only. Missing/unreadable files force a render.
    try:
        files = [world / "level.dat", world / "levelname.txt"]
        files += sorted(p for p in (world / "db").iterdir() if p.name not in {"LOCK", "LOG", "LOG.old"})
        h = hashlib.sha256()
        for path in files:
            if path.is_symlink() or not path.is_file():
                return None
            st = path.stat()
            h.update(f"{path.relative_to(world)}\0{st.st_size}\0{st.st_mtime_ns}\n".encode())
        return h.hexdigest()
    except OSError:
        return None


def read_state(path):
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
        return state if isinstance(state, dict) else {}
    except (OSError, ValueError):
        return {}


def write_state(path, state):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    os.replace(tmp, path)


def due(state, interval, current=None):
    return (time.time() if current is None else current) - state.get("checked_at", 0) >= interval * 60
