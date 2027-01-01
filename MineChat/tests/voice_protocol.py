"""Offline integration check. No production token, player, or web server required."""
import base64
import hmac
import http.cookiejar
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.request
from urllib.error import HTTPError

class Bedrock(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        data = {'/api/v1/info': {'instance_id':self.server.instance_id},
                '/api/v1/telemetry': {'server':{'status':'running'},
                    'players':{'names':[],'online_count':0,'stale':False}}}.get(self.path)
        if data is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path == '/api/v1/voice/redeem'
        valid = data.get('code') == '0123456789'
        self.send_response(200 if valid else 403)
        self.end_headers()
        self.wfile.write(b'{"name":"Test Player"}' if valid else b'{}')

def test():
    with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(('127.0.0.1',0), Bedrock) as stub, ThreadingHTTPServer(('127.0.0.1',0), Bedrock) as second:
        stub.instance_id='main'
        second.instance_id='second'
        root = Path(tmp)
        for name in ['bootstrap','map_players','player_positions','voice_api','voice_device','voice_lib','voice_manage','voice_monitor']:
            shutil.copy(Path(__file__).resolve().parents[2]/'MineDevWeb'/'console'/(name+'.php'),root)
        (root/'.env').write_text('APP_SECRET='+'a'*64+'\nAPP_USERNAME=test\nAPP_PASSWORD_HASH=test\nBEDROCK_API_TOKEN=local\nBEDROCK_API_URL=http://127.0.0.1:'+str(stub.server_port))
        with (root/'.env').open('a') as f:
            f.write('\nVOICE_STUN_URL=stun:voice.example:3478\nVOICE_TURN_URL=turn:voice.example:3478\nVOICE_TURN_SECRET=test-only\n')
            instances=[dict(id=s.instance_id,name=s.instance_id,url='http://127.0.0.1:'+str(s.server_port),token='local')
                       for s in (stub,second)]
            f.write("BEDROCK_INSTANCES='"+json.dumps(instances)+"'\n")
        threading.Thread(target=stub.serve_forever,daemon=True).start()
        threading.Thread(target=second.serve_forever,daemon=True).start()
        with socket.socket() as s:
            s.bind(('127.0.0.1',0))
            addr = '127.0.0.1:'+str(s.getsockname()[1])
        server=subprocess.Popen(['php','-S',addr,'-t',tmp],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            url='http://'+addr+'/voice_api.php'
            jar=http.cookiejar.CookieJar()
            client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
            def session():
                for _ in range(25):
                    try:
                        return json.load(client.open(url+'?action=session',timeout=3))['csrf']
                    except OSError:
                        time.sleep(.1)
                raise AssertionError('PHP session unavailable')
            csrf=session()
            def call(action,expected=200,**more):
                payload={'csrf':csrf,'action':action,**more}
                try:
                    response=client.open(urllib.request.Request(url,json.dumps(payload).encode(),{'Content-Type':'application/json'}),timeout=4)
                except HTTPError as e:
                    response=e
                assert response.code==expected,(action,response.code)
                for cookie in jar:
                    # Only for this loopback HTTP fixture. Production is HTTPS.
                    if cookie.name=='__Host-MineDevVoice':
                        cookie.secure=False
                return json.load(response)
            assert call('device-status')['name'] is None
            call('bind',403,csrf='bad')
            call('bind',400,code='123')
            call('bind',403,code='0000000000')
            p=call('bind',code='0123456789')
            assert p['name']=='Test Player' and p['expires']-p['linked']==31536000 and 'peer' not in p
            assert p.keys()=={'name','linked','expires','world'}
            jar.clear_session_cookies()
            csrf=session()
            assert call('device-status')==p
            connected=call('connect')
            assert connected['linked']==p['linked'] and connected['peer']
            stun,udp,tcp=connected['iceServers']
            assert stun=={'urls':'stun:voice.example:3478'}
            assert 'test-only' not in json.dumps(connected)
            for proto,item in [('udp',udp),('tcp',tcp)]:
                assert item['urls']=='turn:voice.example:3478?transport='+proto
                expiry,peer=item['username'].split(':')
                assert peer==connected['peer'] and 3590<=int(expiry)-time.time()<=3601
                assert base64.b64decode(item['credential'])==hmac.digest(b'test-only',item['username'].encode(),'sha1')
            (root/'fixture_login.php').write_text(
                "<?php require __DIR__.'/bootstrap.php'; $_SESSION['authenticated']=true; "
                "$_SESSION['username']='fixture'; echo json_encode(['csrf'=>$_SESSION['csrf']]);")
            admin=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
            auth=json.load(admin.open('http://'+addr+'/fixture_login.php'))
            def admin_post(path, **body):
                req=urllib.request.Request('http://'+addr+'/'+path,
                    json.dumps(dict(**body,csrf=auth['csrf'])).encode(),{'Content-Type':'application/json'})
                return json.load(admin.open(req))
            devices=json.load(admin.open('http://'+addr+'/voice_manage.php'))['devices']
            monitor=admin_post('voice_monitor.php',action='start',id=devices[0]['id'])['id']
            admin_post('voice_monitor.php',action='signal',monitor=monitor,signal={'type':'offer','sdp':'fixture'})
            admin_post('voice_monitor.php',action='stop',monitor=monitor)
            storage=root/'storage'
            cache=storage/'map-players-main.json'
            snapshot=dict(schema_version=2, instance_id='main', sampled_epoch=int(time.time()),
                          refresh_seconds=30, available=True, players=[])
            cache.write_text(json.dumps(snapshot))
            assert call('poll')==dict(available=False, peers=[], signals=[])
            def position(x,dimension=0):
                return dict(x=x,y=32,z=0,dimension=dimension)
            snapshot['players']=[dict(name='Test Player',position=position(0)),
                                 dict(name='Player Two',position=position(39))]
            cache.write_text(json.dumps(snapshot))
            file=storage/'voice-state.json'
            rows=json.load(admin.open('http://'+addr+'/voice_manage.php'))['devices']
            assert len(rows)==2 and rows[0]['present'] and rows[0]['online'] and rows[0]['started']
            assert rows[1]['name']=='Player Two' and rows[1]['present'] and not rows[1]['online'] and rows[1]['id'] is None
            assert rows[1]['platform'] is None
            client.addheaders=[('User-Agent','Mozilla/5.0 (Windows NT 10.0; Win64; x64)')]
            call('poll')
            assert json.load(admin.open('http://'+addr+'/voice_manage.php'))['devices'][0]['platform']=='desktop'
            client.addheaders=[('User-Agent','Dalvik/2.1.0 (Linux; U; Android 13)')]
            call('poll')
            assert json.load(admin.open('http://'+addr+'/voice_manage.php'))['devices'][0]['platform']=='mobile'
            client.addheaders=[('User-Agent','Python-urllib')]
            call('poll')
            assert json.load(admin.open('http://'+addr+'/voice_manage.php'))['devices'][0]['platform']=='mobile'
            state=json.loads(file.read_text())
            state['peers']['neighbor']=dict(instance='main',name='Player Two',seen=int(time.time()))
            file.write_text(json.dumps(state))
            assert call('poll')['peers'][0]['distance']==39
            call('poll',quality=dict(rttMs=8,bufferMs=21,relay=False,other='ignored'))
            assert json.loads(file.read_text())['peers'][connected['peer']]['quality']==dict(rttMs=8,bufferMs=21,relay=False)
            call('poll',quality=dict(rttMs=-8,bufferMs=100000,relay='false'))
            assert 'quality' not in json.loads(file.read_text())['peers'][connected['peer']]
            assert call('signal',target='neighbor',signal={'type':'ice'})['ok']
            assert call('signal',target='neighbor',signal={'type':'ice','candidate':{'candidate':'candidate:1 typ relay'}})['ok']
            assert json.loads(file.read_text())['peers'][connected['peer']]['lastSignal']['relay']
            for pos in [position(41),position(1,1)]:
                snapshot['players'][1]['position']=pos
                cache.write_text(json.dumps(snapshot))
                assert call('poll')['peers']==[]
                call('signal',400,target='neighbor',signal={'type':'ice'})
            assert call('poll',rangeAware=True)['range']==40
            configured=admin_post('voice_manage.php',action='set_range',instance='main',range=100)
            assert {w['id']:w['range'] for w in configured['worlds']}=={'main':100,'second':40}
            for invalid in (9,201,40.5,"80"):
                try:
                    admin_post('voice_manage.php',action='set_range',instance='main',range=invalid)
                    raise AssertionError('Invalid range accepted')
                except HTTPError as error:
                    assert error.code==400
            snapshot['players'][1]['position']=position(80)
            cache.write_text(json.dumps(snapshot))
            data=call('poll',rangeAware=True)
            assert data['range']==100 and data['peers'][0]['distance']==80
            assert call('poll')['peers'][0]['distance']==32
            snapshot['players'][1]['position']=position(101)
            cache.write_text(json.dumps(snapshot))
            assert call('poll',rangeAware=True)['peers']==[]
            call('signal',400,target='neighbor',signal={'type':'ice'})
            admin_post('voice_manage.php',action='set_range',instance='main',range=0)
            snapshot['players'][1]['position']=position(10000)
            cache.write_text(json.dumps(snapshot))
            unlimited=call('poll',rangeAware=True,unlimitedAware=True)
            assert unlimited['range']==0 and unlimited['peers'][0]['distance']==10000
            legacy=call('poll',rangeAware=True)
            assert legacy['range']==200 and legacy['peers'][0]['distance']==0
            snapshot['players'][1]['position']=position(1,1)
            cache.write_text(json.dumps(snapshot))
            assert call('poll',rangeAware=True,unlimitedAware=True)['peers']==[]
            admin_post('voice_manage.php',action='set_range',instance='main',range=40)
            with (root/'.env').open('a') as f:
                f.write('VOICE_TURN_URL=turn:voice.example:3479?transport=tcp\n')
            assert call('poll',409)['expired']
            assert call('forget')['ok']
            assert connected['peer'] not in json.loads(file.read_text())['peers']
            assert call('device-status')['name'] is None
            call('connect',403)
            assert call('redeem',code='0123456789')['peer']
            assert call('leave')['ok']
            # Move the linked player between worlds without issuing a new code.
            snapshot['players']=[]
            snapshot['sampled_epoch']=int(time.time())
            cache.write_text(json.dumps(snapshot))
            other=dict(snapshot,instance_id='second',
                       players=[dict(name='Test Player',position=position(10))])
            (storage/'map-players-second.json').write_text(json.dumps(other))
            first=call('connect')
            assert first['world']=='second'
            other['players']=[]
            (storage/'map-players-second.json').write_text(json.dumps(other))
            snapshot['players']=[dict(name='Test Player',position=position(20))]
            cache.write_text(json.dumps(snapshot))
            assert call('poll',409)['expired']
            assert call('connect')['world']=='main'
            assert call('device-status')['name']=='Test Player'
            print('PASS bind, validation, CSRF, persistence, connect, forget, web compatibility')
        finally:
            server.terminate()
            server.wait()
            stub.shutdown()
            second.shutdown()

if __name__=='__main__':
    test()
