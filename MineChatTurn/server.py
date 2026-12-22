"""Maintain the TURN address and leased NAT mappings on a single IPv4 gateway."""
import ipaddress
import json
import os
from pathlib import Path
import pwd
import re
import signal
import socket
import subprocess
import time

PORTS = [(3478, "UDP"), (3478, "TCP")] + [(p, "UDP") for p in range(29000,29020)]
def router(*args):
    return subprocess.check_output(["upnpc", *map(str, args)], stderr=subprocess.STDOUT,
                                   timeout=15, text=True)

def gateway(local, enable):
    listing = router("-l")
    public = ipaddress.IPv4Address(re.search(r"ExternalIPAddress\s*=\s*([\d.]+)",listing)[1])
    if not public.is_global:
        raise ValueError("WAN sem IPv4 público")
    if enable:
        for port,proto in PORTS:
            match = re.search(rf"\b{proto}\s+{port}->([\d.]+):(\d+)\s+'([^']*)'\s+''\s+(?:leaseDuration=)?(\d+)", listing)
            if match:
                if match[1]!=local or int(match[2])!=port:
                    raise ValueError("Conflito de porta")
                if match[3]!="MineChat" or int(match[4])==0 or int(match[4])>550:
                    continue
            elif re.search(rf"\b{proto}\s+{port}->", listing):
                raise ValueError("Não foi possível verificar a regra existente")
            desc=re.search(r"desc: (http://[\d.]+:\d+/[^\s]+)",listing)
            direct=["-u",desc[1]] if desc and listing.count(" desc: ")==1 else []
            result=router(*direct,"-e","MineChat","-a",local,port,port,proto,1200)
            if "is redirected" not in result:
                raise RuntimeError("Sem confirmação do gateway")
    return str(public)

def start(local, public, secret):
    cfg=Path("/tmp/minechat.conf")
    lines=[
        "listening-ip="+local, "relay-ip="+local, "external-ip="+public+"/"+local,
        "listening-port=3478","min-port=29000","max-port=29019",
        "realm=minechat","fingerprint","use-auth-secret","static-auth-secret="+secret,
        "no-cli","no-multicast-peers","no-tls","no-dtls","no-tcp-relay",
        "no-software-attribute","no-rfc5780","no-stun-backward-compatibility",
        "user-quota=4","total-quota=20","max-bps=100000","bps-capacity=2000000",
        "relay-threads=1","pidfile=/tmp/minechat.pid","log-file=stdout","no-stdout-log",
    ]
    for net in ("0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16",
                "172.16.0.0/12","192.168.0.0/16","224.0.0.0/3"):
        n=ipaddress.ip_network(net)
        lines.append(f"denied-peer-ip={n.network_address}-{n.broadcast_address}")
    cfg.write_text("\n".join(lines)+"\n")
    return subprocess.Popen(["turnserver","-c",str(cfg)])

def main():
    os.umask(0o077)
    secret=Path("/config/turn-secret").read_text().strip()
    if not re.fullmatch("[a-f0-9]{64}",secret):
        raise ValueError("Segredo TURN inválido")
    options=json.loads(Path("/data/options.json").read_text())
    user=pwd.getpwnam("turnserver")
    os.setgroups([])
    os.setgid(user.pw_gid)
    os.setuid(user.pw_uid)
    proc=None
    previous=None
    def shutdown(*_):
        raise SystemExit()
    signal.signal(signal.SIGTERM,shutdown)
    try:
        while True:
            try:
                with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as route:
                    route.connect(("1.1.1.1",53))
                    local=route.getsockname()[0]
                public=gateway(local,options.get("upnp",False))
                if previous!=(local,public) or not proc or proc.poll() is not None:
                    if proc and proc.poll() is None:
                        proc.terminate()
                        proc.wait(timeout=8)
                    proc=start(local,public,secret)
                    previous=(local,public)
                    print("MineChat TURN iniciado com autenticação temporária.")
                for _ in range(60):
                    time.sleep(3)
                    if proc.poll() is not None:
                        raise RuntimeError("TURN encerrado")
            except Exception as exc:
                print("Falha ao atualizar TURN. Nova tentativa em 20 s.",type(exc).__name__,str(exc)[:120])
                time.sleep(20)
    finally:
        if proc and proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=8)
if __name__=="__main__":
    main()
