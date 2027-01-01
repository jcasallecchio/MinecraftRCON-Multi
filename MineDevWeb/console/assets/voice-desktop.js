(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const csrf = document.querySelector('meta[name="csrf-token"]').content;
  const connections = new Map();
  let voiceRange = 40;
  let capture, stream, captureSource, self, iceServers = [], timer, running = false, muted = true, deaf = false, available = false;
  let audioContext, analyser, forced = false, gain = 2.5, pressed = false, peak = 0, pttEnabled = false;
  const desktop = window.chrome?.webview;
  const canvas = el('wave'), ctx = canvas.getContext('2d');
  function sampleMic() {
    let samples = new Uint8Array(256).fill(128);
    if (analyser) { samples = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(samples); }
    peak = Math.sqrt(samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length);
    return samples;
  }
  function draw() {
    const samples=sampleMic();
    ctx.clearRect(0,0,canvas.width,canvas.height); ctx.strokeStyle = '#a7e476'; ctx.beginPath();
    samples.forEach((v,i) => { const x=i*canvas.width/(samples.length-1), y=v*canvas.height/256; if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y); });
    ctx.stroke(); requestAnimationFrame(draw);
  }
  draw();
  async function devices() {
    const list = await navigator.mediaDevices.enumerateDevices();
    for (const [id, kind] of [['mic','audioinput'],['speaker','audiooutput']]) {
      const select=el(id), old=select.value;
      select.replaceChildren(new Option('Padrão do Windows',''), ...list.filter(d=>d.kind===kind && d.deviceId && d.deviceId!=='default').map((d,i)=>new Option(d.label || 'Dispositivo '+(i+1),d.deviceId)));
      select.value=old;
    }
  }
  navigator.mediaDevices?.addEventListener('devicechange',()=>devices().catch(()=>{}));
  devices().catch(()=>{});
  async function setOutput(audio) {
    if (audio.setSinkId) {
      try { await audio.setSinkId(el('speaker').value); }
      catch (error) { await audio.setSinkId('').catch(()=>{}); status('Saída selecionada indisponível. Usando a saída padrão.'); }
    }
  }
  el('speaker').onchange=()=> { connections.forEach(e=>{if(e.audio)setOutput(e.audio);}); };
  el('testSound').onclick=async()=>{
    const button=el('testSound');
    if(button.disabled)return;
    button.disabled=true;button.classList.add('testing');
    const test = new AudioContext();
    const audio = new Audio();
    const dest=test.createMediaStreamDestination();
    const osc=test.createOscillator(), volume=test.createGain();
    volume.gain.value=.13; osc.frequency.value=660;
    osc.connect(volume).connect(dest); audio.srcObject=dest.stream;
    try { await test.resume(); await setOutput(audio); await audio.play(); osc.start(); osc.stop(test.currentTime+.45); }
    catch(e){status('Falha no teste de saída: '+e.message);}
    setTimeout(()=>{audio.pause(); audio.srcObject=null;test.close();button.disabled=false;button.classList.remove('testing');},850);
  };
  el('gain').oninput=()=>{gain=Number(el('gain').value); el('gainValue').textContent=gain.toFixed(1).replace('.',',')+'×'; connections.forEach(e=>volume(e,e.distance));};
  el('ptt').onclick=()=>{
    pttEnabled=!pttEnabled; pressed=false;
    const button=el('ptt');
    button.dataset.state=pttEnabled?'on':'off';
    button.setAttribute('aria-pressed',String(pttEnabled));
    button.title=pttEnabled?'Push-to-talk ativo. Segure F8 para falar.':'Ativar Push-to-talk';
    desktop?.postMessage(pttEnabled?'ptt-on':'ptt-off');
    setMuted(muted);
  };
  el('debugToggle').onclick=()=>{
    const debug=el('debugToggle'), transport=el('audioTransport');
    transport.hidden=!transport.hidden;
    debug.setAttribute('aria-pressed',String(!transport.hidden));
    const label=transport.hidden?'Mostrar diagnóstico de áudio':'Ocultar diagnóstico de áudio';
    debug.title=label; debug.setAttribute('aria-label',label);
  };
  desktop?.addEventListener('message',event=>{if(typeof event.data==='string'&&event.data.startsWith('update-status:')){const message=event.data.slice(14);showUpdateNotice(message,/^(Verificando|Baixando|Atualização verificada)/.test(message));return;}if(event.data==='mute'&&running)setMuted(!muted);if(event.data==='ptt-down'||event.data==='ptt-up'){pressed=event.data==='ptt-down';setMuted(muted);}});
  let noticeTimer, noticeClearTimer, updateChecking=false, pendingRevision=null;
  function showUpdateNotice(message, persistent=false){
    const notice=el('updateNotice');
    clearTimeout(noticeTimer);clearTimeout(noticeClearTimer);
    notice.textContent=message;
    notice.classList.add('is-visible');
    if(!persistent){
      noticeTimer=setTimeout(()=>{
        notice.classList.remove('is-visible');
        noticeClearTimer=setTimeout(()=>{notice.textContent='';},350);
      },4000);
    }
  }
  async function readUpdateManifest(){
    const res=await fetch('minechat-windows/version.json?t='+Date.now(),{cache:'no-store'});
    if(!res.ok)throw new Error('Manifesto indisponível');
    const manifest=await res.json();
    if(!/^\d+\.\d+\.\d+$/.test(manifest.version))throw new Error('Manifesto inválido');
    return manifest;
  }
  async function requestUpdate(){
    if(updateChecking)return;
    updateChecking=true;
    showUpdateNotice('Verificando atualizações…',true);
    try{
      const manifest=await readUpdateManifest();
      if(older(currentVersion,manifest.version)){
        desktop?.postMessage('updates');
      }else if(Number(manifest.interfaceRevision||0)>interfaceRevision){
        showUpdateNotice('Atualizando interface…',true);
        if(running)await leave();
        sessionStorage.setItem('minechat-interface-updated',String(manifest.interfaceRevision));
        location.reload();
      }else{
        showUpdateNotice('MineChat está atualizado.');
        el('updates').dataset.available='false';
      }
    }catch(_){showUpdateNotice('Não foi possível verificar atualizações.');}
    finally{updateChecking=false;}
  }
  el('updates').onclick=requestUpdate;

  const status = text => { el('voiceStatus').textContent = text; };
  async function request(action, data = {}) {
    const response = await fetch('voice_api.php', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, csrf, ...data})
    });
    const result = await response.json();
    if (!response.ok || result.error) { const error = new Error(result.error || 'Falha na conexão.'); error.expired = result.expired; throw error; }
    return result;
  }
  function closePeer(id) {
    const entry = connections.get(id);
    if (!entry) return;
    connections.delete(id);
    entry.pc.onicecandidate = null;
    entry.pc.onconnectionstatechange = null;
    entry.pc.close();
    if (entry.audio) { entry.audio.pause(); entry.audio.srcObject=null; entry.audio.remove(); }
  }
  function closeAll() { [...connections.keys()].forEach(closePeer); }
  function setMuted(value) {
    muted = value;
    if (stream) stream.getAudioTracks().forEach(track => { track.enabled = !muted && available && !forced && (!pttEnabled || pressed); });
    const button = el('voiceMute');
    const transmitting = !!stream?.getAudioTracks()[0]?.enabled;
    button.disabled = forced;
    button.dataset.state = forced || muted ? 'off' : transmitting ? 'on' : 'waiting';
    button.setAttribute('aria-pressed', String(!muted && !forced));
    button.textContent = forced ? 'Microfone bloqueado' : muted ? 'Ativar microfone' : 'Silenciar microfone';
    button.title = forced ? 'Silenciado pela administração' : muted ? 'Microfone silenciado' : !available ? 'Aguardando posição no Minecraft' : pttEnabled && !pressed ? 'Pressione F8 para falar' : 'Microfone ativo';
  }
  function volume(entry, distance) {
    const level = deaf ? 0 : gain * (voiceRange===0 ? 1 : Math.max(0, 1 - distance / voiceRange));
    if (entry.audio) entry.audio.volume = Math.min(1, level);
  }
  async function signal(id, value) { await request('signal', {target: id, signal: value}); }
  function makePeer(id, distance) {
    if (connections.has(id)) return connections.get(id);
    const pc = new RTCPeerConnection({iceServers});
    const entry = {pc, pending: [], distance, audio: null, rxEnergy:0, rxDuration:0};
    connections.set(id, entry);
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pc.onicecandidate = event => {
      if (event.candidate) signal(id, {type: 'ice', candidate: event.candidate.toJSON()}).catch(() => {});
    };
    pc.ontrack = async event => {
      entry.remote = event.streams[0] || new MediaStream([event.track]);
      const audio = document.createElement('audio');
      entry.audio = audio;
      audio.autoplay = true;
      audio.srcObject = entry.remote;
      volume(entry, entry.distance);
      el('voiceAudio').append(audio);
      try {
        await setOutput(audio);
        await audio.play();

        volume(entry, entry.distance);
      } catch (error) { status('Falha na reprodução: '+error.message); }
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) closePeer(id);
    };
    return entry;
  }
  async function receive(id, message, distance) {
    let entry = makePeer(id, distance);
    if (message.type === 'offer' && entry.pc.remoteDescription) {
      closePeer(id);
      entry = makePeer(id, distance);
    }
    const pc = entry.pc;
    if (message.type === 'ice') {
      if (pc.remoteDescription) await pc.addIceCandidate(message.candidate);
      else entry.pending.push(message.candidate);
      return;
    }
    if (!['offer', 'answer'].includes(message.type) || typeof message.sdp !== 'string') return;
    await pc.setRemoteDescription({type: message.type, sdp: message.sdp});
    for (const candidate of entry.pending.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
    if (message.type === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer());
      await signal(id, {type: 'answer', sdp: pc.localDescription.sdp});
    }
  }
  async function measureTransport() {
    let rxPackets=0, txPackets=0, rxLevel=0, txLevel=0, connected=0;
    for(const entry of connections.values()){
      if(entry.pc.connectionState==='connected')connected++;
      try {
        const report=await entry.pc.getStats();
        report.forEach(stat=>{
          if(stat.type==='inbound-rtp' && (stat.kind==='audio'||stat.mediaType==='audio')){
            rxPackets+=stat.packetsReceived||0;
            const energy=stat.totalAudioEnergy, duration=stat.totalSamplesDuration;
            if(Number.isFinite(energy)&&Number.isFinite(duration)&&duration>entry.rxDuration){
              rxLevel=Math.max(rxLevel,Math.sqrt(Math.max(0,energy-entry.rxEnergy)/(duration-entry.rxDuration)));
            }
            if(Number.isFinite(energy)&&Number.isFinite(duration)){entry.rxEnergy=energy;entry.rxDuration=duration;}
            rxLevel=Math.max(rxLevel,stat.audioLevel||0);
          }
          if(stat.type==='outbound-rtp' && (stat.kind==='audio'||stat.mediaType==='audio'))txPackets+=stat.packetsSent||0;
          if(stat.type==='media-source' && stat.kind==='audio')txLevel=Math.max(txLevel,stat.audioLevel||0);
        });
      }catch(_){}
    }
    const result={rxPackets,txPackets,rxLevel:Math.min(1000,Math.round(rxLevel*1000)),txLevel:Math.min(1000,Math.round((stream?.getAudioTracks()[0]?.enabled ? Math.max(txLevel,peak) : 0)*1000)),connected};
    el('audioTransport').textContent='Envio '+txPackets+' · Recepção '+rxPackets+' · Nível recebido '+Math.round(result.rxLevel/10)+'%';
    return result;
  }
  async function poll() {
    if (!running) return;
    try {
      sampleMic();
      const quality=await measureTransport();
      if(!running)return;
      const data = await request('poll', {speaking: peak > 0.025 && !!stream?.getAudioTracks()[0]?.enabled,quality,rangeAware:true,unlimitedAware:true});
      if (!running) return;
      available = data.available;
      if (Number.isInteger(data.range) && (data.range===0 || (data.range >= 10 && data.range <= 200))) voiceRange = data.range; forced = !!data.muted;
      if (!available) {
        setMuted(muted); closeAll();
        status('');
      } else {
        setMuted(muted);
        const nearby = new Map(data.peers.map(p => [p.id, p]));
        for (const id of connections.keys()) if (!nearby.has(id)) closePeer(id);
        for (const item of data.signals) {
          const p = nearby.get(item.from);
          if (p) {
            try { await receive(item.from, item.signal, p.distance); }
            catch (_) { closePeer(item.from); }
          }
        }
        for (const p of nearby.values()) {
          if (!connections.has(p.id) && self < p.id) {
            try {
              const entry = makePeer(p.id, p.distance);
              await entry.pc.setLocalDescription(await entry.pc.createOffer());
              await signal(p.id, {type: 'offer', sdp: entry.pc.localDescription.sdp});
            } catch (_) { closePeer(p.id); }
          }
          const entry = connections.get(p.id);
          if (entry) { entry.distance = p.distance; volume(entry, p.distance); }
        }
        status('');
      }
    } catch (error) {
      available = false; setMuted(muted); closeAll();
      status(error.message);
      if (error.expired && running) {
        try { const next=await request('connect'); self=next.peer; iceServers=next.iceServers; el('voiceIdentity').textContent=next.name+' · '+next.world; }
        catch (_) { await leave(false); return; }
      } else if (/expirada|convite|Sessão inválida/.test(error.message)) { await leave(false); return; }
    }
    if (running) timer = setTimeout(poll, 1000);
  }
  async function leave(notify = true) {
    running = false; available = false; clearTimeout(timer); closeAll();
    if (stream) stream.getTracks().forEach(track => track.stop());
    if (capture) capture.getTracks().forEach(track => track.stop());
    if(captureSource) captureSource.disconnect();
    capture = null; captureSource = null; stream = null; self = null; analyser = null; peak=0; el('mic').disabled=false;
    el('audioTransport').textContent='Envio 0 · Recepção 0 · Nível recebido 0%';
    if (audioContext) { await audioContext.close().catch(() => {}); audioContext = null; }
    if (notify) await request('leave').catch(() => {});
    el('voiceControls').hidden = true; el('voiceJoin').hidden = false;
    el('voiceCode').value = '';
    await showDevice();
    if (notify) status('Desconectado.');
  }
  let remembered = false;
  async function showDevice() {
    try {
      const device = await request('device-status');
      remembered = !!device.name;
      el('voiceRemembered').hidden = !remembered;
      el('voiceJoin').classList.toggle('linked',remembered);
      el('voiceRemembered').textContent = remembered ? device.name + ' · ' + device.world : ''; document.querySelector('.hint').hidden=remembered;
      el('voiceForget').hidden = !remembered;
      el('voiceCode').hidden = remembered;
      el('voiceCode').disabled = remembered;
      document.querySelector('label[for="voiceCode"]').hidden = remembered;
      el('voiceJoin').hidden = false;
    } catch (error) { status(error.message); }
  }
  el('voiceForget').onclick = async () => {
    try { await request('forget'); await showDevice(); status('Dispositivo esquecido.'); }
    catch (error) { status(error.message); }
  };
  let versionAllowed = false;
  const currentVersion = new URLSearchParams(location.search).get('version') || '1.0.0';
  const interfaceRevision = Number(document.querySelector('meta[name="interface-revision"]').content);
  function versionParts(v) { return v.split('.').map(Number); }
  function older(a,b) { const x=versionParts(a),y=versionParts(b); for(let i=0;i<Math.max(x.length,y.length);i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)<(y[i]||0);} return false; }
  async function verifyVersion() {
    try {
      const manifest=await readUpdateManifest();
      versionAllowed=!older(currentVersion,manifest.version);
      const newerInterface=Number(manifest.interfaceRevision||0)>interfaceRevision;
      el('updates').dataset.available=String(!versionAllowed||newerInterface);
      if(versionAllowed&&newerInterface&&pendingRevision!==manifest.interfaceRevision&&!updateChecking){
        pendingRevision=manifest.interfaceRevision;
        showUpdateNotice('Nova interface disponível.');
      }
      el('updateMessage').textContent='Versão desatualizada. Instale o MineChat '+manifest.version+' para continuar.';
    } catch (_) {
      versionAllowed=false; el('updateMessage').textContent='Não foi possível verificar a versão. Tente novamente.';
    }
    if(!versionAllowed && running)await leave();
    el('workspace').hidden=!versionAllowed; el('updateGate').hidden=versionAllowed;
  }
  el('updateNow').onclick=requestUpdate;
  if(sessionStorage.getItem('minechat-interface-updated')===String(interfaceRevision)){
    sessionStorage.removeItem('minechat-interface-updated');
    showUpdateNotice('Interface atualizada.');
  }
  verifyVersion(); setInterval(verifyVersion,30000);
  showDevice();
  el('voiceJoin').addEventListener('submit', async event => {
    event.preventDefault();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      status('Microfone indisponível. Abra esta página em HTTPS em um navegador compatível.'); return;
    }
    if (!versionAllowed) return;
    const button = event.currentTarget.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      audioContext = new AudioContext(); await audioContext.resume();
      capture = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl:true, ...(el('mic').value ? {deviceId:{exact:el('mic').value}}:{})}, video: false});
      // Meter the original capture locally. Only the cloned sending track is muted by proximity/PTT.
      stream = new MediaStream(capture.getAudioTracks().map(track => track.clone()));
      stream.getAudioTracks().forEach(track => { track.enabled = false; });
      if(!versionAllowed)throw new Error('Atualização obrigatória.');
      const data = remembered ? await request('connect') : await request('redeem', {code: el('voiceCode').value.trim()});
      self = data.peer; iceServers = data.iceServers;
      if (window.AudioContext) {
        await audioContext.resume().catch(() => {});

        analyser=audioContext.createAnalyser(); analyser.fftSize=256;
        captureSource=audioContext.createMediaStreamSource(capture); captureSource.connect(analyser);
        await devices(); el('mic').disabled=true;
      }
      muted = true; deaf = false; available = false; running = true;
      el('voiceIdentity').textContent = data.name+' · '+data.world;
      el('voiceJoin').hidden = true; el('voiceForget').hidden = true;
      el('voiceControls').hidden = false;
      updateAudioButton(); setMuted(true);
      setMuted(false); await poll();
    } catch (error) {
      await leave(false);
      status(error.name === 'NotAllowedError' ? 'Permissão de microfone negada.' : error.message);
    } finally { button.disabled = false; }
  });
  el('voiceMute').onclick = () => {

    setMuted(!muted);

  };
  function updateAudioButton() {
    const button = el('voiceDeafen');
    button.textContent = deaf ? 'Ativar áudio' : 'Desativar áudio';
    button.dataset.state = deaf ? 'off' : 'on';
    button.setAttribute('aria-pressed', String(!deaf));
    button.title = deaf ? 'Áudio silenciado' : 'Áudio ativo';
  }
  el('voiceDeafen').onclick = () => {
    deaf = !deaf;
    connections.forEach(entry => volume(entry, entry.distance));
    updateAudioButton();
  };
  el('voiceLeave').onclick = () => leave();
  window.addEventListener('pagehide', () => {
    if (!running) return;
    fetch('voice_api.php', {method:'POST', keepalive:true, credentials:'same-origin',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'leave', csrf})}).catch(() => {});
    running = false; closeAll(); if (stream) stream.getTracks().forEach(t => t.stop());
    if (capture) capture.getTracks().forEach(t => t.stop());
  });
})();
