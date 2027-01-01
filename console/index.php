<?php
declare(strict_types=1);
require __DIR__ . DIRECTORY_SEPARATOR . 'bootstrap.php';
cleanup_expired_logs();
$isAuthenticated = !empty($_SESSION['authenticated']);
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
?><!doctype html>
<html lang="pt-BR" data-user="<?= htmlspecialchars((string)($_SESSION['username'] ?? ''), ENT_QUOTES, 'UTF-8') ?>">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="csrf-token" content="<?= htmlspecialchars((string)$_SESSION['csrf'], ENT_QUOTES, 'UTF-8') ?>">
  <meta name="theme-color" content="#171b20">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="MineDev">
  <title>MineDev Console</title>
  <link rel="manifest" href="manifest.json">
  <link rel="icon" href="assets/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="assets/icon-180.png">
  <link rel="stylesheet" href="assets/app.css?v=64">
  <link rel="stylesheet" href="assets/voice-admin.css?v=11">
  <link rel="stylesheet" href="assets/themes.css?v=3">
  <script src="assets/interface.js?v=4"></script>
  <link rel="stylesheet" href="assets/map-schedule.css?v=1">
</head>
<body data-user="<?= htmlspecialchars((string)($_SESSION['username'] ?? ''), ENT_QUOTES, 'UTF-8') ?>" class="<?= $isAuthenticated ? 'authenticated' : 'guest' ?>">
  <?php require __DIR__ . '/icons.php'; ?>
  <section class="login-screen" id="loginScreen" <?= $isAuthenticated ? 'hidden' : '' ?>>
    <div class="login-card">
      <div class="brand-mark large"><span class="mine-sign" aria-hidden="true"></span><span>MineDev</span></div>
      <h1>Acesso ao console</h1>
      <form id="loginForm" method="post" autocomplete="on">
        <label for="username">Usuário</label>
        <input id="username" name="username" autocomplete="username" required maxlength="64" autofocus>
        <label for="password">Senha</label>
        <div class="password-wrap">
          <input id="password" type="password" name="password" autocomplete="current-password" required>
          <button class="password-toggle" type="button" id="togglePassword" aria-label="Mostrar senha">Ver</button>
        </div>
        <div class="form-error" id="loginError" role="alert"></div>
        <button class="button primary login-submit" type="submit"><span>Entrar no console</span><span aria-hidden="true">↗</span></button>
      </form>
      <div class="login-foot"><span class="secure-dot"></span> Acesso protegido · sessão privada</div>
    </div>
    <div class="login-aside" aria-hidden="true">
      <span>MineDev&nbsp; / &nbsp;Bedrock</span>
      <canvas class="relief" width="960" height="360"></canvas>
    </div>
  </section>

  <div class="app-shell" id="appShell" <?= !$isAuthenticated ? 'hidden' : '' ?>>
    <button class="nav-backdrop" id="navBackdrop" aria-label="Fechar menu" hidden></button>
    <aside class="sidebar" id="sidebar">
      <button class="sidebar-toggle" id="navCollapse" type="button" aria-label="Recolher menu" title="Recolher menu" aria-expanded="true" aria-controls="sidebar">
        <svg aria-hidden="true" focusable="false"><use id="navCollapseIcon" href="#i-chevrons-left"/></svg>
      </button>
      <div class="sidebar-brand"><a class="brand-mark" href="#" aria-label="MineDev, início"><span class="mine-sign" aria-hidden="true"></span><span class="brand-name">MineDev</span></a>
      <button class="icon-button nav-close" id="navClose" type="button" aria-label="Fechar menu"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-close"/></svg></button></div>
      <nav class="tabs" aria-label="Seções do console"><button class="tab active" data-tab="console" type="button" aria-label="Console" title="Console" aria-current="page"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-console"/></svg><span>Console</span></button><button class="tab" data-tab="map" type="button" aria-label="Mapa" title="Mapa"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-map"/></svg><span>Mapa</span></button><button class="tab" data-tab="stats" type="button" aria-label="Estatísticas" title="Estatísticas"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-stats"/></svg><span>Estatísticas</span></button><button class="tab" data-tab="commands" type="button" aria-label="Comandos" title="Comandos"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-commands"/></svg><span>Comandos</span></button><button class="tab" data-tab="properties" type="button" aria-label="Configuração" title="Configuração"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-settings"/></svg><span>Configuração</span></button><button class="tab" data-tab="voice" type="button" aria-label="Voz" title="Voz"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-voice"/></svg><span>Voz</span></button><button class="tab" data-tab="history" type="button" aria-label="Histórico" title="Histórico"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-history"/></svg><span>Histórico</span></button><button class="tab" data-tab="map-schedule" type="button" aria-label="Agenda de snapshots" title="Agenda de snapshots"><svg class="ui-icon" aria-hidden="true"><use href="#i-settings"/></svg><span>Agenda de snapshots</span></button></nav>
      <div class="sidebar-bottom"><button class="sidebar-logout" id="logoutButton" type="button" aria-label="Sair da conta" title="Sair da conta"><svg class="ui-icon" aria-hidden="true"><use href="#i-logout"/></svg><span>Sair da conta</span></button></div>
    </aside>
    <header class="topbar">
      <button class="icon-button nav-open" id="navOpen" type="button" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded="false"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-menu"/></svg></button>
      <div class="topbar-center"><label class="instance-picker-label" for="instancePicker">Instância</label><select class="instance-picker" id="instancePicker" aria-label="Selecionar instância Minecraft"><option value="main">Carregando…</option></select></div>
      <div class="uptime-box"><span class="tiny-label">Tempo online</span><strong id="uptimeValue">—</strong><button class="icon-button" id="refreshButton" type="button" aria-label="Atualizar tempo online e status" title="Atualizar tempo online e status"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-refresh"/></svg></button></div>
      <div class="topbar-actions">
        <div class="server-popover-wrap" id="serverPopoverWrap">
          <button class="connection-pill" id="connectionPill" type="button" aria-expanded="false" aria-controls="serverDetails" aria-haspopup="dialog">
            <span class="status-dot"></span><span id="connectionText">Conectando</span>
          </button>
          <div class="server-popover" id="serverDetails" role="dialog" aria-label="Detalhes do servidor" hidden>
            <div class="server-popover-heading"><strong>Detalhes do servidor</strong><button type="button" class="icon-button" id="serverDetailsClose" aria-label="Fechar detalhes"><svg class="ui-icon" aria-hidden="true"><use href="#i-close"/></svg></button></div>
            <div class="server-card">
          <div class="world-plate"><span class="status-dot" id="railStatusDot"></span> Bedrock Edition
            <strong id="worldName">Carregando…</strong><canvas class="relief" width="960" height="360" aria-hidden="true"></canvas>

        </div>

          <div class="server-address">
            <div class="server-address-row"><span class="tiny-label">Porta</span><span id="worldPort">UDP —</span></div>
          </div>
          <div class="server-version-row"><span class="tiny-label">Versão</span><span class="version-value" id="serverVersion">—</span></div>
          <div class="server-player-row"><span class="tiny-label">Jogadores</span><div class="player-total"><strong id="onlineCount">—</strong> / <span id="maxCount">—</span></div></div>
          <div class="player-list" id="playerList"><span class="muted">Aguardando telemetria</span></div>
          <div class="server-details"><span id="gameMode">Modo —</span><span id="difficulty">Dificuldade —</span></div>
          <article class="rail-memory-card" aria-label="Memória do servidor">
          <span class="tiny-label" title="RSS do processo Bedrock">Memória RSS</span><strong id="memoryValue">—</strong>
        </article>
        </div>
          </div>
        </div>
        <button class="account-button" id="userBadge" type="button" title="Minha conta" aria-label="Minha conta"><span id="accountInitials">AD</span></button>
      </div>
    </header>
    <div class="app-layout">


      <main class="main-content">
        <h1 class="sr-only" id="pageTitle">Console</h1>
        <section class="view active" id="view-console" data-view="console">
          <div class="terminal-card">
            <div class="terminal-toolbar">
              <div class="terminal-heading"><span aria-hidden="true" class="terminal-lamp"></span><div><strong id="outputHeading">Terminal do servidor</strong></div></div>
              <div class="terminal-actions"><button type="button" class="ghost-button destructive" id="instanceControlButton">Parar instância</button><button type="button" class="ghost-button" id="instanceRestartButton">Reiniciar</button><button type="button" class="ghost-button" id="clearTerminal">Limpar tela</button></div>
            </div>
            <div class="terminal-output" id="terminalOutput" role="log" aria-live="polite" aria-label="Saída do console">
              <div class="terminal-line system"><span class="line-time">—</span><span class="line-marker">·</span><span>Console inicializado.</span></div>
              <div class="terminal-line hint"><span class="line-time">INFO</span><span class="line-marker">›</span><span>Digite <code>help</code> para ajuda ou use as sugestões ao digitar.</span></div>
            </div>

            <div class="suggestion-wrap"><div class="suggestions" id="suggestions" hidden></div></div>
            <form id="commandForm" class="command-form" autocomplete="off">
              <span class="command-prefix" aria-hidden="true">&gt;</span><input id="commandInput" name="command" type="text" maxlength="1024" spellcheck="false" placeholder="Digite um comando Bedrock…" aria-label="Comando Minecraft" disabled>
              <button type="submit" class="send-button" id="sendButton" aria-label="Enviar comando" disabled>Enviar</button>
            </form>
          </div>
        </section>

        <section class="view" id="view-map" data-view="map">
          <div class="world-map-card">
            <div class="world-map-toolbar">
              <div class="world-map-actions">
                <select id="mapDimension" aria-label="Dimensão do mapa"><option value="overworld">Overworld</option><option value="nether">Nether</option><option value="end">End</option></select>
                <a class="icon-button" id="mapOpen" href="#" target="_blank" rel="noopener" title="Abrir em nova janela" aria-label="Abrir em nova janela" hidden><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-external"/></svg></a>
                <span class="world-map-updated" id="mapUpdated"></span>
                <button class="button secondary map-generate" id="mapGenerate" type="button" title="Gerar um novo snapshot no Home Assistant">Gerar mapa</button><button class="icon-button map-refresh" id="mapRefresh" type="button" title="Atualizar mapa" aria-label="Atualizar mapa"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-refresh"/></svg></button>
              </div>
              <span class="sr-only" id="mapStatus" role="status">Verificando mapa…</span>
            </div>
            <div class="world-map-empty" id="mapEmpty" hidden><span class="world-map-empty-icon"></span><strong>Mapa ainda não disponível</strong><p>Gere um mapa web a partir de uma cópia consistente do mundo e coloque os arquivos exportados em <code>storage/maps/&lt;id-da-instância&gt;/</code>. Consulte o guia de instalação do MineDev.</p></div>
            <div class="world-map-frame-wrap" id="mapFrameWrap" hidden><iframe id="worldMapFrame" title="Mapa interativo do mundo Minecraft" loading="lazy" referrerpolicy="same-origin" allowfullscreen></iframe></div>
          </div>
        </section>

        <section class="view" id="view-properties" data-view="properties">
          <div class="properties-card">
            <textarea id="propertiesEditor" class="properties-editor" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Editar server.properties da instância selecionada" disabled></textarea>
            <div class="properties-actions"><button class="ghost-button" type="button" id="propertiesReload">Recarregar arquivo</button><button class="button secondary" type="button" id="propertiesSave" disabled>Salvar</button><button class="button primary" type="button" id="propertiesSaveRestart" disabled>Salvar e reiniciar</button></div>
          </div>
        </section>

        <section class="view" id="view-stats" data-view="stats">
          <div class="stats-tools"><label class="search-box"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-search"/></svg><input id="statsSearch" type="search" placeholder="Filtrar jogador…" aria-label="Filtrar jogador…" autocomplete="off"></label><button class="icon-button" id="statsRefresh" type="button" title="Atualizar estatísticas" aria-label="Atualizar estatísticas"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-refresh"/></svg></button>
            <div class="stats-switch" role="group" aria-label="Visualização das estatísticas">
              <button type="button" data-stats-view="cards" aria-pressed="true" title="Cards" aria-label="Cards"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-grid"/></svg></button>
              <button type="button" data-stats-view="list" aria-pressed="false" title="Lista" aria-label="Lista"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-list"/></svg></button>
            </div>
          </div>
          <div class="player-stats-grid" id="playerStatsList" aria-live="polite" aria-label="Estatísticas de jogadores"></div>
          <div class="stats-status-row"><span class="activity-updated" id="statsUpdated">Aguardando dados…</span></div>
        </section>

        <section class="view" id="view-commands" data-view="commands">
          <div class="catalog-tools"><label class="search-box"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-search"/></svg><input id="catalogSearch" type="search" placeholder="Buscar comando ou descrição…" aria-label="Buscar comando ou descrição…" autocomplete="off"></label><div class="category-filters" id="categoryFilters"></div></div>
          <div class="command-grid" id="commandGrid"></div>
          <div class="catalog-note"><span>As sugestões seguem os metadados oficiais do Bedrock. A lista e a sintaxe efetiva podem variar por versão, permissões, cheats e pacotes. O console aceita comandos nativos Bedrock mesmo quando não aparecem aqui.<br><small id="catalogStatus">Carregando catálogo oficial…</small></span></div>
          <div class="glossary-section"><div class="section-title-row"><div><h2>Glossário rápido</h2></div><label class="search-box glossary-search"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-search"/></svg><input id="glossarySearch" type="search" placeholder="Buscar termo…" aria-label="Buscar termo…" autocomplete="off"></label></div><div class="glossary-grid" id="glossaryGrid"></div></div>
        </section>

        <section class="view" id="view-history" data-view="history">
          <div class="history-tools"><label class="search-box"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-search"/></svg><input id="historySearch" type="search" placeholder="Filtrar histórico…" aria-label="Filtrar histórico…" autocomplete="off"></label><button class="icon-button" id="historyRefresh" type="button" title="Atualizar histórico" aria-label="Atualizar histórico"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-refresh"/></svg></button><a class="icon-button history-export" href="api.php?action=export" title="Exportar CSV" aria-label="Exportar CSV"><svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#i-download"/></svg></a></div>
          <details class="history-filters" id="historyFilters">
            <summary aria-label="Expandir ou ocultar filtros" title="Filtros"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="m6 5 6 6 6-6m-12 8 6 6 6-6"/></svg></summary>
            <div class="history-filter-panel">
              <label>Tipo de evento<select id="historyType"><option value="">Todos</option><option value="join">Entrada</option><option value="leave">Saída</option><option value="death">Morte</option><option value="command">Comando</option><option value="admin">Ações administrativas</option></select></label>
              <label>Período<select id="historyPeriod"><option value="">Todo o período</option><option value="today">Hoje</option><option value="24h">Últimas 24 horas</option><option value="7d">Últimos 7 dias</option><option value="custom">Personalizado</option></select></label>
              <label>Usuário<select id="historyActor"><option value="">Todos</option></select></label>
              <label>Estado<select id="historyStatus"><option value="">Todos</option><option value="evento">Evento</option><option value="sent">Enviado</option><option value="success">Sucesso</option><option value="failed">Falha</option><option value="denied">Negado</option></select></label>
              <label class="history-date" hidden>De<input id="historyFrom" type="date"></label>
              <label class="history-date" hidden>Até<input id="historyTo" type="date"></label>
              <button class="icon-button history-clear" id="historyClearFilters" type="button" title="Limpar filtros" aria-label="Limpar filtros"><svg class="ui-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M3 5h18l-7 8v5l-4 2v-7zM16 16l5 5m0-5-5 5"/></svg></button>
            </div>
            <span class="history-filter-info" id="historyFilterInfo" role="status"></span>
          </details>
          <div class="history-list" id="historyList"></div>
        </section>

        <section class="view" id="view-voice" data-view="voice">
          <article class="voice-settings">
            <dialog id="voiceRangeDialog" class="voice-range-dialog" aria-labelledby="voiceRangeTitle">
              <div class="voice-range-header"><strong id="voiceRangeTitle">Alcance de voz</strong><button id="voiceRangeClose" type="button" aria-label="Fechar">×</button></div>
              <form id="voiceRangeForm" class="voice-range-form">
              <label>Mundo<select id="voiceRangeWorld" required></select></label>
              <label>Alcance de voz (blocos)<input id="voiceRangeValue" type="number" min="10" max="200" step="1" value="40" required></label>
              <label class="voice-range-unlimited"><input id="voiceRangeUnlimited" type="checkbox"> ∞ Sem limite</label>
              <button type="submit" class="button secondary" id="voiceRangeSave" disabled>Salvar alcance</button>
              <span id="voiceRangeStatus" role="status" aria-live="polite"></span>
              </form>
            </dialog>
            <p id="voiceAdminStatus" role="status" aria-live="polite"></p>
            <div id="voiceDevices"></div>
            <button id="voiceRangeOpen" class="voice-range-fab" type="button" title="Configurar alcance de voz" aria-label="Configurar alcance de voz" aria-haspopup="dialog">
              <svg class="ui-icon" aria-hidden="true"><use href="#i-target"/></svg>
            </button>
            <script src="assets/voice-devices.js?v=7" defer></script>
          </article>
        </section>
        <section class="view" id="view-map-schedule" data-view="map-schedule">
          <article class="map-schedule-card">
            <h2>Agenda de snapshots</h2>
            <p>Configuração global dos mapas de Abydos, Colinas e SkyBlock.</p>
            <form id="mapScheduleForm">
              <label class="map-schedule-check"><input id="mapScheduleEnabled" type="checkbox"> Geração automática habilitada</label>
              <label>Intervalo de verificação
                <select id="mapScheduleInterval">
                  <option value="15">15 minutos</option><option value="30">30 minutos</option>
                  <option value="60">1 hora</option><option value="120">2 horas</option>
                  <option value="360">6 horas</option><option value="1440">24 horas</option>
                </select>
              </label>
              <label class="map-schedule-check"><input id="mapScheduleSkip" type="checkbox"> Pular mundos sem alterações</label>
              <p>A geração ocorre em sequência no Home Assistant. O botão Gerar mapa continua disponível a qualquer momento.</p>
              <button class="button secondary" id="mapScheduleSave" type="submit" disabled>Salvar agenda</button>
              <span id="mapScheduleStatus" role="status" aria-live="polite"></span>
            </form>
          </article>
        </section>

        <section class="view" id="view-account" data-view="account">
          <div class="account-layout">
            <div class="account-workspace">
              <nav class="account-nav" aria-label="Minha conta">
                <button type="button" data-account-section="appearance" aria-current="page"><svg class="ui-icon" aria-hidden="true"><use href="#i-palette"/></svg>Aparência</button>
                <button type="button" data-account-section="profile"><svg class="ui-icon" aria-hidden="true"><use href="#i-account"/></svg>Meu perfil</button>
                <button type="button" data-account-section="preferences"><svg class="ui-icon" aria-hidden="true"><use href="#i-settings"/></svg>Preferências</button>
              </nav>
              <div class="account-panels">
                <section class="account-panel" data-account-panel="appearance">
                  <h3>Aparência</h3><p>Escolha um tema. A prévia é aplicada imediatamente neste navegador.</p>
                  <div class="theme-grid" id="themeGrid" role="group" aria-label="Temas de cores"></div>
                  <div class="preference-actions"><button class="button primary" id="themeSave" type="button">Salvar aparência</button><button class="ghost-button" id="themeCancel" type="button">Cancelar</button><span id="themeStatus" role="status"></span></div>
                </section>
                <section class="account-panel" data-account-panel="profile" hidden>
                  <h3>Meu perfil</h3><p>Dados da sessão autenticada.</p><dl><dt>Usuário autenticado</dt><dd id="accountName">—</dd></dl>
                </section>
                <section class="account-panel" data-account-panel="preferences" hidden>
                  <h3>Preferências de interface</h3><p>Configure a navegação neste navegador.</p>
                  <label><input type="checkbox" id="prefCollapsed"> Menu lateral recolhido</label>
                  <label><input type="checkbox" id="prefMotion"> Reduzir movimento</label>
                </section>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>
  <div class="toast-region" id="toastRegion" aria-live="polite"></div>
<script src="assets/app.js?v=52" defer></script>

<script src="assets/map-schedule.js?v=1" defer></script>
</body>
</html>
