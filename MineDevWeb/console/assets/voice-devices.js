(() => {
  const root=document.getElementById('voiceDevices');
  if(!root)return;
  const status=document.getElementById('voiceAdminStatus');
  let busy=false, monitor=null, selected=null, generation=0, timer=null;
  const date=n=>n?new Date(n*1000).toLocaleString('pt-BR'):'—';
  const duration=n=>{
    if(!n)return '—';
    const m=Math.max(0,Math.floor(Date.now()/60000-n/60));
    return m>=60?Math.floor(m/60)+'h '+m%60+'min':m+'min';
  };
  async function post(url,body){
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...body,csrf:document.querySelector('meta[name="csrf-token"]').content})});
    const data=await r.json();
    if(!r.ok)throw new Error(data.error||'Falha na operação.');
    return data;
  }
  function element(tag,text,cls){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function button(label,action,disabled=false){
    const b=element('button',label);
    b.type='button';b.disabled=disabled;b.onclick=()=>Promise.resolve(action()).catch(e=>status.textContent=e.message);
    return b;
  }
  async function stop(){
    generation++;
    clearTimeout(timer);
    const old=monitor;monitor=null;selected=null;
    if(old){
      old.pc.close();old.audio.pause();old.audio.srcObject=null;old.audio.remove();
      await post('voice_monitor.php',{action:'stop',monitor:old.id}).catch(()=>{});
    }
    await refresh();
  }
  async function listen(device){
    if(selected===device){await stop();return;}
    await stop();
    const g=++generation;
    const session=await post('voice_monitor.php',{action:'start',id:device});
    if(g!==generation)return;
    const pc=new RTCPeerConnection({iceServers:session.iceServers});
    const audio=element('audio');audio.autoplay=true;audio.controls=true;
      root.insertAdjacentElement('afterend',audio);
    monitor={pc,audio,id:session.id};selected=device;
    const queued=[];
    let offered=false;
    async function send(signal){await post('voice_monitor.php',{action:'signal',monitor:session.id,signal});}
    pc.ontrack=e=>{audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>{});};
    pc.onicecandidate=e=>{
      if(!e.candidate)return;
      const signal={type:'ice',candidate:e.candidate.toJSON()};
      if(!offered)queued.push(signal);else send(signal).catch(err=>status.textContent=err.message);
    };
    pc.addTransceiver('audio',{direction:'recvonly'});
    try{
      await pc.setLocalDescription(await pc.createOffer());
      await send({type:'offer',sdp:pc.localDescription.sdp});
      offered=true;
      for(const s of queued)await send(s);
      const pending=[];
      async function poll(){
        if(g!==generation)return;
        try{
          const data=await post('voice_monitor.php',{action:'poll',monitor:session.id});
          for(const s of data.signals){
            if(s.type==='answer'){
              await pc.setRemoteDescription({type:'answer',sdp:s.sdp});
              for(const c of pending)await pc.addIceCandidate(c);
              pending.length=0;
            }else if(s.type==='ice'){
              if(pc.remoteDescription)await pc.addIceCandidate(s.candidate);
              else pending.push(s.candidate);
            }
          }
          timer=setTimeout(poll,1500);
        }catch(e){await stop();status.textContent=e.message;}
      }
      poll();await refresh();
    }catch(e){await stop();throw e;}
  }
  async function refresh(){
    if(busy)return;
    busy=true;
    try{
      const r=await fetch('voice_manage.php',{cache:'no-store'});
      if(!r.ok)throw new Error('Falha ao consultar jogadores.');
      const {devices}=await r.json();
      const table=element('table',undefined,'voice-table');
      const head=element('tr');
      for(const t of ['Gamertag','Mundo','Áudio','Presença','Último acesso','Tempo de sessão','Vinculado','Silenciar','Escutar',''])head.append(element('th',t));
      const thead=element('thead');thead.append(head);table.append(thead);
      const body=element('tbody');
      for(const d of devices){
        const row=element('tr');
        for(const value of [d.name,d.world||d.instance,d.muted?'Mutado':d.speaking?'Falando':'Em silêncio',
          d.present?'Online':'Offline',date(d.lastAccess),d.online?duration(d.started):'—', 'Sim'])
          row.append(element('td',value));
        row.children[2].className=d.speaking&&!d.muted?'voice-speaking':'voice-quiet';
        row.children[3].className=d.present?'voice-online':'voice-offline';
        const mute=element('td');
        mute.append(button(d.muted?'Desmutar':'Mutar',async()=>{
          await post('voice_manage.php',{action:'mute',id:d.id,muted:!d.muted});await refresh();
        }));
        const listenCell=element('td');
        listenCell.append(button(selected===d.id?'Parar':'Escutar',()=>listen(d.id),!d.online&&selected!==d.id));
        const unlink=element('td');
        unlink.append(button('Desvincular',async()=>{
          if(!confirm('Desvincular '+d.name+'?'))return;
          if(selected===d.id)await stop();
          await post('voice_manage.php',{action:'unlink',id:d.id});await refresh();
        }));
        row.append(mute,listenCell,unlink);body.append(row);
      }
      table.append(body);
      const wrap=element('div',undefined,'voice-table-wrap');wrap.append(table);
      root.replaceChildren(wrap);
      status.textContent=devices.length?'':'Nenhum jogador vinculado.';
    }catch(e){status.textContent=e.message;}
    finally{busy=false;}
  }
  setInterval(()=>{
    if(document.getElementById('view-voice')?.classList.contains('active'))refresh();
    else if(monitor)stop();
  },5000);
  document.addEventListener('click',e=>{if(e.target.closest('[data-tab="voice"]'))refresh();});
  window.addEventListener('pagehide',()=>{if(monitor)monitor.pc.close();});
})();
