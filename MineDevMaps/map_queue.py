"""Local, authenticated MineDev requests. Only configured instance IDs are consumed."""
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import tempfile
import time

STORAGE = Path("/share/htdocs/minedev/storage")


@contextmanager
def locked():
    with (STORAGE / ".storage.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def read_job(instance):
    path = STORAGE / "map-requests" / (instance + ".json")
    if not path.is_file():
        return None
    job = json.loads(path.read_text(encoding="utf-8"))
    if (not isinstance(job, dict) or not re.fullmatch(r"[a-f0-9]{32}", str(job.get("id", "")))
            or job.get("status") not in {"queued", "running", "done", "error"}
            or type(job.get("requested_at")) is not int):
        raise ValueError("Solicitação de mapa inválida")
    return job


def write_job(instance, job):
    directory = STORAGE / "map-requests"
    fd, tmp = tempfile.mkstemp(prefix=".worker-", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(job, stream)
        # PHP must be able to read the result; the directory is private.
        os.chmod(tmp, 0o644)
        os.replace(tmp, directory / (instance + ".json"))
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def claim(instance, recover=False):
    with locked():
        job = read_job(instance)
        if job is None:
            return None
        if recover and job["status"] == "running":
            job["status"] = "queued"
        if job["status"] != "queued":
            return None
        job["status"] = "running"
        job["started_at"] = int(time.time())
        write_job(instance, job)
        return job["id"]


def finish(instance, job_id, success):
    with locked():
        job = read_job(instance)
        if job and job["id"] == job_id and job["status"] == "running":
            job["status"] = "done" if success else "error"
            job["finished_at"] = int(time.time())
            write_job(instance, job)
