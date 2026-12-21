(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const csrf = document.querySelector('meta[name="csrf-token"]').content;
  const connections = new Map();
  let stream, self, iceServers = [], timer, running = false, muted = true, deaf = false, available = false, linked = null;
  let audioContext;
  const status = text => { el('voiceStatus').textContent = text; };
  async function request(action, data = {}) {
    const response = await fetch('voice_api.php', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, csrf, ...data})
    });
    const result = await response.json();
    if (!response.ok || result.error) throw new Error(result.error || 'Falha na conexão.');
    return result;
  }
  function closePeer(id) {
    const entry = connections.get(id);
    if (!entry) return;
    connections.delete(id);
    entry.pc.onicecandidate = null;
    entry.pc.onconnectionstatechange = null;
    entry.pc.close();
    if (entry.source) entry.source.disconnect();
    if (entry.gain) entry.gain.disconnect();
    if (entry.audio) entry.audio.remove();
  }
  function closeAll() { [...connections.keys()].forEach(closePeer); }
  function setMuted(value) {
    muted = value;
    if (stream) stream.getAudioTracks().forEach(track => { track.enabled = !muted && available; });
    el('voiceMute').textContent = muted ? 'Ativar microfone' : 'Mutar microfone';
  }
  function volume(entry, distance) {
    const level = deaf ? 0 : Math.max(0, 1 - distance / 40);
    if (entry.gain) entry.gain.gain.value = level;
    if (entry.audio) entry.audio.volume = level;
  }
  async function signal(id, value) { await request('signal', {target: id, signal: value}); }
  function makePeer(id, distance) {
    if (connections.has(id)) return connections.get(id);
    const pc = new RTCPeerConnection({iceServers});
    const entry = {pc, pending: [], distance, audio: null, source: null, gain: null};
    connections.set(id, entry);
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
    pc.onicecandidate = event => {
      if (event.candidate) signal(id, {type: 'ice', candidate: event.candidate.toJSON()}).catch(() => {});
    };
    pc.ontrack = event => {
      const remote = event.streams[0] || new MediaStream([event.track]);
      if (audioContext) {
        entry.source = audioContext.createMediaStreamSource(remote);
        entry.gain = audioContext.createGain();
        entry.source.connect(entry.gain).connect(audioContext.destination);
      } else {
        entry.audio = document.createElement('audio');
        entry.audio.autoplay = true;
        entry.audio.srcObject = remote;
        el('voiceAudio').append(entry.audio);
        entry.audio.play().catch(() => status('Toque na página para permitir a reprodução.'));
      }
      volume(entry, entry.distance);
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
  async function poll() {
    if (!running) return;
    try {
      const data = await request('poll');
      if (!running) return;
      available = data.available;
      if (!available) {
        setMuted(true); closeAll();
        status('Aguardando posição atual no Minecraft. Microfone mutado.');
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
        el('voicePeers').replaceChildren(...data.peers.map(p => {
          const item = document.createElement('li');
          item.textContent = p.name + ' · ' + p.distance + ' blocos';
          return item;
        }));
        status('Conectado · ' + (muted ? 'microfone mutado' : 'microfone ativo'));
      }
    } catch (error) {
      available = false; setMuted(true); closeAll();
      status(error.message);
      if (/expirada|convite|Sessão inválida/.test(error.message)) { await leave(false); return; }
    }
    if (running) timer = setTimeout(poll, 2500);
  }
  async function leave(notify = true) {
    running = false; available = false; clearTimeout(timer); closeAll();
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null; self = null;
    if (audioContext) { await audioContext.close().catch(() => {}); audioContext = null; }
    if (notify) await request('leave').catch(() => {});
    el('voiceControls').hidden = true; el('voiceJoin').hidden = false;
    el('voiceCode').value = ''; el('voiceJoin').hidden = true; el('voiceChallenge').hidden = false; setMuted(true);
    if (notify) status('Desconectado.');
  }
  el('voiceChallenge').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button');
    button.disabled = true;
    try {
      await request('challenge', {instance: el('voiceInstance').value, name: el('voiceName').value.trim()});
      el('voiceChallenge').hidden = true; el('voiceJoin').hidden = false;
      el('voiceCode').focus();
      status('Confira a mensagem privada no Minecraft. O código expira em 5 minutos.');
    } catch (error) { status(error.message); }
    finally { button.disabled = false; }
  });
  el('voiceRetry').onclick = () => {
    linked = null;
    el('voiceCode').hidden = false; el('voiceCode').disabled = false;
    document.querySelector('label[for="voiceCode"]').hidden = false;
    el('voiceCode').value = ''; el('voiceJoin').hidden = true; el('voiceChallenge').hidden = false;
    status('Solicite um novo código após 60 segundos.');
  };
  const linkToken = new URLSearchParams(location.hash.slice(1)).get('join');
  if (linkToken) {
    history.replaceState(null, '', location.pathname + location.search);
    request('redeem-link', {token: linkToken}).then(data => {
      linked = data;
      el('voiceChallenge').hidden = true; el('voiceJoin').hidden = false;
      el('voiceCode').hidden = true; el('voiceCode').disabled = true;
      document.querySelector('label[for="voiceCode"]').hidden = true;
      status('Identidade confirmada. Toque em conectar para autorizar o microfone.');
    }).catch(error => status(error.message));
  }
  el('voiceJoin').addEventListener('submit', async event => {
    event.preventDefault();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      status('Microfone indisponível. Abra esta página em HTTPS em um navegador compatível.'); return;
    }
    const button = event.currentTarget.querySelector('button');
    button.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}, video: false});
      stream.getAudioTracks().forEach(track => { track.enabled = false; });
      const data = linked || await request('join', {code: el('voiceCode').value.trim()});
      linked = null;
      el('voiceCode').hidden = false; el('voiceCode').disabled = false;
      document.querySelector('label[for="voiceCode"]').hidden = false;
      self = data.peer; iceServers = data.iceServers;
      if (window.AudioContext) {
        audioContext = new AudioContext();
        await audioContext.resume().catch(() => {});
      }
      muted = true; deaf = false; available = false; running = true;
      el('voiceIdentity').textContent = data.name;
      el('voiceJoin').hidden = true; el('voiceControls').hidden = false;
      el('voiceDeafen').textContent = 'Desativar áudio'; setMuted(true);
      await poll();
    } catch (error) {
      await leave(false);
      status(error.name === 'NotAllowedError' ? 'Permissão de microfone negada.' : error.message);
    } finally { button.disabled = false; }
  });
  el('voiceMute').onclick = () => {
    if (!available) { status('Posição indisponível. Aguarde antes de ativar o microfone.'); return; }
    setMuted(!muted);
    status(muted ? 'Microfone mutado.' : 'Microfone ativo.');
  };
  el('voiceDeafen').onclick = () => {
    deaf = !deaf;
    connections.forEach(entry => volume(entry, entry.distance));
    el('voiceDeafen').textContent = deaf ? 'Ativar áudio' : 'Desativar áudio';
  };
  el('voiceLeave').onclick = () => leave();
  window.addEventListener('pagehide', () => {
    if (!running) return;
    fetch('voice_api.php', {method:'POST', keepalive:true, credentials:'same-origin',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'leave', csrf})}).catch(() => {});
    running = false; closeAll(); if (stream) stream.getTracks().forEach(t => t.stop());
  });
})();
