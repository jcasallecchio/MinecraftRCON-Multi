"""Standalone local Home Assistant map publisher. Never sends game commands."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import traceback
from datetime import datetime, timedelta
from uuid import uuid4

ROOT = Path("/share/htdocs/minedev")
MAPS = ROOT / "storage/maps"
INSTANCES = Path("/share/minecraftRCON-Multi/instances")
CLI = "/opt/unmined/unmined-cli"
WORLDS = {"colinas": "colinas", "main": "Abydos", "skyblock": "SkyBlock"}


def now():
    return datetime.now().astimezone()


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").digest()


def inventory(world):
    db = world / "db"
    names = [p for p in db.iterdir() if p.name not in {"LOCK", "LOG", "LOG.old"}]
    manifest = (db / "CURRENT").read_text().strip()
    if not re.fullmatch(r"MANIFEST-\d+", manifest) or not (db / manifest).is_file():
        raise ValueError("Manifesto LevelDB inválido")
    if not any(p.suffix in (".ldb", ".sst", ".log") for p in names):
        raise ValueError("Banco vazio")
    files = [world / "level.dat", world / "levelname.txt", *names]
    return {p.relative_to(world): digest(p) for p in files if p.is_file() and not p.is_symlink()}


def snapshot(world, dest):
    for attempt in range(10):
        try:
            stamp = now()
            before = inventory(world)
            shutil.copytree(world / "db", dest / "db", ignore=shutil.ignore_patterns("LOCK","LOG","LOG.old"))
            for name in ("level.dat", "levelname.txt"):
                shutil.copyfile(world / name, dest / name)
            if before == inventory(dest) == inventory(world):
                return stamp
        except (FileNotFoundError, shutil.Error):
            pass
        if dest.exists():
            shutil.rmtree(dest)
        time.sleep(3 + attempt)
    raise RuntimeError("Mundo mudou durante a cópia após 10 tentativas")


def render(world, out, dim):
    result = subprocess.run([CLI, "web", "render", f"--world={world}", f"--output={out}",
                             f"--dimension={dim}", "--imageformat=png", "--zoomout=10",
                             "--zoomin=3", "--chunkprocessors=2"], stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, timeout=5400)
    if result.returncode:
        if dim != "overworld" and "Cannot open dimension" in result.stdout:
            if out.exists():
                shutil.rmtree(out)
            return False
        raise RuntimeError(result.stdout[-900:])
    if not re.search(r"\b0 Chunks failed\b", result.stdout, re.I) or not any((out / "tiles/zoom.0").rglob("*.png")):
        raise RuntimeError("Renderização incompleta: " + result.stdout[-600:])
    return True


def integrate(out, info):
    for ext in ("js", "css"):
        name = "minedev-map-bridge." + ext
        shutil.copyfile(ROOT / "assets" / name, out / name)
    index = out / "index.html"
    if not index.exists():
        (out / "unmined.index.html").rename(index)
    props = out / "unmined.map.properties.js"
    data = props.read_text()
    for axis in "XZ":
        for prefix, limit, fn in (("min", -240, min), ("max", 239, max)):
            pattern = r"(\b" + prefix + "Region" + axis + r":\s*)(-?\d+)"
            data, count = re.subn(pattern, lambda m: m[1] + str(fn(limit, int(m[2]))), data)
            if count != 1:
                raise ValueError("Limites do mapa inválidos")
    props.write_text(data)
    html = index.read_text()
    if '</body>' not in html or 'src="unmined.map.properties.js"' not in html:
        raise ValueError("HTML inesperado")
    rev = uuid4().hex
    html = html.replace('src="unmined.map.properties.js"', f'src="unmined.map.properties.js?v={rev}"')
    index.write_text(html.replace('</body>', f'<script src="minedev-map-bridge.js?v={rev}"></script></body>'))
    (out / "map-info.json").write_text(json.dumps(info, indent=2))


def publish(stage, target):
    # Atomic directory exchange on the same Linux filesystem, even with open readers.
    exchange = ctypes.CDLL(None, use_errno=True).renameat2
    if target.exists():
        if exchange(-100, os.fsencode(stage), -100, os.fsencode(target), 2):
            raise OSError(ctypes.get_errno(), "Falha na troca de mapas")
        backup = MAPS / (".daily-backup-" + target.name)
        if backup.exists():
            shutil.rmtree(backup)
        stage.rename(backup)
    else:
        stage.rename(target)


def world_path(instance, name):
    world = INSTANCES / instance / "worlds" / name
    # The display title in levelname.txt can differ from the directory.
    properties = (INSTANCES / instance / "server.properties").read_text(encoding="utf-8-sig")
    configured = [line.split("=", 1)[1].strip() for line in properties.splitlines()
                  if line.startswith("level-name=")]
    if configured != [name]:
        raise ValueError("level-name do servidor divergente")
    if not (world / "levelname.txt").is_file():
        raise ValueError("Mundo sem levelname.txt")
    return world


def update(instance, name):
    import map_schedule
    world = world_path(instance, name)
    before = map_schedule.signature(world)
    target = MAPS / instance
    with tempfile.TemporaryDirectory(dir="/data") as tmp, tempfile.TemporaryDirectory(dir=MAPS, prefix=".daily-") as staging:
        copy = Path(tmp) / "world"
        stamp = snapshot(world, copy)
        after = map_schedule.signature(world)
        print(stamp, instance, "cópia validada")
        stage = Path(staging) / "export"
        dims = []
        for dim in ("overworld", "nether", "end"):
            out = stage if dim == "overworld" else stage / dim
            if render(copy, out, dim):
                dims.append(dim)
                print(now(), instance, dim, "OK")
            elif (target / dim / "map-info.json").exists():
                raise ValueError("Dimensão ausente: " + dim)
        for marker in (ROOT / "storage/map-overlays" / instance / "custom.markers.js", target / "custom.markers.js"):
            if marker.exists():
                shutil.copyfile(marker, stage / marker.name)
                break
        info = dict(world_name=name, instance_id=instance, snapshot_at=stamp.isoformat(),
                    generated_at=now().isoformat(), renderer="uNmINeD CLI")
        for dim in dims[1:]:
            integrate(stage / dim, dict(info, dimension=dim))
        integrate(stage, dict(info, dimensions=dims))
        publish(stage, target)
        print(now(), instance, "publicado", dims)
        return before if before is not None and before == after else None


if __name__ == "__main__":
    import map_queue
    import map_schedule
    os.nice(10)
    print(now(), "Agenda configurável de snapshots ativa")
    retry_after = {}
    first = True
    while True:
        try:
            config = map_schedule.settings(ROOT / "storage/map-schedule.json")
        except Exception:
            traceback.print_exc()
            config = {"enabled": False}
        for instance, name in WORLDS.items():
            state_path = Path("/data") / (instance + ".schedule.json")
            state = map_schedule.read_state(state_path)
            if not state:
                try:
                    info = json.loads((MAPS / instance / "map-info.json").read_text())
                    from datetime import datetime
                    state = {"checked_at": int(datetime.fromisoformat(info["generated_at"]).timestamp())}
                except (OSError, ValueError, KeyError, TypeError):
                    state = {}
            job_id = None
            try:
                job_id = map_queue.claim(instance, recover=first)
            except Exception:
                traceback.print_exc()
            if job_id:
                print(now(), instance, "geração solicitada")
                try:
                    fingerprint = update(instance, name)
                    map_queue.finish(instance, job_id, True)
                    map_schedule.write_state(state_path, {"checked_at": int(time.time()), "signature": fingerprint})
                except Exception:
                    traceback.print_exc()
                    map_queue.finish(instance, job_id, False)
                    retry_after[instance] = time.time() + 900
                continue
            if not config["enabled"] or not map_schedule.due(state, config["interval_minutes"]):
                continue
            if time.time() < retry_after.get(instance, 0):
                continue
            try:
                current_signature = map_schedule.signature(world_path(instance, name))
                if config["skip_unchanged"] and current_signature and current_signature == state.get("signature"):
                    print(now(), instance, "sem alterações")
                    state["checked_at"] = int(time.time())
                    map_schedule.write_state(state_path, state)
                    continue
                fingerprint = update(instance, name)
                map_schedule.write_state(state_path, {"checked_at": int(time.time()), "signature": fingerprint})
            except Exception:
                traceback.print_exc()
                retry_after[instance] = time.time() + 900
        first = False
        time.sleep(5)
