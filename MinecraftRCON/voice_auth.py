"""Short-lived, in-game voice verification codes. No chat is persisted here."""
import hashlib
import hmac
import re
import secrets
import threading
import time

CHAT = re.compile(r"^\[[^\]\r\n]+ INFO\] ([A-Za-z0-9_ ]{1,16}): !voz\s*$", re.IGNORECASE)
NAME = re.compile(r"^[A-Za-z0-9_ ]{1,16}$")


class VoiceCodes:
    def __init__(self, secret, clock=time.time):
        self.secret = secret.encode()
        self.clock = clock
        self.lock = threading.Lock()
        self.codes = {}
        self.last = {}

    def digest(self, code):
        return hmac.new(self.secret, code.encode(), hashlib.sha256).hexdigest()

    def issue(self, name):
        if not NAME.fullmatch(name):
            return None
        with self.lock:
            now = self.clock()
            self.codes = {k: v for k, v in self.codes.items() if v[1] > now}
            self.last = {k: v for k, v in self.last.items() if v > now - 60}
            key = name.lower()
            if key in self.last or len(self.codes) >= 500:
                return None
            self.last[key] = now
            for digest, (owner, _) in list(self.codes.items()):
                if owner.lower() == key:
                    del self.codes[digest]
            while True:
                code = f"{secrets.randbelow(10**10):010d}"
                digest = self.digest(code)
                if digest not in self.codes:
                    self.codes[digest] = (name, now + 300)
                    return code

    def discard(self, code):
        with self.lock:
            self.codes.pop(self.digest(code), None)

    def redeem(self, code):
        if not isinstance(code, str) or not re.fullmatch(r"[0-9]{10}", code):
            return None
        with self.lock:
            entry = self.codes.pop(self.digest(code), None)
            return entry[0] if entry and entry[1] > self.clock() else None


def voice_chat_name(line):
    match = CHAT.fullmatch(line.strip())
    return match.group(1).strip() if match else None


def requested_voice_names(lines, online_names):
    """Read the Bedrock testfor response for the tagged player selector."""
    allowed = {name.casefold(): name for name in online_names if NAME.fullmatch(name)}
    found = []
    for line in lines:
        match = re.fullmatch(r'\[[^\]\r\n]+ INFO\] Found (.+)', line.strip())
        if not match:
            continue
        for name in match.group(1).split(','):
            canonical = allowed.get(name.strip().casefold())
            if canonical and canonical not in found:
                found.append(canonical)
    return found
