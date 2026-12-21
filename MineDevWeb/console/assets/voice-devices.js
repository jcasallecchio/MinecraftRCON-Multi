(() => {
  const root = document.getElementById('voiceDevices');
  if (!root) return;
  const status = document.getElementById('voiceAdminStatus');
  const date = n => n ? new Date(n * 1000).toLocaleString('pt-BR') : 'Sem registro';
  let busy = false;
  async function request(body) {
    const response = await fetch('voice_manage.php', body ? {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...body,csrf:document.querySelector('meta[name="csrf-token"]').content})
    } : {cache:'no-store'});
    if (!response.ok) throw new Error('Falha ao consultar a administração de voz.');
    return response.json();
  }
  async function refresh(body) {
    if (busy) return;
    busy = true;
    try {
      const data = await request(body);
      const fragment = document.createDocumentFragment();
      for (const d of data.devices) {
        const card = document.createElement('article');
        card.className = 'terminal-card';
        const title = document.createElement('h3');
        title.textContent = d.name;
        const detail = document.createElement('p');
        detail.textContent = [d.instance, d.online ? 'Online' : 'Offline',
          d.muted ? 'Mutado pela administração' : d.speaking ? 'Falando' : 'Em silêncio',
          'Vinculado', 'Último acesso: ' + date(d.lastAccess)].join(' · ');
        card.append(title, detail);
        for (const [label, action] of [
          [d.muted ? 'Desmutar' : 'Mutar', {action:'mute',id:d.id,muted:!d.muted}],
          ['Desvincular', {action:'unlink',id:d.id}]
        ]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.addEventListener('click', () => {
            if (action.action !== 'unlink' || confirm('Desvincular este dispositivo?')) refresh(action);
          });
          card.append(button);
        }
        fragment.append(card);
      }
      if (!data.devices.length) fragment.append(document.createTextNode('Nenhum dispositivo vinculado.'));
      root.replaceChildren(fragment);
      status.textContent = '';
    } catch (e) { status.textContent = e.message; }
    finally { busy = false; }
  }
  setInterval(() => {
    const view = document.getElementById('view-voice');
    if (view && view.classList.contains('active')) refresh();
  }, 5000);
  document.addEventListener('click', e => {
    if (e.target.closest('[data-tab="voice"]')) refresh();
  });
})();
