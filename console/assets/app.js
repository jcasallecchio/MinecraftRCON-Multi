(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const loginScreen = $('#loginScreen');
  const appShell = $('#appShell');
  const csrfMeta = $('meta[name="csrf-token"]');
  let csrf = csrfMeta?.content || '';
  let catalog = { commands: [], selectors: [] };
  let activeCategory = 'Todos';
  let historyRecords = [];
  let historyCursor = 0;
  let historyHasMore=false, historyLoading=false, historyLoadJob=0, historyLoadFailed=false;
  let activityCursor = 0;
  let activityLoading = false;
  let feedInitialized = false;
  let playerActivity = new Map();
  let playerStats = [];
  let statsLoading = false;
  let commandHistory = [];
  let historyPointer = 0;
  let historyDraft = '';
  let terminalLoadJob = 0;
  let terminalRevision = 0;
  let recallingCommand = false;
  let selectedSuggestion = -1;
  let suggestionNavigation = false;
  let lastTelemetry = null;
  let activeInstance = sessionStorage.getItem('minedev-instance') || 'main';
  let mapDimension = ['overworld', 'nether', 'end'].includes(sessionStorage.getItem('minedev-map-dimension')) ? sessionStorage.getItem('minedev-map-dimension') : 'overworld';
  let pollTimer = null;
  let activityPollTimer = null;
  let propertiesRevision = '';
  let propertiesOriginal = '';
  let propertiesInstance = '';
  let propertiesBusy = false;

  const glossary = [
    { term: 'Alvo', tag: 'Sintaxe', description: 'Jogador, entidade ou seletor escolhido para receber a ação de um comando.' },
    { term: 'Seletor', tag: 'Sintaxe', description: '@a todos os jogadores · @e entidades · @p jogador próximo · @r aleatório · @s executor.' },
    { term: 'Coordenadas', tag: 'Mundo', description: 'X, Y e Z indicam posição. O til (~) representa uma posição relativa ao executor.' },
    { term: 'Cheats', tag: 'Permissão', description: 'Vários comandos de administração e edição exigem cheats habilitados no mundo.' },
    { term: 'Operador (OP)', tag: 'Permissão', description: 'Jogador com privilégios elevados dentro do Minecraft. Concedido com op e removido com deop.' },
    { term: 'Allowlist', tag: 'Servidor', description: 'Lista de jogadores autorizados a entrar. Também é conhecida como whitelist.' },
    { term: 'Gamemode', tag: 'Mundo', description: 'Modo de jogo: survival, creative, adventure ou spectator, conforme a versão.' },
    { term: 'NBT / componentes', tag: 'Itens', description: 'Dados e componentes opcionais usados por alguns comandos para personalizar itens e entidades.' },
    { term: 'Função', tag: 'Pacotes', description: 'Arquivo de comandos de um pacote de comportamento executado com function.' },
    { term: 'Tick', tag: 'Desempenho', description: 'Unidade de atualização do mundo. Um segundo normal corresponde a 20 ticks.' },
    { term: 'Console nativo', tag: 'Integração', description: 'A entrada do servidor Bedrock recebe comandos sem a barra inicial; o MineDev remove uma barra opcional.' },
    { term: 'API v1', tag: 'Integração', description: 'Contrato de comunicação versionado entre este console e o add-on Bedrock.' }
  ];

  function setCsrf(value) {
    if (!value) return;
    csrf = value;
    if (csrfMeta) csrfMeta.content = value;
  }

  async function api(action, options = {}) {
    const method = options.method || 'GET';
    const headers = { Accept: 'application/json' };
    if (method !== 'GET') headers['X-CSRF-Token'] = csrf;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const query = [options.query || '', `instance_id=${encodeURIComponent(activeInstance)}`].filter(Boolean).join('&');
    const response = await fetch(`api.php?action=${encodeURIComponent(action)}&${query}`, {
      method,
      credentials: 'same-origin',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store'
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : {};
    if (!response.ok) {
      const error = new Error(payload?.error?.message || payload?.message || `Falha HTTP ${response.status}`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  function toast(message, type = '') {
    const region = $('#toastRegion');
    const item = document.createElement('div');
    item.className = `toast ${type}`.trim();
    item.textContent = message;
    region.append(item);
    window.setTimeout(() => item.remove(), 4200);
  }

  function playerPresenceToast(event) {
    if (event.type !== 'join' && event.type !== 'leave') return;
    const player = typeof event.player === 'string' ? event.player.trim() : '';
    const world = $('#instancePicker')?.selectedOptions[0]?.textContent?.trim()
      || lastTelemetry?.server?.world_name || activeInstance;
    if (!player || !world) return;
    const region = $('#toastRegion');
    if (!region) return;
    const item = document.createElement('div');
    item.className = 'toast player-toast ' + (event.type === 'join' ? 'player-join' : 'player-leave');
    const message = document.createElement('span');
    message.textContent = player + (event.type === 'join' ? ' entrou em ' : ' saiu de ') + world;
    const progress = document.createElement('span');
    progress.className = 'player-toast-progress';
    progress.setAttribute('aria-hidden', 'true');
    item.append(message, progress);
    region.append(item);
    window.setTimeout(() => item.remove(), 3000);
  }

  function setAuthenticated(username, token) {
    setCsrf(token);
    document.body.dataset.user = username || '';
    window.MineDevPreferences?.identify(username);
    loginScreen.hidden = true;
    appShell.hidden = false;
    document.body.classList.remove('guest');
    document.body.classList.add('authenticated');
    $('#commandInput').focus({preventScroll:true});
    initializeConsole();
  }

  async function loadCsrf() {
    try {
      const payload = await api('csrf');
      setCsrf(payload.csrf);
    } catch (_) {
      // The page still displays a useful login error if the server is unavailable.
    }
  }

  $('#togglePassword')?.addEventListener('click', () => {
    const input = $('#password');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('#togglePassword').textContent = input.type === 'password' ? 'Ver' : 'Ocultar';
    $('#togglePassword').setAttribute('aria-label', input.type === 'password' ? 'Mostrar senha' : 'Ocultar senha');
  });

  $('#loginForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('.login-submit');
    const errorBox = $('#loginError');
    errorBox.textContent = '';
    button.disabled = true;
    button.querySelector('span').textContent = 'Validando acesso…';
    try {
      if (!csrf) await loadCsrf();
      const payload = await api('login', {
        method: 'POST',
        body: { username: $('#username').value.trim(), password: $('#password').value, csrf }
      });
      $('#password').value = '';
      setAuthenticated(payload.username, payload.csrf);
    } catch (error) {
      errorBox.textContent = error.message || 'Não foi possível iniciar a sessão.';
    } finally {
      button.disabled = false;
      button.querySelector('span').textContent = 'Entrar no console';
    }
  });

  $('#logoutButton')?.addEventListener('click', async () => {
    try { await api('logout', { method: 'POST', body: {} }); } catch (_) { /* session may already have expired */ }
    window.location.reload();
  });

  function switchTab(name) {
    if ($('#view-properties')?.classList.contains('active') && name !== 'properties' && propertiesDirty()) {
      if (!window.confirm('Há alterações não salvas em server.properties. Descartar?')) return;
      $('#propertiesEditor').value = propertiesOriginal;
      updatePropertiesButtons();
    }
    $$('.tab').forEach(tab => {
      const current = tab.dataset.tab === name;
      tab.classList.toggle('active', current);
      if (current) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    $$('.view').forEach(view => view.classList.toggle('active', view.dataset.view === name));
    const titles = { account: 'Minha conta', console: 'Console', map: 'Mapa', stats: 'Estatísticas', commands: 'Referência', properties: 'Configuração', voice: 'Voz por proximidade', history: 'Histórico', 'map-schedule': 'Agenda de snapshots' };
    $('#pageTitle').textContent = titles[name] || 'Console';
    if(name === 'account') $('#userBadge').setAttribute('aria-current','page');
    else $('#userBadge').removeAttribute('aria-current');
    if (name === 'history') { renderHistory(); if (historyRecords.length === 0) loadHistory(true); }
    if (name === 'map') loadMapStatus(true);
    if (name === 'map-schedule') window.loadMapSchedule?.();
    if (name === 'stats') loadPlayerStats();
    if (name === 'properties' && propertiesInstance !== activeInstance) loadProperties();
    if (name === 'console') $('#commandInput').focus({preventScroll:true});
  }
  window.MineDevNavigate = switchTab;
  $$('.tab').forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));

  async function loadMapStatus(reloadFrame = false) {
    const requestedInstance = activeInstance;
    const requestedDimension = mapDimension;
    const status = $('#mapStatus');
    const empty = $('#mapEmpty');
    const frameWrap = $('#mapFrameWrap');
    const frame = $('#worldMapFrame');
    const openLink = $('#mapOpen');
    const updated = $('#mapUpdated');
    if (!status || !empty || !frameWrap || !frame || !openLink || !updated) return;
    status.textContent = 'Verificando mapa…';
    try {
      const payload = await api('map-status', { query: `dimension=${encodeURIComponent(requestedDimension)}` });
      if (requestedInstance !== activeInstance || requestedDimension !== mapDimension) return;
      if (!payload.available) {
        status.textContent = requestedDimension === 'overworld'
          ? 'Esta instância ainda não tem um mapa publicado.'
          : `O mapa do ${requestedDimension === 'nether' ? 'Nether' : 'End'} ainda não tem chunks salvos acessíveis.`;
        updated.textContent = '';
        empty.hidden = false;
        frameWrap.hidden = true;
        openLink.hidden = true;
        return;
      }
      status.textContent = payload.world_name ? `Instância ${payload.world_name}` : 'Mapa interativo do mundo';
      updated.textContent = payload.generated_at
        ? `Snapshot de ${new Date(payload.generated_at).toLocaleString('pt-BR')}`
        : 'Snapshot disponível';
      const mapUrl = `map/${encodeURIComponent(requestedInstance)}/${requestedDimension === 'overworld' ? '' : requestedDimension + '/index.html'}?v=${encodeURIComponent(payload.generated_at || 'current')}${reloadFrame ? `&reload=${Date.now()}` : ''}`;
      if (reloadFrame || !frame.src.endsWith(mapUrl)) frame.src = mapUrl;
      openLink.href = mapUrl;
      empty.hidden = true;
      frameWrap.hidden = false;
      openLink.hidden = false;
    } catch (error) {
      if (requestedInstance !== activeInstance || requestedDimension !== mapDimension) return;
      status.textContent = error.status === 401 ? 'Sua sessão expirou.' : `Não foi possível consultar o mapa: ${error.message}`;
      empty.hidden = false;
      frameWrap.hidden = true;
      openLink.hidden = true;
    }
  }
  $('#mapGenerate')?.addEventListener('click', async () => {
    const button = $('#mapGenerate');
    const instance = activeInstance;
    button.disabled = true;
    button.textContent = 'Gerando…';
    try {
      let { job } = await api('map-generation', { method: 'POST', body: {} });
      if (!job) throw new Error('Solicitação não recebida.');
      const id = job.id;
      toast('Geração do mapa solicitada.');
      while (job.status === 'queued' || job.status === 'running') {
        await new Promise(resolve => setTimeout(resolve, 4000));
        if (activeInstance !== instance) return;
        const result = await api('map-generation');
        if (!result.job || result.job.id !== id) throw new Error('Solicitação de mapa substituída.');
        job = result.job;
      }
      if (activeInstance !== instance) return;
      if (job.status !== 'done') throw new Error('Falha ao gerar o mapa. Consulte o log de MineDev Mapas.');
      await loadMapStatus(true);
      toast('Mapa atualizado.');
    } catch (error) {
      if (activeInstance === instance) toast(error.message || 'Falha ao gerar mapa.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Gerar mapa';
    }
  });
  $('#mapRefresh')?.addEventListener('click', () => loadMapStatus(true));
  const mapDimensionPicker = $('#mapDimension');
  if (mapDimensionPicker) {
    mapDimensionPicker.value = mapDimension;
    mapDimensionPicker.addEventListener('change', () => {
      mapDimension = mapDimensionPicker.value;
      sessionStorage.setItem('minedev-map-dimension', mapDimension);
      loadMapStatus(true);
    });
  }
  const mapOpen = $('#mapOpen');
  function propertiesDirty() {
    return !!propertiesRevision && $('#propertiesEditor').value !== propertiesOriginal;
  }
  function updatePropertiesButtons() {
    const ready = !!propertiesRevision && propertiesInstance === activeInstance && !propertiesBusy;
    $('#propertiesSave').disabled = !ready || !propertiesDirty();
    $('#propertiesSaveRestart').disabled = !ready;
    $('#propertiesEditor').disabled = !ready;
  }
  async function loadProperties() {
    const requestedInstance = activeInstance;
    propertiesBusy = true;
    propertiesRevision = '';
    propertiesInstance = '';
    $('#propertiesEditor').disabled = true;
    const propertiesState = $('#propertiesState');
    if (propertiesState) propertiesState.textContent = 'Carregando arquivo…';
    updatePropertiesButtons();
    try {
      const result = await api('server-properties');
      if (requestedInstance !== activeInstance) return;
      propertiesOriginal = result.content;
      propertiesRevision = result.revision;
      propertiesInstance = requestedInstance;
      $('#propertiesEditor').value = result.content;
      if (propertiesState) propertiesState.textContent = 'Arquivo carregado';
    } catch (error) {
      if (requestedInstance !== activeInstance) return;
      if (propertiesState) propertiesState.textContent = 'Arquivo indisponível';
      toast(error.message, 'error');
    } finally {
      if (requestedInstance === activeInstance) { propertiesBusy = false; updatePropertiesButtons(); }
    }
  }
  $('#propertiesEditor')?.addEventListener('input', updatePropertiesButtons);
  $('#propertiesReload')?.addEventListener('click', () => {
    if (propertiesDirty() && !window.confirm('Descartar alterações e recarregar o arquivo?')) return;
    loadProperties();
  });
  async function saveProperties(restart) {
    if (!propertiesRevision || propertiesBusy || propertiesInstance !== activeInstance) return;
    if (restart && !window.confirm('Salvar e reiniciar esta instância agora? Jogadores conectados serão desconectados.')) return;
    const requestedInstance = activeInstance;
    const content = $('#propertiesEditor').value;
    propertiesBusy = true;
    const propertiesState = $('#propertiesState');
    if (propertiesState) propertiesState.textContent = restart ? 'Salvando e reiniciando…' : 'Salvando…';
    updatePropertiesButtons();
    try {
      const result = await api('server-properties', { method: 'PUT', body: { content, revision: propertiesRevision, restart } });
      if (requestedInstance !== activeInstance) return;
      propertiesOriginal = content;
      propertiesRevision = result.revision;
      if (propertiesState) propertiesState.textContent = result.status === 'restarting' ? 'Reinício solicitado' : 'Arquivo salvo';
      toast(result.message || 'Propriedades salvas.', restart && result.status !== 'restarting' ? 'error' : '');
      if (result.status === 'restarting') window.setTimeout(() => refreshStatus(false), 1500);
    } catch (error) {
      if (requestedInstance !== activeInstance) return;
      if (propertiesState) propertiesState.textContent = error.status === 409 ? 'Conflito de edição' : 'Falha ao salvar';
      toast(error.message, 'error');
    } finally {
      if (requestedInstance === activeInstance) { propertiesBusy = false; updatePropertiesButtons(); }
    }
  }
  $('#propertiesSave')?.addEventListener('click', () => saveProperties(false));
  $('#propertiesSaveRestart')?.addEventListener('click', () => saveProperties(true));

  function formatUptime(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return days ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m`;
  }
  function formatBytes(value) {
    if (value === null || value === undefined) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    let amount = Number(value), index = 0;
    while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index += 1; }
    return `${amount.toFixed(index ? 1 : 0)} ${units[index]}`;
  }

  function setConnection(connected, label) {
    const pill = $('#connectionPill');
    pill.classList.toggle('connected', connected);
    pill.classList.toggle('disconnected', !connected);
    $('#connectionText').textContent = label;
    if ($('#mobileStatusDot')) $('#mobileStatusDot').style.background = connected ? 'var(--green)' : 'var(--red)';
    $('#railStatusDot').style.background = connected ? 'var(--green)' : 'var(--red)';
  }

  async function refreshStatus(showToast = false) {
    const requestedInstance = activeInstance;
    try {
      const state = await api('status');
      if (requestedInstance !== activeInstance) return;
      lastTelemetry = state.telemetry || null;
      const configured = !!state.configured;
      const server = state.telemetry?.server || {};
      const running = state.ok && server.status === 'running';
      const label = running ? 'Bedrock online' : server.status === 'maintenance' ? 'Manutenção' : configured ? 'Sem conexão' : 'Token pendente';
      setConnection(running, label);
      if ($('#mobileServerName')) $('#mobileServerName').textContent = server.world_name || 'Bedrock';
      if ($('#mobilePlayerCount')) $('#mobilePlayerCount').textContent = state.telemetry?.players?.online_count === null || state.telemetry?.players?.online_count === undefined
        ? '— / — online'
        : `${state.telemetry.players.online_count} / ${state.telemetry.players.max_count ?? '—'} online`;
      $('#worldName').textContent = server.world_name || '—';
      $('#worldPort').textContent = `UDP ${server.game_port ?? '—'}`;
      $('#serverVersion').textContent = server.version || '—';
      $('#onlineCount').textContent = server.status === 'offline' ? '0' : (state.telemetry?.players?.online_count ?? '—');
      $('#maxCount').textContent = state.telemetry?.players?.max_count ?? server.max_players ?? '—';
      $('#gameMode').textContent = `Modo ${server.game_mode || '—'}`;
      $('#difficulty').textContent = `Dificuldade ${server.difficulty || '—'}`;
      $('#uptimeValue').textContent = formatUptime(server.uptime_seconds);
      if ($('#railSummary')) $('#railSummary').textContent = server.world_name || '';
      const memoryValue = formatBytes(state.telemetry?.performance?.bedrock_memory_bytes);
      $('#memoryValue').textContent = memoryValue;
      if ($('#mobileMemoryValue')) $('#mobileMemoryValue').textContent = memoryValue;
      const players = state.telemetry?.players;
      const playerList = $('#playerList');
      playerList.replaceChildren();
      if (Array.isArray(players?.names) && players.names.length) {
        players.names.forEach(name => {
          const chip = document.createElement('span'); chip.className = 'player-chip'; chip.textContent = name; playerList.append(chip);
        });
      } else {
        const hint = document.createElement('span'); hint.className = 'muted';
        hint.textContent = players?.stale ? 'Aguardando amostra atualizada' : 'Nenhum jogador online';
        playerList.append(hint);
      }
      const canCommand = running;
      $('#commandInput').disabled = !canCommand;
      $('#sendButton').disabled = !canCommand;
      if (document.activeElement === $('#commandInput')) showSuggestions();
      const controlButton = $('#instanceControlButton');
      if (controlButton) { controlButton.dataset.action = running ? 'stop' : 'start'; controlButton.textContent = running ? 'Parar instância' : 'Iniciar instância'; controlButton.disabled = false; }
      const restartButton = $('#instanceRestartButton');
      if (restartButton) restartButton.disabled = !running;
      if (showToast) toast(running ? 'Telemetria atualizada.' : label, running ? '' : 'error');
    } catch (error) {
      if (requestedInstance !== activeInstance) return;
      lastTelemetry = null;
      setConnection(false, error.status === 401 ? 'Sessão expirada' : 'API indisponível');
      $('#commandInput').disabled = true;
      $('#sendButton').disabled = true;
      if (error.status === 401) window.location.reload();
      if (showToast) toast(error.message, 'error');
    }
  }
  async function controlInstance(action) {
    const labels = { start: 'iniciar', stop: 'parar', restart: 'reiniciar' };
    if (!window.confirm(`Confirma ${labels[action]} esta instância? Jogadores conectados serão desconectados em caso de parada ou reinício.`)) return;
    try {
      const result = await api('control', { method: 'POST', body: { action } });
      toast(result.message || `Solicitação para ${labels[action]} enviada.`);
      window.setTimeout(() => refreshStatus(false), 1200);
    } catch (error) { toast(error.message, 'error'); }
  }
  $('#instanceControlButton')?.addEventListener('click', event => controlInstance(event.currentTarget.dataset.action || 'stop'));
  $('#instanceRestartButton')?.addEventListener('click', () => controlInstance('restart'));

  async function loadCatalog() {
    try {
      catalog = await api('catalog');
      renderCategories();
      renderCommands();
      renderGlossary();
      const source = catalog.catalog_metadata || {};
      const status = $('#catalogStatus');
      if (status) {
        const date = source.updated_at ? new Date(source.updated_at).toLocaleDateString('pt-BR') : '';
        const version = source.server_version
          ? `servidor ${source.server_version} · dados oficiais ${source.source_version || 'locais'}`
          : (source.source_version ? `dados oficiais ${source.source_version}` : 'versão local');
        const items = Number(source.item_count || catalog.items?.length || 0);
        status.textContent = `Catálogo ${version} · ${items.toLocaleString('pt-BR')} identificadores de itens${date ? ` · atualizado em ${date}` : ''}`;
      }
      if (document.activeElement === $('#commandInput')) showSuggestions();
    } catch (error) { toast(`Catálogo: ${error.message}`, 'error'); }
  }

  function renderCategories() {
    const categories = ['Todos', ...new Set((catalog.commands || []).map(command => command.category))];
    const container = $('#categoryFilters'); container.replaceChildren();
    categories.forEach(category => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = `filter-chip${activeCategory === category ? ' active' : ''}`;
      button.textContent = category; button.addEventListener('click', () => { activeCategory = category; renderCategories(); renderCommands(); });
      container.append(button);
    });
  }

  function renderCommands() {
    const search = ($('#catalogSearch')?.value || '').trim().toLowerCase();
    const commands = (catalog.commands || []).filter(command => {
      const inCategory = activeCategory === 'Todos' || command.category === activeCategory;
      const query = `${command.name} ${command.description} ${command.syntax} ${command.category}`.toLowerCase();
      return inCategory && (!search || query.includes(search));
    });
    const grid = $('#commandGrid'); grid.replaceChildren();
    if (!commands.length) { grid.innerHTML = '<div class="empty-state">Nenhum comando encontrado.</div>'; return; }
    commands.forEach(command => {
      const card = document.createElement('button'); card.type = 'button'; card.className = 'command-card';
      const head = document.createElement('div'); head.className = 'command-card-head';
      const name = document.createElement('span'); name.className = 'command-card-name'; name.textContent = `/${command.name}`;
      const category = document.createElement('span'); category.className = 'category-pill'; category.textContent = command.category;
      head.append(name, category);
      const description = document.createElement('p'); description.textContent = command.description;
      const syntax = document.createElement('div'); syntax.className = 'command-meta'; syntax.textContent = command.syntax;
      const example = document.createElement('div'); example.className = 'command-meta command-example'; example.textContent = `Ex.: ${commandExample(command)}`;
      card.append(head, description, syntax, example);
      card.addEventListener('click', () => {
        switchTab('console'); $('#commandInput').value = `/${command.name} `; hideSuggestions(); $('#commandInput').focus({preventScroll:true}); showSuggestions();
      });
      grid.append(card);
    });
  }
  $('#catalogSearch')?.addEventListener('input', renderCommands);

  function renderGlossary() {
    const query = ($('#glossarySearch')?.value || '').trim().toLowerCase();
    const items = glossary.filter(item => `${item.term} ${item.description} ${item.tag}`.toLowerCase().includes(query));
    const grid = $('#glossaryGrid'); grid.replaceChildren();
    items.forEach(item => {
      const card = document.createElement('article'); card.className = 'glossary-item';
      const title = document.createElement('strong'); title.textContent = item.term;
      const description = document.createElement('p'); description.textContent = item.description;
      const tag = document.createElement('span'); tag.className = 'glossary-tag'; tag.textContent = item.tag;
      card.append(title, description, tag); grid.append(card);
    });
  }
  $('#glossarySearch')?.addEventListener('input', renderGlossary);

  function lineTime(timestamp) {
    const date = timestamp ? new Date(timestamp) : new Date();
    return (Number.isNaN(date.getTime()) ? new Date() : date).toLocaleTimeString('pt-BR', { hour12: false });
  }
  function appendOutput(output, text, type = 'result', marker = '·', timestamp = null) {
    const line = document.createElement('div'); line.className = `terminal-line ${type}`;
    const time = document.createElement('span'); time.className = 'line-time'; time.textContent = lineTime(timestamp);
    const bullet = document.createElement('span'); bullet.className = 'line-marker'; bullet.textContent = marker;
    const value = document.createElement(type === 'command' ? 'button' : 'span'); value.textContent = String(text);
    if (type === 'command') {
      value.type = 'button';
      value.className = 'terminal-command-link';
      value.title = 'Carregar comando na barra';
      value.addEventListener('click', () => loadCommandInInput(String(text)));
    }
    line.append(time, bullet, value); output.append(line); output.scrollTop = output.scrollHeight;
  }
  function appendTerminal(text, type = 'result', marker = '·', timestamp = null) {
    appendOutput($('#terminalOutput'), text, type, marker, timestamp);
  }
  function hideSuggestions() {
    $('#suggestions').hidden = true;
    selectedSuggestion = -1;
    suggestionNavigation = false;
  }

  function commandTokens(value) {
    const tokens = [];
    let start = -1, quote = '', escaped = false;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (start < 0 && /\s/.test(ch)) continue;
      if (start < 0) start = i;
      if (escaped) { escaped = false; continue; }
      if (quote && ch === '\\') { escaped = true; continue; }
      if (quote) { if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (/\s/.test(ch)) { tokens.push({ start, end: i, value: value.slice(start, i) }); start = -1; }
    }
    if (start >= 0) tokens.push({ start, end: value.length, value: value.slice(start) });
    return tokens;
  }

  function unquote(value) {
    return String(value).replace(/^["']/, '').replace(/["']$/, '');
  }

  function completionContext() {
    const input = $('#commandInput'), value = input.value;
    const caret = input.selectionStart ?? value.length;
    const tokens = commandTokens(value);
    const index = tokens.findIndex(token => caret >= token.start && caret <= token.end);
    if (index >= 0) {
      const token = tokens[index];
      return { start: token.start, end: token.end, prefix: value.slice(0, caret), index, caret };
    }
    return { start: caret, end: caret, prefix: value.slice(0, caret), index: tokens.filter(t => t.end < caret).length, caret };
  }

  function loadCommandInInput(command) {
    const input = $('#commandInput');
    if (input.disabled) return;
    input.value = command;
    input.focus();
    input.setSelectionRange(command.length, command.length);
    historyPointer = commandHistory.length;
    historyDraft = '';
    hideSuggestions();
  }

  async function loadTerminalHistory() {
    const instance = activeInstance, job = ++terminalLoadJob, revision = terminalRevision;
    try {
      const data = await api('terminal-history');
      if (instance !== activeInstance || job !== terminalLoadJob || revision !== terminalRevision) return;
      const records = Array.isArray(data.commands) ? data.commands.filter(r => typeof r.command === 'string') : [];
      commandHistory = records.map(r => r.command);
      historyPointer = commandHistory.length;
      historyDraft = '';
      const output = $('#terminalOutput');
      output.replaceChildren();
      records.forEach(record => {
        appendTerminal(record.command, 'command', '›', record.created_at * 1000);
        if (!record.result_at) return;
        const timestamp = record.result_at * 1000;
        const lines = Array.isArray(record.output) ? record.output : [];
        lines.forEach(line => appendTerminal(line, record.failed ? 'error' : 'result', record.failed ? '!' : '·', timestamp));
        if (!lines.length && record.message) {
          appendTerminal(record.message, record.failed ? 'error' : (record.confirmed ? 'result' : 'warning'), record.failed ? '!' : '·', timestamp);
        }
        if (record.truncated) appendTerminal('Retorno limitado no histórico.', 'warning', '!', timestamp);
        if (record.confirmed) appendTerminal('Execução confirmada pelo servidor.', 'system', '✓', timestamp);
      });
      if (!records.length) appendTerminal('Nenhum comando registrado nesta instância.', 'system', '·');
    } catch (error) {
      if (instance === activeInstance && job === terminalLoadJob) toast('Histórico do terminal: ' + error.message, 'error');
    }
  }

  const commonArgs = {
    gamemode: ['survival', 'creative', 'adventure', 'spectator'], difficulty: ['peaceful', 'easy', 'normal', 'hard'],
    weather: ['clear', 'rain', 'thunder'], time: ['set day', 'set night', 'set noon', 'set midnight', 'query daytime', 'query gametime'],
    daylock: ['true', 'false'], alwaysday: ['true', 'false'], mobevent: ['minecraft:pillager_patrols_event', 'minecraft:wandering_trader_event'],
    camerashake: ['add', 'stop'], permission: ['reload'], save: ['hold', 'resume', 'query', 'hold resume'],
    effect: ['clear'], allowlist: ['add', 'remove', 'list', 'reload'], whitelist: ['add', 'remove', 'list'],
    gamerule: ['doDaylightCycle', 'keepInventory', 'mobGriefing', 'doMobSpawning', 'doWeatherCycle', 'showcoordinates'],
    execute: ['as', 'at', 'if', 'unless', 'run'], scoreboard: ['objectives', 'players'], tickingarea: ['add', 'remove', 'remove_all', 'list']
  };
  const exampleItem = 'diamond';
  const commonEntities = ['minecraft:zombie', 'minecraft:skeleton', 'minecraft:creeper', 'minecraft:villager', 'minecraft:warden', 'minecraft:ender_dragon', 'minecraft:iron_golem', 'minecraft:horse'];

  function commandExample(command) {
    const name = command.name;
    const selector = (catalog.selectors || []).find(item => item.value === '@p')?.value || '@p';
    const item = exampleItem;
    const examples = {
      give: `${selector} ${item} 10`, time: commonArgs.time.find(value => value === 'query daytime') || 'query daytime',
      gamemode: `survival ${selector}`, difficulty: 'normal', weather: 'clear',
      effect: `${selector} clear`, teleport: `${selector} 0 64 0`, tp: `${selector} 0 64 0`,
      summon: `${commonEntities[0]} 0 64 0`, say: 'Olá mundo', list: '', help: '',
      allowlist: 'list', whitelist: 'list',
    };
    if (Object.prototype.hasOwnProperty.call(examples, name)) return `/${name}${examples[name] ? ` ${examples[name]}` : ''}`;

    const args = (command.syntax || '').slice(name.length).match(/<[^>]+>|[^\s<>\[\]]+|\.\.\./g) || [];
    const values = [];
    for (const token of args) {
      if (token === '...') break;
      if (!token.startsWith('<')) { values.push(token); continue; }
      const argument = token.slice(1, -1).toLowerCase();
      if (argument.includes('|')) {
        const choices = argument.split('|');
        values.push((commonArgs[name] || []).find(value => choices.includes(value)) || choices.find(value => ['list', 'query'].includes(value)) || choices[0]);
      } else if (/player|target|victim|selector/.test(argument)) values.push(selector);
      else if (/item/.test(argument)) values.push(item);
      else if (/block/.test(argument)) values.push('stone');
      else if (/begin|end|destination|position|coordinate|location/.test(argument)) values.push('0 64 0');
      else if (/entity|mob/.test(argument)) values.push(commonEntities[0] || 'minecraft:zombie');
      else if (/mode/.test(argument)) values.push('survival');
      else if (/difficulty/.test(argument)) values.push('normal');
      else if (/weather/.test(argument)) values.push('clear');
      else if (/effect/.test(argument)) values.push('speed');
      else if (/amount|count|seconds|duration|level|radius|distance|number|value/.test(argument)) values.push('10');
      else if (/true|false|bool|enable/.test(argument)) values.push('true');
      else if (/rule/.test(argument)) values.push('keepInventory');
      else if (/message|text|reason|title/.test(argument)) values.push('Olá mundo');
      else if (/time/.test(argument)) values.push('day');
      else values.push('example');
    }
    return `/${name}${values.length ? ` ${values.join(' ')}` : ''}`;
  }

  function argumentSuggestions(value) {
    const input = value.replace(/^\//, '');
    const parts = commandTokens(input).map(token => unquote(token.value));
    if (/\s$/.test(input)) parts.push('');
    const name = (parts[0] || '').toLowerCase();
    const trailingSpace = /\s$/.test(input);
    // parts includes the command at index zero. Subtracting one gives the
    // current 1-based argument position, including the next position after a space.
    const argumentIndex = Math.max(0, parts.length - 1);
    const partial = trailingSpace ? '' : (parts[parts.length - 1] || '').toLowerCase();
    const previousArgs = parts.slice(1, argumentIndex);
    const playerNames = [...new Set((lastTelemetry?.players?.names || [])
      .filter(player => typeof player === 'string' && player.trim())
      .map(player => player.trim()))];
    const players = playerNames.map(player => ({ value: player, label: 'jogador', kind: 'argument' }));
    const selectors = (catalog.selectors || []).map(item => ({ value: item.value, label: item.label, kind: 'argument' }));
    const schemas = catalog.command_schemas?.[name] || [];
    const matchingSchemas = schemas.filter(schema => previousArgs.every((previous, index) => {
      const argument = schema.args?.[index];
      if (!argument) return false;
      const values = argument.values || [];
      return !values.length || values.some(option => String(option).toLowerCase() === previous.toLowerCase());
    }));
    let candidates = [];
    const argumentPosition = argumentIndex - 1;
    const addValues = (values, label) => {
      for (const rawValue of values || []) {
        const value = String(rawValue);
        const displayValue = !partial.startsWith('minecraft:') && value.startsWith('minecraft:')
          ? value.slice('minecraft:'.length)
          : value;
        candidates.push({ value: displayValue, label, kind: 'argument' });
      }
    };

    for (const schema of matchingSchemas) {
      const argument = schema.args?.[argumentPosition];
      if (!argument) continue;
      const type = String(argument.type || '').toUpperCase();
      const enumValues = argument.values || catalog.command_enums?.[type] || [];
      if (enumValues.length) addValues(enumValues, 'opção');
      else if (type === 'SELECTION' || type === 'TARGET' || type === 'TARGETS') candidates.push(...players, ...selectors);
      else if (type === 'ITEM') addValues(catalog.items?.length ? catalog.items : [exampleItem], 'item');
      else if (type === 'BLOCK' || type === 'BLOCK_ID') addValues(catalog.blocks || [], 'bloco');
      else if (/ENTITY|ACTOR/.test(type)) addValues(catalog.entities || commonEntities, 'entidade');
      else if (type === 'BOOLEAN' || type === 'BOOL') addValues(['true', 'false'], 'booleano');
    }

    if (!candidates.length && name === 'give') {
      if (argumentIndex === 1) candidates.push(...players, ...selectors);
      else if (argumentIndex === 2) addValues(catalog.items?.length ? catalog.items : [exampleItem], 'item');
    }

    if (!candidates.length && name === 'time') {
      if (argumentIndex === 1) addValues(['add', 'set', 'query', 'pause', 'resume'], 'opção');
      else if (argumentIndex === 2 && ['set', 'add'].includes(previousArgs[0])) addValues(['day', 'night', 'noon', 'midnight', '0', '1000', '12000', '18000'], 'horário ou ticks');
      else if (argumentIndex === 2 && previousArgs[0] === 'query') addValues(['time', 'daytime', 'gametime', 'day'], 'consulta');
    }
    if (!candidates.length && commonArgs[name] && argumentIndex <= 2) addValues(commonArgs[name], 'opção');

    candidates = [...new Map(candidates.map(item => [item.value.toLowerCase(), item])).values()];
    return candidates.filter(item => item.value.toLowerCase().startsWith(partial));
  }

  function currentSuggestions() {
    const value = completionContext().prefix;
    if (!value.trim()) return [];
    const normalized = value.trimStart().replace(/^\//, '');
    if (!/\s/.test(normalized)) {
      const query = normalized.toLowerCase();
      if ($('#commandInput').selectionStart === $('#commandInput').value.length &&
          (catalog.commands || []).some(command => command.name.toLowerCase() === query)) {
        const nextArguments = argumentSuggestions(`${value} `);
        if (nextArguments.length) return nextArguments.map(item => ({ ...item, syntax: item.label, appendAfterCommand: true }));
      }
      return (catalog.commands || []).filter(command => command.name.toLowerCase().startsWith(query))
        .map(command => ({ value: command.name, label: command.description, syntax: command.syntax, example: commandExample(command), kind: 'command' }));
    }
    return argumentSuggestions(value).map(item => ({ ...item, syntax: item.label }));
  }

  function currentArgumentHint(value) {
    const parts = value.trimStart().replace(/^\//, '').split(/\s+/);
    if (!parts.length || !catalog.command_schemas?.[parts[0].toLowerCase()]) return '';
    const index = parts.length - 2;
    const names = [...new Set((catalog.command_schemas[parts[0].toLowerCase()] || [])
      .map(schema => schema.args?.[index]?.name).filter(Boolean))];
    return names.length ? `Próximo argumento: ${names.map(name => `<${name}>`).join(' ou ')}` : '';
  }

  function showSuggestions() {
    const box = $('#suggestions'); const input = $('#commandInput');
    const options = currentSuggestions(); box.replaceChildren();
    if (input.disabled) { hideSuggestions(); return; }
    if (!options.length) {
      const hint = currentArgumentHint(completionContext().prefix);
      if (!hint) { hideSuggestions(); return; }
      const message = document.createElement('div');
      message.className = 'suggestion-hint'; message.textContent = hint;
      box.append(message); box.hidden = false; return;
    }
    options.forEach((option, index) => {
      const button = document.createElement('button'); button.type = 'button';
      button.className = `suggestion-item${option.kind === 'command' ? ' command-suggestion' : ''}${selectedSuggestion === index ? ' selected' : ''}`;
      const name = document.createElement('span'); name.className = 'suggestion-name'; name.textContent = option.kind === 'command' ? `/${option.value}` : option.value;
      const description = document.createElement('span'); description.className = 'suggestion-desc'; description.textContent = option.label || '';
      const syntax = document.createElement('span'); syntax.className = 'suggestion-syntax'; syntax.textContent = option.syntax || '';
      button.append(name, description, syntax);
      if (option.kind === 'command' && option.example) {
        const example = document.createElement('span'); example.className = 'suggestion-example'; example.textContent = `Ex.: ${option.example}`;
        button.append(example);
      }
      button.addEventListener('mousedown', event => { event.preventDefault(); chooseSuggestion(option); });
      box.append(button);
    });
    box.hidden = false;
    if (selectedSuggestion >= 0) {
      box.children[selectedSuggestion]?.scrollIntoView({ block: 'nearest' });
    }
  }

  function chooseSuggestion(option) {
    const input = $('#commandInput');
    const original = input.value;
    const context = completionContext();
    let start = context.start, end = context.end;
    let value = option.value;
    if (option.kind === 'command') value = (original.slice(start, end).startsWith('/') ? '/' : '') + value;
    else if (/\s/.test(value)) value = '"' + value.replace(/"/g, '\\"') + '"';
    if (option.appendAfterCommand) { start = end = original.length; value = ' ' + value; }
    const suffix = original.slice(end);
    const separator = suffix ? '' : ' ';
    input.value = original.slice(0, start) + value + separator + suffix;
    let caret = start + value.length + separator.length;
    if (suffix && /^\s/.test(suffix)) caret += 1;
    input.setSelectionRange(caret, caret);
    selectedSuggestion = -1;
    suggestionNavigation = false;
    input.focus(); showSuggestions();
  }

  $('#commandInput')?.addEventListener('input', () => {
    selectedSuggestion = -1; suggestionNavigation = false;
    historyPointer = commandHistory.length; historyDraft = '';
    showSuggestions();
  });
  $('#commandInput')?.addEventListener('click', () => { selectedSuggestion = -1; suggestionNavigation = false; showSuggestions(); });
  $('#commandInput')?.addEventListener('keyup', event => {
    if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) { selectedSuggestion = -1; showSuggestions(); }
  });
  $('#commandInput')?.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const options = currentSuggestions();
    if (event.ctrlKey && !event.altKey && (event.code === 'Space' || event.key === ' ')) {
      event.preventDefault();
      if (!options.length) { hideSuggestions(); return; }
      suggestionNavigation = true;
      selectedSuggestion = 0;
      showSuggestions();
      return;
    }
    if (suggestionNavigation && options.length && !event.altKey && !event.ctrlKey && !event.metaKey &&
        (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      selectedSuggestion = event.key === 'ArrowDown'
        ? (selectedSuggestion + 1) % options.length
        : (selectedSuggestion <= 0 ? options.length - 1 : selectedSuggestion - 1);
      showSuggestions(); return;
    }
    if (options.length && (event.key === 'Tab' || (event.key === 'Enter' && selectedSuggestion >= 0))) {
      event.preventDefault(); chooseSuggestion(options[selectedSuggestion >= 0 ? selectedSuggestion : 0]); return;
    }
    if (event.key === 'Escape') { hideSuggestions(); return; }
    if (!event.altKey && !event.ctrlKey && !event.metaKey && ['ArrowUp','ArrowDown'].includes(event.key) && commandHistory.length) {
      event.preventDefault();
      const input = event.currentTarget;
      if (historyPointer === commandHistory.length) historyDraft = input.value;
      historyPointer = Math.max(0, Math.min(commandHistory.length, historyPointer + (event.key === 'ArrowUp' ? -1 : 1)));
      input.value = historyPointer === commandHistory.length ? historyDraft : commandHistory[historyPointer];
      input.setSelectionRange(input.value.length, input.value.length);
      hideSuggestions();
    }
  });
  $('#commandInput')?.addEventListener('blur', () => window.setTimeout(hideSuggestions, 140));

  async function executeCommand(rawCommand) {
    const command = rawCommand.trim();
    if (!command) return;
    $('#commandInput').value = ''; hideSuggestions();
    const instance = activeInstance;
    terminalRevision++;
    commandHistory.push(command); commandHistory = commandHistory.slice(-200);
    historyPointer = commandHistory.length; historyDraft = '';
    appendTerminal(command, 'command', '›');
    $('#sendButton').disabled = true;
    try {
      const result = await api('command', { method: 'POST', body: { command } });
      if (instance !== activeInstance) return;
      (result.console_output || []).forEach(line => appendTerminal(line, 'result'));
      if (!result.console_output?.length) appendTerminal(result.message || 'Comando enviado; a API não confirmou a execução específica.', result.execution_confirmed ? 'result' : 'warning');
      if (result.execution_confirmed) appendTerminal('Execução confirmada pelo servidor.', 'system', '✓');
      await loadHistory(true);
    } catch (error) {
      if (instance !== activeInstance) return;
      appendTerminal(error.message, 'error', '!');
      toast(error.message, 'error');
      await loadHistory(true);
    } finally {
      if (instance !== activeInstance) return;
      $('#sendButton').disabled = !lastTelemetry || lastTelemetry.server?.status !== 'running';
      $('#commandInput').focus({preventScroll:true});
    }
  }
  $('#commandForm')?.addEventListener('submit', event => { event.preventDefault(); executeCommand($('#commandInput').value); });
  $('#clearTerminal')?.addEventListener('click', () => {
    $('#terminalOutput').replaceChildren();
    appendTerminal('Tela limpa. Os registros permanentes continuam no Histórico.', 'system', '·');
  });
  $$('.quick-command').forEach(button => button.addEventListener('click', () => executeCommand(button.dataset.command || '')));
  $('#refreshButton')?.addEventListener('click', async () => {
    const b=$('#refreshButton');b.disabled=true;b.dataset.state='loading';b.setAttribute('aria-busy','true');
    try {await refreshStatus(true);b.dataset.state=lastTelemetry?'normal':'error';}
    finally {b.disabled=false;b.removeAttribute('aria-busy');}
  });

  function eventTime(value) {
    if(typeof value==='number')return value < 1e12 ? value*1000 : value;
    const n=Date.parse(value);return Number.isFinite(n)?n:0;
  }
  let historyPopup = null, historyPinned = null, historyAnchor = null, historyHideTimer = null;
  function hideHistoryPopup() {
    clearTimeout(historyHideTimer);
    historyAnchor?.removeAttribute('aria-describedby');
    historyAnchor=null; historyPinned=null;
    if(historyPopup) historyPopup.hidden=true;
  }
  function showHistoryPopup(anchor, detail, pointer=null) {
    clearTimeout(historyHideTimer);
    if(!historyPopup) {
      historyPopup=document.createElement('div');
      historyPopup.id='historyDetailPopup'; historyPopup.className='history-detail-popup';
      historyPopup.setAttribute('role','tooltip'); historyPopup.hidden=true;
      document.body.append(historyPopup);
      historyPopup.addEventListener('pointerenter',()=>clearTimeout(historyHideTimer));
      historyPopup.addEventListener('pointerleave',()=>{if(!historyPinned)historyHideTimer=setTimeout(hideHistoryPopup,180);});
    }
    if(historyAnchor && historyAnchor!==anchor) {
      historyAnchor.removeAttribute('aria-describedby');
      if(historyPinned!==anchor)historyPinned=null;
    }
    historyAnchor=anchor; anchor.setAttribute('aria-describedby',historyPopup.id);
    historyPopup.replaceChildren();
    const title=document.createElement('strong');title.textContent='Detalhes';
    const content=document.createElement('div');content.textContent=detail;
    historyPopup.append(title,content);historyPopup.hidden=false;
    const rect=anchor.getBoundingClientRect(), box=historyPopup.getBoundingClientRect();
    let left, top;
    if(pointer) {
      const gap=12;
      left=pointer.x+gap+box.width<=window.innerWidth-8
        ? pointer.x+gap : Math.max(8,pointer.x-box.width-gap);
      top=Math.max(8,Math.min(pointer.y-8,window.innerHeight-box.height-8));
    } else {
      left=Math.max(8,Math.min(rect.right+8,window.innerWidth-box.width-8));
      top=Math.max(8,Math.min(rect.top,window.innerHeight-box.height-8));
    }
    historyPopup.style.left=left+'px';historyPopup.style.top=top+'px';
  }
  document.addEventListener('pointerdown',e=>{
    if(historyPinned && !historyAnchor?.contains(e.target) && !historyPopup?.contains(e.target))hideHistoryPopup();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && historyAnchor)hideHistoryPopup();});
  window.addEventListener('resize',hideHistoryPopup);
  function historyTimestamp(value) {
    if(!value)return '—';
    const d=new Date(value), pad=n=>String(n).padStart(2,'0');
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')+' '+
      [pad(d.getHours()),pad(d.getMinutes()),pad(d.getSeconds())].join(':');
  }
  let historyAuditCache=null, historyCacheInstance=null, historyCacheJob=0, historyCacheLoading=false, historyCacheError='';
  function historyFilterValues() {
    const value=id=>$(id)?.value || '';
    const type=value('#historyType'), period=value('#historyPeriod'), actor=value('#historyActor').trim().toLowerCase(),
      status=value('#historyStatus'), from=value('#historyFrom'), to=value('#historyTo');
    let start=0,end=Infinity;
    const now=new Date();
    if(period==='today')start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
    if(period==='24h')start=Date.now()-86400000;
    if(period==='7d')start=Date.now()-7*86400000;
    if(period==='custom'){
      if(from)start=new Date(from+'T00:00:00').getTime() || 0;
      if(to){const d=new Date(to+'T00:00:00');d.setDate(d.getDate()+1);end=d.getTime() || Infinity;}
    }
    return {type,period,actor,status,start,end,invalid:start>=end,
      count:[type,period,actor,status].filter(Boolean).length};
  }
  function resetHistoryCache() {
    historyCacheJob++;historyAuditCache=null;historyCacheInstance=null;historyCacheLoading=false;historyCacheError='';
  }
  async function loadHistoryFilterCache() {
    if(historyCacheLoading || (historyAuditCache && historyCacheInstance===activeInstance))return;
    const job=++historyCacheJob, instance=activeInstance;
    historyCacheLoading=true;historyCacheError='';
    const rows=new Map();let before=0;
    try {
      for(;;){
        const payload=await api('history',{query:'limit=100'+(before?'&before='+before:'')});
        if(job!==historyCacheJob || instance!==activeInstance)return;
        const page=Array.isArray(payload.events)?payload.events:[];
        for(const row of page)rows.set(row.id,row);
        if(page.length<100)break;
        const next=Number(page[page.length-1].id);
        if(!next || (before && next>=before))throw new Error('Paginação do histórico inválida.');
        before=next;
      }
      historyAuditCache=[...rows.values()];historyCacheInstance=instance;
    } catch(error) {
      if(job===historyCacheJob)historyCacheError=error.message || 'Não foi possível carregar os registros.';
    } finally {
      if(job===historyCacheJob){historyCacheLoading=false;updateHistoryActors();renderHistory();}
    }
  }
  function renderHistory() {
    hideHistoryPopup();
    const query=($('#historySearch')?.value || '').trim().toLowerCase();
    const filters=historyFilterValues(), filtering=!!(filters.count || query);
    const info=$('#historyFilterInfo');
    document.querySelectorAll('.history-date').forEach(el=>el.hidden=filters.period!=='custom');
    if(info)info.textContent=filters.invalid?'O período final deve ser posterior ao inicial.':
      historyCacheLoading?'Carregando registros anteriores…':historyCacheError?'Falha ao carregar o histórico completo. Use Atualizar para tentar novamente.':'';
    const list=$('#historyList');
    const audit=filtering && historyCacheInstance===activeInstance && historyAuditCache
      ? [...new Map([...historyAuditCache,...historyRecords].map(x=>[x.id,x])).values()] : historyRecords;
    const labels={join:'entrou no servidor',leave:'saiu do servidor',death:'morreu'};
    const records=[
      ...audit.map(x=>({key:'audit:'+x.id,time:eventTime(Number(x.created_at)),type:x.event_type,command:x.command,actor:x.actor,detail:x.detail,status:x.status})),
      ...[...playerActivity.values()].map(x=>({key:'player:'+x.id,time:eventTime(x.timestamp),type:x.type,command:labels[x.type],actor:x.player,detail:x.detail,status:'evento'}))
     ].filter(x=>{
      if(filters.invalid)return false;
      if(filters.type==='admin' && x.key.startsWith('player:'))return false;
      if(filters.type && filters.type!=='admin' && x.type!==filters.type)return false;
      if(filters.status && x.status!==filters.status)return false;
      if(filters.actor && String(x.actor || '').toLowerCase()!==filters.actor)return false;
      if(x.time<filters.start || x.time>=filters.end)return false;
      return [x.actor,x.type,x.command,x.status,x.detail].join(' ').toLowerCase().includes(query);
    })
      .sort((a,b)=>b.time-a.time || a.key.localeCompare(b.key));
    const previousScroll=list.scrollTop;
    list.replaceChildren();
    if(!records.length){
      const empty=document.createElement('div');empty.className='empty-state';
      empty.textContent=filtering?'Nenhum registro corresponde aos filtros.':'Ainda não há registros no período de retenção.';
      list.append(empty);
    }
    for(const item of records) {
      const isPlayer=item.key.startsWith('player:');
      const row=document.createElement(item.detail?'button':'div');
      row.className='history-item';row.dataset.type=item.type || 'event';
      if(item.detail) {
        row.type='button';row.classList.add('has-detail');
        row.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse' && !historyPinned)showHistoryPopup(row,item.detail,{x:e.clientX,y:e.clientY});});
        row.addEventListener('pointerleave',()=>{if(!historyPinned)historyHideTimer=setTimeout(hideHistoryPopup,180);});
        row.addEventListener('focus',()=>showHistoryPopup(row,item.detail));
        row.addEventListener('blur',()=>{if(historyPinned!==row)hideHistoryPopup();});
        row.addEventListener('click',e=>{
          if(historyPinned===row){hideHistoryPopup();return;}
          historyPinned=row;showHistoryPopup(row,item.detail,e.detail ? {x:e.clientX,y:e.clientY} : null);
        });
      }
      const tag=document.createElement('span');tag.className='history-log-tag';
      tag.textContent='['+(isPlayer?'evento':item.status || item.type || 'evento')+']';
      const time=document.createElement('time');time.className='history-log-time';
      if(item.time)time.dateTime=new Date(item.time).toISOString();
      time.textContent=historyTimestamp(item.time)+': ';
      const message=document.createElement('span');message.className='history-log-message';
      if(isPlayer) message.textContent=[item.command || item.type,item.actor].filter(Boolean).join(' ');
      else {
        const command=item.type==='command' && item.command ? '/'+item.command.replace(/^\/+/, '') : item.command || item.type || 'Evento';
        message.textContent=[item.actor,command].filter(Boolean).join(' | ');
      }
      row.append(tag,document.createTextNode(' '),time,message);list.append(row);
    }
    list.scrollTop=previousScroll;
    scheduleHistoryLoad();
  }
  let historyScrollFrame=0;
  function scheduleHistoryLoad() {
    if(historyScrollFrame)return;
    historyScrollFrame=requestAnimationFrame(()=>{
      historyScrollFrame=0;
      const list=$('#historyList');
      if(!list || !$('#view-history')?.classList.contains('active') || !historyHasMore || historyLoading || historyLoadFailed) return;
      if(historyFilterValues().count || ($('#historySearch')?.value || '').trim())return;
      if(list.clientHeight>0 && list.scrollHeight-list.scrollTop-list.clientHeight<160)loadHistory(false);
    });
  }
  async function loadHistory(reset = false) {
    if(!reset && (historyLoading || !historyHasMore || !historyCursor))return;
    const requestedInstance=activeInstance, job=++historyLoadJob;
    historyLoading=true;historyLoadFailed=false;
    try {
      const query = reset || !historyCursor ? 'limit=60' : 'limit=60&before='+historyCursor;
      const payload = await api('history', { query });
      if(requestedInstance!==activeInstance || job!==historyLoadJob)return;
      if (reset) historyRecords = [];
      const incoming = Array.isArray(payload.events) ? payload.events : [];
      const next=incoming.length ? Number(incoming[incoming.length-1].id) : 0;
      historyHasMore=incoming.length===60 && next>0 && (reset || !historyCursor || next<historyCursor);
      if(next)historyCursor=next;else if(reset)historyCursor=0;
      historyRecords=reset ? incoming : [...new Map([...historyRecords,...incoming].map(x=>[x.id,x])).values()];
      renderHistory();
    } catch (error) {
      if(job!==historyLoadJob || requestedInstance!==activeInstance)return;
      historyLoadFailed=true;
      if(error.status!==401)toast('Histórico: '+error.message,'error');
    } finally {
      if(job===historyLoadJob){historyLoading=false;scheduleHistoryLoad();}
    }
  }
  let historyFilterTimer;
  function applyHistoryFilters() {
    renderHistory();
    clearTimeout(historyFilterTimer);
    if(historyFilterValues().count || ($('#historySearch')?.value || '').trim()){
      if(!historyCacheError)historyFilterTimer=setTimeout(loadHistoryFilterCache,200);
    }
  }
  let historyKnownPlayers=[];
  function updateHistoryActors() {
    const select=$('#historyActor');if(!select)return;
    const selected=select.value;
    const names=new Map();
    const add=name=>{if(typeof name==='string' && name.trim() && name!=='unknown')names.set(name.trim().toLowerCase(),name.trim());};
    add(document.body.dataset.user);
    for(const row of [...(historyAuditCache || []),...historyRecords])add(row.actor);
    for(const row of playerActivity.values())add(row.player);
    for(const row of [...playerStats,...historyKnownPlayers])add(row.name);
    if(selected && !names.has(selected))names.set(selected,selected);
    const signature=JSON.stringify([...names.entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')));
    if(select.dataset.signature===signature)return;
    select.dataset.signature=signature;
    select.replaceChildren(new Option('Todos',''));
    for(const [value,label] of JSON.parse(signature))select.add(new Option(label,value));
    select.value=selected;
  }
  async function loadHistoryActors() {
    const instance=activeInstance;
    updateHistoryActors();
    loadHistoryFilterCache();
    try {
      const payload=await api('player-stats');
      if(instance!==activeInstance)return;
      historyKnownPlayers=Array.isArray(payload.players)?payload.players:[];
      updateHistoryActors();
    } catch {}
  }
  $('#historyFilters')?.addEventListener('toggle',()=>{
    if($('#historyFilters').open)loadHistoryActors();
  });
  for(const id of ['#historyFrom','#historyTo']){
    const input=$(id);
    input?.addEventListener('click',()=>{
      if(typeof input.showPicker==='function'){try{input.showPicker();}catch{}}
    });
  }
  $('#historyRefresh')?.addEventListener('click', () => {
    resetHistoryCache();loadHistory(true);loadPlayerEvents(true);applyHistoryFilters();if($('#historyFilters')?.open)loadHistoryActors();
  });
  $('#historyList')?.addEventListener('scroll',scheduleHistoryLoad,{passive:true});
  window.addEventListener('resize',scheduleHistoryLoad);
  $('#historySearch')?.addEventListener('input',applyHistoryFilters);
  for(const id of ['#historyType','#historyPeriod','#historyStatus','#historyFrom','#historyTo'])
    $(id)?.addEventListener('change',applyHistoryFilters);
  $('#historyActor')?.addEventListener('change',applyHistoryFilters);
  $('#historyClearFilters')?.addEventListener('click',()=>{
    for(const id of ['#historyType','#historyPeriod','#historyStatus','#historyFrom','#historyTo','#historyActor']){
      const el=$(id);if(el)el.value='';
    }
    applyHistoryFilters();
  });

  async function loadPlayerEvents(reset=false) {
    const requestedInstance=activeInstance;
    if(activityLoading===requestedInstance)return;
    activityLoading=requestedInstance;
    try {
      const payload=await api('events',{query:'after='+(reset?0:activityCursor)+'&limit='+(reset?200:100)});
      if(requestedInstance!==activeInstance)return;
      const incoming=Array.isArray(payload.events)?payload.events:[];
      if(reset){activityCursor=0;playerActivity.clear();}
      let changed=reset;
      for(const event of incoming){
        const id=Number(event.id);
        if(!Number.isFinite(id) || id<=0)continue;
        activityCursor=Math.max(activityCursor,id);
        if(['join','leave','death'].includes(event.type) && !playerActivity.has(id)){
          playerActivity.set(id,event);changed=true;
          if(!reset && feedInitialized) playerPresenceToast(event);
        }
      }
      while(playerActivity.size>200)playerActivity.delete(playerActivity.keys().next().value);
      feedInitialized=true;
      if(changed && $('#view-history').classList.contains('active'))renderHistory();
    } catch(error){
      if(requestedInstance!==activeInstance)return;
      if(error.status===401)window.location.reload();
    } finally {if(activityLoading===requestedInstance)activityLoading=false;}
  }

  function formatDuration(seconds) {
    const value = Math.max(0, Number(seconds) || 0);
    const days = Math.floor(value / 86400);
    const hours = Math.floor((value % 86400) / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
  }

  function formatPlayerDate(value) {
    if (!value) return 'Sem registro';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Sem registro' : date.toLocaleString('pt-BR');
  }

  let statsView = 'cards';
  try { if (localStorage.getItem('minedev.stats.view') === 'list') statsView = 'list'; } catch {}
  let statsKey = 'playtime_seconds';
  let statsDirection = -1;
  const statsColumns = [
    ['name', 'Gamertag'], ['online', 'Presença'], ['playtime_seconds', 'Tempo jogado'],
    ['join_count', 'Sessões'], ['death_count', 'Mortes'],
    ['last_seen', 'Última atividade']
  ];
  const viewButtons = document.querySelectorAll('[data-stats-view]');
  viewButtons.forEach(button => button.addEventListener('click', () => {
    statsView = button.dataset.statsView;
    try { localStorage.setItem('minedev.stats.view', statsView); } catch {}
    renderPlayerStats();
  }));

  function compareStats(a, b) {
    const byName = a.name.localeCompare(b.name, 'pt-BR', {numeric:true, sensitivity:'base'});
    if (statsKey === 'name') return byName * statsDirection;
    const value = p => statsKey === 'last_seen' ? Date.parse(p.last_seen) : Number(p[statsKey]);
    const x = value(a), y = value(b);
    if (Number.isFinite(x) !== Number.isFinite(y)) return Number.isFinite(x) ? -1 : 1;
    return (x - y) * statsDirection || byName;
  }

  function statsPresence(online) {
    const dot = document.createElement('span');
    dot.className = 'voice-dot ' + (online ? 'is-online' : 'is-offline');
    dot.setAttribute('role', 'img');
    dot.title = online ? 'Online' : 'Offline';
    dot.setAttribute('aria-label', dot.title);
    return dot;
  }

  function renderStatsTable(list, players) {
    const table = document.createElement('table');
    table.setAttribute('aria-label', 'Estatísticas por jogador');
    const head = table.createTHead().insertRow();
    for (const [key, label] of statsColumns) {
      const th = document.createElement('th');
      th.scope = 'col';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      if (statsKey === key) {
        th.setAttribute('aria-sort', statsDirection === 1 ? 'ascending' : 'descending');
        button.textContent += statsDirection === 1 ? ' ↑' : ' ↓';
      }
      button.addEventListener('click', () => {
        statsDirection = statsKey === key ? -statsDirection : key === 'name' ? 1 : -1;
        statsKey = key;
        renderPlayerStats();
      });
      th.append(button);
      head.append(th);
    }
    const body = table.createTBody();
    for (const player of players) {
      const row = body.insertRow();
      row.insertCell().textContent = player.name;
      row.insertCell().append(statsPresence(player.online));
      row.insertCell().textContent = formatDuration(player.playtime_seconds);
      for (const key of ['join_count','death_count']) row.insertCell().textContent = player[key];
      const last = row.insertCell();
      last.textContent = formatPlayerDate(player.last_seen);
      if (player.online && player.current_session_seconds > 0) {
        const session = document.createElement('small');
        session.textContent = 'Sessão atual · ' + formatDuration(player.current_session_seconds);
        last.append(session);
      }
    }
    list.append(table);
  }

  function renderPlayerStats() {
    const query = ($('#statsSearch')?.value || '').trim().toLocaleLowerCase();
    const list = $('#playerStatsList');
    const players = playerStats.filter(player => player.name.toLocaleLowerCase().includes(query));
    const focusedColumn = list.contains(document.activeElement) ? document.activeElement.closest('th')?.cellIndex : undefined;
    list.className = statsView === 'list' ? 'stats-table-wrap' : 'player-stats-grid';
    viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.statsView === statsView)));
    list.replaceChildren();
    players.sort(compareStats);
    if (!players.length) {
      const empty = document.createElement('div'); empty.className = 'empty-state';
      empty.textContent = playerStats.length ? 'Nenhum jogador corresponde à busca.' : 'As estatísticas serão preenchidas conforme os jogadores entrarem, saírem e jogarem.';
      list.append(empty); return;
    }
    if (statsView === 'list') {
      renderStatsTable(list, players);
      if (focusedColumn !== undefined) list.querySelectorAll('th button')[focusedColumn]?.focus({preventScroll:true});
      return;
    }
    players.forEach(player => {
      const card = document.createElement('article'); card.className = 'player-stat-card';
      const head = document.createElement('div'); head.className = 'player-stat-head';
      const name = document.createElement('strong'); name.className = 'player-stat-name'; name.textContent = player.name;
      const status = statsPresence(player.online);
      head.append(name, status);
      const metrics = document.createElement('div'); metrics.className = 'player-stat-metrics';
      [["Tempo jogado", formatDuration(player.playtime_seconds)], ["Sessões", String(player.join_count)], ["Mortes", String(player.death_count)]].forEach(([label, value]) => {
        const item = document.createElement('div'); item.className = 'player-stat-metric';
        const caption = document.createElement('span'); caption.textContent = label;
        const amount = document.createElement('strong'); amount.textContent = value;
        item.append(caption, amount); metrics.append(item);
      });
      const lastSeen = document.createElement('div'); lastSeen.className = 'player-stat-last-seen';
      lastSeen.textContent = `Última atividade · ${formatPlayerDate(player.last_seen)}`;
      if (player.online && player.current_session_seconds > 0) lastSeen.textContent += ` · sessão atual ${formatDuration(player.current_session_seconds)}`;
      card.append(head, metrics, lastSeen); list.append(card);
    });
  }

  async function loadPlayerStats() {
    const requestedInstance = activeInstance;
    if (statsLoading === requestedInstance) return;
    statsLoading = requestedInstance;
    try {
      const payload = await api('player-stats');
      if (requestedInstance !== activeInstance) return;
      playerStats = Array.isArray(payload.players)
        ? payload.players.filter(player => typeof player?.name === 'string' && player.name.trim().length > 0 && player.name.trim().length <= 16 && !/[\[\]]/.test(player.name))
        : [];
      const updated = new Date();
      const date = updated.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
      const time = updated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
      $('#statsUpdated').textContent = 'Última atualização: ' + date + ' - ' + time;
      renderPlayerStats();
      if (document.activeElement === $('#commandInput')) showSuggestions();
    } catch (error) {
      if (requestedInstance !== activeInstance) return;
      if (error.status !== 401) $('#statsUpdated').textContent = `Falha ao atualizar: ${error.message}`;
      if (error.status === 401) window.location.reload();
    } finally { if (statsLoading === requestedInstance) statsLoading = false; }
  }
  $('#statsSearch')?.addEventListener('input', renderPlayerStats);
  $('#statsRefresh')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true; button.dataset.state = 'loading'; button.setAttribute('aria-busy', 'true');
    try { await loadPlayerStats(); }
    finally { button.disabled = false; delete button.dataset.state; button.removeAttribute('aria-busy'); }
  });

  async function initializeConsole() {
    await loadInstancePicker();
    await Promise.all([loadCatalog(), refreshStatus(), loadTerminalHistory(), loadHistory(true), loadPlayerStats(), loadPlayerEvents(true)]);
    if (pollTimer) window.clearInterval(pollTimer);
    if (activityPollTimer) window.clearInterval(activityPollTimer);
    pollTimer = window.setInterval(() => {
      refreshStatus(false);
      if ($('#view-stats')?.classList.contains('active')) loadPlayerStats();
    }, 15000);
    activityPollTimer = window.setInterval(() => {
      loadPlayerEvents(!feedInitialized);
    }, 5000);
  }

  async function loadInstancePicker() {
    const picker = $('#instancePicker');
    if (!picker) return;
    try {
      const payload = await api('instances');
      const instances = Array.isArray(payload.instances) ? payload.instances : [];
      picker.replaceChildren();
      instances.forEach(instance => {
        const option = document.createElement('option');
        option.value = instance.id;
        option.textContent = instance.name;
        picker.append(option);
      });
      if (!instances.some(instance => instance.id === activeInstance)) activeInstance = instances[0]?.id || 'main';
      picker.value = activeInstance;
      picker.hidden = false;
      picker.addEventListener('change', () => {
        if (propertiesDirty() && !window.confirm('Há alterações não salvas em server.properties. Descartar e trocar de instância?')) {
          picker.value = activeInstance;
          return;
        }
        activeInstance = picker.value;
        terminalLoadJob++; terminalRevision++;
        commandHistory = []; historyPointer = 0; historyDraft = '';
        $('#commandInput').value = ''; hideSuggestions();
        $('#sendButton').disabled = false;
        sessionStorage.setItem('minedev-instance', activeInstance);
        lastTelemetry = null;
        activityCursor = 0;
        playerActivity.clear();
        feedInitialized = false;
        playerStats = [];
        historyRecords = []; historyCursor = 0; historyHasMore=false; historyLoadJob++; historyLoading=false; historyLoadFailed=false; historyKnownPlayers=[]; resetHistoryCache();
        $('#terminalOutput')?.replaceChildren();
        $('#feedOutput')?.replaceChildren();
        setConnection(false, 'Conectando…');
        $('#worldName').textContent = 'Carregando…';
        $('#worldPort').textContent = 'UDP —';
        if ($('#mobileServerName')) $('#mobileServerName').textContent = 'Carregando…';
        renderPlayerStats();
        propertiesRevision = '';
        propertiesInstance = '';
        if ($('#view-properties')?.classList.contains('active')) loadProperties();
        if ($('#view-map')?.classList.contains('active')) loadMapStatus(true);
        refreshStatus(false);
        loadPlayerStats();
        loadPlayerEvents(true);
        loadHistory(true);
        loadTerminalHistory();
      });
    } catch (error) {
      picker.replaceChildren(new Option('Instância indisponível', 'main'));
      if (error.status !== 401) toast(`Não foi possível carregar as instâncias: ${error.message}`, 'error');
    }
  }

  if (!loginScreen.hidden) loadCsrf();
  if (appShell && !appShell.hidden) {
    const initials = $('#accountInitials');
    if(initials) initials.textContent = (document.body.dataset.user || 'AD').slice(0,2).toUpperCase();
    initializeConsole();
  }
})();

/* A gravura identifica o mundo selecionado. Cada nome determina um relevo estável. */
function drawRelief(canvas, name) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const seed = Array.from(name).reduce((n,c) => (n * 31 + c.codePointAt(0)) % 997, 0);
  const tokens=getComputedStyle(document.documentElement);
  const ink=tokens.getPropertyValue('--ink').trim(),sun=tokens.getPropertyValue('--signal').trim();
  const face = (points, fill) => {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  ctx.clearRect(0,0,960,360);
  ctx.strokeStyle = ink;
  ctx.lineWidth = canvas.closest(".world-plate") ? 2.6 : 1.65;
  ctx.lineJoin = 'bevel';
  const peak = (x,y,a,b,k) => Math.max(0, k - Math.hypot(x-a,y-b)*.85);
  for (let depth=0; depth<32; depth++) {
    for (let i=-16;i<=16;i++) {
      const u=depth+i, v=depth-i, x=480+i*38;
      const h=Math.floor(Math.max(0,peak(u,v,5,-3,9),peak(u,v,-3,5,6),peak(u,v,13,9,5))+
        Math.sin(u*.68+seed)*.85+Math.cos(v*.6)*.7);
      const y=180+depth*18-h*22;
      if (y>390) continue;
      face([[x-38,y],[x,y+18],[x,y+48],[x-38,y+30]],'#c98b18');
      face([[x+38,y],[x,y+18],[x,y+48],[x+38,y+30]],ink);
      face([[x-38,y],[x,y-18],[x+38,y],[x,y+18]],sun);
    }
  }
}
const worldLabel = document.getElementById('worldName');
if (worldLabel) {
  const plate = document.querySelector('.world-plate canvas');
  let previousWorld;
  const paint = () => {
    if (plate && previousWorld !== worldLabel.textContent) {
      previousWorld = worldLabel.textContent;
      drawRelief(plate, previousWorld);
    }
  };
  new MutationObserver(paint).observe(worldLabel,{childList:true});
  paint();
}
const cover = document.querySelector('.login-aside canvas');
if (cover) drawRelief(cover, 'MineDev');
window.addEventListener('minedev-theme-change',()=>{
  if(cover)drawRelief(cover,'MineDev');
  const plate=document.querySelector('.world-plate canvas');
  if(plate && worldLabel)drawRelief(plate,worldLabel.textContent);
});
