(() => {
  const root=document.getElementById('voiceDevices');
  if(!root)return;
  const status=document.getElementById('voiceAdminStatus');
  let busy=false, monitor=null, selected=null, generation=0, timer=null;
  const view=document.getElementById('view-voice');
  const rangeForm=document.getElementById('voiceRangeForm');
  const rangeWorld=document.getElementById('voiceRangeWorld');
  const rangeValue=document.getElementById('voiceRangeValue');
  const rangeUnlimited=document.getElementById('voiceRangeUnlimited');
  const rangeSave=document.getElementById('voiceRangeSave');
  const rangeStatus=document.getElementById('voiceRangeStatus');
  const rangeDialog=document.getElementById('voiceRangeDialog');
  const rangeOpen=document.getElementById('voiceRangeOpen');
  rangeOpen.onclick=()=>{rangeDialog.showModal();refresh(true);};
  document.getElementById('voiceRangeClose').onclick=()=>rangeDialog.close();
  rangeDialog.addEventListener('click',event=>{
    if(event.target!==rangeDialog)return;
    const box=rangeDialog.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)rangeDialog.close();
  });
  let worlds=[], rangeDirty=false, rangeSaving=false;
  function syncRange(){
    const world=worlds.find(w=>w.id===rangeWorld.value);
    if(!rangeDirty && world){
      rangeUnlimited.checked=world.range===0;
      rangeValue.value=world.range===0?40:world.range;
    }
    rangeValue.disabled=rangeUnlimited.checked;
    const range=rangeUnlimited.checked?0:Number(rangeValue.value);
    rangeSave.disabled=rangeSaving || !world || (!rangeUnlimited.checked && !rangeValue.validity.valid) || range===world.range;
  }
  function renderRanges(values){
    if(!Array.isArray(values))return;
    const selected=rangeWorld.value;
    worlds=values;
    if(JSON.stringify(Array.from(rangeWorld.options).map(o=>[o.value,o.textContent]))!==JSON.stringify(worlds.map(w=>[w.id,w.name]))){
      rangeWorld.replaceChildren(...worlds.map(w=>new Option(w.name,w.id)));
      if(worlds.some(w=>w.id===selected))rangeWorld.value=selected;
      else rangeDirty=false;
    }
    syncRange();
  }
  rangeWorld.onchange=()=>{rangeDirty=false;rangeStatus.textContent='';syncRange();};
  rangeValue.oninput=()=>{rangeDirty=true;rangeStatus.textContent='';syncRange();};
  rangeUnlimited.onchange=()=>{rangeDirty=true;rangeStatus.textContent='';syncRange();};
  rangeForm.onsubmit=async event=>{
    event.preventDefault();
    if(rangeSaving||(!rangeUnlimited.checked && !rangeValue.validity.valid))return;
    rangeSaving=true;syncRange();
    const instance=rangeWorld.value, range=rangeUnlimited.checked?0:Number(rangeValue.value);
    try{
      const result=await post('voice_manage.php',{action:'set_range',instance,range});
      rangeDirty=false;
      renderRanges(result.worlds);
      rangeStatus.textContent='Alcance salvo.';
    }catch(error){rangeStatus.textContent=error.message;}
    finally{rangeSaving=false;syncRange();}
  };
  const headings=['Gamertag','Mundo','Plataforma','Status Áudio','Presença','Último Acesso','Tempo de Sessão','Vinculado','Silenciar','Escutar','Desvincular'];
  const date=n=>{
    if(!n)return '—';
    const dt=new Date(n*1000);
    return dt.toLocaleDateString('pt-BR')+' - '+dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  };
  const duration=n=>{
    if(!n)return '—';
    const m=Math.max(0,Math.floor((Date.now()/1000-n)/60));
    return (m>=60?Math.floor(m/60)+'h':'')+(m%60)+'min';
  };
  const paths={
    mobile:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 5h4M11 19h2"/>',
    desktop:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M8 21h8"/>',
    mute:'<path fill="currentColor" stroke="none" d="M2 8h4l6-5v6l-8 7H2zM7 17l5-5v9z"/><path d="M4 21 21 4M16 10q2 3-1 6m4-9q5 6-1 12"/>',
    unmute:'<path fill="currentColor" stroke="none" d="M2 8h4l6-5v18l-6-5H2z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>',
    listen:'<path d="M21 3c-5 0-6 3-6 6l-2 4h3v3c0 2 2 2 4 2v3M9 6q6 6 0 12M6 9q3 3 0 6M3 12h.1"/>',
    stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
    unlink:'<path d="M9 14 15 8m-4-1 3-3a4.25 4.25 0 0 1 6 6l-2 2M13 16l-3 3a4.25 4.25 0 0 1-6-6l3-3"/><circle cx="18.5" cy="18.5" r="5" fill="currentColor" stroke="none"/><path stroke="#0c100d" stroke-width="1.6" d="m17 17 3 3m0-3-3 3"/>',
    yes:'<path stroke-width="3.6" d="m5 13 5 5 10-13"/>',
    no:'<path stroke-width="3.6" d="M6 6l12 12M6 18 18 6"/>'
  };
  function icon(name){
    const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
      'stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))el.setAttribute(k,v);
    el.innerHTML=paths[name];
    return el;
  }
  function indicator(label,cls){
    const el=element('span',undefined,cls);
    el.role='img';el.title=label;el.setAttribute('aria-label',label);
    return el;
  }
  function waveform(d){
    const active=d.online && d.speaking && !d.muted;
    const label=d.muted?'Silenciado':!d.online?'Voz desconectada':active?'Falando':'Em silêncio';
    const el=indicator(label,'voice-wave'+(active?' is-talking':'')+(d.muted?' is-muted':''));
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 86 24');svg.setAttribute('aria-hidden','true');
    const heights=[1,2,3,5,8,12,9,6,3,7,12,14,8,4,2,4,8,5,7,12,16,10,6,3,3,6,9,14,18,10,6,3,2,4,7,4,2,1,4,3,2,1];
    heights.forEach((h,i)=>{
      const bar=document.createElementNS(svg.namespaceURI,'rect');
      bar.setAttribute('x',i*2+1);bar.setAttribute('y',12-h/2);
      bar.setAttribute('width',1.6);bar.setAttribute('height',h);bar.setAttribute('rx',0.8);
      svg.append(bar);
    });
    el.append(svg);
    return el;
  }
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
  function button(kind,label,action,disabled=false){
    const b=element('button',undefined,'voice-action action-'+kind);
    b.type='button';b.disabled=disabled;b.title=label;b.setAttribute('aria-label',label);
    b.append(icon(kind));
    b.onclick=async()=>{
      b.disabled=true;
      try{await action();}catch(e){status.textContent=e.message;}
      finally{b.disabled=disabled;}
    };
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
    if(g!==generation||!view.classList.contains('active')){
      await post('voice_monitor.php',{action:'stop',monitor:session.id}).catch(()=>{});return;
    }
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
        }catch(e){if(g!==generation)return;await stop();status.textContent=e.message;}
      }
      poll();await refresh(true);
    }catch(e){await stop();throw e;}
  }
  function render(devices){
    const table=element('table',undefined,'voice-table');
    table.setAttribute('aria-label','Voz dos jogadores');
    const head=element('tr');
    for(const t of headings){
      const th=element('th',t);th.scope='col';head.append(th);
    }
    const thead=element('thead');thead.append(head);table.append(thead);
    const body=element('tbody');
    for(const d of devices){
      const row=element('tr');
      const linked=Boolean(d.id);
      const presence=indicator(d.present?'Online':'Offline','voice-dot '+(d.present?'is-online':'is-offline'));
      const check=indicator(linked?'Vinculado':'Sem vínculo','voice-link '+(linked?'is-online':'is-offline'));
      check.append(icon(linked?'yes':'no'));
      const listening=linked && selected===d.id;
      const controls=[
        button(d.muted?'unmute':'mute',(d.muted?'Reativar voz de ':'Silenciar ')+d.name,async()=>{
          await post('voice_manage.php',{action:'mute',id:d.id,muted:!d.muted});await refresh(true);
        },!linked),
        button(listening?'stop':'listen',(listening?'Parar de escutar ':'Escutar ')+d.name,
          ()=>listen(d.id),!listening&&(!linked||!d.online||!d.present||d.muted)),
        button('unlink','Desvincular '+d.name,async()=>{
          if(!confirm('Desvincular '+d.name+' de '+(d.world||d.instance)+'?'))return;
          if(listening)await stop();
          await post('voice_manage.php',{action:'unlink',id:d.id});await refresh(true);
        },!linked)
      ];
      const platform = d.platform === 'mobile' || d.platform === 'desktop' ? d.platform : null;
      const platformIcon = platform ? indicator(platform === 'mobile' ? 'Mobile' : 'Desktop','voice-platform') : indicator('Plataforma não identificada','voice-platform is-unknown');
      if(platform)platformIcon.append(icon(platform));
      else platformIcon.textContent='—';
      const cells=[d.name,d.world||d.instance,platformIcon,waveform(d),presence,date(d.lastAccess),
        d.online?duration(d.started||d.lastAccess):'—',check,...controls];
      cells.forEach((value,i)=>{
        const cell=element('td');cell.dataset.label=headings[i];cell.append(value);
        row.append(cell);
      });
      body.append(row);
    }
    table.append(body);
    const focus=root.contains(document.activeElement)?document.activeElement.getAttribute('aria-label'):null;
    root.replaceChildren(table);
    if(focus)Array.from(root.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===focus)?.focus({preventScroll:true});
    status.textContent=devices.length?'':'Nenhum jogador disponível.';
  }
  let pendingRefresh=false;
  async function refresh(force=false){
    if(busy){pendingRefresh ||= force;return;}
    busy=true;
    try{
      const r=await fetch('voice_manage.php',{cache:'no-store'});
      if(!r.ok)throw new Error('Falha ao consultar jogadores.');
      const {devices,worlds:rangeWorlds}=await r.json();
      if(!rangeSaving)renderRanges(rangeWorlds);
      if(monitor&&!devices.some(d=>d.id===selected&&d.online&&d.present&&!d.muted))await stop();
      render(devices);
    }catch(e){status.textContent=e.message;}
    finally{busy=false;if(pendingRefresh){pendingRefresh=false;refresh();}}
  }
  function onTab(){
    if(view.classList.contains('active'))refresh(true);
    else {if(rangeDialog.open)rangeDialog.close();if(monitor||selected)stop();}
  }
  new MutationObserver(onTab).observe(view,{attributes:true,attributeFilter:['class']});
  setInterval(()=>{if(!document.hidden&&view.classList.contains('active'))refresh();},2500);
  onTab();
  window.addEventListener('pagehide',()=>{if(monitor)monitor.pc.close();});
})();
